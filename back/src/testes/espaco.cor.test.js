// Testes: a cor da casa (EC-14), pelas rotas reais, com uma terceira pessoa. O valor vira CSS no app, então
// só #rrggbb ou null pode ser gravado.

import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import User from '../models/User';
import Wallet from '../models/Wallet';
import Espaco from '../models/Espaco';
import { ESCRITAS } from './bancoFalso';
import { ANA, BIA, TERCEIRO, montarBanco, juntar, subir } from './espacoServidor';

let servidor;
let pedir;
let banco;

beforeAll(async () => { servidor = await subir(); pedir = servidor.pedir; });
afterAll(() => servidor.fechar());
beforeEach(() => { banco = montarBanco(); });
afterEach(() => {
  for (const metodo of ESCRITAS) expect(Wallet[metodo]).not.toHaveBeenCalled(); // RP-0
  vi.restoreAllMocks();
});

const VERDE = '#4fa777';
const CORAL = '#f0806c';
const escolher = (quem, cor) => pedir(quem, 'PUT', '/espaco/cor', { cor });
const corDe = async (quem) => (await pedir(quem, 'GET', '/espaco')).body.corDaCasa;
const gravada = (quem) => banco.docs(User).find((u) => String(u._id) === quem).corDaCasa;

describe('EC-14 — a cor da casa', () => {
  it('quem nunca escolheu, inclusive conta antiga sem o campo, recebe null: a cor original', async () => {
    juntar(banco);
    expect(banco.docs(User).every((u) => !('corDaCasa' in u))).toBe(true);
    expect(await corDe(ANA)).toBeNull();
    expect(await corDe(TERCEIRO)).toBeNull();
  });

  it.each([['quem convidou', ANA], ['quem aceitou', BIA]])('%s escolhe, e as duas veem a mesma cor', async (_, quem) => {
    juntar(banco);
    const r = await escolher(quem, VERDE);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ corDaCasa: VERDE, membros: [{ id: ANA }, { id: BIA }] });
    expect([await corDe(ANA), await corDe(BIA)]).toEqual([VERDE, VERDE]);
  });

  it('vale a última escolha, seja de quem for, e null volta à original para as duas', async () => {
    juntar(banco);
    await escolher(ANA, VERDE);
    await escolher(BIA, CORAL);
    expect(await corDe(ANA)).toBe(CORAL);
    expect((await escolher(ANA, null)).body.corDaCasa).toBeNull();
    expect(await corDe(BIA)).toBeNull();
  });

  it('a terceira pessoa muda só a cor dela, sem ver nem tocar na do casal', async () => {
    juntar(banco);
    await escolher(ANA, VERDE);
    expect(await corDe(TERCEIRO)).toBeNull();
    await escolher(TERCEIRO, CORAL);
    expect(await corDe(TERCEIRO)).toBe(CORAL);
    expect([await corDe(ANA), await corDe(BIA)]).toEqual([VERDE, VERDE]);
  });

  it('quem não tem espaço escolhe para si', async () => {
    await escolher(ANA, VERDE);
    expect([await corDe(ANA), await corDe(BIA)]).toEqual([VERDE, null]);
  });

  it('ao dividir a casa vale a de quem convidou; ao sair, cada uma volta à sua', async () => {
    await escolher(ANA, VERDE);
    await escolher(BIA, CORAL);
    juntar(banco);
    expect(await corDe(BIA)).toBe(VERDE);
    await pedir(BIA, 'POST', '/espaco/sair');
    expect(banco.docs(Espaco)).toHaveLength(0);
    expect([await corDe(ANA), await corDe(BIA)]).toEqual([VERDE, CORAL]);
  });

  it.each(['#GG0000', '#fff', '4fa777', '#4fa77', '#4fa7777', '#4fa777 ', '', 'red', 'azul', 123, true, [VERDE], { $ne: null },
    '#4fa777;}body{display:none}', 'url(https://exemplo.com/x)', 'var(--fundo)', '#4fa777\n}', 'rgb(1,2,3)',
  ])('recusa %j, que não é uma cor #rrggbb', async (cor) => {
    juntar(banco);
    await escolher(ANA, VERDE);
    expect((await escolher(ANA, cor)).status).toBe(400);
    expect(gravada(ANA)).toBe(VERDE);
  });

  it('recusa corpo sem a cor ou com campo a mais, então ninguém escolhe de quem é a casa', async () => {
    for (const corpo of [{}, { corDaCasa: VERDE }, { cor: VERDE, usuario_id: BIA }, { cor: VERDE, espacoId: 'x' }, { cor: VERDE, membros: [BIA] }]) {
      expect((await pedir(TERCEIRO, 'PUT', '/espaco/cor', corpo)).status).toBe(400);
    }
    expect([ANA, BIA, TERCEIRO].map(gravada)).toEqual([undefined, undefined, undefined]);
  });

  it('maiúsculas são aceitas e guardadas em minúsculas: a mesma cor é sempre o mesmo valor', async () => {
    expect((await escolher(ANA, '#4FA777')).body.corDaCasa).toBe(VERDE);
  });

  it('sem sessão responde 401; se o espaço não puder ser lido, nada é gravado', async () => {
    expect((await escolher(null, VERDE)).status).toBe(401);
    vi.spyOn(Espaco, 'findOne').mockImplementation(() => { throw new Error('caiu'); });
    expect((await escolher(ANA, VERDE)).status).toBe(500);
    expect(gravada(ANA)).toBeUndefined();
  });
});
