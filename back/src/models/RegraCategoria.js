// Model: RegraCategoria
// Responsabilidade: categoria aprendida para um destinatário (EC-10). Vale para a casa toda.
// Depende de: mongoose

'use strict';

const mongoose = require('mongoose');

const regraCategoriaSchema = new mongoose.Schema(
    {
        /** Quem ensinou. A leitura junta as regras das pessoas do espaço. */
        usuario_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        /** Nome normalizado, sem números (utils/destinatario). Nunca um documento. */
        chave: { type: String, required: true },
        nome: { type: String, required: true, maxlength: 60 },
        /** Receber de alguém e pagar a mesma pessoa são regras diferentes. */
        tipo: { type: String, enum: ['receita', 'despesa'], required: true },
        categoria: { type: String, required: true },
    },
    { timestamps: true },
);

regraCategoriaSchema.index({ usuario_id: 1, chave: 1, tipo: 1 }, { unique: true });

module.exports = mongoose.models.RegraCategoria || mongoose.model('RegraCategoria', regraCategoriaSchema);
