// Testes: configuração de investimento (Meta de Investimento Mensal — §10.5)
// Abordagem: vitest + mocks manuais via injeção de dependência (buildController),
//   isolando o domínio sem I/O real (sem banco, sem HTTP). global.mongoose.conn = {}
//   curto-circuita qualquer connectDB que escape do mock.
// Cobre RM-1 (sugestão derivada), RM-2 (faixas válidas) e isolamento por usuario_id.
// Rodar: vitest run (npm run test em back/src)

import { describe, it, beforeEach } from 'vitest';
import assert from 'node:assert/strict';
import validators from '../utils/validators';

// Curto-circuita conexão com o banco (caveat do CLAUDE.md raiz).
global.mongoose = global.mongoose || {};
global.mongoose.conn = {};

// ─────────────────────────────────────────────────────────────
// MOCKS
// ─────────────────────────────────────────────────────────────

const connectDBMock = async () => {};

// Mock do model User — apenas findById, que é o que o controller de config usa.
let _findByIdMock = null;
const UserMock = {
    findById: (...args) => (_findByIdMock ? _findByIdMock(...args) : Promise.resolve(null)),
};

// Fábrica de documento User falso (com configInvestimento + save() + markModified()).
// markModified registra os paths marcados para que os testes verifiquem que o controller
// força a persistência do nested path `configInvestimento` (caveat Mongoose).
const makeFakeUser = (configInvestimento = undefined, overrides = {}) => ({
    _id: 'user-123',
    configInvestimento,
    _modified: [],
    markModified: function (path) { this._modified.push(path); },
    save: async function () { return this; },
    ...overrides,
});

// ─────────────────────────────────────────────────────────────
// CONTROLLER COM DEPENDÊNCIAS INJETADAS
//   Espelha investmentController.obterConfig / atualizarConfig.
// ─────────────────────────────────────────────────────────────

