// Testes: conexões da Pluggy e contas (RP-0, RP-1, RP-7, RP-8, RP-15, RP-16, RP-17)
// Abordagem: controllers e sincronização REAIS sobre um banco em memória; só a Pluggy é simulada,
//   por `_deps`. Nada toca rede, Mongo ou `.env`.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import User from '../models/User';
import Wallet from '../models/Wallet';
import Lancamento from '../models/Lancamento';
import ContaBancaria from '../models/ContaBancaria';
import ConexaoBancaria from '../models/ConexaoBancaria';
import { instalarBanco, semConexao, makeRes, ESCRITAS } from '../testes/bancoFalso';
import deps from './pluggy.testdeps.js';
import ctrl from './pluggyController.js';
import contaCtrl from './contaController.js';

semConexao();
const { sincronizacao, pluggy } = deps;

const DONO = 'a1a1a1a1a1a1a1a1a1a1a1a1';
const OUTRO = 'b2b2b2b2b2b2b2b2b2b2b2b2';
const AGORA = new Date('2026-12-26T12:00:00.000Z');
const depsOriginais = { ...sincronizacao._deps };

let banco;
let agora;
let itens;
let contas;
let transacoes;

const corrente = (o = {}) => ({
  id: 'cc', type: 'BANK', subtype: 'CHECKING_ACCOUNT', name: 'Conta', number: '1234-5', balance: 100,
  bankData: { transferNumber: '208/1/1234-5' }, ...o,
});
const cartao = (o = {}) => ({
  id: 'card', type: 'CREDIT', subtype: 'CREDIT_CARD', name: 'Black', number: '9911', balance: 300, bankData: null,
  creditData: { creditLimit: 5000 }, ...o,
});
const tx = (id, o = {}) => ({
  id, type: 'DEBIT', amount: -50, date: '2026-12-10T15:00:00.000Z', description: 'Padaria Sol',
  categoryId: '11000000', status: 'POSTED', providerId: null, ...o,
});

beforeEach(() => {
  process.env.PLUGGY_CLIENT_ID = 'cid';
  process.env.PLUGGY_CLIENT_SECRET = 'segredo-pluggy';
  process.env.PLUGGY_ITEM_IDS = 'item-1, item-2';
  process.env.PLUGGY_USER_EMAIL = 'Dono@Teste.com';
  banco = instalarBanco([
    { Model: User }, { Model: Wallet },
    { Model: Lancamento, unico: ['usuario_id', 'idExterno'] },
    { Model: ContaBancaria, unico: ['usuario_id', 'idExterno'] },
    { Model: ConexaoBancaria, unico: ['usuario_id', 'itemId'] },
  ]);
  banco.semear(User, { _id: DONO, name: 'D', email: 'dono@teste.com', password: 'x' });
  banco.semear(User, { _id: OUTRO, name: 'O', email: 'outro@teste.com', password: 'x' });

  agora = AGORA;
  itens = { 'item-1': { status: 'UPDATED', executionStatus: 'SUCCESS' }, 'item-2': { status: 'UPDATED' } };
  contas = { 'item-1': [corrente()], 'item-2': [] };
  transacoes = { cc: [tx('t1')], card: [] };
  Object.assign(sincronizacao._deps, {
    agora: () => agora,
    logger: { error: vi.fn() },
    pluggy: {
      ErroPluggy: pluggy.ErroPluggy,
      obterItem: vi.fn(async (id) => itens[id]),
      listarContas: vi.fn(async (id) => contas[id]),
      listarTransacoes: vi.fn(async (id) => {
        if (transacoes[id] instanceof Error) throw transacoes[id];
        return transacoes[id];
      }),
      solicitarColeta: vi.fn(async () => ({})),
    },
  });
});

afterEach(() => {
  Object.assign(sincronizacao._deps, depsOriginais);
  for (const k of ['CLIENT_ID', 'CLIENT_SECRET', 'ITEM_IDS', 'USER_EMAIL']) delete process.env[`PLUGGY_${k}`];
  vi.restoreAllMocks();
});

