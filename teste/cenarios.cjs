// Teste: cenarios
// Responsabilidade: situações que no uso real levam dias para acontecer, prontas com um clique no painel.
// Depende de: ./ambiente, ./banco-falso, ./semente, models do back

'use strict';

const { ANA, BETO, ITENS } = require('./ambiente.cjs');
const { CONTAS, contasDoItem, faturaDoMes, hojeCivil, movimentos, somarDias } = require('./banco-falso.cjs');
const { bancoDeTeste, recomecar, sincronizar } = require('./semente.cjs');
const User = require('../back/src/models/User');
const Lancamento = require('../back/src/models/Lancamento');
const { enviarAvisosDoDia } = require('../back/src/services/avisosService');

const VAZIO = { extras: [], atraso: {}, foraDoAr: false };

const estado = {
    async ler() {
        const db = await bancoDeTeste();
        return { ...VAZIO, ...await db.collection('teste_estado').findOne({ _id: 'banco' }) };
    },
    async mudar(operacao) {
        const db = await bancoDeTeste();
        await db.collection('teste_estado').updateOne({ _id: 'banco' }, operacao, { upsert: true });
    },
};

const reais = (valor) => valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const erro = (mensagem) => Object.assign(new Error(mensagem), { publico: true });
const donoDe = async (usuario_id) => {
    const user = await User.findById(usuario_id).lean();
    return [ANA, BETO].find((p) => p.email === user?.email);
};

/** @param {(id: string) => string} assinar */
const montarCenarios = (assinar) => {
    const atualizar = async (...pessoas) => {
        for (const pessoa of pessoas) {
            const user = await User.findOne({ email: pessoa.email }).lean();
            await sincronizar(assinar(user._id));
        }
    };
    const acrescentar = async (itens, ...pessoas) => {
        const marca = Date.now().toString(36);
        await estado.mudar({ $push: { extras: { $each: itens.map((item, i) => ({ ...item, id: `extra-${marca}-${i}` })) } } });
        await atualizar(...pessoas);
    };

    return {
        async recomecar() {
            await recomecar(assinar);
            return 'Os dados voltaram ao começo.';
        },

        async bancoTrazLancado() {
            const manual = await Lancamento.findOne({ origem: 'manual', tipo: 'despesa', deletadoEm: null }).sort({ createdAt: -1 }).lean();
            if (!manual) throw erro('Lance uma despesa à mão primeiro.');
            const dono = await donoDe(manual.usuario_id);
            const hoje = hojeCivil();
            const amanha = somarDias(manual.data_hora.toISOString().slice(0, 10), 1);
            await acrescentar([{
                conta: dono === ANA ? 'conta-ana-itau' : 'conta-beto-santander',
                dia: amanha > hoje ? hoje : amanha, texto: 'COMPRA CARTAO DEBITO LOJA EXEMPLO', valor: manual.valor, categoria: null,
            }], dono);
            return `O banco trouxe uma compra de ${reais(manual.valor)}, igual a "${manual.descricao}".`;
        },

        async pagarFatura() {
            const hoje = hojeCivil();
            const { extras } = await estado.ler();
            const todas = movimentos(hoje, extras);
            const cartao = contasDoItem(ITENS.anaPrincipal, hoje, todas).find((c) => c.type === 'CREDIT');
            const vencimento = cartao.creditData.balanceDueDate.slice(0, 10);
            const valor = faturaDoMes(todas.filter((t) => t.creditCardMetadata), cartao.id, vencimento.slice(0, 7));
            if (extras.some((e) => e.fatura === vencimento)) throw erro('Esta fatura já foi paga.');
            await acrescentar([
                { conta: 'conta-ana-itau', dia: hoje, texto: 'PAGAMENTO FATURA CARTAO', valor, categoria: '05100000', fatura: vencimento },
                { conta: cartao.id, dia: hoje, texto: 'PAGAMENTO RECEBIDO', valor, categoria: '05100000', entra: true, fatura: vencimento },
            ], ANA);
            return `Ana pagou hoje a fatura de ${reais(valor)} que vence em ${vencimento.split('-').reverse().join('/')}.`;
        },

        async devolucaoParcial() {
            const hoje = hojeCivil();
            await acrescentar([
                { conta: 'conta-ana-itau', dia: somarDias(hoje, -1), texto: 'Pix enviado Marcenaria Exemplo', valor: 400, categoria: '05000000' },
                { conta: 'conta-ana-itau', dia: hoje, texto: 'Pix devolvido Marcenaria Exemplo', valor: 150, categoria: '05000000', entra: true },
            ], ANA);
            return `A Marcenaria devolveu ${reais(150)} dos ${reais(400)} pagos por Ana.`;
        },

        async atrasarBeto() {
            await estado.mudar({ $set: { [`atraso.${ITENS.beto}`]: 4 } });
            await atualizar(BETO);
            return 'O banco do Beto parou de atualizar há 4 dias.';
        },

        async bancosFora() {
            const { foraDoAr } = await estado.ler();
            await estado.mudar({ $set: { foraDoAr: !foraDoAr } });
            return foraDoAr ? 'Os bancos voltaram a responder.' : 'Os bancos pararam de responder.';
        },

        async bancosEmDia() {
            await estado.mudar({ $set: { atraso: {}, foraDoAr: false } });
            await atualizar(ANA, BETO);
            return 'Os bancos estão em dia.';
        },

        async avisos({ dias = 0 } = {}) {
            const { enviados, falhas } = await enviarAvisosDoDia(new Date(Date.now() + Number(dias) * 86400000));
            return falhas ? `${falhas} e-mail(s) falharam.` : `${enviados} e-mail(s) enviados para a caixa de teste.`;
        },
    };
};

module.exports = { CONTAS, estado, montarCenarios };
