// Testes: investmentController — rendimento derivado (RR-1, RR-1.1, RR-7, RR-8)
// Abordagem: testa os métodos REAIS exportados (padrão de investmentController.saldoBase),
//   não a reimplementação de investmentController.test.js.
//   - connectDB curto-circuitado via global.mongoose.conn (ver nota no CLAUDE.md raiz);
//   - Investment e Wallet são espionados (deduplicados por mongoose.models);
//   - o BCB entra por `bcbService._deps`, nunca pela rede.
// Rodar: vitest run (npm run test em back/src)

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

import Investment from '../models/Investment';
import Wallet from '../models/Wallet';
import Lancamento from '../models/Lancamento';
// O motor só roda descongelado (RP-12): a suíte desliga o interruptor pela ponte CJS.
import deps from './pluggy.testdeps.js';
// Ponte CJS: o controller consome o bcbService via require — espiar o objeto importado
// por ESM não interceptaria nada (ver investmentController.testdeps.js).
import bcbService from './investmentController.testdeps.js';
import { listar, atualizar, criar } from './investmentController.js';

// Curto-circuita connectDB: database.js retorna cedo se já houver conexão em cache.
if (!global.mongoose) global.mongoose = { conn: null, promise: null };
global.mongoose.conn = global.mongoose.conn || {};

const OID_ATIVO = 'b2b2b2b2b2b2b2b2b2b2b2b2';
const HOJE = new Date('2026-08-19T12:00:00.000Z');
const dia = (iso) => new Date(`${iso}T00:00:00.000Z`);

// ── Séries sintéticas (uma taxa diária realista, um ponto por dia) ─────────────
const CDI_DIARIO = 0.051660;

const serieDiaria = (inicioIso, quantidade) => {
  const pontos = [];
  const base = dia(inicioIso);
  for (let i = 0; i < quantidade; i += 1) {
    pontos.push({
      data: new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + i)),
      valor: CDI_DIARIO,
    });
  }
  return pontos;
};

/** Série que vai de 01/01/2024 até 18/08/2026 — cobre "ativo antigo" com folga. */
const CDI = serieDiaria('2024-01-01', 961);

// ── Dublês ────────────────────────────────────────────────────────────────────

const makeInv = (o = {}) => ({
  _id: OID_ATIVO,
  usuario_id: 'a1a1a1a1a1a1a1a1a1a1a1a1',
  tipo: 'CDB',
  nome: 'CDB Inter',
  taxa: '110% CDI',
  valor: 5000,
  saldoBase: 5000,
  rendimento: 0,
  rendimentoLiquido: 0,
  rendimentoAtualizadoEm: null,
  mesInicio: '2026-01',
  ativo: true,
  createdAt: dia('2026-01-01'),
  updatedAt: dia('2026-01-01'),
  saveCount: 0,
  async save() { this.saveCount += 1; return this; },
  toObject() { const { toObject, save, saveCount, ...rest } = this; return { ...rest }; },
  ...o,
});

const makeRes = () => {
  const res = { _status: 200, _body: null };
  res.status = (c) => { res._status = c; return res; };
  res.json = (b) => { res._body = b; return res; };
  return res;
};

// O arquivo e o ledger são lidos com `.lean()`.
const makeFindResult = (arr = []) => ({ lean: async () => arr.slice() });

const depsOriginais = { ...bcbService._deps };

let seriesEntregues;

// Os espiões nascem a cada teste (e não em `beforeAll`) porque o `afterEach` restaura os
// módulos reais — sem isso o segundo teste do arquivo já encontraria `find` sem mock.
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(HOJE);

  vi.spyOn(Investment, 'find').mockImplementation(() => ({ sort: async () => [] }));
  vi.spyOn(Investment, 'findOne').mockResolvedValue(null);
  vi.spyOn(Investment, 'create').mockImplementation(async (d) => makeInv({ ...d, _id: 'novo' }));
  vi.spyOn(Wallet, 'find').mockImplementation(() => makeFindResult([]));
  vi.spyOn(Lancamento, 'find').mockImplementation(() => makeFindResult([]));
  deps.configInvestimentos.INVESTIMENTOS_CONGELADOS = false;

  // O serviço entrega as séries direto, sem tocar em RateSeries nem na rede.
  seriesEntregues = { cdi: CDI, selic: [], ipca: [], poupanca: [], calendario: CDI, sincronizadoEm: dia('2026-08-19') };
  vi.spyOn(bcbService, 'obterSeriesParaCalculo').mockImplementation(async () => seriesEntregues);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  deps.configInvestimentos.INVESTIMENTOS_CONGELADOS = true;
  Object.assign(bcbService._deps, depsOriginais);
});