const status = async (usuarioId = DONO) => {
  const res = makeRes();
  await ctrl.status({ usuarioId }, res);
  return res;
};
const idDa = async (indice = 0) => (await status())._body.conexoes[indice].id;
const sincronizar = async ({ usuarioId = DONO, id, body } = {}) => {
  const res = makeRes();
  await ctrl.sincronizar({ usuarioId, params: { id: id || await idDa() }, body }, res);
  return res;
};
const lancamentos = () => banco.docs(Lancamento);
const conexao = () => banco.docs(ConexaoBancaria).find((c) => c.itemId === 'item-1');
const depois = (ms) => { agora = new Date(agora.getTime() + ms); };
const HORA = 3600000;

describe('RP-15 — acesso só para o e-mail autorizado', () => {
  it('outro usuário vê a integração como indisponível e recebe 403 ao sincronizar', async () => {
    const id = await idDa();
    expect((await status(OUTRO))._body).toEqual({ disponivel: false, configurado: false, precisaSincronizar: false, conexoes: [] });
    expect((await sincronizar({ usuarioId: OUTRO, id }))._status).toBe(403);
    expect(sincronizacao._deps.pluggy.obterItem).not.toHaveBeenCalled();
  });

  it('sem e-mail configurado ninguém tem acesso', async () => {
    delete process.env.PLUGGY_USER_EMAIL;
    expect((await status())._body.disponivel).toBe(false);
  });

  it('sem credenciais o dono vê configurado: false e o app segue', async () => {
    delete process.env.PLUGGY_CLIENT_SECRET;
    expect(await status()).toMatchObject({ _status: 200, _body: { disponivel: true, configurado: false } });
  });

  it('conexão inexistente ou retirada do ambiente responde 404', async () => {
    const id = await idDa();
    expect((await sincronizar({ id: 'xyz' }))._status).toBe(404);
    expect((await sincronizar({ id: 'c3c3c3c3c3c3c3c3c3c3c3c3' }))._status).toBe(404);
    process.env.PLUGGY_ITEM_IDS = 'item-2';
    expect((await sincronizar({ id }))._status).toBe(404);
  });
});

describe('status das conexões', () => {
  it('lista uma conexão por item, sem expor o ID da Pluggy', async () => {
    const { _body } = await status();
    expect(_body.precisaSincronizar).toBe(true);
    expect(_body.conexoes).toHaveLength(2);
    expect(Object.keys(_body.conexoes[0]).sort()).toEqual(['dadosDe', 'erro', 'id', 'nome', 'status', 'ultimaSincronizacao', 'usuario_id']);
    expect(_body.conexoes[0].status).toBe('nunca');
    expect(JSON.stringify(_body)).not.toContain('item-1');
  });

  it('só pede nova sincronização depois de 1 hora', async () => {
    process.env.PLUGGY_ITEM_IDS = 'item-1';
    await sincronizar();
    expect((await status())._body.precisaSincronizar).toBe(false);
    depois(HORA + 1);
    expect((await status())._body.precisaSincronizar).toBe(true);
  });

  it('informa a idade dos dados do banco, e não a hora em que o app leu', async () => {
    process.env.PLUGGY_ITEM_IDS = 'item-1';
    itens['item-1'].lastUpdatedAt = '2026-12-25T18:11:00.000Z';
    await sincronizar();
    const [conexao] = (await status())._body.conexoes;
    expect(new Date(conexao.dadosDe).toISOString()).toBe('2026-12-25T18:11:00.000Z');
    expect(new Date(conexao.ultimaSincronizacao).toISOString()).toBe(AGORA.toISOString());
  });

  it('sem a data da Pluggy, não inventa a idade dos dados', async () => {
    process.env.PLUGGY_ITEM_IDS = 'item-1';
    await sincronizar();
    expect((await status())._body.conexoes[0].dadosDe).toBeNull();
  });
});

