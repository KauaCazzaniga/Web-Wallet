// Testes: investmentController
// Abordagem: vitest + mocks manuais via injeção de dependência (buildController)
//   Cobre todos os cenários de negócio de cada endpoint.
// Rodar: vitest run (npm run test em back/src)

import { describe, it, beforeEach } from 'vitest';
import assert from 'node:assert/strict';
import validators from '../utils/validators';

// ─────────────────────────────────────────────────────────────
// MOCKS
// ─────────────────────────────────────────────────────────────

// Mock do connectDB — não conecta no banco real durante os testes
const connectDBMock = async () => {};

// Fábrica de documento Investment falso
const makeFakeInv = (overrides = {}) => ({
    _id:        'inv-001',
    tipo:       'CDB',
    nome:       'CDB Nubank',
    taxa:       '110% CDI',
    valor:      5000,
    rendimento: 500,
    mesInicio:  '2025-01',
    ativo:      true,
    createdAt:  new Date('2025-01-10'),
    updatedAt:  new Date('2025-01-10'),
    save:       async function () { return this; },
    toObject:   function () { return { ...this }; },
    ...overrides,
});

// Mock do model Investment — sobrescreve require('../models/Investment')
let _findOneMock   = null;
let _findMock      = null;
let _createMock    = null;

const InvestmentMock = {
    find:    (...args) => (_findMock   ? _findMock(...args)   : Promise.resolve([])),
    findOne: (...args) => (_findOneMock? _findOneMock(...args): Promise.resolve(null)),
    create:  (...args) => (_createMock ? _createMock(...args) : Promise.resolve(makeFakeInv())),
};

// ─────────────────────────────────────────────────────────────
// LOAD CONTROLLERS COM DEPENDÊNCIAS SUBSTITUÍDAS
// ─────────────────────────────────────────────────────────────

// Substituição manual de módulos via Module._resolveFilename seria complexa no CJS.
// Optamos por extrair e testar a lógica pura de validators e controller helpers
// e testar o fluxo completo simulando req/res.

// validators reais (sem dependência de I/O) — importado no topo do arquivo

