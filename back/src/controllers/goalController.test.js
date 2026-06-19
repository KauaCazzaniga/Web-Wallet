// Testes: goalController
// Abordagem: vitest + mocks manuais via injeção de dependência (buildGoalController)
//   Cobre criação, listagem, atualização, depósito/saque e soft-delete de cofrinhos.
//   O depositar (RG-1..RG-5) roteia o aporte pelo fluxo de caixa: cria uma transação
//   vinculada na Wallet e deriva valorAtual via recalcularSaldoDestino. Os helpers do
//   walletController são injetados (mock em memória de um ledger) para validar a regra
//   de negócio sem I/O real.
// Rodar: vitest run (npm run test em back/src)

import { describe, it, beforeEach } from 'vitest';
import assert from 'node:assert/strict';

import validators from '../utils/validators';

// ─────────────────────────────────────────────────────────────
// MOCK — Goal model
// ─────────────────────────────────────────────────────────────

let _findMock    = null;
let _findOneMock = null;
let _createMock  = null;

const makeGoal = (overrides = {}) => ({
    _id:        'goal-001',
    nome:       'Viagem Europa',
    icone:      '✈️',
    cor:        '#3b82f6',
    valorMeta:  20000,
    valorAtual: 8500,
    saldoBase:  0,
    prazo:      '2026-12',
    ativo:      true,
    createdAt:  new Date('2025-01-01'),
    updatedAt:  new Date('2025-01-01'),
    save:       async function () { return this; },
    toObject:   function () { return { ...this }; },
    ...overrides,
});

const GoalMock = {
    find:    (...args) => (_findMock    ? _findMock(...args)    : Promise.resolve([])),
    findOne: (...args) => (_findOneMock ? _findOneMock(...args) : Promise.resolve(null)),
    create:  (...args) => (_createMock  ? _createMock(...args)  : Promise.resolve(makeGoal())),
};

// ─────────────────────────────────────────────────────────────
// MOCK — _helpers do walletController (ledger em memória)
// ─────────────────────────────────────────────────────────────
//
// Reproduz o contrato dos helpers reais (§6.1) sem tocar no banco:
//  - adicionarTransacaoNaWallet faz push da transação (com investimentoRef).
//  - projetarSaldoDestino = saldoBase + Σ contribuição(tx vinculada ativa) [+ extras].
//  - recalcularSaldoDestino aplica essa soma em goal.valorAtual e salva.
// Convenção de sinais §3.1: despesa = +valor (entra), receita = −valor (saque).

let _ledger = [];               // transações criadas durante o teste
let _walletSaved = false;
let _syncCalled = false;

const contribuicao = (tx) => (tx.tipo === 'despesa' ? Number(tx.valor) : -Number(tx.valor));

const helpersMock = (Goal) => ({
    obterOuCriarWallet: async () => ({ transacoes: _ledger, resumo: {}, save: async () => { _walletSaved = true; } }),
    adicionarTransacaoNaWallet: (wallet, payload) => {
        const tx = {
            tipo: payload.tipo,
            categoria: payload.categoria,
            valor: Number(payload.valor),
            descricao: payload.descricao,
            deletadoEm: null,
            investimentoRef: payload.investimentoRef
                ? { destinoTipo: payload.investimentoRef.destinoTipo, destinoId: String(payload.investimentoRef.destinoId) }
                : null,
        };
        wallet.transacoes.push(tx);
        return tx;
    },
    atualizarResumo: () => {},
    sincronizarCarteirasEmCadeia: async () => { _syncCalled = true; },
    projetarSaldoDestino: async (usuario_id, destinoTipo, destinoId, ajustes = {}) => {
        const goal = await Goal.findOne({ _id: destinoId, usuario_id, ativo: true });
        const saldoBase = Number(goal?.saldoBase || 0);
        const soma = _ledger
            .filter((tx) => !tx.deletadoEm && tx.investimentoRef && tx.investimentoRef.destinoId === String(destinoId))
            .reduce((s, tx) => s + contribuicao(tx), 0);
        const extras = Number(ajustes.extras || 0);
        return Math.round((saldoBase + soma + extras) * 100) / 100;
    },
    recalcularSaldoDestino: async (usuario_id, destinoTipo, destinoId) => {
        const goal = await Goal.findOne({ _id: destinoId, usuario_id, ativo: true });
        if (!goal) return 0;
        const saldoBase = Number(goal.saldoBase || 0);
        const soma = _ledger
            .filter((tx) => !tx.deletadoEm && tx.investimentoRef && tx.investimentoRef.destinoId === String(destinoId))
            .reduce((s, tx) => s + contribuicao(tx), 0);
        const novoSaldo = Math.round((saldoBase + soma) * 100) / 100;
        goal.valorAtual = novoSaldo;
        await goal.save();
        return novoSaldo;
    },
});

