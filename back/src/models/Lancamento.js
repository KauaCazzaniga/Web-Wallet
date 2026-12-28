// Model: Lancamento
// Responsabilidade: o ledger do app. Um documento por movimentação, vinda da Pluggy, digitada
//   ou importada de PDF. Substitui `Wallet.transacoes`, que virou arquivo somente leitura (RP-0).
// Depende de: mongoose

'use strict';

const mongoose = require('mongoose');

/** Despesa aceita os dois sentidos: com direção de entrada, é estorno de cartão ou devolução (RP-20). */
const DIRECOES = { receita: ['entrada'], despesa: ['saida', 'entrada'] };

const lancamentoSchema = new mongoose.Schema(
    {
        usuario_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },

        /** null em lançamento manual ou de PDF. */
        contaId: { type: mongoose.Schema.Types.ObjectId, ref: 'ContaBancaria', default: null },
        origem: { type: String, enum: ['pluggy', 'manual', 'pdf'], required: true },

        idExterno: { type: String, default: null },
        idProvedor: { type: String, default: null },

        /** Dia civil em America/Sao_Paulo, gravado como meia-noite UTC (convenção do app). */
        data_hora: { type: Date, required: true },
        competencia: { type: String, required: true, match: [/^\d{4}-\d{2}$/, 'competencia deve estar no formato YYYY-MM.'] },

        tipo: { type: String, enum: ['receita', 'despesa', 'transferencia'], required: true },
        direcao: {
            type: String,
            enum: ['entrada', 'saida'],
            required: true,
            validate: {
                validator(direcao) {
                    // Em update query `this` não é o documento; ali quem garante é o domínio.
                    const aceitas = DIRECOES[this?.tipo];
                    return !aceitas || aceitas.includes(direcao);
                },
                message: 'direcao incoerente com o tipo do lançamento.',
            },
        },
        valor: { type: Number, required: true, min: [0.01, 'Valor deve ser positivo.'] },
        categoria: { type: String, required: true },
        descricao: { type: String, required: true },
        tags: { type: [String], default: [] },

        // RP-7: o que o usuário editou nunca é sobrescrito pela sincronização.
        // `tipoEditado` protege também a direção, que anda junto com o tipo.
        categoriaEditada: { type: Boolean, default: false },
        tipoEditado: { type: Boolean, default: false },
        dataEditada: { type: Boolean, default: false },
        descricaoEditada: { type: Boolean, default: false },
        valorEditado: { type: Boolean, default: false },

        parcela: {
            type: new mongoose.Schema(
                { numero: Number, total: Number, dataCompra: Date },
                { _id: false },
            ),
            default: null,
        },
        situacao: { type: String, enum: ['pendente', 'confirmada'], default: 'confirmada' },

        investimentoRef: {
            type: new mongoose.Schema(
                {
                    destinoTipo: { type: String, enum: ['cofrinho', 'ativo'], required: true },
                    destinoId: { type: mongoose.Schema.Types.ObjectId, required: true },
                },
                { _id: false },
            ),
            default: null,
        },

        /** RP-21: do banco, com o mesmo valor, que a pessoa disse ser outro gasto. Só em manual e PDF. */
        diferenteDe: { type: [mongoose.Schema.Types.ObjectId], default: undefined },

        /** Exclusão feita pelo usuário. */
        deletadoEm: { type: Date, default: null },
        /** RP-8: pendente que a Pluggy deixou de devolver. */
        ausenteDesde: { type: Date, default: null },

        /**
         * Fatos do banco, imunes à edição do usuário. É sobre eles que a classificação (RP-4 a
         * RP-6) e o recasamento (RP-17) trabalham: se usassem os campos visíveis, editar a
         * descrição ou o valor mudaria o casamento. Só em origem `pluggy`; não sai na API.
         * Documentos e contas de terceiros nunca entram aqui, só os booleanos.
         */
        bruto: {
            type: new mongoose.Schema(
                {
                    dia: String,
                    valor: Number,
                    direcao: String,
                    descricao: String,
                    categoriaId: String,
                    operacao: String,
                    mesmoTitular: Boolean,
                    /** EC-8: a contraparte é a outra pessoa do espaço. Ausente = não deu para comparar. */
                    contraparteMembro: Boolean,
                    /** Mês de vencimento da fatura ("YYYY-MM"). Só em cartão. */
                    fatura: String,
                },
                { _id: false },
            ),
            default: null,
        },
    },
    { timestamps: true }
);

// RP-1: a idempotência é do banco, não só do código. Parcial porque manual e PDF têm null.
lancamentoSchema.index(
    { usuario_id: 1, idExterno: 1 },
    { unique: true, partialFilterExpression: { idExterno: { $type: 'string' } } },
);
lancamentoSchema.index({ usuario_id: 1, competencia: 1, data_hora: 1 });
lancamentoSchema.index({ usuario_id: 1, 'investimentoRef.destinoId': 1 });

module.exports = mongoose.models.Lancamento || mongoose.model('Lancamento', lancamentoSchema);
