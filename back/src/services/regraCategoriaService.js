// Serviço: regraCategoriaService
// Responsabilidade: categorias aprendidas por destinatário (EC-10): ensinar, listar, desfazer e
//   aplicar, no que já existe e em cada sincronização.
// Depende de: models RegraCategoria/Lancamento, utils/destinatario, utils/categoriasPluggy, utils/escopo
//
// Só alcança lançamento do banco que ninguém classificou à mão (RP-7). O que foi digitado ou veio
// de PDF teve a categoria escolhida por alguém: no PDF a regra entra antes, como sugestão (`sugerir`).

'use strict';

const RegraCategoria = require('../models/RegraCategoria');
const Lancamento = require('../models/Lancamento');
const { destinatarioDe } = require('../utils/destinatario');
const { categoriaDoApp } = require('../utils/categoriasPluggy');
const { normalizarDescricao } = require('../utils/categorizador');
const { ehCategoriaDeTransferencia } = require('../utils/lancamentos');
const { ehId, filtroDono } = require('../utils/escopo');

const erroHttp = (status, mensagem) => Object.assign(new Error(mensagem), { status, publico: true });

const TIPOS = ['receita', 'despesa'];
const serializar = (r) => ({ id: String(r._id), destinatario: r.nome, tipo: r.tipo, categoria: r.categoria });

/** Destinatário de um lançamento que aceita regra: do banco, receita ou despesa. */
const destinatarioDoLancamento = (l) => (l.origem === 'pluggy' && TIPOS.includes(l.tipo)
    ? destinatarioDe(l.bruto?.descricao || l.descricao)
    : null);

/** As regras da casa. Se as duas pessoas ensinaram o mesmo antes de se juntarem, vale a mais recente. */
const regrasDaCasa = (donos) => RegraCategoria.find(filtroDono(donos)).sort({ updatedAt: 1 }).lean();

const indexar = (regras) => new Map(regras.map((r) => [`${r.tipo}|${r.chave}`, r.categoria]));

/**
 * Troca a categoria sugerida pela aprendida. Muda `classes` no lugar.
 * @param {Map<string, { tipo: string, categoria: string }>} classes - por idExterno
 * @param {Array<{ idExterno: string, bruto: { descricao: string } }>} lancamentos
 * @param {Array<object>} regras
 */
const aplicarRegras = (classes, lancamentos, regras) => {
    if (!regras.length) return;
    const porChave = indexar(regras);
    for (const { idExterno, bruto } of lancamentos) {
        const classe = classes.get(idExterno);
        const categoria = porChave.get(`${classe?.tipo}|${destinatarioDe(bruto.descricao)?.chave}`);
        if (categoria) classes.set(idExterno, { ...classe, categoria });
    }
};

/** Leva os lançamentos do destinatário que ninguém editou para a categoria de `categoriaDe`. */
const reclassificar = async (donos, { tipo, chave }, categoriaDe) => {
    const candidatos = await Lancamento.find({
        ...filtroDono(donos), origem: 'pluggy', tipo, categoriaEditada: { $ne: true }, tipoEditado: { $ne: true },
    }).select('bruto descricao categoria origem tipo').lean();

    const porCategoria = new Map();
    for (const l of candidatos) {
        if (destinatarioDoLancamento(l)?.chave !== chave) continue;
        const nova = categoriaDe(l);
        if (nova === l.categoria) continue;
        porCategoria.set(nova, [...(porCategoria.get(nova) || []), l._id]);
    }
    for (const [categoria, ids] of porCategoria) {
        // As marcas vão no filtro: uma edição feita neste instante continua valendo.
        await Lancamento.updateMany(
            { _id: { $in: ids }, ...filtroDono(donos), categoriaEditada: { $ne: true }, tipoEditado: { $ne: true } },
            { $set: { categoria } },
        );
    }
    return [...porCategoria.values()].flat().length;
};

/**
 * Ensina a categoria a partir de um lançamento da casa.
 * @param {string} usuario_id - quem ensina
 * @param {string[]} donos - membros do espaço
 * @param {{ transacaoId: string, categoria: string }} dados
 * @returns {Promise<{ regra: object, atualizados: number }>}
 */
const ensinar = async (usuario_id, donos, { transacaoId, categoria }) => {
    if (ehCategoriaDeTransferencia(categoria)) throw erroHttp(400, 'Esta categoria não pode ser repetida sozinha.');
    const lancamento = ehId(transacaoId)
        && await Lancamento.findOne({ _id: transacaoId, ...filtroDono(donos), deletadoEm: null }).lean();
    if (!lancamento) throw erroHttp(404, 'Lançamento não encontrado.');
    const destinatario = destinatarioDoLancamento(lancamento);
    if (!destinatario) throw erroHttp(422, 'Não deu para reconhecer o destinatário deste lançamento.');

    const { chave, nome } = destinatario;
    const { tipo } = lancamento;
    await RegraCategoria.updateOne({ usuario_id, chave, tipo }, { $set: { nome, categoria } }, { upsert: true });
    // Uma regra por destinatário na casa: a que a outra pessoa tinha deixa de valer.
    if (donos.length > 1) {
        await RegraCategoria.deleteMany({ ...filtroDono(donos.filter((d) => d !== String(usuario_id))), chave, tipo });
    }
    const regra = await RegraCategoria.findOne({ usuario_id, chave, tipo }).lean();
    return { regra: serializar(regra), atualizados: await reclassificar(donos, regra, () => categoria) };
};

/**
 * Categoria aprendida para lançamentos que ainda não existem, lidos de um PDF. É só sugestão: quem importa
 * confere antes de gravar, e o que foi gravado de PDF nunca é reclassificado sozinho.
 * @param {string[]} donos
 * @param {Array<{ descricao: string, tipo: string }>} lancamentos
 * @returns {Promise<{ sugestoes: Array<string|null> }>} na mesma ordem
 */
const sugerir = async (donos, lancamentos) => {
    const porChave = indexar(await regrasDaCasa(donos));
    return {
        sugestoes: lancamentos.map(({ descricao, tipo }) =>
            porChave.get(`${tipo}|${destinatarioDe(descricao)?.chave}`) ?? null),
    };
};

const listar = async (donos) => ({ regras: (await regrasDaCasa(donos)).map(serializar).reverse() });

/** Desfaz: os lançamentos que a regra alcançou voltam para a categoria que o app sugeriria. */
const esquecer = async (donos, id) => {
    const regra = ehId(id) && await RegraCategoria.findOne({ _id: id, ...filtroDono(donos) }).lean();
    if (!regra) throw erroHttp(404, 'Regra não encontrada.');
    await RegraCategoria.deleteMany({ ...filtroDono(donos), chave: regra.chave, tipo: regra.tipo });
    const atualizados = await reclassificar(donos, regra, (l) =>
        categoriaDoApp(l.bruto?.categoriaId, normalizarDescricao(l.bruto?.descricao || l.descricao)));
    return { mensagem: 'Regra desfeita.', atualizados };
};

/** Categoria renomeada leva as regras junto; removida, leva-as embora. */
const trocarCategoriaDasRegras = (donos, de, para) => (para
    ? RegraCategoria.updateMany({ ...filtroDono(donos), categoria: de }, { $set: { categoria: para } })
    : RegraCategoria.deleteMany({ ...filtroDono(donos), categoria: de }));

module.exports = {
    destinatarioDoLancamento, regrasDaCasa, aplicarRegras, ensinar, sugerir, listar, esquecer, trocarCategoriaDasRegras,
};
