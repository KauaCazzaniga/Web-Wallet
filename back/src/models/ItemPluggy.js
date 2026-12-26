// Model: ItemPluggy
// Responsabilidade: dizer de quem é cada item da Pluggy cadastrado no app. O `_id` é o itemId, e
//   é isso que o torna único no sistema inteiro sem mexer nos índices de `ConexaoBancaria`.
// Depende de: mongoose

'use strict';

const mongoose = require('mongoose');

const itemSchema = new mongoose.Schema(
    {
        _id: { type: String, required: true },
        usuario_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    },
    { timestamps: true }
);

module.exports = mongoose.models.ItemPluggy || mongoose.model('ItemPluggy', itemSchema);
