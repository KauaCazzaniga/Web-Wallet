// Model: RateSeries
// Responsabilidade: cache persistido das séries temporais do BCB (SGS) usadas pelo motor
//   de rendimento. Um documento por série; os pontos vivem no próprio documento.
// Depende de: mongoose

'use strict';

const mongoose = require('mongoose');

/**
 * Um ponto publicado. `_id: false` porque ponto não é entidade — é valor, identificado
 * pela data. Sem isso o documento carregaria ~6.500 ObjectIds inúteis.
 */
const pontoSchema = new mongoose.Schema(
    {
        data: { type: Date, required: true },
        valor: { type: Number, required: true },
    },
    { _id: false }
);

const rateSeriesSchema = new mongoose.Schema(
    {
        /** Código da série no SGS: 12 (CDI), 11 (Selic), 433 (IPCA), 195 (Poupança), 432 (Meta Selic). */
        codigo: {
            type: Number,
            required: true,
            unique: true,
            index: true,
        },

        /** Nome legível, só para inspeção no banco. */
        nome: { type: String, default: '' },

        /** Periodicidade de publicação — decide como o motor acumula a série. */
        periodicidade: {
            type: String,
            enum: ['diaria', 'mensal'],
            default: 'diaria',
        },

        /**
         * Pontos em ordem cronológica, sem data repetida. Documento único (em vez de um
         * doc por data) é escolha deliberada: em serverless o cache em memória morre a
         * cada cold start, e a série inteira cabe num `findOne`. O CDI desde 2000 dá
         * ~6.500 pontos, folgado dentro do limite de 16 MB por documento do MongoDB.
         */
        pontos: { type: [pontoSchema], default: [] },

        /** Última vez que o serviço falou com o BCB — guarda de frescor (RR-7). */
        sincronizadoEm: { type: Date, default: null },
    },
    { timestamps: true }
);

// Evita OverwriteModelError em hot-reload e em testes que importam o módulo múltiplas vezes
module.exports = mongoose.models.RateSeries || mongoose.model('RateSeries', rateSeriesSchema);
