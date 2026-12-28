// Model: Vencimento
// Responsabilidade: um recado do mural do calendário: algo a pagar em um dia, uma vez ou repetido. É
//   lembrete, não lançamento: não entra em nenhum total (CV-1).
// Depende de: mongoose, utils/vencimentos

'use strict';

const mongoose = require('mongoose');
const { AVISOS_POSSIVEIS, REPETICOES } = require('../utils/vencimentos');

const DIA = /^\d{4}-\d{2}-\d{2}$/;

const vencimentoSchema = new mongoose.Schema(
    {
        usuario_id: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'User' },
        titulo: { type: String, required: true, trim: true, maxlength: 60 },
        /** null: valor não informado ou que muda todo mês. */
        valor: { type: Number, default: null, min: 0.01 },
        /** Dia civil da primeira vez. Texto, e não Date, para o fuso nunca mudar o dia. */
        data: { type: String, required: true, match: DIA },
        repeticao: { type: String, enum: REPETICOES, default: 'unica' },
        /** Quantos dias antes avisar: 0 é no próprio dia. Vazio: sem aviso. */
        avisos: { type: [{ type: Number, enum: AVISOS_POSSIVEIS }], default: () => [1, 0] },
        /** Cada vez já paga, e quem marcou. */
        pagos: {
            type: [{
                _id: false,
                dia: { type: String, required: true, match: DIA },
                por: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
            }],
            default: [],
        },
        ativo: { type: Boolean, default: true },
    },
    { timestamps: true }
);

vencimentoSchema.index({ usuario_id: 1, ativo: 1 });

module.exports = mongoose.models.Vencimento || mongoose.model('Vencimento', vencimentoSchema);