describe('primeira sincronização', () => {
  it('grava conta e lançamento e responde no formato do contrato', async () => {
    const res = await sincronizar();
    expect(res._status).toBe(200);
    expect(res._body).toMatchObject({
      novos: 1, atualizados: 0, removidos: 0, coleta: 'nao_solicitada',
      conexao: { nome: 'BTG Pactual', status: 'ok', erro: null, ultimaSincronizacao: AGORA },
    });
    expect(lancamentos()[0]).toMatchObject({
      origem: 'pluggy', tipo: 'despesa', direcao: 'saida', valor: 50, categoria: 'Alimentação', competencia: '2026-12',
    });
  });

  it('pede no máximo 12 meses de histórico', async () => {
    await sincronizar();
    expect(sincronizacao._deps.pluggy.listarTransacoes).toHaveBeenCalledWith('cc', '2025-12-26');
  });

  it('RP-0: a carteira antiga não recebe nenhuma escrita', async () => {
    await sincronizar();
    for (const metodo of ESCRITAS) expect(Wallet[metodo]).not.toHaveBeenCalled();
  });
});

describe('RP-1 — idempotência', () => {
  it('sincronizar de novo sem novidade não duplica nem regrava', async () => {
    await sincronizar();
    Lancamento.bulkWrite.mockClear();
    expect((await sincronizar())._body).toMatchObject({ novos: 0, atualizados: 0, removidos: 0 });
    expect(lancamentos()).toHaveLength(1);
    expect(Lancamento.bulkWrite).not.toHaveBeenCalled();
  });

  it('duas execuções que leram o banco vazio ao mesmo tempo gravam um lançamento só', async () => {
    const id = await idDa();
    const segurar = [];
    sincronizacao._deps.pluggy.listarTransacoes.mockImplementation(() => new Promise((ok) => { segurar.push(() => ok([tx('t1')])); }));
    const primeira = sincronizar({ id });
    await vi.waitFor(() => expect(segurar).toHaveLength(1));
    depois(5 * 60 * 1000); // trava expirada: a segunda entra com a primeira ainda viva
    const segunda = sincronizar({ id });
    await vi.waitFor(() => expect(segurar).toHaveLength(2));
    segurar.forEach((soltar) => soltar());
    expect((await Promise.all([primeira, segunda])).map((r) => r._status)).toEqual([200, 200]);
    expect(lancamentos()).toHaveLength(1);
  });

  it('chave duplicada no lote é tentada de novo, em vez de virar erro', async () => {
    const real = Lancamento.bulkWrite.getMockImplementation();
    Lancamento.bulkWrite.mockImplementationOnce(async () => { throw Object.assign(new Error('dup'), { code: 11000, writeErrors: [{ code: 11000 }] }); })
      .mockImplementation(real);
    expect((await sincronizar())._status).toBe(200);
    expect(lancamentos()).toHaveLength(1);
  });

  it('pendente que confirma é o mesmo lançamento', async () => {
    transacoes.cc = [tx('t1', { status: 'PENDING' })];
    await sincronizar();
    transacoes.cc = [tx('t1', { amount: -52 })];
    expect((await sincronizar())._body).toMatchObject({ novos: 0, atualizados: 1 });
    expect(lancamentos()).toHaveLength(1);
    expect(lancamentos()[0]).toMatchObject({ situacao: 'confirmada', valor: 52 });
  });
});

describe('RP-7 — edição do usuário vence', () => {
  it('campo editado não é alterado; os demais acompanham o banco', async () => {
    await sincronizar();
    Object.assign(lancamentos()[0], { categoria: 'Lazer', categoriaEditada: true, valor: 40, valorEditado: true });
    transacoes.cc = [tx('t1', { amount: -99, description: 'Padaria Lua', categoryId: '19000000' })];
    await sincronizar();
    expect(lancamentos()[0]).toMatchObject({ categoria: 'Lazer', valor: 40, descricao: 'Padaria Lua' });
  });

  it('edição feita durante a sincronização não é perdida', async () => {
    await sincronizar();
    transacoes.cc = [tx('t1', { categoryId: '19000000', amount: -70 })];
    const real = Lancamento.bulkWrite.getMockImplementation();
    Lancamento.bulkWrite.mockImplementation(async (ops) => {
      Object.assign(lancamentos()[0], { categoria: 'Lazer', categoriaEditada: true });
      return real(ops);
    });
    await sincronizar();
    expect(lancamentos()[0]).toMatchObject({ categoria: 'Lazer', valor: 70 });
  });

  it('transferência desmarcada pelo usuário não volta a ser transferência', async () => {
    transacoes.cc = [tx('t1', { categoryId: '04000000' })];
    await sincronizar();
    expect(lancamentos()[0].tipo).toBe('transferencia');
    Object.assign(lancamentos()[0], { tipo: 'despesa', tipoEditado: true, categoria: 'Outros' });
    await sincronizar();
    expect(lancamentos()[0]).toMatchObject({ tipo: 'despesa', categoria: 'Outros' });
  });

  it('lançamento excluído não é recriado', async () => {
    await sincronizar();
    lancamentos()[0].deletadoEm = AGORA;
    expect((await sincronizar())._body.novos).toBe(0);
    expect(lancamentos()).toHaveLength(1);
    expect(lancamentos()[0].deletadoEm).toEqual(AGORA);
  });
});