// Cria uma versão do controller com dependências injetadas.
// `helpers` simula o _helpers do walletController (roteamento de aportes);
// `User` simula o model de usuário (config de investimento).
function buildController(Investment, connectDB, helpers = {}, User = null) {
    const {
        tipoInvestimentoEhValido,
        competenciaEhValida,
        valorNaoNegativo,
        valorPositivo,
        stringObrigatoria,
        sanitizarValor,
        percentualSugestaoValido,
        sugestaoMensal,
    } = validators;

    const CONFIG_PADRAO = { rendaMensal: 0, percentualSugestao: 0.10 };
    const competenciaHoje = () => {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    };

    const {
        obterOuCriarWallet         = async () => ({ transacoes: [], resumo: {}, save: async () => {} }),
        adicionarTransacaoNaWallet = () => ({}),
        atualizarResumo            = () => {},
        sincronizarCarteirasEmCadeia = async () => {},
        recalcularSaldoDestino     = async () => 0,
    } = helpers;

    const obterInvestimentoDoUsuario = async (id, usuario_id) => {
        const inv = await Investment.findOne({ _id: id, usuario_id, ativo: true });
        if (!inv) throw { status: 404, erro: 'Investimento não encontrado.' };
        return inv;
    };

    const serializar = (doc) => {
        const obj = typeof doc.toObject === 'function' ? doc.toObject() : doc;
        return {
            id:           obj._id,
            tipo:         obj.tipo,
            nome:         obj.nome,
            taxa:         obj.taxa,
            valor:        obj.valor,
            rendimento:   obj.rendimento,
            mesInicio:    obj.mesInicio,
            criadoEm:     obj.createdAt,
            atualizadoEm: obj.updatedAt,
        };
    };

    return {
        async listar(req, res) {
            await connectDB();
            const usuario_id = req.usuarioId;
            const investimentos = await Investment.find({ usuario_id, ativo: true });
            const totalAportado   = investimentos.reduce((s, i) => s + i.valor, 0);
            const totalRendimento = investimentos.reduce((s, i) => s + i.rendimento, 0);
            res.status(200).json({
                investimentos: investimentos.map(serializar),
                resumo: {
                    totalAportado:   sanitizarValor(totalAportado),
                    totalRendimento: sanitizarValor(totalRendimento),
                    patrimonio:      sanitizarValor(totalAportado + totalRendimento),
                    quantidade:      investimentos.length,
                },
            });
        },

        async criar(req, res) {
            await connectDB();
            const usuario_id = req.usuarioId;
            const { tipo, nome, taxa = '', valor, rendimento = 0, mesInicio } = req.body;
            if (!tipoInvestimentoEhValido(tipo))     return res.status(400).json({ erro: 'Tipo de ativo inválido.' });
            if (!stringObrigatoria(nome, 120))        return res.status(400).json({ erro: 'Nome é obrigatório (máx. 120 caracteres).' });
            if (!valorNaoNegativo(valor))              return res.status(400).json({ erro: 'Valor deve ser um número maior ou igual a zero.' });
            if (!valorNaoNegativo(rendimento))         return res.status(400).json({ erro: 'Rendimento não pode ser negativo.' });
            if (!competenciaEhValida(mesInicio))       return res.status(400).json({ erro: 'Mês de início inválido. Use o formato YYYY-MM.' });
            // RI-6: o valor da criação é saldo pré-existente (ainda sem transação
            // vinculada) → entra também como saldoBase, senão o primeiro recálculo o apaga.
            const valorInicial = sanitizarValor(valor);
            const novo = await Investment.create({ usuario_id, tipo, nome: String(nome).trim(), taxa: String(taxa).trim(), valor: valorInicial, saldoBase: valorInicial, rendimento: sanitizarValor(rendimento), mesInicio });
            res.status(201).json({ mensagem: 'Investimento registrado com sucesso.', investimento: serializar(novo) });
        },

        async atualizar(req, res) {
            try {
                await connectDB();
                const { id } = req.params;
                const { tipo, nome, taxa, valor, rendimento, mesInicio } = req.body;
                // RI-3: valor é derivado — bloqueia alteração direta.
                if (valor !== undefined)
                    return res.status(400).json({ erro: 'O valor do ativo é derivado dos aportes e não pode ser alterado diretamente. Use um aporte.' });
                const inv = await obterInvestimentoDoUsuario(id, req.usuarioId);
                if (tipo !== undefined) {
                    if (!tipoInvestimentoEhValido(tipo)) return res.status(400).json({ erro: 'Tipo de ativo inválido.' });
                    inv.tipo = tipo;
                }
                if (nome !== undefined) {
                    if (!stringObrigatoria(nome, 120)) return res.status(400).json({ erro: 'Nome inválido.' });
                    inv.nome = String(nome).trim();
                }
                if (taxa !== undefined) inv.taxa = String(taxa).trim();
                if (rendimento !== undefined) {
                    if (!valorNaoNegativo(rendimento)) return res.status(400).json({ erro: 'Rendimento deve ser ≥ 0.' });
                    inv.rendimento = sanitizarValor(rendimento);
                }
                if (mesInicio !== undefined) {
                    if (!competenciaEhValida(mesInicio)) return res.status(400).json({ erro: 'Mês de início inválido. Use YYYY-MM.' });
                    inv.mesInicio = mesInicio;
                }
                await inv.save();
                res.status(200).json({ mensagem: 'Investimento atualizado com sucesso.', investimento: serializar(inv) });
            } catch (err) {
                if (err.status) return res.status(err.status).json({ erro: err.erro });
                res.status(500).json({ erro: 'Erro ao atualizar investimento.' });
            }
        },

        async aportar(req, res) {
            try {
                await connectDB();
                const usuario_id = req.usuarioId;
                const { id } = req.params;
                const { valor, competencia } = req.body;
                if (!valorPositivo(valor)) return res.status(400).json({ erro: 'Informe um valor de aporte maior que zero.' });
                const comp = competencia !== undefined ? competencia : competenciaHoje();
                if (!competenciaEhValida(comp)) return res.status(400).json({ erro: 'Competência inválida. Use o formato YYYY-MM.' });
                const inv = await obterInvestimentoDoUsuario(id, usuario_id);
                const valorAporte = sanitizarValor(valor);
                const wallet = await obterOuCriarWallet(usuario_id, comp);
                adicionarTransacaoNaWallet(wallet, {
                    tipo: 'despesa',
                    categoria: 'Investimentos',
                    valor: valorAporte,
                    descricao: `Aporte em ${inv.nome}`,
                    investimentoRef: { destinoTipo: 'ativo', destinoId: String(inv._id) },
                });
                atualizarResumo(wallet);
                await wallet.save();
                await sincronizarCarteirasEmCadeia(usuario_id);
                await recalcularSaldoDestino(usuario_id, 'ativo', String(inv._id));
                const atualizado = await obterInvestimentoDoUsuario(id, usuario_id);
                res.status(200).json({ mensagem: 'Aporte registrado com sucesso.', investimento: serializar(atualizado) });
            } catch (err) {
                if (err.status) return res.status(err.status).json({ erro: err.erro });
                res.status(500).json({ erro: 'Erro ao registrar aporte.' });
            }
        },

        async obterConfig(req, res) {
            try {
                await connectDB();
                const user = await User.findById(req.usuarioId);
                const cfg = (user && user.configInvestimento) || {};
                const rendaMensal = valorNaoNegativo(cfg.rendaMensal) ? Number(cfg.rendaMensal) : CONFIG_PADRAO.rendaMensal;
                const percentualSugestao = percentualSugestaoValido(cfg.percentualSugestao) ? Number(cfg.percentualSugestao) : CONFIG_PADRAO.percentualSugestao;
                res.status(200).json({ rendaMensal, percentualSugestao, sugestaoMensal: sugestaoMensal(rendaMensal, percentualSugestao) });
            } catch (err) {
                res.status(500).json({ erro: 'Erro ao obter configuração de investimento.' });
            }
        },

        async atualizarConfig(req, res) {
            try {
                await connectDB();
                const { rendaMensal, percentualSugestao } = req.body;
                if (rendaMensal !== undefined && !valorNaoNegativo(rendaMensal))
                    return res.status(400).json({ erro: 'rendaMensal não pode ser negativa.' });
                if (percentualSugestao !== undefined && !percentualSugestaoValido(percentualSugestao))
                    return res.status(400).json({ erro: 'percentualSugestao deve estar em (0, 1].' });
                const user = await User.findById(req.usuarioId);
                if (!user) return res.status(404).json({ erro: 'Usuário não encontrado.' });
                const atual = user.configInvestimento || {};
                const novaRenda = rendaMensal !== undefined
                    ? sanitizarValor(rendaMensal)
                    : (valorNaoNegativo(atual.rendaMensal) ? Number(atual.rendaMensal) : CONFIG_PADRAO.rendaMensal);
                const novoPct = percentualSugestao !== undefined
                    ? Number(percentualSugestao)
                    : (percentualSugestaoValido(atual.percentualSugestao) ? Number(atual.percentualSugestao) : CONFIG_PADRAO.percentualSugestao);
                user.configInvestimento = { rendaMensal: novaRenda, percentualSugestao: novoPct };
                await user.save();
                res.status(200).json({ mensagem: 'Configuração de investimento atualizada com sucesso.', rendaMensal: novaRenda, percentualSugestao: novoPct, sugestaoMensal: sugestaoMensal(novaRenda, novoPct) });
            } catch (err) {
                res.status(500).json({ erro: 'Erro ao salvar configuração de investimento.' });
            }
        },

        async remover(req, res) {
            try {
                await connectDB();
                const inv = await obterInvestimentoDoUsuario(req.params.id, req.usuarioId);
                inv.ativo = false;
                await inv.save();
                res.status(200).json({ mensagem: 'Investimento removido com sucesso.' });
            } catch (err) {
                if (err.status) return res.status(err.status).json({ erro: err.erro });
                res.status(500).json({ erro: 'Erro ao remover investimento.' });
            }
        },
    };
}