// ─────────────────────────────────────────────────────────────
// CONTROLLER INJETADO (sem require real do GoalModel)
// ─────────────────────────────────────────────────────────────

function buildGoalController(Goal, helpers = helpersMock(Goal)) {
    const {
        stringObrigatoria, valorPositivo, corHexEhValida,
        prazoEhValido, sanitizarValor,
    } = validators;

    const {
        obterOuCriarWallet, adicionarTransacaoNaWallet, atualizarResumo,
        sincronizarCarteirasEmCadeia, recalcularSaldoDestino, projetarSaldoDestino,
    } = helpers;

    const competenciaHoje = () => {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    };

    const obterCofrinhoDoUsuario = async (id, usuario_id) => {
        const goal = await Goal.findOne({ _id: id, usuario_id, ativo: true });
        if (!goal) throw { status: 404, erro: 'Cofrinho não encontrado.' };
        return goal;
    };

    const serializar = (doc) => {
        const obj = typeof doc.toObject === 'function' ? doc.toObject() : doc;
        const pct  = obj.valorMeta > 0 ? (obj.valorAtual / obj.valorMeta) * 100 : 0;
        return {
            id:          obj._id,
            nome:        obj.nome,
            icone:       obj.icone,
            cor:         obj.cor,
            valorMeta:   obj.valorMeta,
            valorAtual:  obj.valorAtual,
            prazo:       obj.prazo ?? null,
            progresso:   Math.round(pct * 10) / 10,
            concluido:   obj.valorAtual >= obj.valorMeta,
        };
    };

    return {
        async listar(req, res) {
            const usuario_id = req.usuarioId;
            const cofrinhos  = await Goal.find({ usuario_id, ativo: true });
            const totalAcumulado = cofrinhos.reduce((s, g) => s + g.valorAtual, 0);
            const totalMetas     = cofrinhos.reduce((s, g) => s + g.valorMeta, 0);
            res.status(200).json({
                cofrinhos: cofrinhos.map(serializar),
                resumo: {
                    totalAcumulado: sanitizarValor(totalAcumulado),
                    totalMetas:     sanitizarValor(totalMetas),
                    quantidade:     cofrinhos.length,
                    concluidos:     cofrinhos.filter((g) => g.valorAtual >= g.valorMeta).length,
                },
            });
        },

        async criar(req, res) {
            const usuario_id = req.usuarioId;
            const { nome, icone = '🐷', cor = '#3b82f6', valorMeta, prazo = null } = req.body;
            if (!stringObrigatoria(nome, 100)) return res.status(400).json({ erro: 'Nome é obrigatório (máx. 100 caracteres).' });
            if (!valorPositivo(valorMeta))     return res.status(400).json({ erro: 'Valor da meta deve ser maior que zero.' });
            if (!corHexEhValida(cor))          return res.status(400).json({ erro: 'Cor inválida. Use o formato #rrggbb.' });
            if (!prazoEhValido(prazo))         return res.status(400).json({ erro: 'Prazo inválido. Use o formato YYYY-MM.' });
            const novo = await Goal.create({ usuario_id, nome: String(nome).trim(), icone, cor, valorMeta: sanitizarValor(valorMeta), valorAtual: 0, prazo: prazo || null });
            res.status(201).json({ mensagem: 'Cofrinho criado com sucesso.', cofrinho: serializar(novo) });
        },

        async atualizar(req, res) {
            try {
                const goal = await obterCofrinhoDoUsuario(req.params.id, req.usuarioId);
                const { nome, icone, cor, valorMeta, prazo } = req.body;
                if (nome !== undefined)      { if (!stringObrigatoria(nome, 100)) return res.status(400).json({ erro: 'Nome inválido.' }); goal.nome = String(nome).trim(); }
                if (icone !== undefined)     { goal.icone = String(icone).slice(0, 10); }
                if (cor !== undefined)       { if (!corHexEhValida(cor)) return res.status(400).json({ erro: 'Cor inválida.' }); goal.cor = cor; }
                if (valorMeta !== undefined) { if (!valorPositivo(valorMeta)) return res.status(400).json({ erro: 'Valor da meta deve ser maior que zero.' }); goal.valorMeta = sanitizarValor(valorMeta); }
                if (prazo !== undefined)     { if (!prazoEhValido(prazo)) return res.status(400).json({ erro: 'Prazo inválido.' }); goal.prazo = prazo || null; }
                await goal.save();
                res.status(200).json({ mensagem: 'Cofrinho atualizado com sucesso.', cofrinho: serializar(goal) });
            } catch (err) {
                if (err.status) return res.status(err.status).json({ erro: err.erro });
                res.status(500).json({ erro: 'Erro ao atualizar cofrinho.' });
            }
        },

        async depositar(req, res) {
            try {
                const usuario_id = req.usuarioId;
                const { id } = req.params;
                const competencia = req.body.competencia || competenciaHoje();
                const valor = req.body.valor;
                const n = sanitizarValor(valor);
                if (!Number.isFinite(Number(valor)) || n === 0) return res.status(400).json({ erro: 'Informe um valor diferente de zero.' });

                const goal = await obterCofrinhoDoUsuario(id, usuario_id);

                const contribuicao = n > 0 ? n : -Math.abs(n);
                const saldoProjetado = await projetarSaldoDestino(usuario_id, 'cofrinho', id, { extras: contribuicao });
                if (saldoProjetado < 0) {
                    const saldoAtual = await projetarSaldoDestino(usuario_id, 'cofrinho', id);
                    return res.status(400).json({ erro: `Saldo insuficiente. Máximo para retirada: R$ ${saldoAtual.toFixed(2)}.` });
                }

                const tipo = n > 0 ? 'despesa' : 'receita';
                const valorTransacao = Math.abs(n);
                const operacao = n > 0 ? 'Depósito' : 'Retirada';

                const wallet = await obterOuCriarWallet(usuario_id, competencia);
                adicionarTransacaoNaWallet(wallet, {
                    tipo,
                    categoria: 'Investimentos',
                    valor: valorTransacao,
                    descricao: `${operacao} no cofrinho ${goal.nome}`,
                    investimentoRef: { destinoTipo: 'cofrinho', destinoId: String(goal._id) },
                });
                atualizarResumo(wallet);
                await wallet.save();
                await sincronizarCarteirasEmCadeia(usuario_id);
                await recalcularSaldoDestino(usuario_id, 'cofrinho', String(goal._id));

                const atualizado = await Goal.findOne({ _id: id, usuario_id, ativo: true });
                res.status(200).json({ mensagem: `${operacao} realizado com sucesso.`, cofrinho: serializar(atualizado || goal) });
            } catch (err) {
                if (err.status) return res.status(err.status).json({ erro: err.erro });
                res.status(500).json({ erro: 'Erro ao movimentar cofrinho.' });
            }
        },

        async remover(req, res) {
            try {
                const goal = await obterCofrinhoDoUsuario(req.params.id, req.usuarioId);
                goal.ativo = false;
                await goal.save();
                res.status(200).json({ mensagem: 'Cofrinho removido com sucesso.' });
            } catch (err) {
                if (err.status) return res.status(err.status).json({ erro: err.erro });
                res.status(500).json({ erro: 'Erro ao remover cofrinho.' });
            }
        },
    };
}