describe('RP-8 — pendentes que somem', () => {
  beforeEach(async () => {
    transacoes.cc = [tx('t1', { status: 'PENDING' }), tx('t2')];
    await sincronizar();
    transacoes.cc = [tx('t2')];
  });
  const pendente = () => lancamentos().find((l) => l.situacao === 'pendente');

  it('pendente ausente de leitura completa sai das telas e volta se reaparecer', async () => {
    expect((await sincronizar())._body.removidos).toBe(1);
    expect(pendente().ausenteDesde).toEqual(AGORA);
    transacoes.cc = [tx('t1', { status: 'PENDING' }), tx('t2')];
    await sincronizar();
    expect(pendente().ausenteDesde).toBeNull();
  });

  it('confirmado ausente não é tocado', async () => {
    transacoes.cc = [];
    await sincronizar();
    expect(lancamentos().find((l) => l.situacao === 'confirmada').ausenteDesde).toBeNull();
  });

  it.each([['UPDATING', undefined], ['UPDATED', 'PARTIAL_SUCCESS'], ['OUTDATED', 'ERROR']])(
    'item %s/%s não prova ausência', async (s, executionStatus) => {
      itens['item-1'] = { status: s, executionStatus };
      expect((await sincronizar())._body.removidos).toBe(0);
      expect(pendente().ausenteDesde).toBeNull();
    });

  it('erro na leitura não marca ausência', async () => {
    transacoes.cc = new pluggy.ErroPluggy('caiu');
    expect((await sincronizar())._status).toBe(502);
    expect(pendente().ausenteDesde).toBeNull();
  });

  it('conta que falhou preserva seus pendentes, e as outras são gravadas', async () => {
    contas['item-1'] = [corrente(), cartao()];
    transacoes.cc = new pluggy.ErroPluggy('caiu');
    transacoes.card = [tx('c1', { amount: 30 })];
    const res = await sincronizar();
    expect(res._body).toMatchObject({ novos: 1, removidos: 0, conexao: { status: 'atencao' } });
    expect(pendente().ausenteDesde).toBeNull();
  });
});

describe('RP-16 — uma sincronização por vez', () => {
  it('concorrente recebe 409 e a trava expira em 5 minutos', async () => {
    const id = await idDa();
    conexao().sincronizandoDesde = AGORA;
    expect((await sincronizar({ id }))._status).toBe(409);
    expect((await status())._body.conexoes[0].status).toBe('sincronizando');
    depois(5 * 60 * 1000);
    expect((await sincronizar({ id }))._status).toBe(200);
  });

  it.each([
    ['falha da Pluggy', () => { itens = { get 'item-1'() { throw new pluggy.ErroPluggy('fora do ar'); } }; }, 502, 'fora do ar'],
    ['falha do banco', () => { Lancamento.bulkWrite.mockRejectedValue(new Error('valor 11122233344')); }, 500, /gravar/],
  ])('a trava é solta após %s', async (_, quebrar, codigo, mensagem) => {
    const id = await idDa();
    quebrar();
    expect((await sincronizar({ id }))._status).toBe(codigo);
    expect(conexao().sincronizandoDesde).toBeNull();
    expect(conexao().status).toBe('erro');
    expect(conexao().ultimoErro).toMatch(mensagem);
  });

  it('execução atrasada não solta a trava de quem a assumiu', async () => {
    const id = await idDa();
    const outra = new Date(AGORA.getTime() + 1);
    sincronizacao._deps.pluggy.listarTransacoes.mockImplementation(async () => { conexao().sincronizandoDesde = outra; return []; });
    await sincronizar({ id });
    expect(conexao().sincronizandoDesde).toEqual(outra);
  });
});

