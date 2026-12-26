// Controller: contaController
// Responsabilidade: contas bancárias, fatura atual dos cartões (RP-18) e totais. Disponível e cartão
//   ficam separados: somá-los daria um número que não existe em lugar nenhum.
// Depende de: models ContaBancaria/ConexaoBancaria/Lancamento, config/pluggy, utils/faturas

'use strict';

const ContaBancaria = require('../models/ContaBancaria');
const ConexaoBancaria = require('../models/ConexaoBancaria');
const Lancamento = require('../models/Lancamento');
const connectDB = require('../config/database');
const { obterConfig } = require('../config/pluggy');
const { sanitizarValor } = require('../utils/validators');
const { calcularFatura } = require('../utils/faturas');
const { diaCivil } = require('../utils/lancamentos');

/** Lista branca: `idExterno`, `chaveNumero` e `conexaoId` não saem. */
const serializar = (conta, fatura) => ({
    _id: String(conta._id),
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

module.exports = {
    /** GET /api/contas */
    async listar(req, res) {
        try {
            await connectDB();
            const usuario_id = req.usuarioId;
            // Conta de conexão retirada do ambiente tem saldo parado no tempo: não entra no total.
            const conexoes = await ConexaoBancaria.find({ usuario_id, itemId: { $in: obterConfig().itemIds } }).lean();
            const contas = conexoes.length
                ? await ContaBancaria.find({ usuario_id, ativo: true, conexaoId: { $in: conexoes.map((c) => c._id) } }).lean()
                : [];
            contas.sort((a, b) => `${a.banco} ${a.nome}`.localeCompare(`${b.banco} ${b.nome}`, 'pt-BR'));

            const cartoes = contas.filter((c) => c.tipo === 'cartao');
            // A fatura é do banco (RP-18): o que a pessoa excluiu do app continua sendo cobrado. Só o
            // pendente que sumiu do banco fica de fora.
            const doCartao = cartoes.length
                ? await Lancamento.find({ usuario_id, contaId: { $in: cartoes.map((c) => c._id) }, ausenteDesde: null }).lean()
                : [];
            const hoje = diaCivil(new Date());
            const faturas = new Map(cartoes.map((c) => [String(c._id), calcularFatura(
                c, doCartao.filter((l) => String(l.contaId) === String(c._id)), hoje,
            )]));

            return res.status(200).json({
                contas: contas.map((c) => serializar(c, faturas.get(String(c._id)) ?? null)),
                totalDisponivel: somar(contas.filter((c) => c.tipo !== 'cartao')),
                totalCartoes: somar(cartoes),
                totalFaturas: sanitizarValor([...faturas.values()].reduce((soma, f) => soma + (f?.valor || 0), 0)),
            });
        } catch {
            return res.status(500).json({ erro: 'Erro ao listar contas.' });
        }
    },
};
