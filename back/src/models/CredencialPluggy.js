// Model: CredencialPluggy
// Responsabilidade: Client ID e Client Secret da Pluggy de uma pessoa, sempre cifrados.
// Depende de: mongoose

'use strict';

const mongoose = require('mongoose');

const credencialSchema = new mongoose.Schema(
    {
        /** O próprio ID do usuário: uma credencial por pessoa, sem depender de índice extra. */
        _id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        /** AES-256-GCM de `{ clientId, clientSecret }` (utils/cofre). Nunca sai do servidor. */
        cifrado: { type: String, required: true, select: false },
    },
    { timestamps: true }
);

module.exports = mongoose.models.CredencialPluggy || mongoose.model('CredencialPluggy', credencialSchema);
