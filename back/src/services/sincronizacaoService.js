// Serviço: sincronizacaoService
// Responsabilidade: trazer contas e lançamentos da Pluggy para o ledger, sem duplicar (RP-1), sem
//   desfazer edição do usuário (RP-7) e uma vez por conexão (RP-16).
// Depende de: services/pluggyService, models ConexaoBancaria/ContaBancaria/Lancamento,
//   utils/pluggyMapper, utils/classificacao, utils/recasamento
//
// Fluxo: trava → lê TUDO da Pluggy → grava contas → calcula em memória → um bulkWrite → libera.
// Ler tudo antes de gravar é o que mantém o banco coerente se a Pluggy cair no meio.

'use strict';

const ConexaoBancaria = require('../models/ConexaoBancaria');
const ContaBancaria = require('../models/ContaBancaria');
const Lancamento = require('../models/Lancamento');
const pluggyService = require('./pluggyService');
const logger = require('../config/logger');
const { obterConfig } = require('../config/pluggy');
const { mapearContas, mapearTransacao, nomeDaConexao } = require('../utils/pluggyMapper');
const { recasarContas, recasarLancamentos } = require('../utils/recasamento');
const { classificar } = require('../utils/classificacao');
const { diaCivil, dataDoDia, somarMeses } = require('../utils/lancamentos');

const _deps = { pluggy: pluggyService, logger, agora: () => new Date() };

const MESES_HISTORICO = 12;
const VALIDADE_TRAVA_MS = 5 * 60 * 1000;
const VALIDADE_SINCRONIZACAO_MS = 6 * 60 * 60 * 1000;
/** Tempo para a Pluggy terminar uma coleta antes de valer a pena reler. */
const ESPERA_COLETA_MS = 2 * 60 * 1000;

/** Sem `throwOnValidationError` o Mongoose descarta em silêncio a operação que não converte. */
const OPCOES_LOTE = { ordered: false, throwOnValidationError: true };

const erroHttp = (status, mensagem) => Object.assign(new Error(mensagem), { status, publico: true });
const ehDuplicidade = (erro) => erro?.code === 11000;

// ── Conexões ──────────────────────────────────────────────────────────────────

const travada = (conexao, agora) =>
    Boolean(conexao.sincronizandoDesde)
    && agora - new Date(conexao.sincronizandoDesde) < VALIDADE_TRAVA_MS;

/** Forma pública da conexão. `itemId` fica de fora de propósito. */
const serializarConexao = (conexao, agora = _deps.agora()) => ({
    id: String(conexao._id),
    nome: conexao.nome,
    status: travada(conexao, agora) ? 'sincronizando' : conexao.status,
    ultimaSincronizacao: conexao.ultimaSincronizacao || null,
    erro: conexao.ultimoErro || null,
});

const estaDesatualizada = (conexao, agora) => {
    if (travada(conexao, agora)) return false;
    if (!conexao.ultimaSincronizacao) return true;
    const idade = agora - new Date(conexao.ultimaSincronizacao);
    return idade > VALIDADE_SINCRONIZACAO_MS || (Boolean(conexao.coletaPendente) && idade > ESPERA_COLETA_MS);
};

/**
 * Conexões do ambiente, criando o registro das que ainda não têm. O acesso pessoal da Pluggy não
 * lista itens, então `PLUGGY_ITEM_IDS` é a única fonte.
 * @returns {Promise<Array<object>>} na ordem do ambiente
 */
const obterConexoes = async (usuario_id) => {
    const { itemIds } = obterConfig();
    const filtro = { usuario_id, itemId: { $in: itemIds } };
    let conexoes = await ConexaoBancaria.find(filtro).lean();

    const faltando = itemIds.filter((id) => !conexoes.some((c) => c.itemId === id));
    if (faltando.length) {
        await gravarEmLote(ConexaoBancaria, faltando.map((itemId) => ({
            updateOne: {
                filter: { usuario_id, itemId },
                update: { $setOnInsert: { nome: `Banco ${itemIds.indexOf(itemId) + 1}` } },
                upsert: true,
            },
        })));
        conexoes = await ConexaoBancaria.find(filtro).lean();
    }
    return conexoes.sort((a, b) => itemIds.indexOf(a.itemId) - itemIds.indexOf(b.itemId));
};

const obterStatus = async (usuario_id) => {
    const agora = _deps.agora();
    const conexoes = await obterConexoes(usuario_id);
    return {
        precisaSincronizar: conexoes.some((c) => estaDesatualizada(c, agora)),
        conexoes: conexoes.map((c) => serializarConexao(c, agora)),
    };
};