// ─────────────────────────────────────────────────────────────
// RR-1 — derivado manda
// ─────────────────────────────────────────────────────────────

describe('RR-1 — rendimento derivado é read-only', () => {
  it('PUT com rendimento em ativo de taxa reconhecida responde 400', async () => {
    const inv = makeInv({ taxa: '110% CDI' });
    Investment.findOne.mockResolvedValue(inv);

    const res = makeRes();
    await atualizar({ usuarioId: 'a1a1a1a1a1a1a1a1a1a1a1a1', params: { id: OID_ATIVO }, body: { rendimento: 999 } }, res);

    expect(res._status).toBe(400);
    expect(inv.saveCount).toBe(0);
  });

  it('PUT com rendimento em ativo "Variável" responde 200 e grava o valor informado', async () => {
    const inv = makeInv({ taxa: 'Variável', tipo: 'Outro' });
    Investment.findOne.mockResolvedValue(inv);

    const res = makeRes();
    await atualizar({ usuarioId: 'a1a1a1a1a1a1a1a1a1a1a1a1', params: { id: OID_ATIVO }, body: { rendimento: 250 } }, res);

    expect(res._status).toBe(200);
    expect(inv.rendimento).toBe(250);
  });

  it('a taxa avaliada é a resultante: trocar para uma taxa reconhecida no mesmo PUT já bloqueia', async () => {
    const inv = makeInv({ taxa: 'Variável', tipo: 'Outro' });
    Investment.findOne.mockResolvedValue(inv);

    const res = makeRes();
    await atualizar({ usuarioId: 'a1a1a1a1a1a1a1a1a1a1a1a1', params: { id: OID_ATIVO }, body: { taxa: '110% CDI', rendimento: 999 } }, res);

    expect(res._status).toBe(400);
  });

  it('POST com rendimento e taxa reconhecida responde 400', async () => {
    const res = makeRes();
    await criar({
      usuarioId: 'a1a1a1a1a1a1a1a1a1a1a1a1',
      body: { tipo: 'CDB', nome: 'CDB Inter', taxa: '110% CDI', valor: 1000, rendimento: 500, mesInicio: '2026-08' },
    }, res);

    expect(res._status).toBe(400);
    expect(Investment.create).not.toHaveBeenCalled();
  });

  it('POST com rendimento e taxa não interpretável é aceito', async () => {
    Investment.create.mockImplementation(async (d) => makeInv({ ...d, _id: 'novo' }));

    const res = makeRes();
    await criar({
      usuarioId: 'a1a1a1a1a1a1a1a1a1a1a1a1',
      body: { tipo: 'Ações', nome: 'PETR4', taxa: 'Variável', valor: 1000, rendimento: 500, mesInicio: '2026-08' },
    }, res);

    expect(res._status).toBe(201);
    expect(Investment.create.mock.calls[0][0].rendimento).toBe(500);
  });

  it('POST sem rendimento no body continua funcionando com taxa reconhecida', async () => {
    // O formulário atual não envia rendimento — a rejeição não pode quebrar a UI existente.
    Investment.create.mockImplementation(async (d) => makeInv({ ...d, _id: 'novo' }));

    const res = makeRes();
    await criar({
      usuarioId: 'a1a1a1a1a1a1a1a1a1a1a1a1',
      body: { tipo: 'CDB', nome: 'CDB Inter', taxa: '110% CDI', valor: 1000, mesInicio: '2026-08' },
    }, res);

    expect(res._status).toBe(201);
  });

  it('trocar a taxa invalida o carimbo de frescor para a curva nova valer já', async () => {
    const inv = makeInv({ rendimentoAtualizadoEm: dia('2026-08-19') });
    Investment.findOne.mockResolvedValue(inv);

    await atualizar({ usuarioId: 'a1a1a1a1a1a1a1a1a1a1a1a1', params: { id: OID_ATIVO }, body: { taxa: '130% CDI' } }, makeRes());

    expect(inv.rendimentoAtualizadoEm).toBe(null);
  });
});

