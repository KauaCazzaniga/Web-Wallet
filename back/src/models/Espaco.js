// Model: Espaco
// Responsabilidade: o espaço do casal. Nasce no aceite do convite, já com as duas pessoas, então
//   não existe espaço de uma pessoa só: quem não tem espaço enxerga apenas os próprios dados.
// Depende de: mongoose

'use strict';

const mongoose = require('mongoose');

const espacoSchema = new mongoose.Schema(
    {
        /** Ordem com significado: o primeiro convidou, e o orçamento da casa é o dele (EC-6). */
        membros: {
            type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
            required: true,
            validate: {
                validator: (ids) => ids.length === 2 && String(ids[0]) !== String(ids[1]),
                message: 'O espaço precisa de duas pessoas diferentes.',
            },
        },
        /** EC-9: trava de sincronização das duas pessoas; expira em 5 min. null = livre. */
        sincronizandoDesde: { type: Date, default: null },
    },
    { timestamps: true }
);

// Índice sobre lista: impede a mesma pessoa em dois espaços, mesmo com aceites simultâneos.
espacoSchema.index({ membros: 1 }, { unique: true });

module.exports = mongoose.models.Espaco || mongoose.model('Espaco', espacoSchema);
