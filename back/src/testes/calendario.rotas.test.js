// Testes: mural de vencimentos, aparelhos ligados e e-mail diário (CV-1 a CV-6), pela rota real.
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import User from '../models/User';
import Espaco from '../models/Espaco';
import Lancamento from '../models/Lancamento';
import Vencimento from '../models/Vencimento';
import LinkCalendario from '../models/LinkCalendario';
import AvisoEnviado from '../models/AvisoEnviado';
import emailService from './avisos.testdeps';
import { ANA, BIA, TERCEIRO, juntar, montarBanco, subir } from './espacoServidor';

const SEGREDO = 'segredo-da-tarefa-de-teste';
const HOJE = '2026-03-09';
const luz = { titulo: 'Luz', valor: 180.5, data: '2026-03-10', repeticao: 'mensal', avisos: [1, 0] };

let app;
let banco;
beforeAll(async () => { app = await subir(); });
afterAll(() => app.fechar());
beforeEach(() => {
  banco = montarBanco();
  process.env.CRON_SECRET = SEGREDO;
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${HOJE}T10:20:00Z`) });
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); delete process.env.CRON_SECRET; });

const criar = async (quem = ANA, dados = luz) => (await app.pedir(quem, 'POST', '/vencimentos', dados)).body;
const mural = async (quem) => (await app.pedir(quem, 'GET', '/vencimentos')).body.vencimentos;

describe('CV-2: o mural é da casa, e o recado é de quem criou', () => {
  it('o vencimento criado é de quem está logado, mesmo que o pedido diga outra pessoa', async () => {
    const r = await app.pedir(ANA, 'POST', '/vencimentos', { ...luz, usuario_id: BIA, ativo: false, pagos: [{ dia: luz.data, por: BIA }] });
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ usuario_id: ANA, titulo: 'Luz', pagos: [] });
  });
  it('os dois veem o mural; um terceiro não vê nada', async () => {
    juntar(banco);
    await criar();
    expect(await mural(ANA)).toHaveLength(1);
    expect(await mural(BIA)).toHaveLength(1);
    expect(await mural(TERCEIRO)).toEqual([]);
  });
  it('sem espaço, cada pessoa vê só os próprios', async () => {
    await criar();
    expect(await mural(BIA)).toEqual([]);
  });
  it('a outra pessoa não edita nem exclui; para um terceiro, ele nem existe', async () => {
    juntar(banco);
    const { _id } = await criar();
    for (const [quem, status] of [[BIA, 403], [TERCEIRO, 404]]) {
      expect((await app.pedir(quem, 'PATCH', `/vencimentos/${_id}`, { titulo: 'Outro' })).status).toBe(status);
      expect((await app.pedir(quem, 'DELETE', `/vencimentos/${_id}`)).status).toBe(status);
    }
    expect(await mural(ANA)).toMatchObject([{ titulo: 'Luz' }]);
  });
  it('a dona edita só o que mandou, e pode tirar o valor', async () => {
    const { _id } = await criar();
    const r = await app.pedir(ANA, 'PATCH', `/vencimentos/${_id}`, { valor: null, avisos: [] });
    expect(r.body).toMatchObject({ titulo: 'Luz', data: luz.data, valor: null, avisos: [] });
  });
  it('excluir esconde do mural e mantém o registro', async () => {
    const { _id } = await criar();
    expect((await app.pedir(ANA, 'DELETE', `/vencimentos/${_id}`)).status).toBe(200);
    expect(await mural(ANA)).toEqual([]);
    expect(banco.docs(Vencimento)).toMatchObject([{ ativo: false }]);
  });
  it.each([
    ['dia que não existe', { data: '2026-02-30' }], ['valor zero', { valor: 0 }], ['título vazio', { titulo: '  ' }],
    ['aviso fora da lista', { avisos: [2] }], ['operador no lugar do dia', { data: { $ne: null } }],
  ])('recusa %s', async (_nome, troca) => {
    expect((await app.pedir(ANA, 'POST', '/vencimentos', { ...luz, ...troca })).status).toBe(400);
    expect(banco.docs(Vencimento)).toHaveLength(0);
  });
  it('sem sessão, nada responde', async () => {
    expect((await app.pedir(null, 'GET', '/vencimentos')).status).toBe(401);
    expect((await app.pedir(null, 'GET', '/calendario')).status).toBe(401);
  });
});

describe('CV-4: marcar como pago', () => {
  const pagar = (quem, id, dia, pago = true) => app.pedir(quem, 'PATCH', `/vencimentos/${id}/pago`, { dia, pago });

  it('qualquer um dos dois marca, vale só para aquele mês, e fica quem marcou primeiro', async () => {
    juntar(banco);
    const { _id } = await criar();
    expect((await pagar(BIA, _id, '2026-03-10')).body.pagos).toEqual([{ dia: '2026-03-10', por: BIA }]);
    expect((await pagar(ANA, _id, '2026-03-10')).body.pagos).toEqual([{ dia: '2026-03-10', por: BIA }]);
    expect((await pagar(ANA, _id, '2026-04-10')).body.pagos).toHaveLength(2);
    expect((await pagar(ANA, _id, '2026-03-10', false)).body.pagos).toEqual([{ dia: '2026-04-10', por: ANA }]);
  });
  it('não aceita um dia em que o vencimento não cai, nem um terceiro', async () => {
    const { _id } = await criar();
    expect((await pagar(ANA, _id, '2026-03-11')).status).toBe(400);
    expect((await pagar(TERCEIRO, _id, '2026-03-10')).status).toBe(404);
  });
  it('CV-1: pagar não cria lançamento: o gasto chega pelo banco', async () => {
    const { _id } = await criar();
    await pagar(ANA, _id, '2026-03-10');
    expect(banco.docs(Lancamento)).toHaveLength(0);
  });
});

describe('CV-6: aparelho ligado', () => {
  const ligar = async (quem, corpo = {}) => (await app.pedir(quem, 'POST', '/calendario/aparelhos', corpo)).body;
  const buscar = async (token) => {
    const r = await fetch(`${app.base}/calendario/mural/${token}.ics`);
    return { status: r.status, tipo: r.headers.get('content-type'), cache: r.headers.get('cache-control'), texto: await r.text() };
  };

  it('o aparelho recebe o mural da casa sem sessão, e a resposta não fica em cache', async () => {
    juntar(banco);
    await criar(ANA);
    await criar(BIA, { ...luz, titulo: 'Internet' });
    const r = await buscar((await ligar(ANA)).token);
    expect(r).toMatchObject({ status: 200, tipo: 'text/calendar; charset=utf-8', cache: 'private, no-store' });
    expect(r.texto).toContain('SUMMARY:Luz');
    expect(r.texto).toContain('SUMMARY:Internet');
  });
  it('o token só aparece ao ligar: o banco guarda o resumo dele', async () => {
    const { token } = await ligar(ANA);
    expect(JSON.stringify(banco.docs(LinkCalendario))).not.toContain(token);
    const r = await app.pedir(ANA, 'GET', '/calendario');
    expect(r.texto).not.toMatch(/token/i);
    expect(r.body.aparelhos).toHaveLength(1);
  });
  it('desligar faz o endereço parar na hora, e só a própria pessoa desliga', async () => {
    juntar(banco);
    const { token, link } = await ligar(ANA);
    expect((await app.pedir(BIA, 'DELETE', `/calendario/aparelhos/${link.id}`)).status).toBe(404);
    expect((await buscar(token)).status).toBe(200);
    expect((await app.pedir(ANA, 'DELETE', `/calendario/aparelhos/${link.id}`)).status).toBe(200);
    expect((await buscar(token)).status).toBe(404);
  });
  it('quem sai da casa deixa de receber o mural da outra pessoa', async () => {
    juntar(banco);
    await criar(ANA);
    const { token } = await ligar(BIA);
    expect((await buscar(token)).texto).toContain('SUMMARY:Luz');
    await app.pedir(BIA, 'POST', '/espaco/sair');
    expect(banco.docs(Espaco)).toHaveLength(0);
    expect((await buscar(token)).texto).not.toContain('SUMMARY');
  });
  it('endereço inventado responde 404', async () => {
    for (const token of ['x', 'a'.repeat(43), '%24ne']) expect((await buscar(token)).status).toBe(404);
  });
  it('com o banco fora do ar responde erro, nunca um calendário vazio', async () => {
    const { token } = await ligar(ANA);
    vi.spyOn(Vencimento, 'find').mockImplementation(() => { throw new Error('fora do ar'); });
    expect((await buscar(token)).status).toBe(503);
  });
  it('no máximo 5 aparelhos por pessoa', async () => {
    for (let i = 0; i < 5; i += 1) await ligar(ANA);
    expect((await app.pedir(ANA, 'POST', '/calendario/aparelhos', {})).status).toBe(409);
  });
});

describe('CV-5: e-mail diário', () => {
  let enviar;
  beforeEach(() => { enviar = vi.spyOn(emailService, 'sendAvisoDeVencimentos').mockResolvedValue(); });
  const rodar = async (segredo = SEGREDO) => {
    const r = await fetch(`${app.base}/avisos/diario`, { headers: segredo ? { Authorization: `Bearer ${segredo}` } : {} });
    return { status: r.status, body: await r.json() };
  };
  const destinos = () => enviar.mock.calls.map(([e]) => e.to).sort();

  it('os dois recebem o que vence, em um e-mail só cada um', async () => {
    juntar(banco);
    await criar(ANA);
    await criar(BIA, { ...luz, titulo: 'Internet', valor: null });
    expect(await rodar()).toEqual({ status: 200, body: { enviados: 2, falhas: 0 } });
    expect(destinos()).toEqual(['ana@teste.com', 'bia@teste.com']);
    expect(enviar.mock.calls[0][0].itens).toEqual([
      { titulo: 'Internet', valor: null, dia: '2026-03-10', faltam: 1 }, { titulo: 'Luz', valor: 180.5, dia: '2026-03-10', faltam: 1 },
    ]);
  });
  it('o e-mail das duas vai na cor da casa; sem cor escolhida, na original (EC-14)', async () => {
    juntar(banco);
    await criar();
    await app.pedir(BIA, 'PUT', '/espaco/cor', { cor: '#5fb283' });
    await rodar();
    expect(enviar.mock.calls.map(([e]) => e.cor)).toEqual(['#5fb283', '#5fb283']);
    await app.pedir(ANA, 'PUT', '/espaco/cor', { cor: null });
    vi.setSystemTime(new Date('2026-03-10T10:20:00Z'));
    await rodar();
    expect(enviar.mock.calls.slice(2).map(([e]) => e.cor)).toEqual([null, null]);
  });
  it('um terceiro e quem não tem espaço não recebem o da outra pessoa', async () => {
    await criar(ANA);
    await rodar();
    expect(destinos()).toEqual(['ana@teste.com']);
  });
  it('rodar de novo, ou duas vezes ao mesmo tempo, não repete o e-mail', async () => {
    await criar();
    await Promise.all([rodar(), rodar()]);
    await rodar();
    expect(enviar).toHaveBeenCalledTimes(1);
  });
  it('a véspera e o dia são dois avisos', async () => {
    await criar();
    await rodar();
    vi.setSystemTime(new Date('2026-03-10T10:20:00Z'));
    await rodar();
    expect(enviar.mock.calls.map(([e]) => e.itens[0].faltam)).toEqual([1, 0]);
  });
  it('no dia seguinte cobra o que ninguém marcou como pago, uma vez só', async () => {
    await criar();
    vi.setSystemTime(new Date('2026-03-11T10:20:00Z'));
    await rodar();
    vi.setSystemTime(new Date('2026-03-12T10:20:00Z'));
    await rodar();
    expect(enviar.mock.calls.map(([e]) => e.itens[0].faltam)).toEqual([-1]);
  });
  it('quem falhou recebe na próxima vez, e a falha de uma pessoa não cala a outra', async () => {
    juntar(banco);
    await criar();
    enviar.mockRejectedValueOnce(new Error('fora do ar'));
    expect(await rodar()).toEqual({ status: 502, body: { enviados: 1, falhas: 1 } });
    expect(banco.docs(AvisoEnviado)).toHaveLength(1);
    expect(await rodar()).toEqual({ status: 200, body: { enviados: 1, falhas: 0 } });
    expect(new Set(destinos()).size).toBe(2);
  });
  it('quem desligou o e-mail ou não confirmou o endereço não recebe', async () => {
    juntar(banco);
    await criar();
    expect((await app.pedir(ANA, 'PATCH', '/calendario/preferencias', { avisosPorEmail: false })).body.avisosPorEmail).toBe(false);
    banco.docs(User).find((u) => String(u._id) === BIA).emailVerified = false;
    await rodar();
    expect(enviar).not.toHaveBeenCalled();
  });
  it('só a tarefa agendada dispara, e sem segredo configurado ninguém dispara', async () => {
    await criar();
    expect((await rodar('')).status).toBe(403);
    expect((await rodar('errado')).status).toBe(403);
    delete process.env.CRON_SECRET;
    expect((await rodar('undefined')).status).toBe(503);
    expect(enviar).not.toHaveBeenCalled();
  });
  it('a resposta não traz nome, e-mail nem vencimento: ela vai para o registro da hospedagem', async () => {
    await criar();
    expect(Object.keys((await rodar()).body)).toEqual(['enviados', 'falhas']);
  });
});