// ─────────────────────────────────────────────────────────────
// RR-1.1 — o acumulado é reconstruído pela curva
// ─────────────────────────────────────────────────────────────

describe('RR-1.1 — ativo antigo reconstrói o acumulado sem nenhum campo informado', () => {
  it('CDB aberto há dois anos rende os dois anos a partir do saldoBase', async () => {
    // Nenhum `rendimentoBase` existe: o saldoBase rende desde o dia 1 do mesInicio.
    const inv = makeInv({ mesInicio: '2024-06', saldoBase: 5000, valor: 5000, rendimento: 0 });
    Investment.find.mockImplementation(() => ({ sort: async () => [inv] }));

    const res = makeRes();
    await listar({ usuarioId: 'a1a1a1a1a1a1a1a1a1a1a1a1' }, res);

    const serializado = res._body.investimentos[0];
    expect(serializado.rendimento).toBeGreaterThan(1500); // ~2,2 anos a ~15,3% a.a.
    expect(serializado.rendimentoCalculado).toBe(true);
    expect(serializado.indexador).toBe('CDI');
  });

  it('o líquido fica abaixo do bruto e ambos vão para o resumo', async () => {
    const inv = makeInv({ mesInicio: '2024-06', saldoBase: 5000, valor: 5000 });
    Investment.find.mockImplementation(() => ({ sort: async () => [inv] }));

    const res = makeRes();
    await listar({ usuarioId: 'a1a1a1a1a1a1a1a1a1a1a1a1' }, res);

    const { investimentos, resumo } = res._body;
    expect(investimentos[0].rendimentoLiquido).toBeLessThan(investimentos[0].rendimento);
    expect(investimentos[0].rendimentoLiquido).toBeGreaterThan(0);
    expect(resumo.totalRendimento).toBe(investimentos[0].rendimento);
    expect(resumo.totalRendimentoLiquido).toBe(investimentos[0].rendimentoLiquido);
    // Patrimônio segue no bruto (decisão de produto nº 2). Comparação com 2 casas porque
    // o controller arredonda a soma — somar os dois floats crus daria 7917.139999999999.
    expect(resumo.patrimonio).toBeCloseTo(resumo.totalAportado + resumo.totalRendimento, 2);
  });

  it('LCI acumula bruto igual ao líquido — isenta de IR', async () => {
    const inv = makeInv({ tipo: 'LCI', taxa: '95% CDI', mesInicio: '2025-01' });
    Investment.find.mockImplementation(() => ({ sort: async () => [inv] }));

    const res = makeRes();
    await listar({ usuarioId: 'a1a1a1a1a1a1a1a1a1a1a1a1' }, res);

    const serializado = res._body.investimentos[0];
    expect(serializado.rendimento).toBeGreaterThan(0);
    expect(serializado.rendimentoLiquido).toBe(serializado.rendimento);
  });

  it('aporte do ledger rende a partir da própria data, somando ao saldoBase', async () => {
    const semAporte = makeInv({ mesInicio: '2026-01' });
    const comAporte = makeInv({ mesInicio: '2026-01' });

    Investment.find.mockImplementation(() => ({ sort: async () => [semAporte] }));
    await listar({ usuarioId: 'a1a1a1a1a1a1a1a1a1a1a1a1' }, makeRes());

    Wallet.find.mockImplementation(() => makeFindResult([{
      usuario_id: 'a1a1a1a1a1a1a1a1a1a1a1a1',
      transacoes: [{
        _id: 't1', tipo: 'despesa', categoria: 'Investimentos', valor: 5000,
        data_hora: dia('2026-02-01'), deletadoEm: null,
        investimentoRef: { destinoTipo: 'ativo', destinoId: OID_ATIVO },
      }],
    }]));
    Investment.find.mockImplementation(() => ({ sort: async () => [comAporte] }));
    await listar({ usuarioId: 'a1a1a1a1a1a1a1a1a1a1a1a1' }, makeRes());

    expect(comAporte.rendimento).toBeGreaterThan(semAporte.rendimento);
  });
});

