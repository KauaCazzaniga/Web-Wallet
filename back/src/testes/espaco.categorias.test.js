// Testes: categorias personalizadas no espaço, pelas rotas reais. A categoria é da casa: as duas
// pessoas usam a mesma, e uma terceira não vê nem altera.

import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import Wallet from '../models/Wallet';
import Lancamento from '../models/Lancamento';
import Orcamento from '../models/Orcamento';
import CategoriaPersonalizada from '../models/CategoriaPersonalizada';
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

const semear = (usuario_id, nome) => banco.semear(CategoriaPersonalizada, { usuario_id, nome, chave: nome.toLowerCase(), icone: '📌' });
const lancar = (usuario_id, categoria) => banco.semear(Lancamento, {
  usuario_id, origem: 'manual', data_hora: '2026-05-10', competencia: '2026-05',
  tipo: 'despesa', direcao: 'saida', valor: 10, categoria, descricao: 'x',
});
const categoriasDe = (dono) => banco.docs(Lancamento).filter((l) => String(l.usuario_id) === dono).map((l) => l.categoria);
const nomes = async (quem) => (await pedir(quem, 'GET', '/categorias')).body.categorias.map((c) => c.nome);

describe('categorias da casa', () => {
  it('as duas pessoas veem as categorias uma da outra, e a repetida aparece uma vez', async () => {
    semear(ANA, 'Viagem'); semear(BIA, 'viagem'); semear(BIA, 'Presentes'); semear(TERCEIRO, 'Barco');
    juntar(banco);
    expect(await nomes(ANA)).toEqual(['Presentes', 'Viagem']);
    expect(await nomes(BIA)).toEqual(['Presentes', 'viagem']);
    expect(await nomes(TERCEIRO)).toEqual(['Barco']);
  });

  it('sem espaço, cada pessoa vê só as próprias', async () => {
    semear(ANA, 'Viagem'); semear(BIA, 'Presentes');
    expect(await nomes(ANA)).toEqual(['Viagem']);
  });

  it('recusa criar uma categoria que a outra pessoa já tem', async () => {
    semear(BIA, 'Viagem');
    juntar(banco);
    expect((await pedir(ANA, 'POST', '/categorias', { nome: 'viagem', icone: '✈️' })).status).toBe(409);
  });

  it('renomear leva os lançamentos das duas e o orçamento da casa, sem tocar nos da terceira', async () => {
    const minha = semear(BIA, 'Viagem'); semear(ANA, 'viagem'); semear(TERCEIRO, 'Viagem');
    lancar(ANA, 'viagem'); lancar(BIA, 'Viagem'); lancar(TERCEIRO, 'Viagem');
    banco.semear(Orcamento, { usuario_id: ANA, competencia: '2026-05', limites: [{ categoria: 'viagem', valor: 300 }] });
    juntar(banco);
    expect((await pedir(BIA, 'PATCH', `/categorias/${minha._id}`, { nome: 'Passeios' })).status).toBe(200);
    expect(categoriasDe(ANA)).toEqual(['Passeios']);
    expect(categoriasDe(BIA)).toEqual(['Passeios']);
    expect(categoriasDe(TERCEIRO)).toEqual(['Viagem']);
    expect(banco.docs(Orcamento)[0].limites).toEqual([{ categoria: 'Passeios', valor: 300 }]);
    expect(await nomes(ANA)).toEqual(['Passeios']);
    expect(await nomes(TERCEIRO)).toEqual(['Viagem']);
  });

  it('remover manda para Outros os lançamentos das duas, e a categoria some para as duas', async () => {
    const minha = semear(ANA, 'Viagem'); semear(BIA, 'Viagem');
    lancar(ANA, 'Viagem'); lancar(BIA, 'Viagem'); lancar(TERCEIRO, 'Viagem');
    juntar(banco);
    expect((await pedir(ANA, 'DELETE', `/categorias/${minha._id}`)).status).toBe(200);
    expect([...categoriasDe(ANA), ...categoriasDe(BIA)]).toEqual(['Outros', 'Outros']);
    expect(categoriasDe(TERCEIRO)).toEqual(['Viagem']);
    expect(await nomes(BIA)).toEqual([]);
  });

  it.each([['outra pessoa do espaço', BIA], ['terceira pessoa', TERCEIRO]])(
    'só quem criou renomeia ou remove: %s recebe 404', async (_, quem) => {
      const dela = semear(ANA, 'Viagem');
      juntar(banco);
      expect((await pedir(quem, 'PATCH', `/categorias/${dela._id}`, { nome: 'X' })).status).toBe(404);
      expect((await pedir(quem, 'DELETE', `/categorias/${dela._id}`)).status).toBe(404);
      expect(await nomes(ANA)).toEqual(['Viagem']);
    });
});

describe('metas trazidas do navegador (somenteNovos)', () => {
  it('não sobrescrevem o orçamento da casa e são gravadas no de quem convidou', async () => {
    banco.semear(Orcamento, { usuario_id: ANA, competencia: '2026-05', limites: [{ categoria: 'Lazer', valor: 500 }] });
    juntar(banco);
    const r = await pedir(BIA, 'PUT', '/wallet/2026-05/limites', { limites: { Lazer: 50, Pet: 80 }, somenteNovos: true });
    expect(r.body).toEqual({ Lazer: 500, Pet: 80 });
    expect(banco.docs(Orcamento)).toHaveLength(1);
    expect(String(banco.docs(Orcamento)[0].usuario_id)).toBe(ANA);
  });
});