describe('RP-17 — reconexão', () => {
  it('item, conta e lançamentos com IDs novos reaproveitam o que existe, com as edições', async () => {
    transacoes.cc = [tx('t1'), tx('t2'), tx('t3', { description: 'Uber' })];
    await sincronizar();
    Object.assign(lancamentos()[2], { categoria: 'Lazer', categoriaEditada: true });
    const contaAntes = String(banco.docs(ContaBancaria)[0]._id);

    process.env.PLUGGY_ITEM_IDS = 'item-novo';
    itens['item-novo'] = { status: 'UPDATED' };
    contas['item-novo'] = [corrente({ id: 'cc-novo' })];
    transacoes['cc-novo'] = [tx('n1'), tx('n2'), tx('n3', { description: 'Uber' }), tx('n4')];

    // Três padarias iguais agora, duas antes: a terceira é compra nova.
    expect((await sincronizar())._body.novos).toBe(1);
    expect(banco.docs(ContaBancaria)).toHaveLength(1);
    expect(String(banco.docs(ContaBancaria)[0]._id)).toBe(contaAntes);
    expect(lancamentos()).toHaveLength(4);
    expect(lancamentos().find((l) => l.idExterno === 'n3').categoria).toBe('Lazer');
    expect((await sincronizar())._body).toMatchObject({ novos: 0, atualizados: 0 });
  });
});

describe('classificação entre conexões', () => {
  it('fatura paga por outro banco vira transferência quando o cartão é sincronizado depois', async () => {
    transacoes.cc = [tx('f', { amount: -900, categoryId: '05100000', description: 'Pagto cartao' })];
    await sincronizar();
    expect(lancamentos()[0].tipo).toBe('despesa');

    contas['item-2'] = [cartao()];
    transacoes.card = [tx('p', { type: 'CREDIT', amount: -900, categoryId: '05100000', description: 'Pagamento' })];
    expect((await sincronizar({ id: await idDa(1) }))._body).toMatchObject({ novos: 1, atualizados: 1 });
    expect(lancamentos().map((l) => l.tipo)).toEqual(['transferencia', 'transferencia']);
  });
});

describe('forçar coleta', () => {
  it('pede a atualização à Pluggy, lê o que já existe e avisa para reler depois', async () => {
    process.env.PLUGGY_ITEM_IDS = 'item-1';
    expect((await sincronizar({ body: { forcarColeta: true } }))._body).toMatchObject({ coleta: 'solicitada', novos: 1 });
    expect((await status())._body.precisaSincronizar).toBe(false);
    depois(3 * 60 * 1000);
    expect((await status())._body.precisaSincronizar).toBe(true);
  });

  it('recusa da Pluggy não impede a leitura', async () => {
    sincronizacao._deps.pluggy.solicitarColeta.mockRejectedValue(new pluggy.ErroPluggy('não'));
    expect((await sincronizar({ body: { forcarColeta: true } }))._body).toMatchObject({ coleta: 'indisponivel', novos: 1 });
  });

  it('conexão do Meu Pluggy não aceita pedido: responde que a busca é automática e lê o que já chegou', async () => {
    process.env.PLUGGY_ITEM_IDS = 'item-1';
    sincronizacao._deps.pluggy.solicitarColeta.mockRejectedValue(new pluggy.ErroPluggy('não', 400, 'MEU_PLUGGY_ITEM_UPDATE_NOT_ALLOWED'));
    const { _body } = await sincronizar({ body: { forcarColeta: true } });
    expect(_body).toMatchObject({ coleta: 'automatica', novos: 1, conexao: { status: 'ok', erro: null } });
    depois(3 * 60 * 1000); // nada pendente: não adianta reler em seguida
    expect((await status())._body.precisaSincronizar).toBe(false);
  });
});

