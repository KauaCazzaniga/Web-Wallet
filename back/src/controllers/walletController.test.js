// Testes: walletController — editarTransacao + roteamento de aportes (investimentoRef)
// Abordagem: testa os métodos REAIS exportados (não reimplementações).
//   - connectDB é curto-circuitado via global.mongoose.conn (ver nota no CLAUDE.md raiz).
//   - Os models Wallet/Goal/Investment são espionados (deduplicados por mongoose.models →
//     mesmo objeto do require que o controller usa).
//   - req.wallet é injetado (como faz verifyTransactionOwnership em produção).
// Cobre as regras de negócio: PATCH parcial, recálculo do resumo, 404 em transação
// inexistente/deletada, move entre competências, e o roteamento de aportes RW-1..RW-6.
// Rodar: vitest run (npm run test em back/src)

import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';

import Wallet from '../models/Wallet';
import Goal from '../models/Goal';
import Investment from '../models/Investment';
import { editarTransacao, adicionarTransacao, deletarTransacao } from './walletController.js';
import { schemas } from '../middlewares/validate';

// Curto-circuita connectDB: database.js retorna cedo se já houver conexão em cache.
if (!global.mongoose) global.mongoose = { conn: null, promise: null };
global.mongoose.conn = global.mongoose.conn || {};

// Um ObjectId-ish de 24 hex para passar em mongoose.Types.ObjectId.isValid.
const OID_COFRINHO = 'a1a1a1a1a1a1a1a1a1a1a1a1';
const OID_ATIVO = 'b2b2b2b2b2b2b2b2b2b2b2b2';

// Wallet.find é usado de duas formas:
//   - sincronizarCarteirasEmCadeia: Wallet.find(...).sort(...) → Promise<array>
//   - recalcular/projetarSaldoDestino: for (const w of await Wallet.find(...))
// Por isso o retorno precisa ser iterável E ter .sort() que devolve uma Promise.
const makeFindResult = (arr = []) => {
  const result = arr.slice();
  result.sort = () => Promise.resolve(arr.slice());
  result.then = undefined; // garante que não é tratado como thenable inesperado
  return result;
};

let walletsNoBanco = [];

beforeAll(() => {
  vi.spyOn(Wallet, 'find');
  vi.spyOn(Wallet, 'findOne');
  vi.spyOn(Wallet, 'create');
  vi.spyOn(Goal, 'findOne');
  vi.spyOn(Goal, 'create');
  vi.spyOn(Investment, 'findOne');
  vi.spyOn(Investment, 'create');
});

beforeEach(() => {
  vi.clearAllMocks();
  walletsNoBanco = [];
  // Por padrão, o "banco" de carteiras para os helpers de scan reflete walletsNoBanco.
  Wallet.find.mockImplementation(() => makeFindResult(walletsNoBanco));
});

// ── Helpers ────────────────────────────────────────────────────────────────

const makeTransacao = (o = {}) => ({
  _id: 't1',
  tipo: 'despesa',
  categoria: 'Alimentação',
  valor: 100,
  descricao: 'Mercado',
  data_hora: new Date('2026-05-10T00:00:00.000Z'),
  tags: [],
  importadoViaPdf: false,
  deletadoEm: null,
  investimentoRef: undefined,
  toObject() { const { toObject, ...rest } = this; return { ...rest }; },
  ...o,
});

// Simula um documento Wallet do Mongoose o suficiente para o controller:
// transacoes.id(), transacoes.push() (cria subdoc com toObject) e save().
const makeWallet = (o = {}) => {
  const transacoes = o.transacoes || [makeTransacao()];
  transacoes.id = (id) => transacoes.find((t) => String(t._id) === String(id)) || null;
  const nativePush = Array.prototype.push;
  transacoes.push = function push(obj) {
    return nativePush.call(this, {
      ...obj,
      _id: `gen-${this.length}`,
      deletadoEm: obj.deletadoEm ?? null,
      toObject() { const { toObject, ...rest } = this; return { ...rest }; },
    });
  };
  return {
    usuario_id: 'user-1',
    competencia: '2026-05',
    resumo: { saldo_inicial: 0, total_receitas: 0, total_despesas: 0, saldo_atual: 0 },
    transacoes,
    saveCount: 0,
    async save() { this.saveCount++; return this; },
    ...o,
  };
};

