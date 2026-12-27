// Controller: contaController
// Responsabilidade: contas bancárias, fatura atual dos cartões (RP-18) e totais. Disponível e cartão
//   ficam separados: somá-los daria um número que não existe em lugar nenhum.
// Depende de: models ContaBancaria/ConexaoBancaria/Lancamento, services/credenciaisPluggyService,
//   utils/faturas, utils/escopo

'use strict';

const ContaBancaria = require('../models/ContaBancaria');
const ConexaoBancaria = require('../models/ConexaoBancaria');
const Lancamento = require('../models/Lancamento');
const connectDB = require('../config/database');
const { acessoDe } = require('../services/credenciaisPluggyService');
const { ehId, filtroDono, membrosDe } = require('../utils/escopo');
const { sanitizarValor } = require('../utils/validators');
const { calcularFatura } = require('../utils/faturas');
const { diaCivil } = require('../utils/lancamentos');

/** Lista branca: `idExterno`, `chaveNumero` e `conexaoId` não saem. */
/** `noEspaco`: sem a outra pessoa não há conta conjunta, mesmo que a marca tenha ficado (EC-13). */
const serializar = (conta, fatura, { repetida, noEspaco }) => ({
    _id: String(conta._id),
    usuario_id: String(conta.usuario_id),
    conjunta: Boolean(conta.conjunta && noEspaco),
    repetida,
    banco: conta.banco,
    nome: conta.nome,
    numeroFinal: conta.numeroFinal ?? null,
    tipo: conta.tipo,
    saldo: conta.saldo,
    limite: conta.limite ?? null,
    fatura,
    atualizadaEm: conta.atualizadaEm ?? null,
});

const somar = (contas) => sanitizarValor(contas.reduce((soma, c) => soma + Number(c.saldo || 0), 0));

/**
 * Conexões em uso de cada pessoa. A de uma conexão retirada tem saldo parado no tempo e não entra.
 * Cada pessoa é consultada com os próprios itens: o item de uma nunca busca conta da outra.
 */
const conexoesEmUso = async (membros) => (await Promise.all(membros.map(async (membro) => {
    const { itemIds } = await acessoDe(membro);
    return itemIds.length ? ConexaoBancaria.find({ ...filtroDono(membro), itemId: { $in: itemIds } }).lean() : [];
}))).flat();

/**
 * Contas que as duas pessoas conectaram, cada uma pelo próprio banco. Os lançamentos delas entram em
 * dobro nos totais, então a tela precisa avisar para retirar uma das conexões.
 */
const contasRepetidas = (contas) => new Set(contas.filter((c) => c.chaveNumero && contas.some((o) =>
    String(o.usuario_id) !== String(c.usuario_id) && o.chaveNumero === c.chaveNumero
    && o.banco === c.banco && o.tipo === c.tipo)).map((c) => String(c._id)));

module.exports = {
    /** GET /api/contas */
    async listar(req, res) {
        try {
            await connectDB();
            const membros = membrosDe(req);
            const doEspaco = filtroDono(membros);
            const conexoes = await conexoesEmUso(membros);
            const todas = conexoes.length
                ? await ContaBancaria.find({ ...doEspaco, ativo: true, conexaoId: { $in: conexoes.map((c) => c._id) } }).lean()
                : [];
            const repetidas = contasRepetidas(todas);
            // EC-5: a conta conjunta aparece no filtro das duas pessoas.
            const contas = todas.filter((c) => !req.membroFiltro || c.conjunta || String(c.usuario_id) === req.membroFiltro);
            contas.sort((a, b) => `${a.banco} ${a.nome}`.localeCompare(`${b.banco} ${b.nome}`, 'pt-BR'));

            const cartoes = contas.filter((c) => c.tipo === 'cartao');
            // A fatura é do banco (RP-18): o que a pessoa excluiu do app continua sendo cobrado. Só o
            // pendente que sumiu do banco fica de fora.
            const doCartao = cartoes.length
                ? await Lancamento.find({ ...doEspaco, contaId: { $in: cartoes.map((c) => c._id) }, ausenteDesde: null }).lean()
                : [];
            const hoje = diaCivil(new Date());
            const faturas = new Map(cartoes.map((c) => [String(c._id), calcularFatura(
                c, doCartao.filter((l) => String(l.contaId) === String(c._id)), hoje,
            )]));

            return res.status(200).json({
                contas: contas.map((c) => serializar(c, faturas.get(String(c._id)) ?? null, {
                    repetida: repetidas.has(String(c._id)), noEspaco: membros.length > 1,
                })),
                totalDisponivel: somar(contas.filter((c) => c.tipo !== 'cartao')),
                totalCartoes: somar(cartoes),
                totalFaturas: sanitizarValor([...faturas.values()].reduce((soma, f) => soma + (f?.valor || 0), 0)),
            });
        } catch {
            return res.status(500).json({ erro: 'Erro ao listar contas.' });
        }
    },

    /** PATCH /api/contas/:id  { conjunta: boolean } — só a pessoa dona da conta (EC-5). */
    async marcarConjunta(req, res) {
        try {
            await connectDB();
            const membros = membrosDe(req);
            const { conjunta } = req.body;
            const conta = ehId(req.params.id)
                ? await ContaBancaria.findOne({ _id: req.params.id, ...filtroDono(membros) }).lean()
                : null;
            if (!conta) return res.status(404).json({ erro: 'Conta não encontrada.' });
            if (String(conta.usuario_id) !== String(req.usuarioId)) {
                return res.status(403).json({ erro: 'Só quem conectou a conta pode dizer que ela é dos dois.' });
            }
            if (conjunta && membros.length < 2) {
                return res.status(409).json({ erro: 'Para marcar uma conta como dos dois, convide a outra pessoa.' });
            }
            await ContaBancaria.updateOne({ _id: conta._id, ...filtroDono(req.usuarioId) }, { $set: { conjunta } });
            return res.status(200).json({ _id: String(conta._id), usuario_id: String(conta.usuario_id), conjunta });
        } catch {
            return res.status(500).json({ erro: 'Erro ao atualizar a conta.' });
        }
    },
};