describe('segredos e dados pessoais', () => {
  it('nada sensível é gravado, logado ou respondido', async () => {
    contas['item-1'] = [corrente({ taxNumber: '11122233344', owner: 'Fulano de Tal', number: '7654321-0' })];
    transacoes.cc = [tx('t1', { paymentData: { payer: { name: 'Fulano', documentNumber: { value: '11122233344' } }, receiver: { accountNumber: '998877' } } })];
    const res = await sincronizar();
    const tudo = JSON.stringify([res._body, lancamentos(), banco.docs(ContaBancaria), banco.docs(ConexaoBancaria)]);
    for (const p of ['11122233344', 'Fulano', '7654321', '998877', 'segredo-pluggy']) expect(tudo).not.toContain(p);
  });

  it('erro inesperado é logado sem a mensagem original', async () => {
    const id = await idDa();
    Lancamento.bulkWrite.mockRejectedValue(new Error('dup key: 11122233344'));
    await sincronizar({ id });
    expect(JSON.stringify(sincronizacao._deps.logger.error.mock.calls)).not.toContain('11122233344');
  });
});

describe('GET /contas', () => {
  const listar = async (usuarioId = DONO) => {
    const res = makeRes();
    await contaCtrl.listar({ usuarioId }, res);
    return res._body;
  };

  it('separa o disponível do valor devido nos cartões', async () => {
    contas['item-1'] = [corrente({ balance: 100.1 }), corrente({ id: 'p', subtype: 'SAVINGS_ACCOUNT', number: '777', balance: 0.2 }), cartao()];
    transacoes.p = [];
    await sincronizar();
    const corpo = await listar();
    expect(corpo).toMatchObject({ totalDisponivel: 100.3, totalCartoes: 300 });
    expect(corpo.contas).toHaveLength(3);
    expect(Object.keys(corpo.contas[0]).sort()).toEqual([
      '_id', 'atualizadaEm', 'banco', 'conjunta', 'fatura', 'limite', 'nome', 'numeroFinal', 'repetida', 'saldo', 'tipo', 'usuario_id',
    ]);
  });

  it('RP-18: a fatura do cartão não inclui parcelas futuras nem o pagamento da anterior', async () => {
    vi.useFakeTimers({ now: AGORA, toFake: ['Date'] });
    try {
      const compra = (id, amount, billForecastDate, o = {}) => tx(id, { amount, status: 'PENDING', creditCardMetadata: { billForecastDate }, ...o });
      contas['item-1'] = [cartao({ balance: 250, creditData: { creditLimit: 5000, balanceDueDate: '2026-12-10' } })];
      transacoes.card = [
        compra('c1', 100, '2027-01'), compra('c2', 150, '2027-02'),
        compra('p1', -900, '2027-01', { type: 'CREDIT', categoryId: '05100000', description: 'Pagamento de fatura' }),
      ];
      await sincronizar();
      const corpo = await listar();
      expect(corpo.totalFaturas).toBe(100);
      expect(corpo.contas[0]).toMatchObject({ saldo: 250, fatura: { vencimento: '2027-01-10', valor: 100, total: 100, pago: 0, futuras: 150 } });

      // Excluir do app não cancela a cobrança: a fatura continua a do banco.
      lancamentos().find((l) => l.idExterno === 'c1').deletadoEm = new Date();
      expect((await listar()).totalFaturas).toBe(100);
    } finally { vi.useRealTimers(); }
  });

  it('outro usuário não vê as contas, e conta encerrada sai da lista', async () => {
    await sincronizar();
    expect(await listar(OUTRO)).toEqual({ contas: [], totalDisponivel: 0, totalCartoes: 0, totalFaturas: 0 });
    contas['item-1'] = [cartao()];
    await sincronizar();
    expect((await listar()).contas.map((c) => c.tipo)).toEqual(['cartao']);
  });
});