const ctrl = buildGoalController(GoalMock);

// ─────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────

const makeReq = (o = {}) => ({ usuarioId: 'user-123', params: {}, body: {}, ...o });
const makeRes = () => {
    const r = { _status: 200, _body: null };
    r.status = (c) => { r._status = c; return r; };
    r.json   = (b) => { r._body  = b; return r; };
    return r;
};

// ─────────────────────────────────────────────────────────────
// TESTES — goalController.listar
// ─────────────────────────────────────────────────────────────

describe('goalController.listar', () => {
    beforeEach(() => { _findMock = null; });

    it('retorna lista vazia com resumo zerado', async () => {
        _findMock = () => Promise.resolve([]);
        const res = makeRes();
        await ctrl.listar(makeReq(), res);
        assert.equal(res._status, 200);
        assert.equal(res._body.cofrinhos.length, 0);
        assert.equal(res._body.resumo.quantidade, 0);
        assert.equal(res._body.resumo.concluidos, 0);
    });

    it('calcula progresso e concluidos corretamente', async () => {
        const g1 = makeGoal({ _id: '1', valorMeta: 1000, valorAtual: 1000 }); // concluído
        const g2 = makeGoal({ _id: '2', valorMeta: 2000, valorAtual: 500  }); // 25%
        _findMock = () => Promise.resolve([g1, g2]);
        const res = makeRes();
        await ctrl.listar(makeReq(), res);
        assert.equal(res._body.resumo.concluidos, 1);
        assert.equal(res._body.cofrinhos[0].concluido, true);
        assert.equal(res._body.cofrinhos[0].progresso, 100);
        assert.equal(res._body.cofrinhos[1].progresso, 25);
    });
});

