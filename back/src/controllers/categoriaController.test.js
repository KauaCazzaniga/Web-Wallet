// Testes: categorias personalizadas — criar, renomear e remover sem deixar nada órfão.
// Abordagem: controller e serviço REAIS sobre um banco em memória (testes/bancoFalso).

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import Wallet from '../models/Wallet';
import Lancamento from '../models/Lancamento';
import Orcamento from '../models/Orcamento';
import CategoriaPersonalizada from '../models/CategoriaPersonalizada';
import ctrl from './categoriaController.js';
import ledger from '../services/ledgerService';
import { instalarBanco, semConexao, makeRes, ESCRITAS } from '../testes/bancoFalso';

semConexao();

const EU = 'a1a1a1a1a1a1a1a1a1a1a1a1';
const OUTRO = 'b2b2b2b2b2b2b2b2b2b2b2b2';

let banco;
beforeEach(() => {
  banco = instalarBanco([
    { Model: Wallet }, { Model: Lancamento },
    { Model: Orcamento, unico: ['usuario_id', 'competencia'] },
    { Model: CategoriaPersonalizada, unico: ['usuario_id', 'chave'] },
  ]);
});
afterEach(() => {
  for (const metodo of ESCRITAS) expect(Wallet[metodo]).not.toHaveBeenCalled(); // RP-0
  vi.restoreAllMocks();
});

const chamar = async (metodo, { body = {}, id, usuarioId = EU } = {}) => {
  const res = makeRes();
  await ctrl[metodo]({ usuarioId, body, params: { id: String(id) } }, res);
  return res;
};
const criar = (nome, usuarioId) => chamar('criar', { body: { nome, icone: '✈️' }, usuarioId });
const novaCategoria = async (nome) => (await criar(nome))._body.categoria;
const lanc = (o = {}) => banco.semear(Lancamento, {
  usuario_id: EU, origem: 'manual', data_hora: '2026-05-10', competencia: '2026-05',
  tipo: 'despesa', direcao: 'saida', valor: 100, categoria: 'Viagem', descricao: 'Hotel', ...o,
});
const orcar = (competencia, limites, o = {}) => banco.semear(Orcamento, {
  usuario_id: EU, competencia, limites: Object.entries(limites).map(([categoria, valor]) => ({ categoria, valor })), ...o,
});
const categorias = () => banco.docs(Lancamento).map((l) => l.categoria);
const limites = (competencia, usuario = EU) => ledger.obterLimites(usuario, competencia);

describe('criar categoria', () => {
  it('guarda no servidor e lista só as da própria pessoa', async () => {
    expect((await criar('Viagem'))._status).toBe(201);
    await criar('Presentes', OUTRO);
    expect((await chamar('listar'))._body.categorias).toMatchObject([{ nome: 'Viagem', icone: '✈️' }]);
  });

  it.each(['viagem', 'Alimentação', 'receita', 'gastos_fixos.aluguel', 'assinaturas.x'])(
    'recusa nome repetido ou reservado: %s', async (nome) => {
      await criar('Viagem');
      expect((await criar(nome))._status).toBe(409);
      expect(banco.docs(CategoriaPersonalizada)).toHaveLength(1);
    });
});

describe('renomear categoria', () => {
  it('leva junto lançamentos, inclusive excluídos, e metas de todos os meses', async () => {
    const { _id } = await novaCategoria('Viagem');
    lanc();
    lanc({ deletadoEm: new Date() });
    lanc({ categoria: 'Lazer' });
    orcar('2026-04', { Viagem: 300, Lazer: 10 });
    orcar('2026-05', { Viagem: 500 });

    expect((await chamar('editar', { id: _id, body: { nome: 'Férias' } }))._body.categoria.nome).toBe('Férias');
    expect(categorias()).toEqual(['Férias', 'Férias', 'Lazer']);
    expect(await limites('2026-04')).toEqual({ Férias: 300, Lazer: 10 });
    expect(await limites('2026-05')).toEqual({ Férias: 500 });
  });

  it('meta que só existe no arquivo antigo é copiada com o nome novo, sem escrever no arquivo', async () => {
    const { _id } = await novaCategoria('Viagem');
    lanc({ competencia: '2026-02' });
    banco.semear(Wallet, { usuario_id: EU, competencia: '2026-01', limites_gastos: { Viagem: 70, Pet: 5 } });
    await chamar('editar', { id: _id, body: { nome: 'Férias' } });
    expect(await limites('2026-02')).toEqual({ Férias: 70, Pet: 5 });
    expect(await limites('2026-05')).toEqual({ Férias: 70, Pet: 5 });
  });

  it('nome já usado não altera nada', async () => {
    const { _id } = await novaCategoria('Viagem');
    lanc();
    expect((await chamar('editar', { id: _id, body: { nome: 'Lazer' } }))._status).toBe(409);
    expect(categorias()).toEqual(['Viagem']);
  });

  it('falha no meio mantém o nome antigo, e repetir conclui', async () => {
    const { _id } = await novaCategoria('Viagem');
    lanc();
    orcar('2026-05', { Viagem: 500 });
    Orcamento.updateOne.mockRejectedValueOnce(new Error('queda'));
    expect((await chamar('editar', { id: _id, body: { nome: 'Férias' } }))._status).toBe(500);
    expect(banco.docs(CategoriaPersonalizada)[0].nome).toBe('Viagem');
    expect((await chamar('editar', { id: _id, body: { nome: 'Férias' } }))._status).toBe(200);
    expect(await limites('2026-05')).toEqual({ Férias: 500 });
  });

  it('não toca em lançamento nem categoria de outra pessoa', async () => {
    const { _id } = await novaCategoria('Viagem');
    lanc({ usuario_id: OUTRO });
    expect((await chamar('editar', { id: _id, body: { nome: 'Minha' }, usuarioId: OUTRO }))._status).toBe(404);
    await chamar('editar', { id: _id, body: { nome: 'Férias' } });
    expect(categorias()).toEqual(['Viagem']);
  });
});

describe('remover categoria', () => {
  it('lançamentos passam para Outros e a meta some', async () => {
    const { _id } = await novaCategoria('Viagem');
    lanc();
    orcar('2026-05', { Viagem: 500, Lazer: 10 });
    expect((await chamar('remover', { id: _id }))._status).toBe(200);
    expect(categorias()).toEqual(['Outros']);
    expect(await limites('2026-05')).toEqual({ Lazer: 10 });
    expect(banco.docs(CategoriaPersonalizada)).toHaveLength(0);
  });

  it('id inválido ou de outra pessoa responde 404', async () => {
    const { _id } = await novaCategoria('Viagem');
    expect((await chamar('remover', { id: 'x' }))._status).toBe(404);
    expect((await chamar('remover', { id: _id, usuarioId: OUTRO }))._status).toBe(404);
  });
});
