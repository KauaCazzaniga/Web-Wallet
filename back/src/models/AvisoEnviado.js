// Model: AvisoEnviado
// Responsabilidade: marca que um aviso já foi para uma pessoa. O `_id` é o próprio aviso, então o banco
//   recusa o segundo envio mesmo com duas execuções ao mesmo tempo (CV-5).
// Depende de: mongoose

'use strict';

const mongoose = require('mongoose');

const avisoSchema = new mongoose.Schema({
    /** "<pessoa>:<vencimento>:<dia>:<dias antes>" */
    _id: { type: String, required: true },
    criadoEm: { type: Date, default: Date.now },
});

// Depois de 60 dias o vencimento já passou e a marca não serve mais.
avisoSchema.index({ criadoEm: 1 }, { expireAfterSeconds: 60 * 24 * 60 * 60 });

module.exports = mongoose.models.AvisoEnviado || mongoose.model('AvisoEnviado', avisoSchema);