// ─────────────────────────────────────────────────────────────
// RR-7 — frescor e idempotência
// ─────────────────────────────────────────────────────────────

describe('RR-7 — frescor e idempotência do recálculo', () => {
  it('segundo GET no mesmo dia não regrava o ativo', async () => {
    const inv = makeInv({ mesInicio: '2026-01' });
    Investment.find.mockImplementation(() => ({ sort: async () => [inv] }));

    await listar({ usuarioId: 'a1a1a1a1a1a1a1a1a1a1a1a1' }, makeRes());
    expect(inv.saveCount).toBe(1);
    const primeiro = inv.rendimento;

    await listar({ usuarioId: 'a1a1a1a1a1a1a1a1a1a1a1a1' }, makeRes());
    expect(inv.saveCount).toBe(1);
    expect(inv.rendimento).toBe(primeiro);
  });

  it('ativo já em dia nem varre as carteiras', async () => {
    const inv = makeInv({ rendimentoAtualizadoEm: dia('2026-08-19') });
    Investment.find.mockImplementation(() => ({ sort: async () => [inv] }));

    await listar({ usuarioId: 'a1a1a1a1a1a1a1a1a1a1a1a1' }, makeRes());

    // A varredura de Wallet é o custo caro da leitura: não pode acontecer à toa.
    expect(Wallet.find).not.toHaveBeenCalled();
    expect(inv.saveCount).toBe(0);
  });

  it('ativo desatualizado desde ontem recalcula', async () => {
    const inv = makeInv({ mesInicio: '2026-01', rendimentoAtualizadoEm: dia('2026-08-17') });
    Investment.find.mockImplementation(() => ({ sort: async () => [inv] }));

    await listar({ usuarioId: 'a1a1a1a1a1a1a1a1a1a1a1a1' }, makeRes());

    expect(inv.saveCount).toBe(1);
    expect(inv.rendimentoAtualizadoEm).toEqual(HOJE);
  });

  it('carteira só de ativos manuais não busca série nem varre carteiras', async () => {
    const inv = makeInv({ tipo: 'Ações', taxa: 'Variável', rendimento: 123 });
    Investment.find.mockImplementation(() => ({ sort: async () => [inv] }));

    const res = makeRes();
    await listar({ usuarioId: 'a1a1a1a1a1a1a1a1a1a1a1a1' }, res);

    expect(bcbService.obterSeriesParaCalculo).not.toHaveBeenCalled();
    expect(Wallet.find).not.toHaveBeenCalled();
    expect(res._body.investimentos[0].rendimento).toBe(123);
    expect(res._body.investimentos[0].rendimentoCalculado).toBe(false);
    expect(res._body.investimentos[0].indexador).toBe(null);
  });
});

// ─────────────────────────────────────────────────────────────
// RR-8 — degradação graciosa
// ─────────────────────────────────────────────────────────────

