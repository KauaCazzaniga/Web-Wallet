// Model: ConviteEspaco
// Responsabilidade: convite de uso único para o espaço do casal, preso a um e-mail.
// Depende de: mongoose

'use strict';

const mongoose = require('mongoose');

const conviteSchema = new mongoose.Schema(
    {
        convidadoPor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        email: { type: String, required: true, lowercase: true, trim: true },
        /** sha256 do token. O token em si só existe na resposta de quem convidou. */
        tokenHash: { type: String, required: true, select: false },
        expiraEm: { type: Date, required: true },
        usadoEm: { type: Date, default: null },
        canceladoEm: { type: Date, default: null },
    },
    { timestamps: true }
);

conviteSchema.index({ tokenHash: 1 }, { unique: true });
conviteSchema.index({ convidadoPor: 1 });

module.exports = mongoose.models.ConviteEspaco || mongoose.model('ConviteEspaco', conviteSchema);
