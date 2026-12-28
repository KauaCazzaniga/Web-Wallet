// Testes: assinaturas (RP-14 e acesso de outro usuário), métodos reais sobre banco em memória.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import Subscription from '../models/Subscription';
import ctrl from './subscriptionController.js';
import rotas from '../routes/subscriptionRoutes';
import { instalarBanco, semConexao, makeRes } from '../testes/bancoFalso';

semConexao();
const EU = 'a1a1a1a1a1a1a1a1a1a1a1a1';
const OUTRO = 'b2b2b2b2b2b2b2b2b2b2b2b2';

let banco;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-26T12:00:00Z'));
  banco = instalarBanco([{ Model: Subscription }]);
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

const assinar = (o = {}) => banco.semear(Subscription, {
  usuario_id: EU, nome: 'Netflix', categoria: 'Assinaturas Online', valor: 40, billing_cycle: 'mensal', next_charge_date: '2026-10-05', ...o,
});
const chamar = async (metodo, { usuarioId = EU, params = {}, body = {} } = {}) => {
  const res = makeRes();
  await ctrl[metodo]({ usuarioId, params, body }, res);
  return res;
};
const dia = (d) => new Date(d).toISOString().slice(0, 10);

describe('RP-14 — assinaturas', () => {
  it('cobrança vencida sai avançada na resposta e o banco não muda', async () => {
    assinar();
    assinar({ nome: 'Seguro', next_charge_date: '2026-12-28' });
    const { _body } = await chamar('listar');
    expect(_body.map((s) => [s.nome, dia(s.next_charge_date)])).toEqual([['Seguro', '2026-12-28'], ['Netflix', '2027-01-05']]);
    expect(dia(banco.docs(Subscription)[0].next_charge_date)).toBe('2026-10-05');
    expect(_body.map((s) => dia(s.cobra_desde))).toEqual(['2026-12-28', '2026-10-05']); // a informada, para contar os meses
  });

  it('não existe mais rota para lançar cobrança', () => {
    expect(ctrl.lancar).toBeUndefined();
    expect(rotas.stack.some((c) => c.route?.path.includes('lancar'))).toBe(false);
  });
});

describe('invariantes da assinatura', () => {
  const body = { nome: 'X', categoria: 'Lazer', valor: 10, billing_cycle: 'mensal', next_charge_date: '2027-01-01' };

  it('rejeita ciclo desconhecido e valor não positivo', async () => {
    expect((await chamar('criar', { body: { ...body, billing_cycle: 'semanal' } }))._status).toBe(400);
    expect((await chamar('criar', { body: { ...body, valor: -1 } }))._status).toBe(400);
    expect((await chamar('criar', { body }))._status).toBe(201);
  });

  it('outro usuário não lista, edita nem remove', async () => {
    const params = { id: String(assinar()._id) };
    expect((await chamar('listar', { usuarioId: OUTRO }))._body).toEqual([]);
    expect((await chamar('editar', { usuarioId: OUTRO, params, body: { valor: 1 } }))._status).toBe(404);
    expect((await chamar('deletar', { usuarioId: OUTRO, params }))._status).toBe(404);
  });

  it('remover é soft-delete', async () => {
    const { _id } = assinar();
    await chamar('deletar', { params: { id: String(_id) } });
    expect(banco.docs(Subscription)[0].ativo).toBe(false);
    expect((await chamar('listar'))._body).toEqual([]);
  });
});