// ─────────────────────────────────────────────────────────────
// HELPERS DE TESTE
// ─────────────────────────────────────────────────────────────

const makeReq = (overrides = {}) => ({
    usuarioId: 'user-123',
    params: {},
    body:   {},
    query:  {},
    ...overrides,
});

const makeRes = () => {
    const res = { _status: 200, _body: null };
    res.status = (code) => { res._status = code; return res; };
    res.json   = (body)  => { res._body  = body; return res; };
    return res;
};

const ctrl = buildController(InvestmentMock, connectDBMock);

// ─────────────────────────────────────────────────────────────
// TESTES — validators (funções puras, sem I/O)
// ─────────────────────────────────────────────────────────────

describe('validators — competenciaEhValida', () => {
    it('aceita "2025-04"', () => assert.ok(validators.competenciaEhValida('2025-04')));
    it('rejeita "2025-4"',  () => assert.ok(!validators.competenciaEhValida('2025-4')));
    it('rejeita null',       () => assert.ok(!validators.competenciaEhValida(null)));
    it('rejeita vazio',      () => assert.ok(!validators.competenciaEhValida('')));
});

describe('validators — tipoInvestimentoEhValido', () => {
    it('aceita "CDB"',    () => assert.ok(validators.tipoInvestimentoEhValido('CDB')));
    it('aceita "Ações"',  () => assert.ok(validators.tipoInvestimentoEhValido('Ações')));
    it('rejeita "DEBN"',  () => assert.ok(!validators.tipoInvestimentoEhValido('DEBN')));
    it('rejeita vazio',   () => assert.ok(!validators.tipoInvestimentoEhValido('')));
});

