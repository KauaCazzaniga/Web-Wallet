// Controller: investmentController
// Responsabilidade: CRUD de investimentos da carteira do usuário.
//   Cada item representa um ativo (CDB, LCI, Ações etc.) com valor aportado e rendimento.
// Depende de: Investment e Lancamento models, services/ledgerService, config/investimentos,
//   validators, connectDB

'use strict';

const Investment = require('../models/Investment');
const User       = require('../models/User');
const connectDB  = require('../config/database');
const {
    tipoInvestimentoEhValido,
    competenciaEhValida,
    valorNaoNegativo,
    valorPositivo,
    stringObrigatoria,
    sanitizarValor,
    percentualSugestaoValido,
    sugestaoMensal,
} = require('../utils/validators');

// O ativo não muta `valor` diretamente: cada aporte vira um lançamento vinculado e o valor é
// derivado (RI-1/RI-2). Congelado até a etapa 2 (RP-12).
const Lancamento = require('../models/Lancamento');
const configInvestimentos = require('../config/investimentos');
const { montarLancamento, recalcularSaldoDestino, coletarParcelasPorDestino } = require('../services/ledgerService');
const { competenciaDe } = require('../utils/lancamentos');
const { filtroDono, donosDaLeitura } = require('../utils/escopo');

// Motor de rendimento (RR-1..RR-8): a segunda fonte derivada da Abordagem A. A transação
// continua sendo o ledger único; o rendimento é curva, não fluxo de caixa, e por isso
// nunca vira transação.
const { interpretarTaxa } = require('../utils/taxaParser');
const { parcelasDoAtivo, calcularRendimento } = require('../utils/rendimento');
const bcbService = require('../services/bcbService');

/** Defaults de configInvestimento (espelha o schema do User). */
const CONFIG_PADRAO = { rendaMensal: 0, percentualSugestao: 0.10 };

// ─────────────────────────────────────────────────────────────
// HELPERS PRIVADOS
// ─────────────────────────────────────────────────────────────

/**
 * Garante que o investimento existe, está ativo e pertence ao usuário autenticado.
 * Lança um objeto { status, erro } se a verificação falhar.
 *
 * @param {string} id          - _id do documento
 * @param {string} usuario_id  - ID do usuário autenticado
 * @returns {Promise<import('../models/Investment')>}
 */
const obterInvestimentoDoUsuario = async (id, usuario_id) => {
    const inv = await Investment.findOne({ _id: id, usuario_id, ativo: true });
    if (!inv) throw { status: 404, erro: 'Investimento não encontrado.' };
    return inv;
};

/**
 * Serializa um documento Investment para a resposta da API.
 *
 * `indexador` e `rendimentoCalculado` **não são persistidos**: saem de `interpretarTaxa`
 * na hora de serializar. Persistir os dois criaria um terceiro lugar onde a mesma verdade
 * mora, livre para divergir da `taxa` depois de uma edição.
 *
 * @param {object} doc - documento Mongoose
 * @returns {object}
 */
const serializar = (doc) => {
    const obj = doc.toObject();
    const taxa = interpretarTaxa(obj.taxa, obj.tipo);

    return {
        id:         obj._id,
        usuario_id: obj.usuario_id ? String(obj.usuario_id) : null,
        tipo:       obj.tipo,
        nome:       obj.nome,
        taxa:       obj.taxa,
        valor:      obj.valor,
        rendimento: obj.rendimento,
        rendimentoLiquido: sanitizarValor(obj.rendimentoLiquido || 0),
        rendimentoCalculado: taxa.calculavel,
        indexador:  taxa.calculavel ? taxa.indexador : null,
        rendimentoAtualizadoEm: obj.rendimentoAtualizadoEm || null,
        mesInicio:  obj.mesInicio,
        criadoEm:   obj.createdAt,
        atualizadoEm: obj.updatedAt,
    };
};