/**
 * RP-16: pega a trava em uma única operação atômica. Quem chega depois recebe null.
 * @returns {Promise<object|null>}
 */
const adquirirTrava = (usuario_id, conexaoId, agora) => ConexaoBancaria.findOneAndUpdate(
    {
        _id: conexaoId,
        usuario_id,
        $or: [
            { sincronizandoDesde: null },
            { sincronizandoDesde: { $lte: new Date(agora.getTime() - VALIDADE_TRAVA_MS) } },
        ],
    },
    { $set: { sincronizandoDesde: agora } },
    { returnDocument: 'after', lean: true },
);

/**
 * Libera a trava e grava o resultado. O filtro por `sincronizandoDesde` impede que uma execução
 * atrasada, cuja trava já expirou, solte a trava de quem a assumiu.
 */
const liberarTrava = (conexao, resultado) => ConexaoBancaria.updateOne(
    { _id: conexao._id, sincronizandoDesde: conexao.sincronizandoDesde },
    { $set: { ...resultado, sincronizandoDesde: null } },
);

// ── Gravação ──────────────────────────────────────────────────────────────────

/**
 * bulkWrite que tolera corrida: se outra execução inseriu a mesma chave entre o filtro e o
 * upsert, o índice único recusa e a segunda tentativa já encontra o documento (RP-1).
 */
async function gravarEmLote(Model, operacoes) {
    if (!operacoes.length) return;
    try {
        await Model.bulkWrite(operacoes, OPCOES_LOTE);
    } catch (erro) {
        const falhas = [].concat(erro?.writeErrors || []);
        if (!ehDuplicidade(erro) || falhas.some((f) => (f.code ?? f.err?.code) !== 11000)) throw erro;
        await Model.bulkWrite(operacoes, OPCOES_LOTE);
    }
}

let indicesProntos = null;
/** A idempotência depende do índice único: garante que ele existe antes da primeira gravação. */
const garantirIndices = () => {
    if (!indicesProntos) {
        indicesProntos = Promise.all([ConexaoBancaria, ContaBancaria, Lancamento].map((m) => m.createIndexes()))
            .catch((erro) => { indicesProntos = null; throw erro; });
    }
    return indicesProntos;
};

/**
 * Grava as contas do item, reaproveitando as já conhecidas quando só o ID mudou (RP-17).
 * @returns {Promise<Array<object>>} todas as contas do usuário, já atualizadas
 */
const gravarContas = async (conexao, recebidas, { completa, atualizadaEm }) => {
    const { usuario_id } = conexao;
    const [gravadas, conexoes] = await Promise.all([
        ContaBancaria.find({ usuario_id }).lean(),
        ConexaoBancaria.find({ usuario_id }).lean(),
    ]);

    // Conta de outra conexão ainda em uso não é "a mesma, reconectada".
    const { itemIds } = obterConfig();
    const emUso = new Set(conexoes
        .filter((c) => String(c._id) !== String(conexao._id) && itemIds.includes(c.itemId))
        .map((c) => String(c._id)));
    const idsRecebidos = new Set(recebidas.map((c) => c.idExterno));
    const idsGravados = new Set(gravadas.map((c) => c.idExterno));
    const orfas = gravadas.filter((c) => !idsRecebidos.has(c.idExterno) && !emUso.has(String(c.conexaoId)));
    const pares = recasarContas(recebidas.filter((c) => !idsGravados.has(c.idExterno)), orfas);

    const operacoes = recebidas.map((conta) => {
        const recasada = pares.get(conta.idExterno);
        return {
            updateOne: {
                filter: recasada ? { _id: recasada._id } : { usuario_id, idExterno: conta.idExterno },
                update: { $set: { ...conta, conexaoId: conexao._id, atualizadaEm, ativo: true } },
                upsert: !recasada,
            },
        };
    });

    // Conta que sumiu do banco sai da tela; lançamentos dela permanecem.
    if (completa && recebidas.length) {
        const reaproveitadas = new Set([...pares.values()].map((c) => String(c._id)));
        for (const conta of orfas) {
            if (String(conta.conexaoId) !== String(conexao._id) || reaproveitadas.has(String(conta._id)) || !conta.ativo) continue;
            operacoes.push({ updateOne: { filter: { _id: conta._id }, update: { $set: { ativo: false } } } });
        }
    }

    await gravarEmLote(ContaBancaria, operacoes);
    return ContaBancaria.find({ usuario_id }).lean();
};

const comparavel = (valor) => (valor instanceof Date ? valor.getTime() : valor ?? null);
const mesmosCampos = (a, b, campos) => (!a || !b
    ? !a && !b
    : campos.every((campo) => comparavel(a[campo]) === comparavel(b[campo])));