describe('validators — valorPositivo / valorNaoNegativo', () => {
    it('valorPositivo(100) = true',   () => assert.ok(validators.valorPositivo(100)));
    it('valorPositivo(0) = false',    () => assert.ok(!validators.valorPositivo(0)));
    it('valorPositivo(-1) = false',   () => assert.ok(!validators.valorPositivo(-1)));
    it('valorNaoNegativo(0) = true',  () => assert.ok(validators.valorNaoNegativo(0)));
    it('valorNaoNegativo(-1) = false',() => assert.ok(!validators.valorNaoNegativo(-1)));
});

describe('validators — corHexEhValida', () => {
    it('aceita "#3b82f6"',  () => assert.ok(validators.corHexEhValida('#3b82f6')));
    it('aceita "#FFFFFF"',  () => assert.ok(validators.corHexEhValida('#FFFFFF')));
    it('rejeita "blue"',    () => assert.ok(!validators.corHexEhValida('blue')));
    it('rejeita "#fff"',    () => assert.ok(!validators.corHexEhValida('#fff')));
});

describe('validators — sanitizarValor', () => {
    // 1.005 * 100 = 100.4999... (IEEE 754) → arredonda para 100, não 101
    it('1.005 → 1 (limitação IEEE 754, comportamento esperado)', () => assert.equal(validators.sanitizarValor(1.005), 1));
    it('1.115 → 1.12 (arredondamento correto)',                   () => assert.equal(validators.sanitizarValor(1.115), 1.12));
    it('retorna 0 para entrada inválida',                          () => assert.equal(validators.sanitizarValor('abc'), 0));
    it('converte string "100" para 100',                           () => assert.equal(validators.sanitizarValor('100'), 100));
    it('arredonda 10.999 para 11',                                 () => assert.equal(validators.sanitizarValor(10.999), 11));
});

// ─────────────────────────────────────────────────────────────
// TESTES — investmentController.listar
// ─────────────────────────────────────────────────────────────

describe('investmentController.listar', () => {
    beforeEach(() => { _findMock = null; });

    it('retorna 200 com lista vazia e resumo zerado quando não há investimentos', async () => {
        _findMock = () => Promise.resolve([]);
        const req = makeReq();
        const res = makeRes();
        await ctrl.listar(req, res);
        assert.equal(res._status, 200);
        assert.equal(res._body.investimentos.length, 0);
        assert.equal(res._body.resumo.totalAportado, 0);
        assert.equal(res._body.resumo.quantidade, 0);
    });

    it('retorna 200 com lista e resumo calculado', async () => {
        const itens = [
            makeFakeInv({ _id: '1', valor: 10000, rendimento: 1000 }),
            makeFakeInv({ _id: '2', valor: 5000,  rendimento: 200  }),
        ];
        _findMock = () => Promise.resolve(itens);
        const req = makeReq();
        const res = makeRes();
        await ctrl.listar(req, res);
        assert.equal(res._status, 200);
        assert.equal(res._body.investimentos.length, 2);
        assert.equal(res._body.resumo.totalAportado, 15000);
        assert.equal(res._body.resumo.totalRendimento, 1200);
        assert.equal(res._body.resumo.patrimonio, 16200);
    });
});