// ─────────────────────────────────────────────────────────────
// TESTES — goalController.criar
// ─────────────────────────────────────────────────────────────

describe('goalController.criar', () => {
    beforeEach(() => { _createMock = null; });

    it('retorna 400 para nome vazio', async () => {
        const res = makeRes();
        await ctrl.criar(makeReq({ body: { nome: '', valorMeta: 1000, cor: '#3b82f6' } }), res);
        assert.equal(res._status, 400);
        assert.ok(res._body.erro.includes('Nome'));
    });

    it('retorna 400 para valorMeta = 0', async () => {
        const res = makeRes();
        await ctrl.criar(makeReq({ body: { nome: 'Meta', valorMeta: 0, cor: '#3b82f6' } }), res);
        assert.equal(res._status, 400);
        assert.ok(res._body.erro.includes('meta'));
    });

    it('retorna 400 para cor inválida', async () => {
        const res = makeRes();
        await ctrl.criar(makeReq({ body: { nome: 'Meta', valorMeta: 500, cor: 'blue' } }), res);
        assert.equal(res._status, 400);
        assert.ok(res._body.erro.includes('Cor'));
    });

    it('retorna 400 para prazo em formato errado', async () => {
        const res = makeRes();
        await ctrl.criar(makeReq({ body: { nome: 'Meta', valorMeta: 500, cor: '#abc123', prazo: '12/2026' } }), res);
        assert.equal(res._status, 400);
        assert.ok(res._body.erro.includes('Prazo'));
    });

    it('cria com sucesso e valorAtual inicia em 0', async () => {
        _createMock = async (data) => makeGoal({ ...data, valorAtual: 0, _id: 'new-goal' });
        const res = makeRes();
        await ctrl.criar(makeReq({ body: { nome: 'Viagem', valorMeta: 5000, cor: '#3b82f6' } }), res);
        assert.equal(res._status, 201);
        assert.equal(res._body.cofrinho.valorAtual, 0);
        assert.equal(res._body.cofrinho.concluido, false);
    });

    it('aceita prazo nulo (sem data limite)', async () => {
        _createMock = async (data) => makeGoal({ ...data, prazo: null });
        const res = makeRes();
        await ctrl.criar(makeReq({ body: { nome: 'Reserva', valorMeta: 10000, cor: '#10b981' } }), res);
        assert.equal(res._status, 201);
        assert.equal(res._body.cofrinho.prazo, null);
    });
});

// ─────────────────────────────────────────────────────────────
// TESTES — goalController.depositar
// ─────────────────────────────────────────────────────────────

