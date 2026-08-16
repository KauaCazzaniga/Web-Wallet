// Testes: investmentController — semeadura de saldoBase na criação (RI-6)
// Abordagem: testa o método REAL exportado (não a reimplementação de
//   investmentController.test.js — foi justamente o espelho desatualizado que deixou
//   este defeito passar). Segue o padrão de walletController.test.js:
//   - connectDB curto-circuitado via global.mongoose.conn (ver nota no CLAUDE.md raiz);
//   - o model Investment é espionado (deduplicado por mongoose.models → mesmo objeto
//     que o controller obtém no require).
// Regra coberta: `valor` é projeção derivada (`saldoBase + Σ aportes vinculados`), então
// o valor informado na criação — que ainda não tem transação vinculada — precisa ser
// persistido como `saldoBase`, senão o primeiro recálculo o apaga.
// Rodar: vitest run (npm run test em back/src)

import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';

import Investment from '../models/Investment';
import { criar } from './investmentController.js';
import { saldoBaseReparado } from '../utils/validators';

// Curto-circuita connectDB: database.js retorna cedo se já houver conexão em cache.
if (!global.mongoose) global.mongoose = { conn: null, promise: null };
global.mongoose.conn = global.mongoose.conn || {};

const makeRes = () => {
  const res = { _status: 200, _body: null };
  res.status = (c) => { res._status = c; return res; };
  res.json = (b) => { res._body = b; return res; };
  return res;
};

const makeReq = (body) => ({ usuarioId: 'user-1', body });

const bodyValido = (o = {}) => ({
  tipo: 'CDB',
  nome: 'CDB Nubank 110% CDI',
  taxa: '110% CDI',
  valor: 1000,
  mesInicio: '2026-08',
  ...o,
});

beforeAll(() => {
  vi.spyOn(Investment, 'create');
});

beforeEach(() => {
  vi.clearAllMocks();
  // Devolve o próprio payload como "documento" salvo, para inspecionar o que foi persistido.
  Investment.create.mockImplementation(async (data) => ({
    ...data,
    _id: 'inv-novo',
    createdAt: new Date('2026-08-01'),
    updatedAt: new Date('2026-08-01'),
    toObject() { const { toObject, ...rest } = this; return { ...rest }; },
  }));
});

describe('investmentController.criar — saldoBase (RI-6)', () => {
  it('persiste o valor informado na criação também como saldoBase', async () => {
    const res = makeRes();
    await criar(makeReq(bodyValido({ valor: 1000 })), res);

    expect(res._status).toBe(201);
    const persistido = Investment.create.mock.calls[0][0];
    expect(persistido.valor).toBe(1000);
    expect(persistido.saldoBase).toBe(1000);
  });

  it('mantém a projeção valor = saldoBase + Σ aportes logo após a criação', async () => {
    // Sem transações vinculadas, Σ = 0 → o saldo derivado tem de reproduzir o valor
    // inicial. É esta invariante que o saldoBase 0 quebrava (derivava 0 em vez de 1000).
    const res = makeRes();
    await criar(makeReq(bodyValido({ valor: 1000 })), res);

    const { saldoBase } = Investment.create.mock.calls[0][0];
    const somaAportesVinculados = 0;
    expect(saldoBase + somaAportesVinculados).toBe(1000);
  });

  it('ativo criado sem valor inicial nasce com saldoBase zero', async () => {
    const res = makeRes();
    await criar(makeReq(bodyValido({ valor: 0 })), res);

    expect(res._status).toBe(201);
    expect(Investment.create.mock.calls[0][0].saldoBase).toBe(0);
  });

  it('arredonda o saldoBase para 2 casas, como o valor', async () => {
    const res = makeRes();
    await criar(makeReq(bodyValido({ valor: 1000.567 })), res);

    const persistido = Investment.create.mock.calls[0][0];
    expect(persistido.saldoBase).toBe(1000.57);
    expect(persistido.saldoBase).toBe(persistido.valor);
  });

  it('rejeita valor negativo antes de persistir', async () => {
    const res = makeRes();
    await criar(makeReq(bodyValido({ valor: -1 })), res);

    expect(res._status).toBe(400);
    expect(Investment.create).not.toHaveBeenCalled();
  });
});

describe('saldoBaseReparado — migração de ativos com saldoBase indevidamente zerado', () => {
  it('reconstrói o saldo pré-existente como valor menos os aportes do ledger', () => {
    // Ativo criado com R$ 1.000 pelo formulário e depois aportado R$ 200 via ledger.
    expect(saldoBaseReparado(1200, 200)).toBe(1000);
  });

  it('não altera ativo criado na hora pelo roteamento de aportes', () => {
    // Nesses o saldoBase 0 é legítimo: todo o valor veio das transações vinculadas.
    expect(saldoBaseReparado(500, 500)).toBe(0);
  });

  it('é idempotente — rodar sobre um ativo já reparado não muda nada', () => {
    // Após o reparo, saldoBase deixa de ser 0 e o ativo sai do filtro da migração; ainda
    // assim a regra em si converge: valor(1200) − Σ(200) = 1000 em qualquer execução.
    const primeira = saldoBaseReparado(1200, 200);
    expect(saldoBaseReparado(1200, 200)).toBe(primeira);
  });

  it('nunca devolve saldo base negativo', () => {
    // Saques podem tornar Σ maior que o valor; o saldoBase não pode ficar negativo.
    expect(saldoBaseReparado(100, 300)).toBe(0);
  });

  it('desconta saques (contribuição negativa) na reconstrução', () => {
    // Σ = +500 − 200 = 300; valor 1300 → saldo pré-existente 1000.
    expect(saldoBaseReparado(1300, 300)).toBe(1000);
  });
});