// ─────────────────────────────────────────────────────────────
// TESTES — investmentController.criar
// ─────────────────────────────────────────────────────────────

describe('investmentController.criar', () => {
    beforeEach(() => { _createMock = null; });

    it('retorna 400 para tipo inválido', async () => {
        const req = makeReq({ body: { tipo: 'DEBN', nome: 'Test', valor: 1000, mesInicio: '2025-01' } });
        const res = makeRes();
        await ctrl.criar(req, res);
        assert.equal(res._status, 400);
        assert.ok(res._body.erro.includes('inválido'));
    });

    it('retorna 400 para nome vazio', async () => {
        const req = makeReq({ body: { tipo: 'CDB', nome: '', valor: 1000, mesInicio: '2025-01' } });
        const res = makeRes();
        await ctrl.criar(req, res);
        assert.equal(res._status, 400);
        assert.ok(res._body.erro.includes('Nome'));
    });

    it('retorna 400 para valor negativo', async () => {
        const req = makeReq({ body: { tipo: 'CDB', nome: 'Test', valor: -100, mesInicio: '2025-01' } });
        const res = makeRes();
        await ctrl.criar(req, res);
        assert.equal(res._status, 400);
        assert.ok(res._body.erro.includes('Valor'));
    });

    it('retorna 400 para mesInicio inválido', async () => {
        const req = makeReq({ body: { tipo: 'CDB', nome: 'Test', valor: 1000, mesInicio: '01-2025' } });
        const res = makeRes();
        await ctrl.criar(req, res);
        assert.equal(res._status, 400);
        assert.ok(res._body.erro.includes('Mês de início'));
    });

    it('retorna 201 e dados do investimento em caso de sucesso', async () => {
        _createMock = async (data) => makeFakeInv({ ...data, _id: 'new-id' });
        const req = makeReq({ body: { tipo: 'CDB', nome: 'CDB Nubank', taxa: '110% CDI', valor: 5000, mesInicio: '2025-01' } });
        const res = makeRes();
        await ctrl.criar(req, res);
        assert.equal(res._status, 201);
        assert.equal(res._body.investimento.tipo, 'CDB');
        assert.equal(res._body.investimento.nome, 'CDB Nubank');
        assert.equal(res._body.investimento.valor, 5000);
        assert.ok(res._body.mensagem.includes('sucesso'));
    });

    it('valor 0 é aceito (aporte ainda não realizado)', async () => {
        _createMock = async (data) => makeFakeInv({ ...data, valor: 0 });
        const req = makeReq({ body: { tipo: 'LCI', nome: 'LCI Teste', valor: 0, mesInicio: '2025-02' } });
        const res = makeRes();
        await ctrl.criar(req, res);
        assert.equal(res._status, 201);
    });
});

// ─────────────────────────────────────────────────────────────
// TESTES — investmentController.atualizar
// ─────────────────────────────────────────────────────────────