const makeRes = () => {
  const res = { _status: 200, _body: null };
  res.status = (c) => { res._status = c; return res; };
  res.json = (b) => { res._body = b; return res; };
  return res;
};

const makeReq = (wallet, body = {}, params = {}) => ({
  usuarioId: 'user-1',
  wallet,
  params: { transacaoId: 't1', ...params },
  body,
});

// Cofrinho mockado com save() que captura o valorAtual persistido.
const makeCofrinho = (o = {}) => ({
  _id: OID_COFRINHO,
  usuario_id: 'user-1',
  nome: 'Reserva',
  valorMeta: 1000,
  valorAtual: 0,
  saldoBase: 0,
  cor: '#3b82f6',
  ativo: true,
  saveCount: 0,
  async save() { this.saveCount++; return this; },
  ...o,
});

const makeAtivo = (o = {}) => ({
  _id: OID_ATIVO,
  usuario_id: 'user-1',
  tipo: 'CDB',
  nome: 'CDB Teste',
  valor: 0,
  saldoBase: 0,
  rendimento: 0,
  ativo: true,
  saveCount: 0,
  async save() { this.saveCount++; return this; },
  ...o,
});

// Goal.findOne é chamado de 2 formas: direta (recalcular/resolver) e .select().lean()
// (projetarSaldoDestino). Este builder atende ambas.
const goalQuery = (doc) => {
  const q = Promise.resolve(doc);
  q.select = () => ({ lean: () => Promise.resolve(doc ? { saldoBase: doc.saldoBase } : null) });
  return q;
};
const investQuery = (doc) => {
  const q = Promise.resolve(doc);
  q.select = () => ({ lean: () => Promise.resolve(doc ? { saldoBase: doc.saldoBase } : null) });
  return q;
};

// ── editarTransacao — edição in-place (mesmo mês) ───────────────────────────

describe('walletController.editarTransacao — mesmo mês', () => {
  it('atualiza categoria e valor da transação e recalcula o resumo', async () => {
    const wallet = makeWallet();
    const res = makeRes();

    await editarTransacao(makeReq(wallet, { categoria: 'Transporte', valor: 250 }), res);

    expect(res._status).toBe(200);
    const tx = wallet.transacoes.id('t1');
    expect(tx.categoria).toBe('Transporte');
    expect(tx.valor).toBe(250);
    expect(wallet.resumo.total_despesas).toBe(250);
    expect(wallet.resumo.saldo_atual).toBe(-250);
    expect(wallet.saveCount).toBe(1);
  });

  it('mantém descrição e tipo quando não enviados (PATCH parcial)', async () => {
    const wallet = makeWallet();
    const res = makeRes();

    await editarTransacao(makeReq(wallet, { valor: 80 }), res);

    const tx = wallet.transacoes.id('t1');
    expect(tx.descricao).toBe('Mercado');
    expect(tx.tipo).toBe('despesa');
    expect(tx.valor).toBe(80);
  });

  it('atualiza só a data (mesmo mês) sem mover de carteira', async () => {
    const wallet = makeWallet();
    const res = makeRes();

    await editarTransacao(makeReq(wallet, { data_hora: '2026-05-25' }), res);

    expect(res._status).toBe(200);
    expect(res._body.competencia).toBeUndefined();
    expect(Wallet.findOne).not.toHaveBeenCalled();
  });
});

// ── editarTransacao — transação ausente/deletada ────────────────────────────

describe('walletController.editarTransacao — não encontrada', () => {
  it('retorna 404 quando a transação não existe na carteira', async () => {
    const wallet = makeWallet();
    const res = makeRes();

    await editarTransacao(makeReq(wallet, { valor: 50 }, { transacaoId: 'inexistente' }), res);

    expect(res._status).toBe(404);
  });

  it('retorna 404 quando a transação já foi soft-deletada', async () => {
    const wallet = makeWallet({ transacoes: [makeTransacao({ deletadoEm: new Date() })] });
    const res = makeRes();

    await editarTransacao(makeReq(wallet, { valor: 50 }), res);

    expect(res._status).toBe(404);
  });
});

// ── editarTransacao — move entre competências ───────────────────────────────

