// Model: ConexaoBancaria
// Responsabilidade: um item da Pluggy do usuário, com o resultado da última sincronização e a
//   trava que impede duas simultâneas (RP-16).
// Depende de: mongoose

'use strict';

const mongoose = require('mongoose');

const conexaoSchema = new mongoose.Schema(
    {
        usuario_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },

        /** ID do item na Pluggy. Vem do ambiente e nunca é devolvido pela API. */
        itemId: { type: String, required: true },

        /** Nome dos bancos das contas; provisório até a primeira sincronização. */
        nome: { type: String, default: 'Banco' },

        /** `sincronizando` não é gravado: deriva da trava, senão um processo morto o deixaria preso. */
        status: { type: String, enum: ['nunca', 'ok', 'erro', 'atencao'], default: 'nunca' },

        /** Quando o Waltrix leu a Pluggy. */
        ultimaSincronizacao: { type: Date, default: null },
        /** Quando a Pluggy leu o banco: é a idade dos dados que a pessoa vê. */
        dadosDe: { type: Date, default: null },
        ultimoErro: { type: String, default: null },

        /** A Pluggy ainda coletava do banco na última leitura: vale ler de novo em breve. */
        coletaPendente: { type: Boolean, default: false },

        /** RP-16: início da sincronização em curso; expira em 5 min. null = livre. */
        sincronizandoDesde: { type: Date, default: null },
    },
    { timestamps: true }
);

conexaoSchema.index({ usuario_id: 1, itemId: 1 }, { unique: true });

module.exports = mongoose.models.ConexaoBancaria || mongoose.model('ConexaoBancaria', conexaoSchema);
