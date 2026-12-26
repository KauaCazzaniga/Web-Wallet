// Serviço: categoriaService
// Responsabilidade: trocar o nome de uma categoria em tudo que o guarda (lançamentos e orçamentos).
// Depende de: models Lancamento/Orcamento, services/ledgerService, utils/lancamentos

'use strict';

const Lancamento = require('../models/Lancamento');
const Orcamento = require('../models/Orcamento');
const ledger = require('./ledgerService');
const { competenciaDe } = require('../utils/lancamentos');

const CATEGORIA_PADRAO = 'Outros';

/** Limites com `de` renomeado para `para`, ou sem ele quando `para` é null. */
const trocarNosLimites = (limites, de, para) => limites
    .filter((l) => l.categoria !== para && (para || l.categoria !== de))
    .map((l) => ({ categoria: l.categoria === de ? para : l.categoria, valor: l.valor }));

/**
 * Metas ainda herdadas do arquivo antigo (RP-13) não podem ser alteradas lá (RP-0): são copiadas,
 * já com a troca, para um orçamento no primeiro mês com movimento.
 */
const materializarLimitesArquivados = async (usuario_id, de, para) => {
    const competencias = await Lancamento.distinct('competencia', { usuario_id });
    const primeira = [...competencias, competenciaDe(new Date())].sort()[0];
    // Havendo orçamento até ali, obterLimites não lê o arquivo e a troca já foi feita nele.
    if (await Orcamento.findOne({ usuario_id, competencia: { $lte: primeira } }).lean()) return;
    const limites = await ledger.obterLimites(usuario_id, primeira);
    if (!(de in limites)) return;
    const lista = Object.entries(limites).map(([categoria, valor]) => ({ categoria, valor: Number(valor) }));
    await Orcamento.updateOne(
        { usuario_id, competencia: primeira },
        { $set: { limites: trocarNosLimites(lista, de, para) } },
        { upsert: true },
    );
};

/**
 * Leva lançamentos (inclusive excluídos) e metas de uma categoria para outro nome. Repetível: se
 * falhar no meio, rodar de novo termina o serviço.
 * @param {string} usuario_id
 * @param {string} de
 * @param {string|null} para - null remove: os lançamentos vão para "Outros" e a meta some
 */
const trocarCategoria = async (usuario_id, de, para) => {
    if (de === para) return;
    await Lancamento.updateMany({ usuario_id, categoria: de }, { $set: { categoria: para || CATEGORIA_PADRAO } });

    for (const { _id, limites } of await Orcamento.find({ usuario_id }).lean()) {
        if (!limites.some((l) => l.categoria === de)) continue;
        await Orcamento.updateOne({ _id }, { $set: { limites: trocarNosLimites(limites, de, para) } });
    }
    await materializarLimitesArquivados(usuario_id, de, para);
};

module.exports = { trocarCategoria };