describe('walletController.editarTransacao — mudança de mês', () => {
  it('move a transação para a carteira do novo mês quando a data muda de mês', async () => {
    const origem = makeWallet();
    const destino = makeWallet({ competencia: '2026-06', transacoes: [] });
    Wallet.findOne.mockResolvedValue(destino);
    const res = makeRes();

    await editarTransacao(makeReq(origem, { data_hora: '2026-06-15' }), res);

    expect(res._status).toBe(200);
    expect(res._body.competencia).toBe('2026-06');
    const orig = origem.transacoes.find((t) => t._id === 't1');
    expect(orig.deletadoEm).toBeInstanceOf(Date);
    expect(destino.transacoes).toHaveLength(1);
    expect(destino.transacoes[0].valor).toBe(100);
    expect(destino.transacoes[0].categoria).toBe('Alimentação');
    expect(destino.resumo.total_despesas).toBe(100);
  });
});

// ── Roteamento de aportes — RW-1..RW-6 (regras de negócio Wallet) ────────────

describe('walletController.adicionarTransacao — roteamento de aporte', () => {
  it('roteia aporte para cofrinho e incrementa o saldo do cofrinho', async () => {
    const cofrinho = makeCofrinho({ saldoBase: 0 });
    const wallet = makeWallet({ transacoes: [] });
    // resolverDestino valida existência (findOne com ativo:true) e recalcular usa findOne direto.
    Goal.findOne.mockImplementation(() => goalQuery(cofrinho));
    // obterOuCriarWallet → Wallet.findOne acha a carteira do mês.
    Wallet.findOne.mockResolvedValue(wallet);
    // após save, recalcular varre as carteiras do banco — incluímos a wallet com a tx criada.
    walletsNoBanco = [wallet];
    const res = makeRes();

    await adicionarTransacao(
      makeReq(wallet, {
        competencia: '2026-05',
        tipo: 'despesa',
        categoria: 'Investimentos',
        valor: 200,
        descricao: 'Aporte mensal',
        investimentoRef: { destinoTipo: 'cofrinho', destinoId: OID_COFRINHO },
      }),
      res,
    );

    expect(res._status).toBe(200);
    // a transação criada carrega o vínculo
    const tx = wallet.transacoes[wallet.transacoes.length - 1];
    expect(tx.investimentoRef.destinoTipo).toBe('cofrinho');
    expect(String(tx.investimentoRef.destinoId)).toBe(OID_COFRINHO);
    // recalcularSaldoDestino persistiu valorAtual = saldoBase(0) + 200
    expect(cofrinho.valorAtual).toBe(200);
    expect(cofrinho.saveCount).toBe(1);
  });

  it('rejeita transação de investimento sem destino', async () => {
    const wallet = makeWallet({ transacoes: [] });
    Wallet.findOne.mockResolvedValue(wallet);
    const res = makeRes();

    await adicionarTransacao(
      makeReq(wallet, {
        competencia: '2026-05',
        tipo: 'despesa',
        categoria: 'Investimentos',
        valor: 200,
        descricao: 'Aporte sem destino',
      }),
      res,
    );

    expect(res._status).toBe(400);
    expect(res._body.erro).toMatch(/destino/i);
  });

  it('rejeita depósito de cofrinho lançado como receita (tipo incoerente)', async () => {
    const ativo = makeAtivo();
    Investment.findOne.mockImplementation(() => investQuery(ativo));
    const wallet = makeWallet({ transacoes: [] });
    Wallet.findOne.mockResolvedValue(wallet);
    const res = makeRes();

    await adicionarTransacao(
      makeReq(wallet, {
        competencia: '2026-05',
        tipo: 'receita',
        categoria: 'Investimentos',
        valor: 200,
        descricao: 'Saque indevido como receita?',
        // receita em cofrinho seria saque — mas o spec marca incoerência só p/ ativo;
        // aqui forçamos um ativo recebendo receita para validar a incoerência.
        investimentoRef: { destinoTipo: 'ativo', destinoId: OID_ATIVO },
      }),
      res,
    );

    // ativo + receita é incoerente (RW-2) → 400
    expect(res._status).toBe(400);
    expect(res._body.erro).toMatch(/incoerente/i);
  });

  it('cria cofrinho na hora ao rotear destino novo e vincula a transação', async () => {
    const cofrinhoCriado = makeCofrinho({ _id: OID_COFRINHO, saldoBase: 0 });
    Goal.create.mockResolvedValue(cofrinhoCriado);
    // recalcular vai buscar o cofrinho recém-criado por findOne
    Goal.findOne.mockImplementation(() => goalQuery(cofrinhoCriado));
    const wallet = makeWallet({ transacoes: [] });
    Wallet.findOne.mockResolvedValue(wallet);
    walletsNoBanco = [wallet];
    const res = makeRes();

    await adicionarTransacao(
      makeReq(wallet, {
        competencia: '2026-05',
        tipo: 'despesa',
        categoria: 'Investimentos',
        valor: 150,
        descricao: 'Primeiro aporte',
        novoDestino: { destinoTipo: 'cofrinho', nome: 'Viagem', valorMeta: 5000, cor: '#ff0000' },
      }),
      res,
    );

    expect(res._status).toBe(200);
    expect(Goal.create).toHaveBeenCalledTimes(1);
    const tx = wallet.transacoes[wallet.transacoes.length - 1];
    expect(tx.investimentoRef.destinoTipo).toBe('cofrinho');
    expect(String(tx.investimentoRef.destinoId)).toBe(OID_COFRINHO);
    expect(cofrinhoCriado.valorAtual).toBe(150);
  });
});