const CAMPOS_BRUTO = ['dia', 'valor', 'direcao', 'descricao', 'categoriaId', 'operacao', 'mesmoTitular', 'fatura'];
const CAMPOS_PARCELA = ['numero', 'total', 'dataCompra'];

/** Só os campos de `desejado` que diferem do gravado. */
const diferencas = (gravado, desejado) => Object.fromEntries(
    Object.entries(desejado).filter(([campo, valor]) => comparavel(gravado[campo]) !== comparavel(valor)),
);

/**
 * Operações para alinhar um lançamento gravado aos fatos do banco (RP-7).
 *
 * Cada campo editável vai em uma operação própria, com a marca de edição no FILTRO. Conferir a
 * marca só em memória deixaria uma janela: a edição feita durante a sincronização seria
 * sobrescrita. Sem diferença, não gera operação.
 *
 * @param {object} gravado
 * @param {object|null} recebido - null quando o lançamento só foi reclassificado
 * @param {{ tipo, direcao, categoria }} classe
 * @returns {Array<object>}
 */
const operacoesDeAtualizacao = (gravado, recebido, classe) => {
    const operacoes = [];
    const alterar = (mudancas, guarda = {}) => {
        if (Object.keys(mudancas).length) {
            operacoes.push({ updateOne: { filter: { _id: gravado._id, ...guarda }, update: { $set: mudancas } } });
        }
    };
    const editavel = (marca, desejado) => {
        if (!gravado[marca]) alterar(diferencas(gravado, desejado), { [marca]: { $ne: true } });
    };

    if (recebido) {
        const fatos = diferencas(gravado, {
            idExterno: recebido.idExterno,
            idProvedor: recebido.idProvedor,
            situacao: recebido.situacao,
            ausenteDesde: null,
        });
        if (!mesmosCampos(gravado.bruto, recebido.bruto, CAMPOS_BRUTO)) fatos.bruto = recebido.bruto;
        if (!mesmosCampos(gravado.parcela, recebido.parcela, CAMPOS_PARCELA)) fatos.parcela = recebido.parcela;
        alterar(fatos);

        const { dia, valor } = recebido.bruto;
        editavel('dataEditada', { data_hora: dataDoDia(dia), competencia: dia.slice(0, 7) });
        editavel('descricaoEditada', { descricao: recebido.descricao });
        editavel('valorEditado', { valor });
    }

    editavel('tipoEditado', { tipo: classe.tipo, direcao: classe.direcao });
    // Tipo escolhido pelo usuário já trouxe a categoria junto: a sugerida pertence a outro tipo.
    if (!gravado.tipoEditado && !gravado.categoriaEditada) {
        alterar(diferencas(gravado, { categoria: classe.categoria }), {
            categoriaEditada: { $ne: true }, tipoEditado: { $ne: true },
        });
    }
    return operacoes;
};

const operacaoDeInsercao = (usuario_id, recebido, classe) => ({
    updateOne: {
        filter: { usuario_id, idExterno: recebido.idExterno },
        // $setOnInsert: se outra execução chegou primeiro, nada é sobrescrito.
        update: {
            $setOnInsert: {
                contaId: recebido.contaId,
                origem: 'pluggy',
                idProvedor: recebido.idProvedor,
                data_hora: dataDoDia(recebido.bruto.dia),
                competencia: recebido.bruto.dia.slice(0, 7),
                valor: recebido.bruto.valor,
                descricao: recebido.descricao,
                parcela: recebido.parcela,
                situacao: recebido.situacao,
                bruto: recebido.bruto,
                ...classe,
            },
        },
        upsert: true,
    },
});

/**
 * Concilia os lançamentos lidos com o ledger e grava tudo em um lote.
 *
 * @param {string} usuario_id
 * @param {Array<object>} contas - todas as contas do usuário
 * @param {Array<{ contaId: *, tipo: string, transacoes: Array }>} leituras - só contas lidas até o fim
 * @param {{ completa: boolean, desde: string, agora: Date }} contexto
 * @returns {Promise<{ novos: number, atualizados: number, removidos: number }>}
 */
