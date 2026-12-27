// Testes: walletController sobre a coleção `lancamentos`
// Abordagem: métodos e middleware REAIS sobre um banco em memória (testes/bancoFalso).
// Cobre RP-0, RP-7, RP-9 a RP-13, o roteamento de aportes RW-1 a RW-6 e o acesso de outro usuário.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import Wallet from '../models/Wallet';
import Goal from '../models/Goal';
import Investment from '../models/Investment';
import Lancamento from '../models/Lancamento';
import Orcamento from '../models/Orcamento';
import ctrl from './walletController.js';
import ledger from '../services/ledgerService';
import { verifyTransactionOwnership } from '../middlewares/resourceOwnership';
import { schemas } from '../middlewares/validate';
import { instalarBanco, semConexao, makeRes, ESCRITAS } from '../testes/bancoFalso';

semConexao();

const EU = 'a1a1a1a1a1a1a1a1a1a1a1a1';
const OUTRO = 'b2b2b2b2b2b2b2b2b2b2b2b2';
const COFRINHO = 'c1c1c1c1c1c1c1c1c1c1c1c1';
const ATIVO = 'd1d1d1d1d1d1d1d1d1d1d1d1';
const REF = { destinoTipo: 'cofrinho', destinoId: COFRINHO };

let banco;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-05-20T15:00:00.000Z'));
  banco = instalarBanco([
    { Model: Wallet }, { Model: Goal }, { Model: Investment }, { Model: Lancamento },
    { Model: Orcamento, unico: ['usuario_id', 'competencia'] },
  ]);
  banco.semear(Goal, { _id: COFRINHO, usuario_id: EU, nome: 'Reserva', valorMeta: 1000 });
  banco.semear(Investment, { _id: ATIVO, usuario_id: EU, tipo: 'CDB', nome: 'CDB', valor: 700, saldoBase: 700, mesInicio: '2026-01' });
});
afterEach(() => {
  // RP-0 vale para todo teste deste arquivo: nenhum caminho escreve no arquivo antigo.
  for (const metodo of ESCRITAS) expect(Wallet[metodo]).not.toHaveBeenCalled();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const lanc = (o = {}) => banco.semear(Lancamento, {
  usuario_id: EU, origem: 'manual', data_hora: '2026-05-10', competencia: '2026-05',
  tipo: 'despesa', direcao: 'saida', valor: 100, categoria: 'Alimentação', descricao: 'Mercado', ...o,
});
const aporte = (o = {}) => lanc({ tipo: 'transferencia', categoria: 'Investimentos', investimentoRef: REF, ...o });
const arquivar = (transacoes, o = {}) => banco.semear(Wallet, {
  usuario_id: EU, competencia: '2026-01', transacoes: transacoes.map((t) => ({ descricao: 'x', categoria: 'Investimentos', ...t })), ...o,
});
const cofrinho = () => banco.docs(Goal)[0];
const lancamentos = () => banco.docs(Lancamento);

const chamar = async (metodo, { body = {}, params = {}, query = {}, usuarioId = EU } = {}) => {
  const res = makeRes();
  await ctrl[metodo]({ usuarioId, body, params, query }, res);
  return res;
};
/** Passa pelo middleware de propriedade, como na rota. */
const noLancamento = async (metodo, id, { body = {}, usuarioId = EU } = {}) => {
  const res = makeRes();
  const req = { usuarioId, body, params: { transacaoId: String(id) } };
  let passou = false;
  await verifyTransactionOwnership(req, res, () => { passou = true; });
  if (passou) await ctrl[metodo](req, res);
  return res;
};
const editar = (id, body, usuarioId) => noLancamento('editarTransacao', id, { body, usuarioId });
const excluir = (id, usuarioId) => noLancamento('deletarTransacao', id, { usuarioId });
const nova = (o = {}) => chamar('adicionarTransacao', {
  body: { competencia: '2026-05', tipo: 'despesa', categoria: 'Lazer', valor: 80, descricao: 'Cinema', ...o },
});
const extrato = async (competencia = '2026-05', usuarioId = EU) => (await chamar('obterExtrato', { params: { competencia }, usuarioId }))._body;

describe('extrato do mês', () => {
  it('RP-9: transferências ficam fora dos totais e não há saldo encadeado', async () => {
    lanc({ competencia: '2026-04', tipo: 'receita', direcao: 'entrada', valor: 9999 });
    lanc({ tipo: 'receita', direcao: 'entrada', valor: 1000 });
    lanc({ valor: 300 });
    lanc({ tipo: 'transferencia', valor: 5000 });
    expect((await extrato()).resumo).toEqual({
      saldo_inicial: 0, total_receitas: 1000, total_despesas: 300, resultado: 700, saldo_atual: 700,
    });
  });

  it('RP-20: estorno de cartão abate da categoria no resumo e no dashboard', async () => {
    lanc({ categoria: 'Compras', valor: 100 });
    lanc({ categoria: 'Compras', valor: 40, direcao: 'entrada', origem: 'pluggy' });
    expect((await extrato()).resumo).toMatchObject({ total_receitas: 0, total_despesas: 60 });
    expect((await chamar('obterDashboard'))._body.gastosPorCategoria).toEqual({ Compras: 60 });
  });

  it('cada transação leva os campos do contrato e nenhum dado interno', async () => {
    lanc({ origem: 'pluggy', contaId: OUTRO, idExterno: 'segredo', bruto: { descricao: 'Loja Azul 98765', categoriaId: 'interna' }, situacao: 'pendente', parcela: { numero: 2, total: 3, dataCompra: null } });
    const corpo = await extrato();
    expect(corpo.transacoes[0]).toMatchObject({
      direcao: 'saida', contaId: OUTRO, origem: 'pluggy', situacao: 'pendente', categoriaEditada: false,
      parcela: { numero: 2, total: 3 }, importadoViaPdf: false, investimentoRef: null,
      destinatario: 'Loja Azul', // EC-10: só o nome, sem números
    });
    expect(JSON.stringify(corpo)).not.toMatch(/segredo|bruto|98765|interna/);
  });

  it('excluído e pendente ausente somem do extrato e da lista de meses', async () => {
    lanc({ deletadoEm: new Date() });
    lanc({ ausenteDesde: new Date() });
    lanc({ competencia: '2026-03' });
    expect((await extrato()).transacoes).toEqual([]);
    expect((await chamar('listarMeses'))._body).toEqual({ meses: ['2026-03'] });
  });

  it('o arquivo antigo não reaparece no extrato', async () => {
    arquivar([{ tipo: 'despesa', valor: 10 }], { competencia: '2026-05' });
    expect((await extrato()).transacoes).toEqual([]);
  });

  it('outro usuário não vê os lançamentos', async () => {
    lanc();
    expect((await extrato('2026-05', OUTRO)).transacoes).toEqual([]);
  });

  it('dashboard mostra o último mês até hoje, não o da parcela futura', async () => {
    lanc();
    lanc({ competencia: '2026-09', situacao: 'pendente' });
    lanc({ tipo: 'transferencia', categoria: 'Transferência' });
    const { _body } = await chamar('obterDashboard');
    expect(_body.competencia).toBe('2026-05');
    expect(_body.gastosPorCategoria).toEqual({ Alimentação: 100 });
  });
});

describe('nova transação', () => {
  it('grava o lançamento com a direção do tipo e a data dentro da competência', async () => {
    expect((await nova({ competencia: '2026-02' }))._status).toBe(200);
    expect(lancamentos()[0]).toMatchObject({ origem: 'manual', tipo: 'despesa', direcao: 'saida', competencia: '2026-02' });
    expect(lancamentos()[0].data_hora.toISOString()).toBe('2026-02-20T00:00:00.000Z');
  });

  it('categoria Transferência é aceita e fica fora dos totais', async () => {
    expect(schemas.transacao.validate({ competencia: '2026-05', tipo: 'despesa', categoria: 'Transferência', valor: 1, descricao: 'x' }).error).toBeUndefined();
    expect((await nova({ categoria: 'Transferência' }))._body).toMatchObject({ transacao: { tipo: 'transferencia', direcao: 'saida' }, resumo: { total_despesas: 0 } });
  });
});

describe('roteamento de aportes (RW-1 a RW-6, RP-10, RP-11)', () => {
  it('RP-10: aporte em cofrinho é transferência de saída e soma no saldo', async () => {
    const res = await nova({ categoria: 'Investimentos', valor: 200, investimentoRef: REF });
    expect(res._body.transacao).toMatchObject({ tipo: 'transferencia', direcao: 'saida', investimentoRef: REF });
    expect(res._body.resumo.total_despesas).toBe(0);
    expect(cofrinho().valorAtual).toBe(200);
  });

  it('RP-10: receita em Investimentos é saque, transferência de entrada', async () => {
    aporte({ valor: 200 });
    const res = await nova({ tipo: 'receita', categoria: 'Investimentos', valor: 50, investimentoRef: REF });
    expect(res._body.transacao).toMatchObject({ tipo: 'transferencia', direcao: 'entrada' });
    expect(cofrinho().valorAtual).toBe(150);
  });

  it('RW-1: rejeita investimento sem destino, e destino fora de Investimentos', async () => {
    expect(await nova({ categoria: 'Investimentos' })).toMatchObject({ _status: 400, _body: { erro: expect.stringMatching(/destino/) } });
    expect((await nova({ investimentoRef: REF }))._status).toBe(400);
    expect(lancamentos()).toHaveLength(0);
  });

  it('RW-2: ativo não aceita saque, e nenhum destino órfão é criado', async () => {
    const res = await nova({ tipo: 'receita', categoria: 'Investimentos', novoDestino: { destinoTipo: 'ativo', tipo: 'CDB', nome: 'Novo' } });
    expect(res).toMatchObject({ _status: 400, _body: { erro: expect.stringMatching(/incoerente/i) } });
    expect(Investment.create).not.toHaveBeenCalled();
  });

  it('RW-1: cofrinho de outro usuário não serve de destino', async () => {
    cofrinho().usuario_id = OUTRO;
    expect((await nova({ categoria: 'Investimentos', investimentoRef: REF }))._status).toBe(404);
  });

  it('RW-6: cria o cofrinho na hora e vincula o lançamento', async () => {
    const res = await nova({ categoria: 'Investimentos', valor: 150, novoDestino: { destinoTipo: 'cofrinho', nome: 'Viagem', valorMeta: 5000, cor: '#ff0000' } });
    const criado = banco.docs(Goal)[1];
    expect(res._body.transacao.investimentoRef.destinoId).toBe(String(criado._id));
    expect(criado.valorAtual).toBe(150);
  });

  it('RP-11: saldo soma a base, os vínculos do arquivo e os novos', async () => {
    Object.assign(cofrinho(), { saldoBase: 1000 });
    const ref = { investimentoRef: REF };
    arquivar([
      { tipo: 'despesa', valor: 300, ...ref }, { tipo: 'receita', valor: 100, ...ref },
      { tipo: 'despesa', valor: 999, deletadoEm: new Date(), ...ref },
    ]);
    await nova({ categoria: 'Investimentos', valor: 50, investimentoRef: REF });
    expect(cofrinho().valorAtual).toBe(1250);
  });

  it('RP-11: saque maior que o saldo responde 409 e não grava', async () => {
    aporte({ valor: 100 });
    expect((await nova({ tipo: 'receita', categoria: 'Investimentos', valor: 100.01, investimentoRef: REF }))._status).toBe(409);
    expect(lancamentos()).toHaveLength(1);
  });

  it('RP-12: aporte em ativo congelado fica no ledger sem mudar o valor do ativo', async () => {
    expect((await nova({ categoria: 'Investimentos', investimentoRef: { destinoTipo: 'ativo', destinoId: ATIVO } }))._status).toBe(200);
    expect(banco.docs(Investment)[0].valor).toBe(700);
  });

  it('RW-3/RW-4: excluir estorna o saldo, mas não pode deixá-lo negativo', async () => {
    const deposito = aporte({ valor: 100 });
    const saque = aporte({ valor: 50, direcao: 'entrada' });
    expect((await excluir(deposito._id))._status).toBe(409);
    expect(lancamentos()[0].deletadoEm).toBeNull();
    expect((await excluir(saque._id))._status).toBe(200);
    expect(cofrinho().valorAtual).toBe(100);
  });

  it('RW-3/RW-4: editar o valor ajusta o saldo e respeita o piso zero', async () => {
    const deposito = aporte({ valor: 100 });
    aporte({ valor: 50, direcao: 'entrada' });
    expect((await editar(deposito._id, { valor: 40 }))._status).toBe(409);
    expect((await editar(deposito._id, { valor: 300 }))._status).toBe(200);
    expect(cofrinho().valorAtual).toBe(250);
  });

  it('RW-5: mover de mês preserva o vínculo, o saldo e o próprio lançamento', async () => {
    const deposito = aporte({ valor: 100 });
    const res = await editar(deposito._id, { data_hora: '2026-06-15' });
    expect(res._body).toMatchObject({ competencia: '2026-06', transacao: { _id: deposito._id, investimentoRef: REF } });
    expect(cofrinho().valorAtual).toBe(100);
    expect(lancamentos()).toHaveLength(1);
  });

  it('total investido é líquido e respeita o mês limite', async () => {
    aporte({ valor: 100 });
    aporte({ valor: 30, direcao: 'entrada' });
    aporte({ valor: 500, competencia: '2026-07' });
    expect((await chamar('totalInvestido', { query: { ate: '2026-05' } }))._body).toEqual({ total: 70 });
    expect((await chamar('totalInvestido'))._body).toEqual({ total: 570 });
  });
});

describe('edição', () => {
  it('altera só o que foi enviado e devolve o resumo novo', async () => {
    const { _id } = lanc();
    const res = await editar(_id, { categoria: 'Transporte', valor: 250 });
    expect(res._body.resumo.total_despesas).toBe(250);
    expect(res._body.competencia).toBeUndefined();
    expect(lancamentos()[0]).toMatchObject({ categoria: 'Transporte', valor: 250, descricao: 'Mercado', tipo: 'despesa' });
  });

  it('RP-7: marca como editado só o que mudou de verdade', async () => {
    const { _id } = lanc({ origem: 'pluggy' });
    await editar(_id, { categoria: 'Lazer', valor: 100, descricao: 'Mercado', data_hora: '2026-05-10', tipo: 'despesa' });
    expect(lancamentos()[0]).toMatchObject({
      categoriaEditada: true, valorEditado: false, descricaoEditada: false, dataEditada: false, tipoEditado: false,
    });
    await editar(_id, { valor: 99, descricao: 'X', data_hora: '2026-05-11', tipo: 'receita' });
    expect(lancamentos()[0]).toMatchObject({ valorEditado: true, descricaoEditada: true, dataEditada: true, tipoEditado: true, direcao: 'entrada' });
  });

  it('lançamento manual não recebe marca de edição', async () => {
    const { _id } = lanc();
    await editar(_id, { categoria: 'Lazer' });
    expect(lancamentos()[0].categoriaEditada).toBe(false);
  });

  it('marcar e desmarcar transferência tira e devolve o gasto aos totais', async () => {
    const { _id } = lanc({ origem: 'pluggy', bruto: { descricao: 'Padaria', categoriaId: '11000000' } });
    expect((await editar(_id, { tipo: 'transferencia' }))._body).toMatchObject({
      resumo: { total_despesas: 0 }, transacao: { tipo: 'transferencia', direcao: 'saida', categoria: 'Transferência', categoriaEditada: false },
    });
    expect((await editar(_id, { tipo: 'despesa' }))._body).toMatchObject({
      resumo: { total_despesas: 100 }, transacao: { tipo: 'despesa', categoria: 'Alimentação' },
    });
  });

  it('RP-20: editar a categoria de um estorno grava e mantém a direção', async () => {
    const { _id } = lanc({ origem: 'pluggy', direcao: 'entrada' });
    expect((await editar(_id, { categoria: 'Lazer' }))._status).toBe(200);
    expect(lancamentos()[0]).toMatchObject({ tipo: 'despesa', direcao: 'entrada', categoria: 'Lazer', tipoEditado: false });
  });

  it('data inválida responde 400', async () => {
    expect((await editar(lanc()._id, { data_hora: '2026-02-31' }))._status).toBe(400);
  });

  it('excluído ou ausente responde 404', async () => {
    expect((await editar(lanc({ deletadoEm: new Date() })._id, { valor: 1 }))._status).toBe(404);
    expect((await editar(lanc({ ausenteDesde: new Date() })._id, { valor: 1 }))._status).toBe(404);
  });

  it.each([['editar', (id) => editar(id, { valor: 1 }, OUTRO)], ['excluir', (id) => excluir(id, OUTRO)]])(
    'outro usuário não consegue %s', async (_, acao) => {
      const { _id } = lanc();
      expect((await acao(_id))._status).toBe(403);
      expect(lancamentos()[0]).toMatchObject({ valor: 100, deletadoEm: null });
    });

  it('id malformado responde 403, não 500', async () => {
    expect((await excluir('nao-e-id'))._status).toBe(403);
  });

  it('exclusão marca deletadoEm e repetir é inofensivo', async () => {
    const { _id } = lanc();
    expect((await excluir(_id))._body).toMatchObject({ mensagem: 'Removido!', resumo: { total_despesas: 0 } });
    expect(lancamentos()).toHaveLength(1);
    expect((await excluir(_id))._status).toBe(200);
  });
});

describe('importação de PDF', () => {
  const item = (o = {}) => ({ competencia: '2026-05', tipo: 'despesa', categoria: 'Outros', valor: 10, descricao: 'x', data_hora: '2026-05-03', ...o });
  const importar = (transacoes) => chamar('importarTransacoes', { body: { transacoes } });

  it('grava com origem pdf e recalcula cada cofrinho', async () => {
    const res = await importar([item(), item({ categoria: 'Investimentos', investimentoRef: REF }), item({ categoria: 'Investimentos', investimentoRef: REF })]);
    expect(res._status).toBe(201);
    expect(res._body.transacoes[0]).toMatchObject({ origem: 'pdf', importadoViaPdf: true, competencia: '2026-05' });
    expect(cofrinho().valorAtual).toBe(20);
  });

  it('um item inválido recusa o lote antes de gravar ou criar destino', async () => {
    const res = await importar([
      item({ categoria: 'Investimentos', novoDestino: { destinoTipo: 'cofrinho', nome: 'V', valorMeta: 10 } }),
      item({ categoria: 'Investimentos' }),
    ]);
    expect(res._status).toBe(400);
    expect(Goal.create).not.toHaveBeenCalled();
    expect(lancamentos()).toHaveLength(0);
  });
});

describe('RP-13 — metas', () => {
  const definir = (competencia, limites) => chamar('definirLimites', { params: { competencia }, body: { limites } });

  it('mês sem orçamento herda o anterior mais recente', async () => {
    await definir('2026-02', { Lazer: 100 });
    await definir('2026-04', { Lazer: 200, 'gastos_fixos.aluguel': 1500 });
    expect((await extrato('2026-05')).limites).toEqual({ Lazer: 200, 'gastos_fixos.aluguel': 1500 });
    expect((await extrato('2026-03')).limites).toEqual({ Lazer: 100 });
  });

  it('sem nenhum orçamento, herda da carteira arquivada mais recente', async () => {
    arquivar([], { competencia: '2025-12', limites_gastos: { Lazer: 1 } });
    arquivar([], { competencia: '2026-01', limites_gastos: { Lazer: 50 } });
    const corpo = await extrato();
    expect(corpo.limites).toEqual({ Lazer: 50 });
    expect(corpo.limites_gastos).toEqual({ Lazer: 50 });
  });

  it('salvar de novo substitui os limites do mês', async () => {
    await definir('2026-05', { Lazer: 100, Saúde: 5 });
    expect((await definir('2026-05', { Lazer: 80 }))._body).toEqual({ Lazer: 80 });
    expect((await extrato()).limites).toEqual({ Lazer: 80 });
  });

  it('metas do navegador entram sem sobrescrever as do servidor, uma vez só', async () => {
    await definir('2026-04', { Lazer: 80 });
    const enviar = () => chamar('definirLimites', {
      params: { competencia: '2026-05' }, body: { limites: { Lazer: 999, Pet: 50 }, somenteNovos: true },
    });
    expect((await enviar())._body).toEqual({ Lazer: 80, Pet: 50 });
    expect((await extrato('2026-05')).limites).toEqual({ Lazer: 80, Pet: 50 });
    await definir('2026-05', { Lazer: 10, Pet: 20 });
    expect((await enviar())._body).toEqual({ Lazer: 10, Pet: 20 });
  });

  it('sem nada novo, as metas do navegador não criam orçamento', async () => {
    await definir('2026-04', { Lazer: 80 });
    await chamar('definirLimites', { params: { competencia: '2026-05' }, body: { limites: { Lazer: 1 }, somenteNovos: true } });
    expect(banco.docs(Orcamento)).toHaveLength(1);
  });

  it('outro usuário não herda os meus limites', async () => {
    await definir('2026-05', { Lazer: 100 });
    expect((await extrato('2026-05', OUTRO)).limites).toEqual({});
  });

  it('iniciar um mês fixa os limites herdados, uma vez só', async () => {
    await definir('2026-04', { Lazer: 9 });
    const iniciar = () => chamar('iniciarMes', { body: { competencia: '2026-05' } });
    expect(await iniciar()).toMatchObject({ _status: 201, _body: { competencia: '2026-05', transacoes: [], limites: { Lazer: 9 } } });
    expect((await iniciar())._status).toBe(400);
  });
});

describe('schema de edição', () => {
  const erro = (body) => schemas.editarTransacao.validate(body).error?.details[0].message;

  it('aceita transferência com ou sem direção', () => {
    expect(erro({ tipo: 'transferencia' })).toBeUndefined();
    expect(erro({ tipo: 'transferencia', direcao: 'entrada' })).toBeUndefined();
    expect(erro({ tipo: 'transferencia', direcao: 'lado' })).toMatch(/direcao/);
  });

  it('rejeita valor negativo e corpo vazio; aceita um campo só', () => {
    expect(erro({ valor: -5 })).toMatch(/positivo/);
    expect(erro({})).toMatch(/ao menos um campo/);
    expect(erro({ valor: 10 })).toBeUndefined();
    expect(erro({ data_hora: '2026-06-15' })).toBeUndefined();
  });
});

describe('schema de criação — roteamento de aporte', () => {
  const base = { competencia: '2026-05', tipo: 'despesa', categoria: 'Investimentos', valor: 100, descricao: 'Aporte' };

  it('aceita destino existente e destino a criar', () => {
    expect(schemas.transacao.validate({ ...base, investimentoRef: REF }).value.investimentoRef).toEqual(REF);
    expect(schemas.transacao.validate({ ...base, novoDestino: { destinoTipo: 'cofrinho', nome: 'Viagem', valorMeta: 5 } }).error).toBeUndefined();
  });
});

describe('coletarParcelasPorDestino — entrada do motor de rendimento (RR-2/RR-5)', () => {
  const refAtivo = { investimentoRef: { destinoTipo: 'ativo', destinoId: ATIVO } };
  const coletar = (id = EU) => ledger.coletarParcelasPorDestino(id);

  it('junta arquivo e ledger por destino, em ordem cronológica e com saque negativo', async () => {
    aporte({ valor: 200, data_hora: '2026-05-05' });
    aporte({ valor: 50, direcao: 'entrada', data_hora: '2026-05-06' });
    aporte({ valor: 9, ...refAtivo });
    arquivar([{ tipo: 'despesa', valor: 100, data_hora: '2026-01-05', investimentoRef: REF }]);
    const mapa = await coletar();
    expect(mapa.get(COFRINHO).map((p) => [p.data.toISOString().slice(0, 10), p.valor]))
      .toEqual([['2026-01-05', 100], ['2026-05-05', 200], ['2026-05-06', -50]]);
    expect(mapa.get(ATIVO)).toHaveLength(1);
  });

  it('ignora excluído, sem vínculo e de outro usuário', async () => {
    aporte({ deletadoEm: new Date() });
    lanc();
    aporte({ usuario_id: OUTRO });
    expect((await coletar()).size).toBe(0);
  });
});
