// Model: LinkCalendario
// Responsabilidade: a ligação de um aparelho com o mural, pelo endereço secreto que o calendário do
//   iPhone busca sozinho (CV-6). Desligar apaga o registro, e o endereço deixa de responder.
// Depende de: mongoose

'use strict';

const mongoose = require('mongoose');

const linkSchema = new mongoose.Schema(
    {
        usuario_id: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'User' },
        /** sha256 do token. O token em si só existe na resposta de quem criou. */
        tokenHash: { type: String, required: true, select: false },
        /** O valor sai no título do evento, que aparece na tela bloqueada: só para quem pedir. */
        mostrarValor: { type: Boolean, default: false },
        /** Última vez que o aparelho buscou os dados. null: ainda não buscou. */
        ultimoAcesso: { type: Date, default: null },
    },
    { timestamps: true }
);

linkSchema.index({ tokenHash: 1 }, { unique: true });
linkSchema.index({ usuario_id: 1 });

module.exports = mongoose.models.LinkCalendario || mongoose.model('LinkCalendario', linkSchema);