describe('walletController.deletarTransacao — vínculo de investimento', () => {
  it('excluir transação vinculada estorna o saldo do destino', async () => {
    const cofrinho = makeCofrinho({ saldoBase: 0, valorAtual: 200 });
    Goal.findOne.mockImplementation(() => goalQuery(cofrinho));
    const txVinculada = makeTransacao({
      _id: 't1', valor: 200,
      investimentoRef: { destinoTipo: 'cofrinho', destinoId: OID_COFRINHO },
    });
    const wallet = makeWallet({ transacoes: [txVinculada] });
    walletsNoBanco = [wallet];
    const res = makeRes();

    await deletarTransacao(makeReq(wallet, {}, { transacaoId: 't1' }), res);

    expect(res._status).toBe(200);
    expect(txVinculada.deletadoEm).toBeInstanceOf(Date);
    // após o soft-delete, a soma vinculada é 0 → valorAtual estornado para saldoBase (0)
    expect(cofrinho.valorAtual).toBe(0);
    expect(cofrinho.saveCount).toBeGreaterThanOrEqual(1);
  });

  it('rejeita exclusão que deixaria o cofrinho negativo', async () => {
    const cofrinho = makeCofrinho({ saldoBase: 0, valorAtual: 50 });
    Goal.findOne.mockImplementation(() => goalQuery(cofrinho));
    // Ledger: depósito de 100 (t1) + saque de 50 (t2). Saldo derivado = 50.
    // Excluir o depósito deixaria 0 - 50 = -50 → 409.
    const deposito = makeTransacao({
      _id: 't1', tipo: 'despesa', valor: 100,
      investimentoRef: { destinoTipo: 'cofrinho', destinoId: OID_COFRINHO },
    });
    const saque = makeTransacao({
      _id: 't2', tipo: 'receita', valor: 50,
      investimentoRef: { destinoTipo: 'cofrinho', destinoId: OID_COFRINHO },
    });
    const wallet = makeWallet({ transacoes: [deposito, saque] });
    walletsNoBanco = [wallet];
    const res = makeRes();

    await deletarTransacao(makeReq(wallet, {}, { transacaoId: 't1' }), res);

    expect(res._status).toBe(409);
    expect(deposito.deletadoEm).toBeNull(); // não removeu
  });
});

