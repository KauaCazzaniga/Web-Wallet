const Subscription = require('../models/Subscription');
const connectDB = require('../config/database');
const { proximaCobranca } = require('../utils/assinaturas');
const { filtroDono, donosDaLeitura } = require('../utils/escopo');

/**
 * RP-14: cobrança vencida sai avançada na resposta; o banco fica como está. `cobra_desde` é a data como a pessoa a
 * informou: é dela que se contam as cobranças de cada mês (dia 31 volta a ser 31, e nada cai antes dela).
 */
const serializar = (sub) => {
    const obj = typeof sub.toObject === 'function' ? sub.toObject() : sub;
    return { ...obj, cobra_desde: obj.next_charge_date, next_charge_date: proximaCobranca(obj.next_charge_date, obj.billing_cycle) };
};

module.exports = {
    async listar(req, res) {
        try {
            await connectDB();
            const subs = await Subscription.find({ ...filtroDono(donosDaLeitura(req)), ativo: true })
                .sort({ next_charge_date: 1 })
                .lean();
            // Avançar muda a ordem: reordena pela data que vai na resposta.
            const assinaturas = subs.map(serializar)
                .sort((a, b) => new Date(a.next_charge_date) - new Date(b.next_charge_date));
            return res.status(200).json(assinaturas);
        } catch {
            return res.status(500).json({ erro: 'Erro ao listar assinaturas.' });
        }
    },

    async criar(req, res) {
        try {
            await connectDB();
            const { nome, categoria, valor, billing_cycle, next_charge_date, status, payment_method } = req.body;

            if (!nome || !categoria || !valor || !billing_cycle || !next_charge_date) {
                return res.status(400).json({ erro: 'Campos obrigatórios: nome, categoria, valor, billing_cycle, next_charge_date.' });
            }
            if (!['mensal', 'anual'].includes(billing_cycle)) {
                return res.status(400).json({ erro: 'billing_cycle deve ser "mensal" ou "anual".' });
            }
            if (Number(valor) <= 0) {
                return res.status(400).json({ erro: 'Valor deve ser maior que zero.' });
            }

            const sub = await Subscription.create({
                usuario_id: req.usuarioId,
                nome,
                categoria,
                valor: Number(valor),
                billing_cycle,
                next_charge_date: new Date(next_charge_date),
                status: status || 'ativo',
                payment_method: payment_method || '',
            });

            return res.status(201).json(serializar(sub));
        } catch {
            return res.status(500).json({ erro: 'Erro ao criar assinatura.' });
        }
    },

    async editar(req, res) {
        try {
            await connectDB();
            const sub = await Subscription.findOne({ _id: req.params.id, usuario_id: req.usuarioId, ativo: true });
            if (!sub) return res.status(404).json({ erro: 'Assinatura não encontrada.' });

            const campos = ['nome', 'categoria', 'valor', 'billing_cycle', 'next_charge_date', 'status', 'payment_method'];
            campos.forEach((c) => {
                if (req.body[c] !== undefined) sub[c] = c === 'valor' ? Number(req.body[c]) : req.body[c];
            });

            await sub.save();
            return res.status(200).json(serializar(sub));
        } catch {
            return res.status(500).json({ erro: 'Erro ao editar assinatura.' });
        }
    },

    async deletar(req, res) {
        try {
            await connectDB();
            const sub = await Subscription.findOne({ _id: req.params.id, usuario_id: req.usuarioId });
            if (!sub) return res.status(404).json({ erro: 'Assinatura não encontrada.' });

            sub.ativo = false;
            await sub.save();
            return res.status(200).json({ mensagem: 'Assinatura removida.' });
        } catch {
            return res.status(500).json({ erro: 'Erro ao remover assinatura.' });
        }
    },
};
