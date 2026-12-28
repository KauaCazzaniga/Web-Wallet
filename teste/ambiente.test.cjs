// Teste do ambiente de teste: a trava que protege a produção e o banco simulado.

'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { ANA, BETO, ITENS, bancoEhDeTeste, ehLocal, travarRede, variaveisDaApi, variaveisDoSistema } = require('./ambiente.cjs');
const { criarPluggyFalsa, contasDoItem, faturaDoMes, mesDaFatura, movimentos } = require('./banco-falso.cjs');

describe('a trava', () => {
    it('só aceita o banco de teste deste computador', () => {
        assert.equal(bancoEhDeTeste(variaveisDaApi().MONGODB_URI), true);
        for (const uri of [
            'mongodb+srv://pessoa:senha@cluster.mongodb.net/waltrix_teste',
            'mongodb://pessoa:senha@127.0.0.1:27018/waltrix_teste',
            'mongodb://127.0.0.1:27018/web-wallet',
            'mongodb://127.0.0.1:27018,outro.host:27017/waltrix_teste',
            'mongodb://127.0.0.1.exemplo.com/waltrix_teste',
            '', undefined,
        ]) assert.equal(bancoEhDeTeste(uri), false, String(uri));
    });

    it('nenhum endereço entregue à API sai deste computador', () => {
        for (const [nome, valor] of Object.entries(variaveisDaApi())) {
            for (const [, host] of String(valor).matchAll(/https?:\/\/([^/:,]+)/g)) assert.equal(ehLocal(host), true, nome);
        }
    });

    it('variável do computador não chega à API', () => {
        const recebidas = variaveisDoSistema({ PATH: '/bin', MONGODB_URI: 'mongodb+srv://real', RESEND_API_KEY: 'real' });
        assert.deepEqual(recebidas, { PATH: '/bin' });
    });

    it('não há .env na pasta: ele traria os segredos de verdade', () => {
        assert.equal(fs.existsSync(path.join(__dirname, '.env')), false);
    });

    it('bloqueia toda saída de rede e anota o destino', async () => {
        const net = require('net');
        const original = net.Socket.prototype.connect;
        const barradas = travarRede();
        try {
            await assert.rejects(fetch('https://api.pluggy.ai/auth'), (erro) => erro.cause?.code === 'EBLOQUEADO');
            await assert.rejects(fetch('http://203.0.113.7/'), (erro) => erro.cause?.code === 'EBLOQUEADO');
            assert.deepEqual(barradas.map((b) => b.destino), ['api.pluggy.ai:443', '203.0.113.7:80']);
        } finally {
            net.Socket.prototype.connect = original;
        }
    });
});

describe('o banco simulado', () => {
    const HOJE = '2026-12-28';
    const agora = () => new Date(`${HOJE}T15:00:00.000Z`);
    const estado = { extras: [], atraso: {}, foraDoAr: false };
    const pluggy = criarPluggyFalsa(async () => estado, agora);
    const chave = async (p) => (await pluggy.request({
        method: 'POST', url: 'https://api.pluggy.ai/auth', data: { clientId: p.clientId, clientSecret: p.clientSecret },
    })).data.apiKey;
    const ler = (apiKey, caminho) => pluggy.request({ method: 'GET', url: `https://api.pluggy.ai${caminho}`, headers: { 'X-API-KEY': apiKey } });

    it('devolve sempre os mesmos movimentos, sem repetir ID', () => {
        const um = movimentos(HOJE);
        assert.deepEqual(um, movimentos(HOJE));
        assert.equal(new Set(um.map((t) => t.id)).size, um.length);
    });

    it('só mostra compra futura quando é parcela a vencer', () => {
        const futuras = movimentos(HOJE).filter((t) => t.date.slice(0, 10) > HOJE);
        assert.ok(futuras.length > 0);
        assert.ok(futuras.every((t) => t.status === 'PENDING' && t.creditCardMetadata.installmentNumber > 1));
    });

    it('cada pessoa só enxerga os próprios bancos', async () => {
        const doBeto = await chave(BETO);
        assert.equal((await ler(doBeto, `/items/${ITENS.beto}`)).data.id, ITENS.beto);
        await assert.rejects(ler(doBeto, `/items/${ITENS.anaPrincipal}`), (erro) => erro.response.status === 404);
        await assert.rejects(ler(doBeto, '/v2/transactions?accountId=conta-ana-itau&dateFrom=2026-01-01'), (erro) => erro.response.status === 404);
        await assert.rejects(pluggy.request({ method: 'POST', url: 'https://api.pluggy.ai/auth', data: { clientId: ANA.clientId, clientSecret: 'errado' } }));
    });

    it('fecha a fatura sete dias antes do vencimento', () => {
        assert.equal(mesDaFatura('2026-12-02', 10), '2026-12');
        assert.equal(mesDaFatura('2026-12-03', 10), '2027-01');
    });

    it('paga a fatura vencida pelo valor exato, na conta e no cartão', () => {
        const todas = movimentos(HOJE);
        const valor = faturaDoMes(todas.filter((t) => t.creditCardMetadata), 'cartao-ana-itau', '2026-12');
        const par = todas.filter((t) => t.id.endsWith('cartao-ana-itau-2026-12'));
        assert.deepEqual(par.map((t) => Math.abs(t.amount)), [valor, valor]);
        assert.ok(contasDoItem(ITENS.anaPrincipal, HOJE, todas).some((c) => c.creditData?.balanceDueDate.startsWith('2027-01-10')));
    });

    it('banco parado não traz o que é mais novo que o atraso', async () => {
        const parado = criarPluggyFalsa(async () => ({ ...estado, atraso: { [ITENS.beto]: 4 } }), agora);
        const doBeto = await chave(BETO);
        const { data } = await parado.request({
            method: 'GET', url: 'https://api.pluggy.ai/v2/transactions?accountId=cartao-beto-santander&dateFrom=2026-12-01', headers: { 'X-API-KEY': doBeto },
        });
        assert.ok(data.results.every((t) => t.date.slice(0, 10) <= '2026-12-24'));
    });
});
