// Model: CategoriaPersonalizada
// Responsabilidade: categorias criadas pela pessoa. Lançamentos e orçamentos guardam o NOME, então
//   renomear e remover passam por services/categoriaService.
// Depende de: mongoose

'use strict';

const mongoose = require('mongoose');

const categoriaPersonalizadaSchema = new mongoose.Schema(
    {
        usuario_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        nome: { type: String, required: true, trim: true, minlength: 1, maxlength: 60 },
        /** Nome em minúsculas: "Viagem" e "viagem" são a mesma categoria. */
        chave: { type: String, required: true },
        icone: { type: String, default: '📌', maxlength: 16 },
    },
    { timestamps: true }
);

categoriaPersonalizadaSchema.index({ usuario_id: 1, chave: 1 }, { unique: true });

module.exports = mongoose.models.CategoriaPersonalizada
    || mongoose.model('CategoriaPersonalizada', categoriaPersonalizadaSchema);