describe('RR-8 — nenhuma falha externa derruba a carteira', () => {
  it('BCB caído responde 200 com o último rendimento persistido', async () => {
    const inv = makeInv({ rendimento: 412.83, rendimentoLiquido: 350.91, rendimentoAtualizadoEm: dia('2026-08-10') });
    Investment.find.mockImplementation(() => ({ sort: async () => [inv] }));
    bcbService.obterSeriesParaCalculo.mockRejectedValue(new Error('ECONNRESET'));

    const res = makeRes();
    await listar({ usuarioId: 'a1a1a1a1a1a1a1a1a1a1a1a1' }, res);

    expect(res._status).toBe(200);
    expect(res._body.investimentos[0].rendimento).toBe(412.83);
    // O rendimento NUNCA zera por falha de infraestrutura — velho é melhor que zerado.
    expect(res._body.investimentos[0].rendimentoAtualizadoEm).toEqual(dia('2026-08-10'));
  });

  it('série sem pontos deixa o rendimento como está, em vez de zerá-lo', async () => {
    const inv = makeInv({ rendimento: 400, rendimentoLiquido: 340, rendimentoAtualizadoEm: dia('2026-08-10') });
    Investment.find.mockImplementation(() => ({ sort: async () => [inv] }));
    seriesEntregues = { cdi: [], selic: [], ipca: [], poupanca: [], calendario: [], sincronizadoEm: null };

    const res = makeRes();
    await listar({ usuarioId: 'a1a1a1a1a1a1a1a1a1a1a1a1' }, res);

    expect(res._status).toBe(200);
    expect(res._body.investimentos[0].rendimento).toBe(400);
    expect(inv.saveCount).toBe(0);
  });

  it('falha ao gravar um ativo não derruba a listagem', async () => {
    const inv = makeInv({ mesInicio: '2026-01', rendimento: 10 });
    inv.save = async () => { throw new Error('write concern'); };
    Investment.find.mockImplementation(() => ({ sort: async () => [inv] }));

    const res = makeRes();
    await listar({ usuarioId: 'a1a1a1a1a1a1a1a1a1a1a1a1' }, res);

    expect(res._status).toBe(200);
    expect(res._body.investimentos).toHaveLength(1);
  });

  it('carteira vazia responde resumo zerado sem NaN', async () => {
    Investment.find.mockImplementation(() => ({ sort: async () => [] }));

    const res = makeRes();
    await listar({ usuarioId: 'a1a1a1a1a1a1a1a1a1a1a1a1' }, res);

    expect(res._body.resumo).toEqual({
      totalAportado: 0, totalRendimento: 0, totalRendimentoLiquido: 0,
      patrimonio: 0, quantidade: 0,
    });
  });
});

// ─────────────────────────────────────────────────────────────
// Ownership é regra de negócio
// ─────────────────────────────────────────────────────────────

describe('ownership — ativo de outro usuário não entra na conta', () => {
  it('a listagem é recortada por usuario_id', async () => {
    Investment.find.mockImplementation(() => ({ sort: async () => [] }));

    await listar({ usuarioId: 'a1a1a1a1a1a1a1a1a1a1a1a1' }, makeRes());

    expect(Investment.find).toHaveBeenCalledWith({ usuario_id: 'a1a1a1a1a1a1a1a1a1a1a1a1', ativo: true });
  });

  it('as parcelas saem das carteiras do próprio usuário', async () => {
    const inv = makeInv({ mesInicio: '2026-01' });
    Investment.find.mockImplementation(() => ({ sort: async () => [inv] }));

    await listar({ usuarioId: 'a1a1a1a1a1a1a1a1a1a1a1a1' }, makeRes());

    expect(Wallet.find).toHaveBeenCalledWith({ usuario_id: 'a1a1a1a1a1a1a1a1a1a1a1a1' });
    expect(Lancamento.find).toHaveBeenCalledWith(expect.objectContaining({ usuario_id: 'a1a1a1a1a1a1a1a1a1a1a1a1' }));
  });

  it('transação vinculada a OUTRO ativo não infla o rendimento deste', async () => {
    const inv = makeInv({ mesInicio: '2026-01', saldoBase: 1000, valor: 1000 });
    Wallet.find.mockImplementation(() => makeFindResult([{
      usuario_id: 'a1a1a1a1a1a1a1a1a1a1a1a1',
      transacoes: [{
        _id: 't1', tipo: 'despesa', categoria: 'Investimentos', valor: 999999,
        data_hora: dia('2026-01-05'), deletadoEm: null,
        investimentoRef: { destinoTipo: 'ativo', destinoId: 'c3c3c3c3c3c3c3c3c3c3c3c3' },
      }],
    }]));
    Investment.find.mockImplementation(() => ({ sort: async () => [inv] }));

    const res = makeRes();
    await listar({ usuarioId: 'a1a1a1a1a1a1a1a1a1a1a1a1' }, res);

    // Só o saldoBase de 1000 rendeu: o rendimento tem de ficar na casa das dezenas.
    expect(res._body.investimentos[0].rendimento).toBeLessThan(200);
  });
});
