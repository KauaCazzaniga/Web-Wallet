// Controller: categoriaController
// Responsabilidade: categorias personalizadas da pessoa: listar, criar, renomear e remover.
// Depende de: models/CategoriaPersonalizada, services/categoriaService, middlewares/validate

'use strict';

const mongoose = require('mongoose');
const CategoriaPersonalizada = require('../models/CategoriaPersonalizada');
const connectDB = require('../config/database');
const { trocarCategoria } = require('../services/categoriaService');
const { CATEGORIAS_VALIDAS } = require('../middlewares/validate');

const chaveDe = (nome) => String(nome).trim().toLowerCase();

const RESERVADAS = new Set([...CATEGORIAS_VALIDAS, 'Receita'].map(chaveDe));
/** Nomes que o app já usa: categoria padrão, gasto fixo e assinatura. */
const ehReservada = (chave) => RESERVADAS.has(chave) || /^(gastos_fixos|assinaturas)\./.test(chave);

const serializar = (c) => ({ _id: c._id, nome: c.nome, icone: c.icone });

const buscar = (usuario_id, id) => (mongoose.isValidObjectId(id)
    ? CategoriaPersonalizada.findOne({ _id: id, usuario_id })
    : null);

/** @returns {Promise<string|null>} motivo da recusa do nome, ou null */
const conflito = async (usuario_id, chave, idAtual) => {
    if (ehReservada(chave)) return 'Já existe uma categoria padrão com esse nome.';
    const outra = await CategoriaPersonalizada.findOne({ usuario_id, chave }).lean();
    return outra && String(outra._id) !== String(idAtual) ? 'Você já tem uma categoria com esse nome.' : null;
};

/** Duas criações ao mesmo tempo: o índice único decide, e a resposta é a mesma do conflito. */
const responderErro = (res, erro, mensagem) => (erro.code === 11000
    ? res.status(409).json({ erro: 'Você já tem uma categoria com esse nome.' })
    : res.status(500).json({ erro: mensagem }));

module.exports = {
    async listar(req, res) {
        try {
            await connectDB();
            const categorias = await CategoriaPersonalizada.find({ usuario_id: req.usuarioId }).sort({ chave: 1 }).lean();
            return res.status(200).json({ categorias: categorias.map(serializar) });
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
            const erro = await conflito(usuario_id, chave);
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
            const usuario_id = req.usuarioId;
            const categoria = await buscar(usuario_id, req.params.id);
            if (!categoria) return res.status(404).json({ erro: 'Categoria não encontrada.' });

            const nome = req.body.nome ?? categoria.nome;
            const chave = chaveDe(nome);
            const erro = await conflito(usuario_id, chave, categoria._id);
            if (erro) return res.status(409).json({ erro });

            await trocarCategoria(usuario_id, categoria.nome, nome);
            Object.assign(categoria, { nome, chave, icone: req.body.icone ?? categoria.icone });
            await categoria.save();
            return res.status(200).json({ categoria: serializar(categoria) });
        } catch (erro) {
            return responderErro(res, erro, 'Não foi possível salvar a categoria. Tente de novo.');
        }
    },

    /** Remover não deixa órfão: os lançamentos vão para "Outros" e a meta sai dos orçamentos. */
    async remover(req, res) {
        try {
            await connectDB();
            const usuario_id = req.usuarioId;
            const categoria = await buscar(usuario_id, req.params.id);
            if (!categoria) return res.status(404).json({ erro: 'Categoria não encontrada.' });
            await trocarCategoria(usuario_id, categoria.nome, null);
            await CategoriaPersonalizada.deleteOne({ _id: categoria._id, usuario_id });
            return res.status(200).json({ mensagem: 'Categoria removida.' });
        } catch {
            return res.status(500).json({ erro: 'Não foi possível remover a categoria. Tente de novo.' });
        }
    },
};
