// Testes: movimentar cofrinho e aportar em ativo (RP-10, RP-11, RP-12), métodos REAIS sobre banco
//   em memória. Substitui os blocos `depositar` e `aportar` das suítes de goal e investment, que
//   testavam uma cópia do controller e continuavam verdes com o código real quebrado.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import Wallet from '../models/Wallet';
import Goal from '../models/Goal';
import Investment from '../models/Investment';
import Lancamento from '../models/Lancamento';
import goalCtrl from './goalController.js';
import investCtrl from './investmentController.js';
import deps from './pluggy.testdeps.js';
import { instalarBanco, semConexao, makeRes, ESCRITAS } from '../testes/bancoFalso';

semConexao();
const EU = 'a1a1a1a1a1a1a1a1a1a1a1a1';
const OUTRO = 'b2b2b2b2b2b2b2b2b2b2b2b2';
const COFRINHO = 'c1c1c1c1c1c1c1c1c1c1c1c1';
const ATIVO = 'd1d1d1d1d1d1d1d1d1d1d1d1';

let banco;
beforeEach(() => {
  banco = instalarBanco([{ Model: Wallet }, { Model: Goal }, { Model: Investment }, { Model: Lancamento }]);
  banco.semear(Goal, { _id: COFRINHO, usuario_id: EU, nome: 'Reserva', valorMeta: 1000, saldoBase: 100, valorAtual: 100 });
  banco.semear(Investment, { _id: ATIVO, usuario_id: EU, tipo: 'CDB', nome: 'CDB', taxa: '110% CDI', valor: 700, saldoBase: 700, rendimento: 55, mesInicio: '2026-01' });
});
afterEach(() => {
  for (const metodo of ESCRITAS) expect(Wallet[metodo]).not.toHaveBeenCalled();
  deps.configInvestimentos.INVESTIMENTOS_CONGELADOS = true;
  vi.restoreAllMocks();
});

const chamar = async (fn, id, body, usuarioId = EU) => {
  const res = makeRes();
  await fn({ usuarioId, params: { id }, body }, res);
  return res;
};
const movimentar = (valor, o = {}, usuarioId) => chamar(goalCtrl.depositar, COFRINHO, { valor, ...o }, usuarioId);
const aportar = (valor, usuarioId) => chamar(investCtrl.aportar, ATIVO, { valor, competencia: '2026-06' }, usuarioId);
const cofrinho = () => banco.docs(Goal)[0];

describe('cofrinho — depósito e saque', () => {
  it('RP-10: depósito é transferência de saída vinculada e soma no saldo', async () => {
    const res = await movimentar(250, { competencia: '2026-06' });
    expect(res._body.cofrinho.valorAtual).toBe(350);
    expect(banco.docs(Lancamento)[0]).toMatchObject({
      tipo: 'transferencia', direcao: 'saida', categoria: 'Investimentos', valor: 250, competencia: '2026-06', origem: 'manual',
    });
  });

  it('RP-10: saque é transferência de entrada, com valor positivo', async () => {
    expect((await movimentar(-40))._body.cofrinho.valorAtual).toBe(60);
    expect(banco.docs(Lancamento)[0]).toMatchObject({ tipo: 'transferencia', direcao: 'entrada', valor: 40 });
  });

  it('RP-11: saque até zero passa; um centavo a mais responde 409 com o máximo e não grava', async () => {
    expect((await movimentar(-100))._status).toBe(200);
    expect(cofrinho().valorAtual).toBe(0);
    const res = await movimentar(-0.01);
    expect(res).toMatchObject({ _status: 409, _body: { erro: expect.stringContaining('R$ 0.00') } });
    expect(banco.docs(Lancamento)).toHaveLength(1);
  });

  it('RP-11: o que foi guardado antes da mudança continua contando', async () => {
    banco.semear(Wallet, { usuario_id: EU, competencia: '2026-01', transacoes: [
      { tipo: 'despesa', categoria: 'Investimentos', valor: 500, descricao: 'x', investimentoRef: { destinoTipo: 'cofrinho', destinoId: COFRINHO } },
    ] });
    await movimentar(-550);
    expect(cofrinho().valorAtual).toBe(50);
  });

  it('atingir a meta marca o cofrinho como concluído', async () => {
    expect((await movimentar(900))._body.cofrinho).toMatchObject({ concluido: true, progresso: 100 });
  });

  it('rejeita valor zero e competência inválida', async () => {
    expect((await movimentar(0))._status).toBe(400);
    expect((await movimentar(10, { competencia: 'junho' }))._status).toBe(400);
  });

  it('cofrinho de outro usuário responde 404', async () => {
    expect((await movimentar(10, {}, OUTRO))._status).toBe(404);
  });
});

describe('RP-12 — ativos congelados', () => {
  it('aportar responde 409 com explicação e não grava nada', async () => {
    expect(await aportar(50)).toMatchObject({ _status: 409, _body: { erro: expect.stringMatching(/congelad/) } });
    expect(banco.docs(Lancamento)).toHaveLength(0);
  });

  it('a leitura devolve valor e rendimento gravados, sem recalcular', async () => {
    const res = makeRes();
    await investCtrl.listar({ usuarioId: EU }, res);
    expect(res._body.investimentos[0]).toMatchObject({ valor: 700, rendimento: 55 });
    expect(Wallet.find).not.toHaveBeenCalled();
  });

  it('com o interruptor desligado o aporte volta a derivar o valor (RI-1/RI-2)', async () => {
    deps.configInvestimentos.INVESTIMENTOS_CONGELADOS = false;
    expect((await aportar(50))._body.investimento.valor).toBe(750);
    expect(banco.docs(Lancamento)[0]).toMatchObject({ tipo: 'transferencia', direcao: 'saida', descricao: 'Aporte em CDB' });
    expect((await aportar(0))._status).toBe(400);
    expect((await aportar(50, OUTRO))._status).toBe(404);
  });
});
