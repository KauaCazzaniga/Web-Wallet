// Controller: categoriaController
// Responsabilidade: categorias personalizadas da casa: listar, criar, renomear e remover. Quem criou
//   renomeia e remove; se as duas pessoas já tinham a mesma, ela é uma só e muda para as duas.
// Depende de: models/CategoriaPersonalizada, services/categoriaService, middlewares/validate, utils/escopo

'use strict';

const mongoose = require('mongoose');
const CategoriaPersonalizada = require('../models/CategoriaPersonalizada');
const connectDB = require('../config/database');
const { trocarCategoria } = require('../services/categoriaService');
const { CATEGORIAS_VALIDAS } = require('../middlewares/validate');
const { filtroDono, membrosDe } = require('../utils/escopo');

const chaveDe = (nome) => String(nome).trim().toLowerCase();

const RESERVADAS = new Set([...CATEGORIAS_VALIDAS, 'Receita'].map(chaveDe));
/** Nomes que o app já usa: categoria padrão, gasto fixo e assinatura. */
const ehReservada = (chave) => RESERVADAS.has(chave) || /^(gastos_fixos|assinaturas)\./.test(chave);

const serializar = (c) => ({
    _id: c._id, usuario_id: String(c.usuario_id), nome: c.nome, icone: c.icone,
});

const buscar = (usuario_id, id) => (mongoose.isValidObjectId(id)
    ? CategoriaPersonalizada.findOne({ _id: id, usuario_id })
    : null);

/** @returns {Promise<string|null>} motivo da recusa do nome, ou null */
const conflito = async (membros, chave, chaveAtual) => {
    if (ehReservada(chave)) return 'Já existe uma categoria padrão com esse nome.';
    if (chave === chaveAtual) return null;
    const outra = await CategoriaPersonalizada.findOne({ ...filtroDono(membros), chave }).lean();
    return outra ? 'Você já tem uma categoria com esse nome.' : null;
};

/** Duas criações ao mesmo tempo: o índice único decide, e a resposta é a mesma do conflito. */
const responderErro = (res, erro, mensagem) => (erro.code === 11000
    ? res.status(409).json({ erro: 'Você já tem uma categoria com esse nome.' })
    : res.status(500).json({ erro: mensagem }));

module.exports = {
    async listar(req, res) {
        try {
            await connectDB();
            const categorias = await CategoriaPersonalizada.find(filtroDono(membrosDe(req))).sort({ chave: 1 }).lean();
            // A mesma categoria nas duas pessoas aparece uma vez; vence a de quem pergunta, que pode editá-la.
            const porChave = new Map();
            categorias.forEach((c) => {
                if (!porChave.has(c.chave) || String(c.usuario_id) === String(req.usuarioId)) porChave.set(c.chave, c);
            });
            return res.status(200).json({ categorias: [...porChave.values()].map(serializar) });
        } catch {
            return res.status(500).json({ erro: 'Não foi possível carregar as categorias.' });
        }
    },

    async criar(req, res) {
        try {
            await connectDB();
            const usuario_id = req.usuarioId;
            const { nome, icone } = req.body;
            const chave = chaveDe(nome);
            const erro = await conflito(membrosDe(req), chave);
            if (erro) return res.status(409).json({ erro });
            const categoria = await CategoriaPersonalizada.create({ usuario_id, nome, chave, icone });
            return res.status(201).json({ categoria: serializar(categoria) });
        } catch (erro) {
            return responderErro(res, erro, 'Não foi possível criar a categoria.');
        }
    },

    /** Renomear leva junto lançamentos e metas. O nome novo só é gravado depois deles: repetir conclui. */
    async editar(req, res) {
        try {
            await connectDB();
            const membros = membrosDe(req);
            const categoria = await buscar(req.usuarioId, req.params.id);
            if (!categoria) return res.status(404).json({ erro: 'Categoria não encontrada.' });

            const nome = req.body.nome ?? categoria.nome;
            const chave = chaveDe(nome);
            const erro = await conflito(membros, chave, categoria.chave);
            if (erro) return res.status(409).json({ erro });

            const novos = { nome, chave, icone: req.body.icone ?? categoria.icone };
            const iguais = await CategoriaPersonalizada.find({ ...filtroDono(membros), chave: categoria.chave }).lean();
            for (const igual of iguais) await trocarCategoria(membros, igual.nome, nome);
            await CategoriaPersonalizada.updateMany(
                { ...filtroDono(membros), chave: categoria.chave }, { $set: novos },
            );
            return res.status(200).json({
                categoria: serializar({ _id: categoria._id, usuario_id: categoria.usuario_id, ...novos }),
            });
        } catch (erro) {
            return responderErro(res, erro, 'Não foi possível salvar a categoria. Tente de novo.');
        }
    },

    /** Remover não deixa órfão: os lançamentos vão para "Outros" e a meta sai dos orçamentos. */
    async remover(req, res) {
        try {
            await connectDB();
            const membros = membrosDe(req);
            const categoria = await buscar(req.usuarioId, req.params.id);
            if (!categoria) return res.status(404).json({ erro: 'Categoria não encontrada.' });
            const iguais = await CategoriaPersonalizada.find({ ...filtroDono(membros), chave: categoria.chave }).lean();
            for (const igual of iguais) await trocarCategoria(membros, igual.nome, null);
            await CategoriaPersonalizada.deleteMany({ ...filtroDono(membros), chave: categoria.chave });
            return res.status(200).json({ mensagem: 'Categoria removida.' });
        } catch {
            return res.status(500).json({ erro: 'Não foi possível remover a categoria. Tente de novo.' });
        }
    },
};