const gravarLancamentos = async (usuario_id, contas, leituras, { completa, desde, agora }) => {
    const gravados = await Lancamento.find({ usuario_id, origem: 'pluggy' }).lean();
    const gravadoPorId = new Map(gravados.map((l) => [l.idExterno, l]));

    const recebidos = new Map();
    for (const { contaId, tipo, transacoes } of leituras) {
        for (const transacao of transacoes) {
            const lancamento = mapearTransacao(transacao, tipo);
            if (lancamento) recebidos.set(lancamento.idExterno, { ...lancamento, contaId });
        }
    }

    // RP-17: por conta, casa os IDs novos com o que ficou sem par.
    const recasados = new Map();
    for (const { contaId } of leituras) {
        const daConta = (l) => String(l.contaId) === String(contaId);
        const semRegistro = [...recebidos.values()].filter((l) => daConta(l) && !gravadoPorId.has(l.idExterno));
        const orfaos = gravados.filter((l) => daConta(l) && !recebidos.has(l.idExterno));
        for (const [id, antigo] of recasarLancamentos(semRegistro, orfaos)) recasados.set(id, antigo);
    }

    // Par gravado ↔ recebido. Chave: _id do gravado.
    const recebidoDoGravado = new Map();
    const inseridos = [];
    for (const recebido of recebidos.values()) {
        const gravado = gravadoPorId.get(recebido.idExterno) || recasados.get(recebido.idExterno);
        if (gravado) recebidoDoGravado.set(String(gravado._id), recebido);
        else inseridos.push(recebido);
    }

    // RP-8: só leitura completa prova ausência. A margem de dois meses cobre a borda da janela,
    // já que a parcela é filtrada por `date` e situada por data da compra.
    const contasLidas = new Set(leituras.map((l) => String(l.contaId)));
    const limiteAusencia = somarMeses(desde, 2);
    const ausentes = completa ? gravados.filter((l) =>
        l.situacao === 'pendente' && !l.ausenteDesde && !l.deletadoEm
        && contasLidas.has(String(l.contaId))
        && !recebidoDoGravado.has(String(l._id))
        && l.bruto?.dia >= limiteAusencia) : [];
    const idsAusentes = new Set(ausentes.map((l) => String(l._id)));

    // Classifica o conjunto como ele ficará, incluindo as outras conexões.
    const vigentes = gravados.filter((l) => {
        const id = String(l._id);
        return l.bruto && (recebidoDoGravado.has(id) || (!l.ausenteDesde && !idsAusentes.has(id)));
    });
    const fatosDe = (l) => {
        const recebido = recebidoDoGravado.get(String(l._id));
        return { idExterno: String(l._id), contaId: l.contaId, bruto: (recebido || l).bruto };
    };
    const classes = classificar(
        [...vigentes.map(fatosDe), ...inseridos],
        new Map(contas.map((c) => [String(c._id), c])),
        new Set(vigentes.filter((l) => l.tipoEditado).map((l) => String(l._id))),
    );

    const operacoes = [];
    let atualizados = 0;
    for (const gravado of vigentes) {
        const id = String(gravado._id);
        const novas = operacoesDeAtualizacao(gravado, recebidoDoGravado.get(id) || null, classes.get(id));
        if (novas.length) atualizados += 1;
        operacoes.push(...novas);
    }
    for (const recebido of inseridos) {
        operacoes.push(operacaoDeInsercao(usuario_id, recebido, classes.get(recebido.idExterno)));
    }
    for (const ausente of ausentes) {
        operacoes.push({
            updateOne: { filter: { _id: ausente._id, situacao: 'pendente' }, update: { $set: { ausenteDesde: agora } } },
        });
    }

    await gravarEmLote(Lancamento, operacoes);
    return { novos: inseridos.length, atualizados, removidos: ausentes.length };
};

// ── Orquestração ──────────────────────────────────────────────────────────────

const AVISO_ITEM = {
    LOGIN_ERROR: 'O banco recusou o acesso. Refaça a conexão na Pluggy.',
    WAITING_USER_INPUT: 'O banco pede uma confirmação. Abra a conexão na Pluggy.',
    WAITING_USER_ACTION: 'O banco pede uma confirmação. Abra a conexão na Pluggy.',
    OUTDATED: 'A Pluggy não conseguiu atualizar este banco. Os dados podem estar antigos.',
};

/** Lê item, contas e lançamentos. Falha em uma conta não derruba as outras. */
const lerDaPluggy = async (itemId, desde) => {
    const item = await _deps.pluggy.obterItem(itemId);
    const contas = mapearContas(await _deps.pluggy.listarContas(itemId), { segredo: process.env.JWT_SECRET });

    const resultados = await Promise.allSettled(
        contas.map((conta) => _deps.pluggy.listarTransacoes(conta.idExterno, desde)),
    );
    const falhas = resultados.filter((r) => r.status === 'rejected');
    if (contas.length && falhas.length === contas.length) throw falhas[0].reason;

    return {
        item,
        contas,
        transacoesPorConta: new Map(contas.flatMap((conta, i) => (
            resultados[i].status === 'fulfilled' ? [[conta.idExterno, resultados[i].value]] : []))),
        houveFalha: falhas.length > 0,
    };
};