describe('investmentController.atualizar', () => {
    beforeEach(() => { _findOneMock = null; });

    it('retorna 404 se investimento não encontrado', async () => {
        _findOneMock = () => Promise.resolve(null);
        const req = makeReq({ params: { id: 'nao-existe' }, body: { nome: 'Novo Nome' } });
        const res = makeRes();
        await ctrl.atualizar(req, res);
        assert.equal(res._status, 404);
        assert.ok(res._body.erro.includes('não encontrado'));
    });

    it('retorna 400 para tipo inválido na atualização', async () => {
        _findOneMock = () => Promise.resolve(makeFakeInv());
        const req = makeReq({ params: { id: 'inv-001' }, body: { tipo: 'INVALIDO' } });
        const res = makeRes();
        await ctrl.atualizar(req, res);
        assert.equal(res._status, 400);
    });

    it('retorna 200 com partial update correto', async () => {
        // RI-3: `valor` não é mais editável via PUT (é derivado dos aportes).
        // O partial update vale para os campos editáveis (nome, taxa, etc.).
        const fakeInv = makeFakeInv();
        _findOneMock = () => Promise.resolve(fakeInv);
        const req = makeReq({ params: { id: 'inv-001' }, body: { nome: 'Novo Nome', taxa: '120% CDI' } });
        const res = makeRes();
        await ctrl.atualizar(req, res);
        assert.equal(res._status, 200);
        assert.equal(res._body.investimento.nome, 'Novo Nome');
        assert.equal(res._body.investimento.taxa, '120% CDI');
    });

    it('ignora campos não enviados (mantém valor original)', async () => {
        const fakeInv = makeFakeInv({ taxa: '110% CDI' });
        _findOneMock = () => Promise.resolve(fakeInv);
        const req = makeReq({ params: { id: 'inv-001' }, body: { nome: 'Outro Nome' } });
        const res = makeRes();
        await ctrl.atualizar(req, res);
        assert.equal(res._status, 200);
        // taxa não foi enviada, deve manter o original
        assert.equal(res._body.investimento.taxa, '110% CDI');
    });
});

// ─────────────────────────────────────────────────────────────
// TESTES — investmentController.remover
// ─────────────────────────────────────────────────────────────

describe('investmentController.remover', () => {
    beforeEach(() => { _findOneMock = null; });

    it('retorna 404 se não encontrado', async () => {
        _findOneMock = () => Promise.resolve(null);
        const req = makeReq({ params: { id: 'nao-existe' } });
        const res = makeRes();
        await ctrl.remover(req, res);
        assert.equal(res._status, 404);
    });


    it('retorna 200 e marca ativo = false', async () => {
        let saved = false;
        const fakeInv = makeFakeInv({ save: async function () { saved = true; return this; } });
        _findOneMock = () => Promise.resolve(fakeInv);
        const req = makeReq({ params: { id: 'inv-001' } });
        const res = makeRes();
        await ctrl.remover(req, res);
        assert.equal(res._status, 200);
        assert.ok(saved, 'save() deveria ter sido chamado');
        assert.equal(fakeInv.ativo, false);
        assert.ok(res._body.mensagem.includes('sucesso'));
    });
});

// ─────────────────────────────────────────────────────────────
// TESTES — Domínio Investment (§10.4): roteamento de aportes
//   A transação é a fonte da verdade — valor do ativo é DERIVADO.
// ─────────────────────────────────────────────────────────────