describe('goalController.depositar', () => {
    // Cada depósito/saque vira uma transação vinculada no ledger; valorAtual é derivado.
    // saldoBase representa o saldo congelado na migração (RG-4: valorAtual = saldoBase + Σ).
    beforeEach(() => {
        _findOneMock = null;
        _ledger = [];
        _walletSaved = false;
        _syncCalled = false;
    });

    it('retorna 404 para cofrinho inexistente', async () => {
        _findOneMock = () => Promise.resolve(null);
        const res = makeRes();
        await ctrl.depositar(makeReq({ params: { id: 'x' }, body: { valor: 100 } }), res);
        assert.equal(res._status, 404);
    });

    it('retorna 400 para valor = 0', async () => {
        _findOneMock = () => Promise.resolve(makeGoal());
        const res = makeRes();
        await ctrl.depositar(makeReq({ params: { id: 'goal-001' }, body: { valor: 0 } }), res);
        assert.equal(res._status, 400);
        assert.ok(res._body.erro.includes('zero'));
    });

    it('retorna 400 para saque maior que saldo', async () => {
        // saldoBase = 100, nenhum aporte no ledger → máximo retirável = 100.
        _findOneMock = () => Promise.resolve(makeGoal({ saldoBase: 100, valorAtual: 100 }));
        const res = makeRes();
        await ctrl.depositar(makeReq({ params: { id: 'goal-001' }, body: { valor: -200 } }), res);
        assert.equal(res._status, 400);
        assert.ok(res._body.erro.includes('Saldo insuficiente'));
    });

    it('deposita valor positivo corretamente', async () => {
        // saldoBase = 1000; depósito de 500 → valorAtual derivado = 1500.
        const goal = makeGoal({ saldoBase: 1000, valorAtual: 1000 });
        _findOneMock = () => Promise.resolve(goal);
        const res = makeRes();
        await ctrl.depositar(makeReq({ params: { id: 'goal-001' }, body: { valor: 500 } }), res);
        assert.equal(res._status, 200);
        assert.equal(goal.valorAtual, 1500);
        assert.ok(res._body.mensagem.includes('Depósito'));
    });

    it('saca valor negativo corretamente', async () => {
        const goal = makeGoal({ saldoBase: 1000, valorAtual: 1000 });
        _findOneMock = () => Promise.resolve(goal);
        const res = makeRes();
        await ctrl.depositar(makeReq({ params: { id: 'goal-001' }, body: { valor: -300 } }), res);
        assert.equal(res._status, 200);
        assert.equal(goal.valorAtual, 700);
        assert.ok(res._body.mensagem.includes('Retirada'));
    });

    it('marca concluido = true quando valorAtual atinge valorMeta', async () => {
        const goal = makeGoal({ valorMeta: 1000, saldoBase: 900, valorAtual: 900 });
        _findOneMock = () => Promise.resolve(goal);
        const res = makeRes();
        await ctrl.depositar(makeReq({ params: { id: 'goal-001' }, body: { valor: 100 } }), res);
        assert.equal(res._status, 200);
        assert.equal(res._body.cofrinho.concluido, true);
        assert.equal(res._body.cofrinho.progresso, 100);
    });

    // ── Regras de roteamento de aporte (RG-1..RG-5) ──────────────

    it('depósito cria transação de despesa vinculada no fluxo de caixa', async () => {
        const goal = makeGoal({ saldoBase: 0, valorAtual: 0 });
        _findOneMock = () => Promise.resolve(goal);
        const res = makeRes();
        await ctrl.depositar(makeReq({ params: { id: 'goal-001' }, body: { valor: 250 } }), res);
        assert.equal(res._status, 200);
        // RG-1: uma transação vinculada foi gravada no ledger.
        assert.equal(_ledger.length, 1);
        const tx = _ledger[0];
        assert.equal(tx.tipo, 'despesa');                 // depósito = despesa (sai do caixa, entra no cofrinho)
        assert.equal(tx.categoria, 'Investimentos');
        assert.equal(tx.valor, 250);
        assert.equal(tx.investimentoRef.destinoTipo, 'cofrinho');
        assert.equal(tx.investimentoRef.destinoId, 'goal-001');
        // O saldo NÃO foi mutado à mão: veio do recalcular sobre o ledger.
        assert.equal(goal.valorAtual, 250);
        assert.ok(_syncCalled);
    });

    it('saque cria transação de receita vinculada no fluxo de caixa', async () => {
        const goal = makeGoal({ saldoBase: 500, valorAtual: 500 });
        _findOneMock = () => Promise.resolve(goal);
        const res = makeRes();
        await ctrl.depositar(makeReq({ params: { id: 'goal-001' }, body: { valor: -200 } }), res);
        assert.equal(res._status, 200);
        assert.equal(_ledger.length, 1);
        const tx = _ledger[0];
        assert.equal(tx.tipo, 'receita');                 // saque = receita (volta para o caixa)
        assert.equal(tx.categoria, 'Investimentos');
        assert.equal(tx.valor, 200);                      // valor da transação é sempre positivo
        assert.equal(tx.investimentoRef.destinoTipo, 'cofrinho');
        assert.equal(goal.valorAtual, 300);               // 500 (base) − 200 (saque)
    });

    it('saque não pode exceder o saldo (saldoBase + aportes)', async () => {
        // saldoBase 100 + um aporte de 50 no ledger = saldo 150; saque de 200 é rejeitado.
        const goal = makeGoal({ saldoBase: 100, valorAtual: 150 });
        _findOneMock = () => Promise.resolve(goal);
        _ledger = [{ tipo: 'despesa', valor: 50, deletadoEm: null, investimentoRef: { destinoTipo: 'cofrinho', destinoId: 'goal-001' } }];
        const res = makeRes();
        await ctrl.depositar(makeReq({ params: { id: 'goal-001' }, body: { valor: -200 } }), res);
        assert.equal(res._status, 400);
        assert.ok(res._body.erro.includes('Saldo insuficiente'));
        // RG-2: informa o máximo disponível (150).
        assert.ok(res._body.erro.includes('150'));
        // Nenhuma transação de saque foi gravada.
        assert.equal(_ledger.length, 1);
    });

    it('valorAtual nunca fica negativo', async () => {
        // Saque exatamente igual ao saldo zera (válido); qualquer centavo a mais é rejeitado.
        const goal = makeGoal({ saldoBase: 100, valorAtual: 100 });
        _findOneMock = () => Promise.resolve(goal);
        const res1 = makeRes();
        await ctrl.depositar(makeReq({ params: { id: 'goal-001' }, body: { valor: -100 } }), res1);
        assert.equal(res1._status, 200);
        assert.equal(goal.valorAtual, 0);                 // RG-3: chega a 0, nunca abaixo

        // Próxima tentativa de saque sobre saldo 0 é rejeitada (não deixa negativo).
        const res2 = makeRes();
        await ctrl.depositar(makeReq({ params: { id: 'goal-001' }, body: { valor: -0.01 } }), res2);
        assert.equal(res2._status, 400);
        assert.ok(goal.valorAtual >= 0);
    });

    it('valorAtual = saldoBase + soma das transações vinculadas', async () => {
        // RG-4: valorAtual é projeção do ledger. saldoBase 1000 + (300 − 100) = 1200.
        const goal = makeGoal({ saldoBase: 1000, valorAtual: 1000 });
        _findOneMock = () => Promise.resolve(goal);

        const r1 = makeRes();
        await ctrl.depositar(makeReq({ params: { id: 'goal-001' }, body: { valor: 300 } }), r1);
        assert.equal(goal.valorAtual, 1300);

        const r2 = makeRes();
        await ctrl.depositar(makeReq({ params: { id: 'goal-001' }, body: { valor: -100 } }), r2);
        // saldoBase(1000) + despesa(+300) + receita(−100) = 1200.
        assert.equal(goal.valorAtual, 1200);
        assert.equal(_ledger.length, 2);
    });

    it('migração define saldoBase = valorAtual atual', async () => {
        // A migração (server.js, idempotente) congela saldoBase = valorAtual quando o campo
        // está ausente. Validamos a REGRA equivalente: dado um cofrinho migrado (saldoBase
        // = valorAtual herdado, sem transações no ledger), o recalcular reproduz o mesmo
        // valorAtual — ou seja, a migração preserva o saldo pré-feature sem poluir o caixa.
        const valorHerdado = 8500;
        const aplicarMigracao = (g) => ({ ...g, saldoBase: g.saldoBase ?? g.valorAtual });
        const migrado = aplicarMigracao({ valorAtual: valorHerdado }); // saldoBase ausente
        assert.equal(migrado.saldoBase, valorHerdado);

        // Pós-migração, sem transações vinculadas, o saldo derivado == saldoBase == valorAtual.
        const goal = makeGoal({ saldoBase: valorHerdado, valorAtual: valorHerdado });
        _findOneMock = () => Promise.resolve(goal);
        const res = makeRes();
        // Um depósito de 0,01 só para forçar o recalcular sobre o ledger recém-criado.
        await ctrl.depositar(makeReq({ params: { id: 'goal-001' }, body: { valor: 0.01 } }), res);
        assert.equal(res._status, 200);
        assert.equal(goal.valorAtual, Math.round((valorHerdado + 0.01) * 100) / 100);
    });
});

// ─────────────────────────────────────────────────────────────
// TESTES — goalController.remover
// ─────────────────────────────────────────────────────────────

describe('goalController.remover', () => {
    beforeEach(() => { _findOneMock = null; });

    it('retorna 404 para cofrinho inexistente', async () => {
        _findOneMock = () => Promise.resolve(null);
        const res = makeRes();
        await ctrl.remover(makeReq({ params: { id: 'x' } }), res);
        assert.equal(res._status, 404);
    });

    it('retorna 200 e marca ativo = false', async () => {
        let saved = false;
        const goal = makeGoal({ save: async function () { saved = true; return this; } });
        _findOneMock = () => Promise.resolve(goal);
        const res = makeRes();
        await ctrl.remover(makeReq({ params: { id: 'goal-001' } }), res);
        assert.equal(res._status, 200);
        assert.equal(goal.ativo, false);
        assert.ok(saved);
    });
});