/** Tenta uma coleta nova. Recusa não impede a leitura do que a Pluggy já tem. */
const pedirColeta = async (itemId, forcar) => {
    if (!forcar) return 'nao_solicitada';
    try {
        await _deps.pluggy.solicitarColeta(itemId);
        return 'solicitada';
    } catch {
        return 'indisponivel';
    }
};

const executar = async (conexao, forcarColeta, agora) => {
    const desde = somarMeses(diaCivil(agora), -MESES_HISTORICO);
    const coleta = await pedirColeta(conexao.itemId, forcarColeta);
    const { item, contas, transacoesPorConta, houveFalha } = await lerDaPluggy(conexao.itemId, desde);

    // Enquanto a Pluggy coleta, o que ela devolve pode estar pela metade (RP-8).
    const completa = item?.status === 'UPDATED' && item?.executionStatus !== 'PARTIAL_SUCCESS' && coleta !== 'solicitada';
    const lidaEm = new Date(item?.lastUpdatedAt || agora);
    const atualizadaEm = Number.isNaN(lidaEm.getTime()) ? agora : lidaEm;

    const contasGravadas = await gravarContas(conexao, contas, { completa, atualizadaEm });
    const porIdExterno = new Map(contasGravadas.map((c) => [c.idExterno, c]));
    const leituras = contas.filter((c) => transacoesPorConta.has(c.idExterno)).map((c) => ({
        contaId: porIdExterno.get(c.idExterno)._id,
        tipo: c.tipo,
        transacoes: transacoesPorConta.get(c.idExterno),
    }));
    const totais = await gravarLancamentos(conexao.usuario_id, contasGravadas, leituras, { completa, desde, agora });

    const aviso = houveFalha
        ? 'Uma das contas não pôde ser lida. Sincronize de novo em instantes.'
        : AVISO_ITEM[item?.status] || (!contas.length ? 'A Pluggy ainda não tem contas desta conexão.' : null);

    return {
        resposta: { ...totais, coleta },
        resultado: {
            nome: contas.length ? nomeDaConexao(contas) : conexao.nome,
            status: aviso ? 'atencao' : 'ok',
            ultimoErro: aviso,
            coletaPendente: coleta === 'solicitada' || item?.status === 'UPDATING',
            // Leitura com falha não conta como feita: a próxima abertura do app tenta de novo.
            ...(houveFalha ? {} : { ultimaSincronizacao: agora }),
        },
    };
};

/**
 * Sincroniza uma conexão do usuário.
 * @param {{ usuario_id: string, conexaoId: string, forcarColeta?: boolean }} pedido
 * @returns {Promise<{ novos, atualizados, removidos, coleta, conexao }>}
 * @throws erro com `.status` 404, 409 ou 502
 */
const sincronizar = async ({ usuario_id, conexaoId, forcarColeta = false }) => {
    const conexoes = await obterConexoes(usuario_id);
    if (!conexoes.some((c) => String(c._id) === String(conexaoId))) {
        throw erroHttp(404, 'Conexão não encontrada.');
    }
    await garantirIndices();

    const agora = _deps.agora();
    const conexao = await adquirirTrava(usuario_id, conexaoId, agora);
    if (!conexao) throw erroHttp(409, 'Esta conexão já está sendo sincronizada.');

    // Vale se algo falhar fora do previsto.
    let resultado = { status: 'erro', ultimoErro: 'Não foi possível gravar os dados do banco. Tente de novo.' };
    try {
        const execucao = await executar(conexao, forcarColeta, agora);
        resultado = execucao.resultado;
        return {
            ...execucao.resposta,
            conexao: serializarConexao({ ...conexao, ...resultado, sincronizandoDesde: null }),
        };
    } catch (erro) {
        if (erro instanceof _deps.pluggy.ErroPluggy) resultado = { status: 'erro', ultimoErro: erro.message };
        // Só nome e códigos: a mensagem do driver pode citar valores do documento.
        _deps.logger.error(`[pluggy] sincronizacao falhou: ${erro?.name} (${erro?.statusOrigem ?? erro?.code ?? 'sem codigo'})`);
        throw erro;
    } finally {
        // Se nem isto funcionar, a trava expira sozinha em 5 min.
        await liberarTrava(conexao, resultado).catch(() => {});
    }
};

module.exports = {
    _deps,
    sincronizar,
    obterStatus,
    serializarConexao,
    estaDesatualizada,
};
