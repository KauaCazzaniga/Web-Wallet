// Model: Orcamento
// Responsabilidade: limites de gasto por categoria de um mês (RP-13).
// Depende de: mongoose

'use strict';

const mongoose = require('mongoose');

const orcamentoSchema = new mongoose.Schema(
    {
        usuario_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        competencia: { type: String, required: true, match: [/^\d{4}-\d{2}$/, 'competencia deve estar no formato YYYY-MM.'] },

        /**
         * Lista, e não Map: a chave é a categoria, e `gastos_fixos.aluguel` tem ponto, que o Map
         * do Mongoose recusa. Era por isso que salvar meta de gasto fixo falhava em `Wallet`.
         */
        limites: {
            type: [new mongoose.Schema({ categoria: String, valor: Number }, { _id: false })],
            default: [],
        },
    },
    { timestamps: true }
);

orcamentoSchema.index({ usuario_id: 1, competencia: 1 }, { unique: true });

module.exports = mongoose.models.Orcamento || mongoose.model('Orcamento', orcamentoSchema);
