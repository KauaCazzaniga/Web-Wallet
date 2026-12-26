// Model: ContaBancaria
// Responsabilidade: conta corrente, poupança ou cartão trazido pela Pluggy, com o saldo do banco.
// Depende de: mongoose

'use strict';

const mongoose = require('mongoose');

const TIPOS_CONTA = ['corrente', 'poupanca', 'cartao'];

const contaSchema = new mongoose.Schema(
    {
        usuario_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        conexaoId: { type: mongoose.Schema.Types.ObjectId, ref: 'ConexaoBancaria', required: true },

        /** ID da conta na Pluggy. Muda quando o usuário reconecta (RP-17). */
        idExterno: { type: String, required: true },

        banco: { type: String, default: '' },
        nome: { type: String, default: '' },

        /** Só os 4 finais: o número completo nunca é gravado. */
        numeroFinal: { type: String, default: null },

        /** HMAC do número completo, para recasar a conta na RP-17. Nunca é devolvido pela API. */
        chaveNumero: { type: String, default: null },

        tipo: { type: String, enum: TIPOS_CONTA, required: true },

        /** Em cartão, é o limite usado: fatura atual mais parcelas futuras (RP-18). */
        saldo: { type: Number, default: 0 },
        limite: { type: Number, default: null },
        /** Dia do mês em que a fatura vence. Só em cartão. */
        diaVencimento: { type: Number, default: null },
        atualizadaEm: { type: Date, default: null },
        ativo: { type: Boolean, default: true },
        /** EC-5: conta "dos dois". Só a pessoa dona muda; a sincronização não toca. */
        conjunta: { type: Boolean, default: false },
    },
    { timestamps: true }
);

contaSchema.index({ usuario_id: 1, idExterno: 1 }, { unique: true });

module.exports = mongoose.models.ContaBancaria || mongoose.model('ContaBancaria', contaSchema);
module.exports.TIPOS_CONTA = TIPOS_CONTA;