/**
 * Materializa o rendimento derivado dos ativos com taxa interpretável (RR-1).
 *
 * **Por que na leitura, e não em mutação.** O contrato de performance do projeto manda
 * sincronizar em mutação e nunca em leitura — mas ele foi escrito para *saldo*, que só
 * muda quando alguém mexe. Rendimento muda sozinho com o tempo: ninguém precisa mutar
 * nada para o CDI de ontem entrar na conta. Daí a guarda de frescor (RR-7): só recalcula
 * quem está atrás do último ponto publicado, o que na prática é 1× por dia por ativo.
 *
 * O custo é pago na ordem certa: as séries primeiro (um `findOne` quando o cache está
 * fresco), e a varredura de carteiras **só se algum ativo estiver desatualizado** — e uma
 * vez para todos os destinos, não uma por ativo.
 *
 * RR-8: qualquer falha aqui é engolida. A listagem responde 200 com os valores
 * persistidos, mesmo velhos. Zerar seria pior que estar velho.
 *
 * @param {string|string[]} donos - de quem são os ativos
 * @param {Array} investimentos - documentos Mongoose (mutados e salvos in-place)
 * @returns {Promise<void>}
 */
const recalcularRendimentos = async (donos, investimentos) => {
    try {
        const calculaveis = investimentos
            .map((inv) => ({ inv, taxa: interpretarTaxa(inv.taxa, inv.tipo) }))
            .filter(({ taxa }) => taxa.calculavel);

        if (calculaveis.length === 0) return;

        const series = await bcbService.obterSeriesParaCalculo(calculaveis.map(({ taxa }) => taxa.indexador));

        // RR-7: quem já está em dia com o último ponto da série não recalcula nem grava.
        const desatualizados = calculaveis.filter(({ inv, taxa }) => {
            const ultimoPonto = bcbService.ultimoPontoRelevante(series, taxa.indexador);
            if (!ultimoPonto) return false;
            if (!inv.rendimentoAtualizadoEm) return true;
            return new Date(inv.rendimentoAtualizadoEm).getTime() < ultimoPonto.getTime();
        });

        if (desatualizados.length === 0) return;

        const parcelasPorDestino = await coletarParcelasPorDestino(donos);
        const agora = new Date();

        for (const { inv, taxa } of desatualizados) {
            const parcelas = parcelasDoAtivo(inv, parcelasPorDestino.get(String(inv._id)) || []);
            const { bruto, liquido } = calcularRendimento({
                parcelas,
                interpretacao: taxa,
                tipo: inv.tipo,
                series,
                hoje: agora,
            });

            inv.rendimento = bruto;
            inv.rendimentoLiquido = liquido;
            // O carimbo precisa ser gravado mesmo quando o número não mudou — é ele que
            // impede a próxima leitura de refazer a conta (RR-7). Quem já estava em dia
            // nem chegou até aqui: foi filtrado pela guarda de frescor.
            inv.rendimentoAtualizadoEm = agora;
            await inv.save();
        }
    } catch {
        // RR-8: BCB fora do ar, cache vazio, erro de escrita — a carteira continua de pé
        // com o último rendimento persistido.
    }
};

// ─────────────────────────────────────────────────────────────
// CONTROLLERS EXPORTADOS
// ─────────────────────────────────────────────────────────────

