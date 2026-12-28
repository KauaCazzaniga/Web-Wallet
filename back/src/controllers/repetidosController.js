// Controller: repetidosController
// Responsabilidade: gastos que podem ter entrado duas vezes (RP-21): listar, juntar em um só ou dizer que são dois.
// Depende de: model Lancamento, services/ledgerService, utils/repetidos, utils/escopo

'use strict';

const Lancamento = require('../models/Lancamento');
const connectDB = require('../config/database');
const ledger = require('../services/ledgerService');
const { ehId, filtroDono, membrosDe } = require('../utils/escopo');
const { encontrarRepetidos, podemSerOMesmo } = require('../utils/repetidos');

/** Mais antigo que isso, a pessoa já não lembra. */
const DIAS_CONFERIDOS = 90;

/** Os dois lançamentos do pedido. Só a dona decide: os dois precisam ser de quem está logado (EC-4). */
const obterPar = async (req) => {
    const { nossoId, doBancoId } = req.body;
    if (![nossoId, doBancoId].every(ehId)) return null;
    const [nosso, doBanco] = await Promise.all([nossoId, doBancoId]
        .map((_id) => Lancamento.findOne({ _id, usuario_id: req.usuarioId, ...ledger.VISIVEL })));
    return nosso && doBanco ? { nosso, doBanco } : null;
};

const naoEncontrado = (res) => res.status(404).json({ erro: 'Um dos lançamentos não está mais aqui. Atualize a tela.' });

module.exports = {
    /** GET /api/wallet/repetidos — os da casa, para os dois saberem que o total pode estar em dobro. */
    async listar(req, res) {
        try {
            await connectDB();
            const lancamentos = await Lancamento.find({
                ...filtroDono(membrosDe(req)), ...ledger.VISIVEL,
                data_hora: { $gt: new Date(Date.now() - DIAS_CONFERIDOS * 86400000) },
            }).lean();
            return res.status(200).json({
                repetidos: encontrarRepetidos(lancamentos).map(({ nosso, doBanco }) => ({
                    nosso: ledger.serializarLancamento(nosso), doBanco: ledger.serializarLancamento(doBanco),
                })),
            });
        } catch {
            return res.status(500).json({ erro: 'Erro ao conferir lançamentos repetidos.' });
        }
    },

    /** POST /api/wallet/repetidos/juntar — fica o do banco, com a categoria e o nome que a pessoa deu. */
    async juntar(req, res) {
        try {
            await connectDB();
            const par = await obterPar(req);
            if (!par) return naoEncontrado(res);
            const { nosso, doBanco } = par;
            if (!podemSerOMesmo(nosso, doBanco)) return res.status(409).json({ erro: 'Estes lançamentos não são mais iguais.' });

            // Marcado como edição: a próxima sincronização não desfaz (RP-7). O que ela já corrigiu no do banco fica.
            if (!doBanco.categoriaEditada) Object.assign(doBanco, { categoria: nosso.categoria, categoriaEditada: true });
            if (nosso.origem === 'manual' && !doBanco.descricaoEditada) {
                Object.assign(doBanco, { descricao: nosso.descricao, descricaoEditada: true });
            }
            await doBanco.save();
            // Por último: se falhar no meio, os dois continuam na lista de repetidos, e nada se perde.
            nosso.deletadoEm = new Date();
            await nosso.save();
            return res.status(200).json({ transacao: ledger.serializarLancamento(doBanco) });
        } catch {
            return res.status(500).json({ erro: 'Erro ao juntar os lançamentos.' });
        }
    },

    /** POST /api/wallet/repetidos/separar — são dois gastos de verdade: não perguntar de novo. */
    async separar(req, res) {
        try {
            await connectDB();
            const par = await obterPar(req);
            if (!par) return naoEncontrado(res);
            const { nosso, doBanco } = par;
            await Lancamento.updateOne(
                { _id: nosso._id, usuario_id: req.usuarioId, diferenteDe: { $ne: doBanco._id } },
                { $push: { diferenteDe: doBanco._id } },
            );
            return res.status(200).json({ mensagem: 'Os dois continuam contando.' });
        } catch {
            return res.status(500).json({ erro: 'Erro ao separar os lançamentos.' });
        }
    },
};