describe('walletController.editarTransacao — vínculo de investimento', () => {
  it('editar valor de transação vinculada ajusta o saldo do destino', async () => {
    const cofrinho = makeCofrinho({ saldoBase: 0, valorAtual: 100 });
    Goal.findOne.mockImplementation(() => goalQuery(cofrinho));
    const txVinculada = makeTransacao({
      _id: 't1', tipo: 'despesa', valor: 100, categoria: 'Investimentos',
      investimentoRef: { destinoTipo: 'cofrinho', destinoId: OID_COFRINHO },
    });
    const wallet = makeWallet({ transacoes: [txVinculada] });
    walletsNoBanco = [wallet];
    const res = makeRes();

    await editarTransacao(makeReq(wallet, { valor: 300 }), res);

    expect(res._status).toBe(200);
    // o vínculo é preservado e o saldo passa a refletir 300
    expect(txVinculada.investimentoRef.destinoTipo).toBe('cofrinho');
    expect(cofrinho.valorAtual).toBe(300);
  });

  it('mover transação de investimento de mês mantém o vínculo e o saldo', async () => {
    const cofrinho = makeCofrinho({ saldoBase: 0, valorAtual: 100 });
    Goal.findOne.mockImplementation(() => goalQuery(cofrinho));
    const txVinculada = makeTransacao({
      _id: 't1', tipo: 'despesa', valor: 100, categoria: 'Investimentos',
      investimentoRef: { destinoTipo: 'cofrinho', destinoId: OID_COFRINHO },
    });
    const origem = makeWallet({ transacoes: [txVinculada] });
    const destino = makeWallet({ competencia: '2026-06', transacoes: [] });
    Wallet.findOne.mockResolvedValue(destino);
    // após o move, o banco tem ambas as carteiras (origem com tx soft-deletada, destino com a recriada)
    walletsNoBanco = [origem, destino];
    const res = makeRes();

    await editarTransacao(makeReq(origem, { data_hora: '2026-06-15' }), res);

    expect(res._status).toBe(200);
    expect(res._body.competencia).toBe('2026-06');
    // a recriação preserva o vínculo
    const recriada = destino.transacoes[0];
    expect(recriada.investimentoRef.destinoTipo).toBe('cofrinho');
    expect(String(recriada.investimentoRef.destinoId)).toBe(OID_COFRINHO);
    // saldo do destino inalterado: origem (deletada, soma 0) + destino (despesa 100) = 100
    expect(cofrinho.valorAtual).toBe(100);
  });
});

describe('walletController — ownership (regra de negócio)', () => {
  it('transação vinculada a outro usuário retorna 403/404 (ownership)', async () => {
    // Em produção, verifyTransactionOwnership só injeta req.wallet quando a transação
    // pertence ao usuário; uma transação de outro usuário simplesmente não está na carteira
    // injetada. Aqui simulamos o efeito: a carteira do usuário não contém a transação alvo.
    const wallet = makeWallet({ transacoes: [makeTransacao({ _id: 'minha-tx' })] });
    const res = makeRes();

    await editarTransacao(makeReq(wallet, { valor: 50 }, { transacaoId: 'tx-de-outro' }), res);

    // o controller não encontra a transação na carteira do dono → 404 (não vaza recurso alheio)
    expect([403, 404]).toContain(res._status);
  });
});

// ── Schema de validação (invariantes de domínio) ────────────────────────────

describe('schema editarTransacao', () => {
  it('rejeita valor negativo (deve ser positivo)', () => {
    const { error } = schemas.editarTransacao.validate({ valor: -5 });
    expect(error).toBeTruthy();
    expect(error.details[0].message).toMatch(/positivo/);
  });

  it('rejeita objeto vazio (ao menos um campo)', () => {
    const { error } = schemas.editarTransacao.validate({});
    expect(error).toBeTruthy();
    expect(error.details[0].message).toMatch(/ao menos um campo/);
  });

  it('aceita atualização parcial de um único campo', () => {
    const { error } = schemas.editarTransacao.validate({ valor: 10 });
    expect(error).toBeUndefined();
  });

  it('aceita data em formato ISO (YYYY-MM-DD)', () => {
    const { error } = schemas.editarTransacao.validate({ data_hora: '2026-06-15' });
    expect(error).toBeUndefined();
  });
});

describe('schema transacao — roteamento de aporte', () => {
  it('aceita investimentoRef em transação de Investimentos', () => {
    const { error, value } = schemas.transacao.validate({
      competencia: '2026-05', tipo: 'despesa', categoria: 'Investimentos',
      valor: 100, descricao: 'Aporte',
      investimentoRef: { destinoTipo: 'cofrinho', destinoId: OID_COFRINHO },
    });
    expect(error).toBeUndefined();
    expect(value.investimentoRef.destinoTipo).toBe('cofrinho');
  });

  it('aceita novoDestino para criar cofrinho na hora', () => {
    const { error, value } = schemas.transacao.validate({
      competencia: '2026-05', tipo: 'despesa', categoria: 'Investimentos',
      valor: 100, descricao: 'Aporte',
      novoDestino: { destinoTipo: 'cofrinho', nome: 'Viagem', valorMeta: 5000, cor: '#ff0000' },
    });
    expect(error).toBeUndefined();
    expect(value.novoDestino.nome).toBe('Viagem');
  });
});