module.exports = {

    // Exposto para teste de domínio: é o orquestrador do motor de rendimento (RR-1/RR-7/RR-8).
    recalcularRendimentos,

    /**
     * GET /api/investments
     * Lista todos os investimentos ativos do usuário autenticado.
     * Retorna também um resumo (total aportado, rendimento total).
     */
    async listar(req, res) {
        try {
            await connectDB();
            const donos = donosDaLeitura(req);

            const investimentos = await Investment.find({ ...filtroDono(donos), ativo: true }).sort({ createdAt: -1 });

            // RP-12: congelado, a leitura devolve valor e rendimento como estão gravados.
            // RR-7: descongelado, materializa o rendimento de quem está atrás da curva, porque
            // ele muda com o tempo, não com a mutação.
            if (!configInvestimentos.INVESTIMENTOS_CONGELADOS) {
                await recalcularRendimentos(donos, investimentos);
            }

            const totalAportado   = investimentos.reduce((s, i) => s + i.valor, 0);
            const totalRendimento = investimentos.reduce((s, i) => s + i.rendimento, 0);
            const totalLiquido    = investimentos.reduce((s, i) => s + (i.rendimentoLiquido || 0), 0);

            return res.status(200).json({
                investimentos: investimentos.map(serializar),
                resumo: {
                    totalAportado:   sanitizarValor(totalAportado),
                    totalRendimento: sanitizarValor(totalRendimento),
                    totalRendimentoLiquido: sanitizarValor(totalLiquido),
                    // Patrimônio segue no bruto: é o número que o extrato do banco mostra
                    // e o que mantém isento e tributado comparáveis.
                    patrimonio:      sanitizarValor(totalAportado + totalRendimento),
                    quantidade:      investimentos.length,
                },
            });
        } catch (err) {
            if (err.status) return res.status(err.status).json({ erro: err.erro });
            return res.status(500).json({ erro: 'Erro ao listar investimentos.' });
        }
    },

    /**
     * GET /api/investments/indicadores
     * Indicadores do dia (CDI a.a., meta Selic, IPCA do mês, poupança do mês), para a UI
     * mostrar de onde vem o número do rendimento.
     *
     * Rota **estática, declarada antes de `/:id`** — mesma armadilha já documentada para
     * `/config` e `/goals`.
     *
     * RR-8: indicador indisponível vira `null`; a rota nunca falha por causa do BCB.
     */
    async obterIndicadores(req, res) {
        try {
            await connectDB();
            return res.status(200).json(await bcbService.obterIndicadores());
        } catch {
            return res.status(200).json({
                cdiAnual: null, selicMeta: null, ipcaMensal: null,
                poupancaMensal: null, atualizadoEm: null,
            });
        }
    },

    /**
     * POST /api/investments
     * Cria um novo investimento para o usuário autenticado.
     *
     * Body: { tipo, nome, taxa?, valor, rendimento?, mesInicio }
     */
    async criar(req, res) {
        try {
            await connectDB();
            const usuario_id = req.usuarioId;
            const { tipo, nome, taxa = '', valor, rendimento = 0, mesInicio } = req.body;

            // ── Validações de negócio ─────────────────────────────
            if (!tipoInvestimentoEhValido(tipo))
                return res.status(400).json({ erro: 'Tipo de ativo inválido.' });

            if (!stringObrigatoria(nome, 120))
                return res.status(400).json({ erro: 'Nome é obrigatório (máx. 120 caracteres).' });

            if (!valorNaoNegativo(valor))
                return res.status(400).json({ erro: 'Valor deve ser um número maior ou igual a zero.' });

            // RR-1: com taxa interpretável o rendimento é projeção derivada da curva e
            // não se informa à mão, espelhando o RI-3 do `valor`. Taxa não interpretável
            // (vazia, "Variável", Ações/FII/Cripto) continua aceitando o campo.
            if (req.body.rendimento !== undefined && interpretarTaxa(taxa, tipo).calculavel)
                return res.status(400).json({
                    erro: 'O rendimento deste ativo é derivado da taxa contratada e não pode ser informado.',
                });

            if (!valorNaoNegativo(rendimento))
                return res.status(400).json({ erro: 'Rendimento não pode ser negativo.' });

            if (!competenciaEhValida(mesInicio))
                return res.status(400).json({ erro: 'Mês de início inválido. Use o formato YYYY-MM.' });
            // ─────────────────────────────────────────────────────

            // RI-6: `valor` é projeção derivada (`saldoBase + Σ aportes vinculados`). O valor
            // informado na criação é saldo pré-existente — ainda não há transação vinculada —
            // então precisa entrar como `saldoBase`. Sem isso o primeiro
            // `recalcularSaldoDestino` (disparado pelo primeiro aporte) reprojetaria
            // `valor = 0 + Σ` e apagaria silenciosamente o valor inicial.
            const valorInicial = sanitizarValor(valor);

            const novo = await Investment.create({
                usuario_id,
                tipo,
                nome:       String(nome).trim(),
                taxa:       String(taxa).trim().slice(0, 60),
                valor:      valorInicial,
                saldoBase:  valorInicial,
                rendimento: sanitizarValor(rendimento),
                mesInicio,
            });

            return res.status(201).json({
                mensagem: 'Investimento registrado com sucesso.',
                investimento: serializar(novo),
            });
        } catch (err) {
            if (err.name === 'ValidationError') {
                const msgs = Object.values(err.errors).map((e) => e.message).join(' ');
                return res.status(400).json({ erro: msgs });
            }
            return res.status(500).json({ erro: 'Erro ao criar investimento.' });
        }
    },

    /**
     * PATCH /api/investments/:id/aportar  (RI-1)
     * Registra um aporte no ativo. Enquanto `INVESTIMENTOS_CONGELADOS`, responde 409 (RP-12).
     * Descongelado, cria um lançamento vinculado e deriva o novo `valor` (RI-2).
     *
     * Body: { valor: number > 0, competencia?: "YYYY-MM" }
     */
    async aportar(req, res) {
        try {
            if (configInvestimentos.INVESTIMENTOS_CONGELADOS)
                return res.status(409).json({ erro: configInvestimentos.MENSAGEM_CONGELADOS });

            await connectDB();
            const usuario_id = req.usuarioId;
            const { id } = req.params;
            const { valor, competencia } = req.body;

            // Aporte é sempre uma entrada positiva (resgate de ativo está fora de escopo).
            if (!valorPositivo(valor))
                return res.status(400).json({ erro: 'Informe um valor de aporte maior que zero.' });

            const comp = competencia !== undefined ? competencia : competenciaDe(new Date());
            if (!competenciaEhValida(comp))
                return res.status(400).json({ erro: 'Competência inválida. Use o formato YYYY-MM.' });

            // Garante existência + ownership do ativo (ativo = true).
            const inv = await obterInvestimentoDoUsuario(id, usuario_id);

            await Lancamento.create(montarLancamento(usuario_id, {
                competencia: comp,
                tipo:      'despesa', // vira transferência de saída (RP-10)
                categoria: 'Investimentos',
                valor:     sanitizarValor(valor),
                descricao: `Aporte em ${inv.nome}`,
                investimentoRef: { destinoTipo: 'ativo', destinoId: String(inv._id) },
            }));

            // RI-2: reprojetar o `valor` do ativo a partir do ledger.
            await recalcularSaldoDestino(usuario_id, 'ativo', String(inv._id));

            // Recarrega o documento com o valor materializado.
            const atualizado = await obterInvestimentoDoUsuario(id, usuario_id);

            return res.status(200).json({
                mensagem: 'Aporte registrado com sucesso.',
                investimento: serializar(atualizado),
            });
        } catch (err) {
            if (err.status) return res.status(err.status).json({ erro: err.erro });
            return res.status(500).json({ erro: 'Erro ao registrar aporte.' });
        }
    },

    /**
     * GET /api/investments/config  (RM-1)
     * Retorna a config de investimento do PRÓPRIO usuário (isolada por usuario_id):
     * { rendaMensal, percentualSugestao, sugestaoMensal }. sugestaoMensal é DERIVADO.
     * Sem config → defaults (rendaMensal 0, percentualSugestao 0.10, sugestaoMensal 0).
     */
    async obterConfig(req, res) {
        try {
            await connectDB();
            const usuario_id = req.usuarioId;

            const user = await User.findById(usuario_id).select('configInvestimento').lean();
            const cfg = (user && user.configInvestimento) || {};

            const rendaMensal = valorNaoNegativo(cfg.rendaMensal) ? Number(cfg.rendaMensal) : CONFIG_PADRAO.rendaMensal;
            const percentualSugestao = percentualSugestaoValido(cfg.percentualSugestao)
                ? Number(cfg.percentualSugestao)
                : CONFIG_PADRAO.percentualSugestao;

            return res.status(200).json({
                rendaMensal,
                percentualSugestao,
                sugestaoMensal: sugestaoMensal(rendaMensal, percentualSugestao),
            });
        } catch (err) {
            return res.status(500).json({ erro: 'Erro ao obter configuração de investimento.' });
        }
    },

    /**
     * PUT /api/investments/config  (RM-2)
     * Salva rendaMensal/percentualSugestao em User.configInvestimento.
     * Invariantes reforçados no controller (testes chamam direto, sem middleware):
     *   rendaMensal ≥ 0 e percentualSugestao em (0, 1] → senão 400.
     * PATCH parcial: campos ausentes preservam o valor atual (ou default).
     *
     * Body: { rendaMensal?, percentualSugestao? }
     */
    async atualizarConfig(req, res) {
        try {
            await connectDB();
            const usuario_id = req.usuarioId;
            const { rendaMensal, percentualSugestao } = req.body;

            if (rendaMensal !== undefined && !valorNaoNegativo(rendaMensal))
                return res.status(400).json({ erro: 'rendaMensal não pode ser negativa.' });

            if (percentualSugestao !== undefined && !percentualSugestaoValido(percentualSugestao))
                return res.status(400).json({ erro: 'percentualSugestao deve estar em (0, 1].' });

            const user = await User.findById(usuario_id).select('configInvestimento');
            if (!user) return res.status(404).json({ erro: 'Usuário não encontrado.' });

            const atual = user.configInvestimento || {};
            const novaRenda = rendaMensal !== undefined
                ? sanitizarValor(rendaMensal)
                : (valorNaoNegativo(atual.rendaMensal) ? Number(atual.rendaMensal) : CONFIG_PADRAO.rendaMensal);
            const novoPct = percentualSugestao !== undefined
                ? Number(percentualSugestao)
                : (percentualSugestaoValido(atual.percentualSugestao) ? Number(atual.percentualSugestao) : CONFIG_PADRAO.percentualSugestao);

            user.configInvestimento = { rendaMensal: novaRenda, percentualSugestao: novoPct };
            // `configInvestimento` é um nested path tipado; atribuir o objeto inteiro nem sempre
            // é detectado pelo Mongoose no save() — sem markModified a escrita pode virar no-op
            // (a resposta do PUT mostra o valor calculado em memória, mas um GET seguinte lê o
            // default e a meta aparece como R$ 0 no Dashboard). markModified garante a persistência.
            user.markModified('configInvestimento');
            await user.save();

            return res.status(200).json({
                mensagem: 'Configuração de investimento atualizada com sucesso.',
                rendaMensal: novaRenda,
                percentualSugestao: novoPct,
                sugestaoMensal: sugestaoMensal(novaRenda, novoPct),
            });
        } catch (err) {
            if (err.name === 'ValidationError') {
                const msgs = Object.values(err.errors).map((e) => e.message).join(' ');
                return res.status(400).json({ erro: msgs });
            }
            return res.status(500).json({ erro: 'Erro ao salvar configuração de investimento.' });
        }
    },

    /**
     * PUT /api/investments/:id
     * Atualiza os campos editáveis de um investimento existente do usuário.
     *
     * Body: { tipo?, nome?, taxa?, valor?, rendimento?, mesInicio? }
     */
    async atualizar(req, res) {
        try {
            await connectDB();
            const usuario_id = req.usuarioId;
            const { id } = req.params;

            const { tipo, nome, taxa, valor, rendimento, mesInicio } = req.body;

            // RI-3: `valor` é campo derivado (saldoBase + Σ aportes vinculados).
            // Não pode ser alterado diretamente — use PATCH /:id/aportar.
            if (valor !== undefined)
                return res.status(400).json({
                    erro: 'O valor do ativo é derivado dos aportes e não pode ser alterado diretamente. Use um aporte.',
                });

            const inv = await obterInvestimentoDoUsuario(id, usuario_id);

            // Aplica somente os campos enviados — partial update
            if (tipo !== undefined) {
                if (!tipoInvestimentoEhValido(tipo))
                    return res.status(400).json({ erro: 'Tipo de ativo inválido.' });
                inv.tipo = tipo;
            }

            if (nome !== undefined) {
                if (!stringObrigatoria(nome, 120))
                    return res.status(400).json({ erro: 'Nome inválido.' });
                inv.nome = String(nome).trim();
            }

            if (taxa !== undefined) {
                inv.taxa = String(taxa).trim().slice(0, 60);
            }

            // Trocar taxa, tipo ou mês de início muda a própria curva: invalida a guarda
            // de frescor para a próxima leitura recalcular (RR-7). Sem isso, corrigir
            // "110% CDI" para "130% CDI" só teria efeito no próximo dia útil.
            if (taxa !== undefined || tipo !== undefined || mesInicio !== undefined) {
                inv.rendimentoAtualizadoEm = null;
            }

            if (rendimento !== undefined) {
                // RR-1: a taxa avaliada é a **resultante** — se o PUT também troca a taxa,
                // quem decide é a taxa nova, não a que estava gravada.
                const taxaFinal = taxa !== undefined ? taxa : inv.taxa;
                const tipoFinal = tipo !== undefined ? tipo : inv.tipo;
                if (interpretarTaxa(taxaFinal, tipoFinal).calculavel)
                    return res.status(400).json({
                        erro: 'O rendimento deste ativo é derivado da taxa contratada e não pode ser alterado diretamente.',
                    });

                if (!valorNaoNegativo(rendimento))
                    return res.status(400).json({ erro: 'Rendimento deve ser ≥ 0.' });
                inv.rendimento = sanitizarValor(rendimento);
                // Rendimento manual não tem líquido derivado nem carimbo de frescor.
                inv.rendimentoLiquido = 0;
                inv.rendimentoAtualizadoEm = null;
            }

            if (mesInicio !== undefined) {
                if (!competenciaEhValida(mesInicio))
                    return res.status(400).json({ erro: 'Mês de início inválido. Use YYYY-MM.' });
                inv.mesInicio = mesInicio;
            }

            await inv.save();

            return res.status(200).json({
                mensagem: 'Investimento atualizado com sucesso.',
                investimento: serializar(inv),
            });
        } catch (err) {
            if (err.status) return res.status(err.status).json({ erro: err.erro });
            if (err.name === 'ValidationError') {
                const msgs = Object.values(err.errors).map((e) => e.message).join(' ');
                return res.status(400).json({ erro: msgs });
            }
            return res.status(500).json({ erro: 'Erro ao atualizar investimento.' });
        }
    },

    /**
     * DELETE /api/investments/:id
     * Soft-delete: marca o investimento como inativo em vez de apagar do banco,
     * preservando o histórico para fins de auditoria e relatórios futuros.
     */
    async remover(req, res) {
        try {
            await connectDB();
            const usuario_id = req.usuarioId;
            const { id } = req.params;

            const inv = await obterInvestimentoDoUsuario(id, usuario_id);

            inv.ativo = false;
            await inv.save();

            return res.status(200).json({ mensagem: 'Investimento removido com sucesso.' });
        } catch (err) {
            if (err.status) return res.status(err.status).json({ erro: err.erro });
            return res.status(500).json({ erro: 'Erro ao remover investimento.' });
        }
    },
};