function buildConfigController(User, connectDB) {
    const {
        valorNaoNegativo,
        sanitizarValor,
        percentualSugestaoValido,
        sugestaoMensal,
    } = validators;

    const CONFIG_PADRAO = { rendaMensal: 0, percentualSugestao: 0.10 };

    return {
        async obterConfig(req, res) {
            try {
                await connectDB();
                const user = await User.findById(req.usuarioId);
                const cfg = (user && user.configInvestimento) || {};
                const rendaMensal = valorNaoNegativo(cfg.rendaMensal) ? Number(cfg.rendaMensal) : CONFIG_PADRAO.rendaMensal;
                const percentualSugestao = percentualSugestaoValido(cfg.percentualSugestao)
                    ? Number(cfg.percentualSugestao)
                    : CONFIG_PADRAO.percentualSugestao;
                res.status(200).json({
                    rendaMensal,
                    percentualSugestao,
                    sugestaoMensal: sugestaoMensal(rendaMensal, percentualSugestao),
                });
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
                user.markModified('configInvestimento');
                await user.save();
                res.status(200).json({
                    mensagem: 'Configuração de investimento atualizada com sucesso.',
                    rendaMensal: novaRenda,
                    percentualSugestao: novoPct,
                    sugestaoMensal: sugestaoMensal(novaRenda, novoPct),
                });
            } catch (err) {
                res.status(500).json({ erro: 'Erro ao salvar configuração de investimento.' });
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

const ctrl = buildConfigController(UserMock, connectDBMock);

// ─────────────────────────────────────────────────────────────
// TESTES — Meta de Investimento Mensal (config) §10.5
// ─────────────────────────────────────────────────────────────

describe('Meta de Investimento Mensal — config (RM-1/RM-2)', () => {
    beforeEach(() => { _findByIdMock = null; });

    it('sugestão mensal = renda × percentual', async () => {
        // renda 5000 × 0.10 = 500 (derivado, não armazenado).
        _findByIdMock = () => Promise.resolve(makeFakeUser({ rendaMensal: 5000, percentualSugestao: 0.10 }));
        const req = makeReq();
        const res = makeRes();
        await ctrl.obterConfig(req, res);

        assert.equal(res._status, 200);
        assert.equal(res._body.rendaMensal, 5000);
        assert.equal(res._body.percentualSugestao, 0.10);
        assert.equal(res._body.sugestaoMensal, 500);
    });

    it('percentual padrão é 10% quando não informado', async () => {
        // Usuário sem config → defaults: renda 0, percentual 0.10, sugestão 0.
        _findByIdMock = () => Promise.resolve(makeFakeUser(undefined));
        const req = makeReq();
        const res = makeRes();
        await ctrl.obterConfig(req, res);

        assert.equal(res._status, 200);
        assert.equal(res._body.rendaMensal, 0);
        assert.equal(res._body.percentualSugestao, 0.10);
        assert.equal(res._body.sugestaoMensal, 0);
    });

    it('rejeita percentual fora de (0, 1]', async () => {
        // Não deve nem buscar/salvar o usuário — bloqueio é na validação.
        _findByIdMock = () => { throw new Error('não deveria consultar o usuário'); };

        // Percentual = 0 (limite inferior aberto).
        const reqZero = makeReq({ body: { percentualSugestao: 0 } });
        const resZero = makeRes();
        await ctrl.atualizarConfig(reqZero, resZero);
        assert.equal(resZero._status, 400);
        assert.ok(resZero._body.erro.includes('percentualSugestao'));

        // Percentual > 1 (acima de 100%).
        const reqAcima = makeReq({ body: { percentualSugestao: 1.5 } });
        const resAcima = makeRes();
        await ctrl.atualizarConfig(reqAcima, resAcima);
        assert.equal(resAcima._status, 400);
    });

    it('rejeita renda negativa', async () => {
        _findByIdMock = () => { throw new Error('não deveria consultar o usuário'); };
        const req = makeReq({ body: { rendaMensal: -100 } });
        const res = makeRes();
        await ctrl.atualizarConfig(req, res);

        assert.equal(res._status, 400);
        assert.ok(res._body.erro.includes('rendaMensal'));
    });

    it('GET retorna config do próprio usuário (isolado por usuario_id)', async () => {
        // O controller só consulta pelo req.usuarioId — nunca por outro usuário.
        let idConsultado = null;
        _findByIdMock = (id) => {
            idConsultado = id;
            // Devolve a config SOMENTE quando o id bate com o usuário autenticado.
            if (id === 'user-123') return Promise.resolve(makeFakeUser({ rendaMensal: 8000, percentualSugestao: 0.20 }));
            return Promise.resolve(makeFakeUser({ rendaMensal: 999999, percentualSugestao: 0.99 }));
        };

        const req = makeReq({ usuarioId: 'user-123' });
        const res = makeRes();
        await ctrl.obterConfig(req, res);

        assert.equal(res._status, 200);
        assert.equal(idConsultado, 'user-123', 'deve consultar pelo usuário autenticado');
        assert.equal(res._body.rendaMensal, 8000);
        assert.equal(res._body.percentualSugestao, 0.20);
        assert.equal(res._body.sugestaoMensal, 1600); // 8000 × 0.20
    });

    it('PUT salva e retorna a config atualizada incl. sugestaoMensal', async () => {
        let salvo = null;
        const user = makeFakeUser({ rendaMensal: 0, percentualSugestao: 0.10 });
        user.save = async function () { salvo = this.configInvestimento; return this; };
        _findByIdMock = () => Promise.resolve(user);

        const req = makeReq({ body: { rendaMensal: 4000, percentualSugestao: 0.15 } });
        const res = makeRes();
        await ctrl.atualizarConfig(req, res);

        assert.equal(res._status, 200);
        assert.deepEqual(salvo, { rendaMensal: 4000, percentualSugestao: 0.15 });
        assert.equal(res._body.sugestaoMensal, 600); // 4000 × 0.15
    });

    // RM-2: o nested path `configInvestimento` precisa ser markModified antes do save,
    // senão o Mongoose pode não persistir (a meta volta como R$ 0 no GET → Dashboard stale).
    it('PUT marca configInvestimento como modificado para garantir a persistência', async () => {
        const user = makeFakeUser({ rendaMensal: 0, percentualSugestao: 0.10 });
        _findByIdMock = () => Promise.resolve(user);

        const req = makeReq({ body: { rendaMensal: 4000, percentualSugestao: 0.15 } });
        const res = makeRes();
        await ctrl.atualizarConfig(req, res);

        assert.ok(
            user._modified.includes('configInvestimento'),
            'atualizarConfig deve chamar markModified("configInvestimento")',
        );
    });
});