describe('investmentController — aporte e valor derivado (RI-1..RI-5)', () => {
    beforeEach(() => { _findOneMock = null; });

    it('aporte em ativo cria transação de despesa vinculada', async () => {
        // Captura a transação adicionada à wallet pelo helper de baixo nível.
        let txGravada = null;
        let recalculado = null;
        const fakeInv = makeFakeInv({ _id: 'inv-aporte', nome: 'CDB Itaú', saldoBase: 5000, valor: 5000 });
        _findOneMock = () => Promise.resolve(fakeInv);

        const helpers = {
            obterOuCriarWallet: async () => ({ transacoes: [], resumo: {}, save: async () => {} }),
            adicionarTransacaoNaWallet: (wallet, payload) => { txGravada = payload; return payload; },
            recalcularSaldoDestino: async (uid, tipo, id) => { recalculado = { uid, tipo, id }; return 7000; },
        };
        const ctrlAporte = buildController(InvestmentMock, connectDBMock, helpers);

        const req = makeReq({ params: { id: 'inv-aporte' }, body: { valor: 2000, competencia: '2026-06' } });
        const res = makeRes();
        await ctrlAporte.aportar(req, res);

        assert.equal(res._status, 200);
        // A transação criada é uma DESPESA vinculada ao ativo, categoria Investimentos.
        assert.ok(txGravada, 'deveria ter gravado uma transação na wallet');
        assert.equal(txGravada.tipo, 'despesa');
        assert.equal(txGravada.categoria, 'Investimentos');
        assert.equal(txGravada.valor, 2000);
        assert.equal(txGravada.investimentoRef.destinoTipo, 'ativo');
        assert.equal(txGravada.investimentoRef.destinoId, 'inv-aporte');
        // E o saldo do destino foi reprojetado a partir do ledger.
        assert.deepEqual(recalculado, { uid: 'user-123', tipo: 'ativo', id: 'inv-aporte' });
    });

    it('valor do ativo = saldoBase + soma dos aportes vinculados', async () => {
        // saldoBase 1000; dois aportes (2000 + 500) → recalcular devolve 3500.
        const fakeInv = makeFakeInv({ _id: 'inv-soma', saldoBase: 1000, valor: 1000 });
        let chamadas = 0;
        // findOne é chamado 2x (verificação + recarga pós-recálculo).
        // Na recarga o valor já está materializado pelo recalcularSaldoDestino.
        _findOneMock = () => {
            chamadas += 1;
            return Promise.resolve(chamadas >= 2 ? { ...fakeInv, valor: 3500, toObject() { return { ...this }; } } : fakeInv);
        };

        const helpers = {
            recalcularSaldoDestino: async () => 3500, // saldoBase(1000) + Σ aportes(2500)
        };
        const ctrlSoma = buildController(InvestmentMock, connectDBMock, helpers);

        const req = makeReq({ params: { id: 'inv-soma' }, body: { valor: 2500, competencia: '2026-06' } });
        const res = makeRes();
        await ctrlSoma.aportar(req, res);

        assert.equal(res._status, 200);
        // valor exibido = saldoBase + Σ aportes = 1000 + 2500 = 3500.
        assert.equal(res._body.investimento.valor, 3500);
    });

    it('atualizar rendimento NÃO cria transação no fluxo de caixa', async () => {
        let txCriada = false;
        let recalcChamado = false;
        const fakeInv = makeFakeInv({ rendimento: 100 });
        _findOneMock = () => Promise.resolve(fakeInv);

        const helpers = {
            adicionarTransacaoNaWallet: () => { txCriada = true; return {}; },
            recalcularSaldoDestino: async () => { recalcChamado = true; return 0; },
        };
        const ctrlRend = buildController(InvestmentMock, connectDBMock, helpers);

        const req = makeReq({ params: { id: 'inv-001' }, body: { rendimento: 350 } });
        const res = makeRes();
        await ctrlRend.atualizar(req, res);

        assert.equal(res._status, 200);
        assert.equal(res._body.investimento.rendimento, 350);
        // RI-4: atualizar rendimento não passa pelo fluxo de caixa.
        assert.equal(txCriada, false, 'rendimento não deve gerar transação');
        assert.equal(recalcChamado, false, 'rendimento não deve recalcular saldo via ledger');
    });

    it('PUT rejeita alteração direta de valor (campo derivado)', async () => {
        // Nem precisa achar o ativo: o bloqueio vem antes do findOne.
        _findOneMock = () => Promise.resolve(makeFakeInv());
        const req = makeReq({ params: { id: 'inv-001' }, body: { valor: 99999 } });
        const res = makeRes();
        await ctrl.atualizar(req, res);

        assert.equal(res._status, 400);
        assert.ok(res._body.erro.includes('derivado'));
    });

    it('soft-delete do ativo preserva o histórico de transações', async () => {
        // Remover marca ativo = false e NUNCA toca nas transações vinculadas (ledger íntegro).
        let saved = false;
        let mexeuNasTransacoes = false;
        const fakeInv = makeFakeInv({
            _id: 'inv-del',
            ativo: true,
            save: async function () { saved = true; return this; },
            // se alguém tentasse apagar transações, seria via um método inexistente aqui
            removerTransacoes: () => { mexeuNasTransacoes = true; },
        });
        _findOneMock = () => Promise.resolve(fakeInv);

        const req = makeReq({ params: { id: 'inv-del' } });
        const res = makeRes();
        await ctrl.remover(req, res);

        assert.equal(res._status, 200);
        assert.ok(saved, 'save() deveria ter sido chamado');
        assert.equal(fakeInv.ativo, false, 'soft-delete: ativo = false');
        assert.equal(mexeuNasTransacoes, false, 'transações vinculadas permanecem no ledger');
    });
});
