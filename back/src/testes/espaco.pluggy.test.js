// Testes: Pluggy por pessoa (EC-7), Pix entre as duas pessoas (EC-8) e trava do espaço (EC-9), pelas
// rotas reais. Só a API da Pluggy é simulada; os CPFs são fictícios.

import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import Lancamento from '../models/Lancamento';
import ContaBancaria from '../models/ContaBancaria';
import ConexaoBancaria from '../models/ConexaoBancaria';
import CredencialPluggy from '../models/CredencialPluggy';
import ItemPluggy from '../models/ItemPluggy';
import Espaco from '../models/Espaco';
import deps from '../controllers/pluggy.testdeps.js';
import { ANA, BIA, TERCEIRO, montarBanco, juntar, subir } from './espacoServidor';

const { sincronizacao, pluggy, credenciais } = deps;
const ITEM_BIA = '11111111-1111-4111-8111-111111111111';
const ITEM_ANA = '22222222-2222-4222-8222-222222222222';
const CID = '33333333-3333-4333-8333-333333333333';
const SEGREDO = 'pluggy_sk_segredo_da_bia';
const CPF = { ana: '11122233344', bia: '55566677788', estranho: '99988877766' };
const AGORA = new Date('2026-12-26T12:00:00.000Z');
const originais = { sinc: { ...sincronizacao._deps }, cred: { ...credenciais._deps } };

let servidor;
let pedir;
let banco;
let agora;
let mundo; // itemId → { segredo, conta, transacoes }
let clientes;

beforeAll(async () => { servidor = await subir(); pedir = servidor.pedir; });
afterAll(() => servidor.fechar());

const recusa = (status) => { throw new pluggy.ErroPluggy('mensagem da pluggy', status); };
/** Pluggy de mentira: cada segredo só lê os próprios itens. */
const clientePara = (segredo) => {
  const abrir = (id) => (mundo[id]?.segredo === segredo ? mundo[id] : recusa(mundo[id] ? 404 : 401));
  return {
    ErroPluggy: pluggy.ErroPluggy,
    obterItem: vi.fn(async (id) => { abrir(id); return { status: 'UPDATED', executionStatus: 'SUCCESS' }; }),
    listarContas: vi.fn(async (id) => [abrir(id).conta]),
    listarTransacoes: vi.fn(async (contaId) => Object.values(mundo).find((i) => i.segredo === segredo && i.conta.id === contaId).transacoes),
    solicitarColeta: vi.fn(async () => ({})),
  };
};
const conta = (id, taxNumber, o = {}) => ({
  id, type: 'BANK', subtype: 'CHECKING_ACCOUNT', name: 'Conta', number: `${id}-9`, balance: 100, taxNumber,
  bankData: { transferNumber: '077/1/1' }, ...o,
});
const pix = (id, type, de, para, o = {}) => ({
  id, type, amount: type === 'DEBIT' ? -80 : 80, date: '2026-12-10T15:00:00.000Z', description: `Pix ${id}`, status: 'POSTED',
  paymentData: { payer: de && { documentNumber: { value: de } }, receiver: para && { documentNumber: { value: para } } }, ...o,
});

beforeEach(() => {
  banco = montarBanco();
  agora = AGORA;
  clientes = [];
  Object.assign(process.env, {
    PLUGGY_CLIENT_ID: 'cid-env', PLUGGY_CLIENT_SECRET: 'segredo-env', PLUGGY_ITEM_IDS: ITEM_ANA, PLUGGY_USER_EMAIL: 'ana@teste.com',
    PLUGGY_CRIPTO_CHAVE: Buffer.alloc(32, 7).toString('base64'),
  });
  mundo = {
    [ITEM_ANA]: { segredo: 'segredo-env', conta: conta('cc-ana', CPF.ana), transacoes: [] },
    [ITEM_BIA]: { segredo: SEGREDO, conta: conta('cc-bia', CPF.bia), transacoes: [] },
  };
  Object.assign(sincronizacao._deps, { agora: () => agora, logger: { error: vi.fn() }, pluggy: clientePara('segredo-env') });
  credenciais._deps.criarCliente = (c) => { const cliente = clientePara(c.clientSecret); clientes.push({ c, cliente }); return cliente; };
});
afterEach(() => {
  Object.assign(sincronizacao._deps, originais.sinc);
  Object.assign(credenciais._deps, originais.cred);
  for (const k of ['CLIENT_ID', 'CLIENT_SECRET', 'ITEM_IDS', 'USER_EMAIL', 'CRIPTO_CHAVE']) delete process.env[`PLUGGY_${k}`];
  vi.restoreAllMocks();
});

const cadastrar = (quem = BIA, o = {}) => pedir(quem, 'PUT', '/pluggy/credenciais', { clientId: CID, clientSecret: SEGREDO, itemIds: [ITEM_BIA], ...o });
const status = async (quem) => (await pedir(quem, 'GET', '/pluggy/status')).body;
/** Só as conexões de quem pergunta: o status traz as da casa. */
const proprias = async (quem) => (await status(quem)).conexoes.filter((c) => c.usuario_id === quem);
const sincronizar = async (quem) => {
  const { conexoes } = await status(quem);
  return pedir(quem, 'POST', `/pluggy/conexoes/${conexoes[0].id}/sincronizar`, {});
};
const lancamento = (id) => banco.docs(Lancamento).find((l) => l.idExterno === id);
const casal = async () => { juntar(banco); expect((await cadastrar()).status).toBe(200); };

describe('EC-7 — credencial por pessoa', () => {
  it('cadastra cifrado; segredo, Client ID e itemId não aparecem no banco, no log nem em resposta', async () => {
    juntar(banco);
    const respostas = [await cadastrar(), await pedir(BIA, 'GET', '/pluggy/credenciais'), await pedir(BIA, 'POST', '/pluggy/credenciais/testar'),
      await sincronizar(BIA), await pedir(BIA, 'GET', '/pluggy/status'), await pedir(ANA, 'GET', '/contas')];
    expect(respostas.map((r) => r.status)).toEqual([200, 200, 200, 200, 200, 200]);
    expect(respostas[0].body).toEqual({ origem: 'cadastro', configurado: true, quantidadeDeConexoes: 1, podeCadastrar: true, atualizadoEm: null });
    expect(respostas[2].body).toEqual({ ok: true, erro: null });
    for (const { texto } of respostas) expect(texto).not.toMatch(new RegExp(`${SEGREDO}|${CID}|${ITEM_BIA}|cifrado`));
    expect(JSON.stringify([...banco.docs(CredencialPluggy), ...banco.docs(ConexaoBancaria), ...banco.docs(ContaBancaria)])).not.toMatch(new RegExp(`${SEGREDO}|${CID}`));
  });

  it('quem não tem cadastro continua sem integração, e o dono do ambiente continua com a dele', async () => {
    expect(await status(TERCEIRO)).toEqual({ disponivel: false, configurado: false, precisaSincronizar: false, conexoes: [] });
    expect((await status(ANA)).conexoes).toHaveLength(1);
    expect((await sincronizar(ANA)).status).toBe(200);
    expect((await pedir(ANA, 'GET', '/pluggy/credenciais')).body).toMatchObject({ origem: 'ambiente', configurado: true, podeCadastrar: false });
    expect((await cadastrar(ANA)).status).toBe(409);
  });

  it('os itens de uma pessoa nunca são criados para a outra', async () => {
    await casal();
    await sincronizar(ANA);
    await sincronizar(BIA);
    expect(banco.docs(ConexaoBancaria).map((c) => [String(c.usuario_id), c.itemId]).sort()).toEqual([[ANA, ITEM_ANA], [BIA, ITEM_BIA]]);
    expect(banco.docs(ContaBancaria).map((c) => [String(c.usuario_id), c.idExterno]).sort()).toEqual([[ANA, 'cc-ana'], [BIA, 'cc-bia']]);
  });

  it('as duas veem e atualizam os bancos da casa, cada um lido com a credencial da própria dona', async () => {
    await casal();
    const daBia = await status(BIA);
    expect(daBia.conexoes.map((c) => c.usuario_id)).toEqual([BIA, ANA]); // primeiro os próprios
    mundo[ITEM_BIA].transacoes = [pix('b1', 'DEBIT', null, null)];
    clientes.length = 0;
    const r = await pedir(ANA, 'POST', `/pluggy/conexoes/${daBia.conexoes[0].id}/sincronizar`, {});
    expect(r.status).toBe(200);
    expect(clientes.map(({ c }) => c.clientSecret)).toContain(SEGREDO);
    // O que chega continua sendo de quem conectou, e nada da credencial sai na resposta.
    expect(String(lancamento('b1').usuario_id)).toBe(BIA);
    expect(r.texto).not.toMatch(new RegExp(`${SEGREDO}|${CID}|${ITEM_BIA}`));
  });

  it('atualizar o banco da outra não dá acesso às chaves dela', async () => {
    await casal();
    expect((await pedir(ANA, 'GET', '/pluggy/credenciais')).body.origem).toBe('ambiente');
    await pedir(ANA, 'DELETE', '/pluggy/credenciais');
    expect(banco.docs(CredencialPluggy).map((c) => String(c._id))).toEqual([BIA]);
  });

  it('um terceiro, ou quem saiu da casa, não atualiza nem vê as conexões', async () => {
    await casal();
    const { conexoes } = await status(ANA);
    const daBia = conexoes.find((c) => c.usuario_id === BIA).id;
    expect((await pedir(TERCEIRO, 'POST', `/pluggy/conexoes/${daBia}/sincronizar`, {})).status).toBe(403);
    expect((await pedir(BIA, 'POST', '/espaco/sair', {})).status).toBe(200);
    expect((await status(ANA)).conexoes.map((c) => c.usuario_id)).toEqual([ANA]);
    expect((await pedir(ANA, 'POST', `/pluggy/conexoes/${daBia}/sincronizar`, {})).status).toBe(404);
  });

  it('sem a chave de cifra, ou com chave fraca, o cadastro é recusado e nada é gravado', async () => {
    juntar(banco);
    for (const chave of ['', 'curta', 'a'.repeat(44)]) {
      process.env.PLUGGY_CRIPTO_CHAVE = chave;
      const r = await cadastrar();
      expect(r.status).toBe(503);
      expect(r.body.erro).toMatch(/servidor ainda não está preparado/);
    }
    expect((await pedir(BIA, 'GET', '/pluggy/credenciais')).body.podeCadastrar).toBe(false);
    expect(banco.docs(CredencialPluggy)).toHaveLength(0);
    expect(clientes).toHaveLength(0);
  });

  it('quem não faz parte de um espaço não cadastra', async () => {
    expect((await cadastrar(TERCEIRO)).status).toBe(403);
    expect(clientes).toHaveLength(0);
  });

  it('item que a credencial não lê, já usado por outra pessoa ou do ambiente é recusado', async () => {
    juntar(banco);
    expect((await cadastrar(BIA, { itemIds: [ITEM_ANA] })).status).toBe(422); // a credencial dela não lê
    mundo[ITEM_ANA].segredo = SEGREDO; // mesmo que lesse, é do ambiente
    expect((await cadastrar(BIA, { itemIds: [ITEM_BIA, ITEM_ANA] })).status).toBe(409);
    banco.semear(ItemPluggy, { _id: ITEM_BIA, usuario_id: TERCEIRO });
    expect((await cadastrar()).status).toBe(409);
    expect(banco.docs(CredencialPluggy)).toHaveLength(0);
    expect(banco.docs(ItemPluggy)).toHaveLength(1);
  });

  it('item que outra pessoa já sincronizou é recusado, mesmo fora do cadastro e do ambiente', async () => {
    juntar(banco);
    banco.semear(ConexaoBancaria, { usuario_id: TERCEIRO, itemId: ITEM_BIA, banco: 'Banco' });
    expect((await cadastrar()).status).toBe(409);
    expect(banco.docs(CredencialPluggy)).toHaveLength(0);
    expect(banco.docs(ItemPluggy)).toHaveLength(0);
  });

  it('item de outra pessoa que aparecer depois no ambiente não passa para o dono do ambiente', async () => {
    await casal();
    process.env.PLUGGY_ITEM_IDS = `${ITEM_ANA},${ITEM_BIA}`;
    expect(await proprias(ANA)).toHaveLength(1);
    expect(banco.docs(ConexaoBancaria).filter((c) => c.itemId === ITEM_BIA && String(c.usuario_id) === ANA)).toHaveLength(0);
  });

  it('credencial recusada responde 422, nunca 401, sem repetir o segredo', async () => {
    juntar(banco);
    const r = await cadastrar(BIA, { clientSecret: 'errado-errado', itemIds: ['44444444-4444-4444-8444-444444444444'] });
    expect(r.status).toBe(422);
    expect(r.texto).not.toContain('errado');
  });

  it.each([
    ['segredo curto', { clientSecret: 'abc' }], ['segredo objeto', { clientSecret: { $ne: SEGREDO } }],
    ['client id', { clientId: SEGREDO }], ['item', { itemIds: [SEGREDO] }], ['sem itens', { itemIds: [] }],
  ])('validação (%s) não devolve o valor recebido', async (_, o) => {
    juntar(banco);
    const r = await cadastrar(BIA, o);
    expect(r.status).toBe(400);
    expect(r.texto).not.toMatch(new RegExp(`${SEGREDO}|abc`));
  });

  it('JSON quebrado não devolve trecho do corpo', async () => {
    const r = await pedir(BIA, 'PUT', '/pluggy/credenciais', `{"clientSecret":${SEGREDO}}`);
    expect(r.status).toBe(400);
    expect(r.texto).not.toContain('pluggy_sk');
  });

  it('trocar a credencial passa a usar a nova, solta o item antigo e não reaproveita cliente', async () => {
    await casal();
    await sincronizar(BIA);
    const novo = '55555555-5555-4555-8555-555555555555';
    mundo[novo] = { segredo: 'segredo-novo-da-bia', conta: conta('cc-nova', CPF.bia), transacoes: [] };
    expect((await cadastrar(BIA, { clientSecret: 'segredo-novo-da-bia', itemIds: [novo] })).status).toBe(200);
    expect((await sincronizar(BIA)).status).toBe(200);
    expect(clientes.at(-1).c.clientSecret).toBe('segredo-novo-da-bia');
    expect(banco.docs(ItemPluggy).map((i) => i._id)).toEqual([novo]);
  });

  it('soma outro banco com as chaves guardadas, sem perder o primeiro, e os dois sincronizam', async () => {
    await casal();
    const OUTRO = '44444444-4444-4444-8444-444444444444';
    mundo[OUTRO] = { segredo: SEGREDO, conta: conta('cc-bia-2', CPF.bia), transacoes: [] };
    const r = await pedir(BIA, 'POST', '/pluggy/credenciais/conexoes', { itemIds: [OUTRO] });
    expect(r.status).toBe(200);
    expect(r.body.quantidadeDeConexoes).toBe(2);
    expect(r.texto).not.toMatch(new RegExp(`${SEGREDO}|${CID}|${OUTRO}`));
    expect((await status(BIA)).precisaSincronizar).toBe(true);
    const conexoes = await proprias(BIA);
    expect(conexoes).toHaveLength(2);
    for (const { id } of conexoes) expect((await pedir(BIA, 'POST', `/pluggy/conexoes/${id}/sincronizar`, {})).status).toBe(200);
    expect(banco.docs(ContaBancaria).map((c) => c.idExterno).sort()).toEqual(['cc-bia', 'cc-bia-2']);
  });

  it('banco refeito na Pluggy volta com outro código sem duplicar conta nem lançamento', async () => {
    const REFEITO = '44444444-4444-4444-8444-444444444444';
    mundo[ITEM_BIA].conta.number = '555-9';
    mundo[ITEM_BIA].transacoes = [pix('t1', 'DEBIT', CPF.bia, CPF.estranho)];
    await casal();
    expect((await sincronizar(BIA)).status).toBe(200);
    // A conexão antiga some da Pluggy; a nova traz a mesma conta com IDs diferentes.
    mundo[ITEM_BIA].segredo = 'ninguem';
    mundo[REFEITO] = { segredo: SEGREDO, conta: conta('cc-nova', CPF.bia, { number: '555-9' }),
      transacoes: [pix('t2', 'DEBIT', CPF.bia, CPF.estranho, { description: 'Pix t1' })] };
    expect((await pedir(BIA, 'POST', '/pluggy/credenciais/conexoes', { itemIds: [REFEITO] })).body.quantidadeDeConexoes).toBe(1);
    expect((await sincronizar(BIA)).status).toBe(200);
    expect(banco.docs(ContaBancaria).map((c) => c.idExterno)).toEqual(['cc-nova']);
    expect(banco.docs(Lancamento).filter((l) => String(l.usuario_id) === BIA)).toHaveLength(1);
  });

  it('falha passageira da Pluggy não solta banco nenhum', async () => {
    await casal();
    const OUTRO = '44444444-4444-4444-8444-444444444444';
    mundo[OUTRO] = { segredo: SEGREDO, conta: conta('cc-bia-2', CPF.bia), transacoes: [] };
    const criar = credenciais._deps.criarCliente;
    credenciais._deps.criarCliente = (c) => {
      const cliente = criar(c);
      const obter = cliente.obterItem;
      cliente.obterItem = async (id) => (id === ITEM_BIA ? recusa(500) : obter(id));
      return cliente;
    };
    expect((await pedir(BIA, 'POST', '/pluggy/credenciais/conexoes', { itemIds: [OUTRO] })).body.quantidadeDeConexoes).toBe(2);
  });

  it('não soma banco repetido, de outra pessoa, que as chaves não leem, acima de dez nem sem cadastro', async () => {
    const somar = (quem, itemIds) => pedir(quem, 'POST', '/pluggy/credenciais/conexoes', { itemIds });
    const OUTRO = '44444444-4444-4444-8444-444444444444';
    juntar(banco);
    expect((await somar(BIA, [OUTRO])).status).toBe(409);
    expect((await somar(ANA, [OUTRO])).status).toBe(409);
    await cadastrar();
    expect((await somar(BIA, [ITEM_BIA])).body.erro).toMatch(/já está conectado/);
    expect((await somar(BIA, [OUTRO])).status).toBe(422);
    mundo[ITEM_ANA].segredo = SEGREDO; // mesmo que as chaves leiam, o item é da Ana
    expect((await somar(BIA, [ITEM_ANA])).status).toBe(409);
    const dez = Array.from({ length: 10 }, (_, i) => `55555555-5555-4555-8555-55555555555${i}`);
    expect((await somar(BIA, dez)).status).toBe(400);
    expect(banco.docs(ItemPluggy).map((i) => i._id)).toEqual([ITEM_BIA]);
  });

  it('chave do servidor trocada: avisa para cadastrar de novo, sem travar a conexão', async () => {
    await casal();
    process.env.PLUGGY_CRIPTO_CHAVE = Buffer.alloc(32, 9).toString('base64');
    const r = await sincronizar(BIA);
    expect(r.status).toBe(409);
    expect(r.body.erro).toMatch(/Cadastre de novo/);
    expect(banco.docs(ConexaoBancaria)[0].sincronizandoDesde).toBeNull();
    expect((await pedir(BIA, 'POST', '/pluggy/credenciais/testar')).body.ok).toBe(false);
  });

  it('remover apaga o segredo e tira as contas da tela; o histórico fica', async () => {
    mundo[ITEM_BIA].transacoes = [pix('t', 'DEBIT', CPF.bia, CPF.estranho)];
    await casal();
    await sincronizar(BIA);
    for (const quem of [ANA, TERCEIRO]) expect((await pedir(quem, 'DELETE', '/pluggy/credenciais')).status).toBe(404);
    expect((await pedir(BIA, 'DELETE', '/pluggy/credenciais')).status).toBe(200);
    expect(banco.docs(CredencialPluggy)).toHaveLength(0);
    expect(banco.docs(Lancamento)).toHaveLength(1);
    expect((await pedir(BIA, 'GET', '/contas')).body.contas).toHaveLength(0);
    expect(await proprias(BIA)).toEqual([]);
  });
});

describe('EC-8 — Pix entre as duas pessoas', () => {
  it('é transferência nas duas pontas, comprovado por documento, e nenhum documento é gravado', async () => {
    mundo[ITEM_ANA].transacoes = [pix('a1', 'DEBIT', CPF.ana, CPF.bia), pix('a2', 'DEBIT', CPF.ana, CPF.estranho, { amount: -15 })];
    mundo[ITEM_BIA].transacoes = [pix('b1', 'CREDIT', CPF.ana, CPF.bia)];
    await casal();
    const respostas = [await sincronizar(ANA), await sincronizar(BIA)];
    expect(lancamento('a1')).toMatchObject({ tipo: 'transferencia', categoria: 'Transferência', bruto: { contraparteMembro: true } });
    expect(lancamento('b1').tipo).toBe('transferencia');
    expect(lancamento('a2')).toMatchObject({ tipo: 'despesa', bruto: { contraparteMembro: false } });
    const tudo = JSON.stringify([respostas, banco.docs(Lancamento), banco.docs(ContaBancaria), banco.docs(ConexaoBancaria), sincronizacao._deps.logger.error.mock.calls]);
    for (const cpf of Object.values(CPF)) expect(tudo).not.toContain(cpf);
    expect((await pedir(ANA, 'GET', '/wallet/extrato/2026-12')).body.resumo).toMatchObject({ total_receitas: 0, total_despesas: 15 });
  });

  it('vale com uma ponta só: a outra pessoa conectou outro banco, sem o par', async () => {
    mundo[ITEM_ANA].transacoes = [pix('a1', 'CREDIT', CPF.bia, CPF.ana)];
    await casal();
    await sincronizar(ANA);
    expect(lancamento('a1').tipo).toBe('transferencia');
  });

  it('ponta sem documento casa com a ponta comprovada e muda o lançamento já gravado da outra pessoa', async () => {
    mundo[ITEM_BIA].transacoes = [pix('b1', 'CREDIT', null, null)];
    mundo[ITEM_ANA].transacoes = [pix('a1', 'DEBIT', CPF.ana, CPF.bia)];
    await casal();
    await sincronizar(BIA);
    expect(lancamento('b1').tipo).toBe('receita');
    await sincronizar(ANA);
    expect(lancamento('b1').tipo).toBe('transferencia');
    expect(String(lancamento('b1').usuario_id)).toBe(BIA);
  });

  it('edição da outra pessoa vence a reclassificação', async () => {
    mundo[ITEM_BIA].transacoes = [pix('b1', 'CREDIT', null, null)];
    mundo[ITEM_ANA].transacoes = [pix('a1', 'DEBIT', CPF.ana, CPF.bia)];
    await casal();
    await sincronizar(BIA);
    Object.assign(lancamento('b1'), { tipoEditado: true });
    await sincronizar(ANA);
    expect(lancamento('b1').tipo).toBe('receita');
  });

  it('sem documento da outra pessoa, valor igual entre as duas é coincidência', async () => {
    mundo[ITEM_BIA].conta.taxNumber = null;
    mundo[ITEM_BIA].transacoes = [pix('b1', 'CREDIT', null, null)];
    mundo[ITEM_ANA].transacoes = [pix('a1', 'DEBIT', CPF.ana, CPF.estranho)];
    await casal();
    await sincronizar(BIA);
    await sincronizar(ANA);
    expect([lancamento('a1').tipo, lancamento('b1').tipo]).toEqual(['despesa', 'receita']);
  });

  it('se o banco da outra pessoa falhar, a sincronização segue e o que estava comprovado continua', async () => {
    mundo[ITEM_ANA].transacoes = [pix('a1', 'DEBIT', CPF.ana, CPF.bia)];
    await casal();
    await sincronizar(ANA);
    mundo[ITEM_BIA].segredo = 'revogado';
    expect((await sincronizar(ANA)).body).toMatchObject({ novos: 0, atualizados: 0 });
    expect(lancamento('a1').tipo).toBe('transferencia');
  });

  it('titularidade ambígua (mais de um CPF nas contas da outra pessoa) não comprova nada', async () => {
    const item2 = '66666666-6666-4666-8666-666666666666';
    mundo[item2] = { segredo: SEGREDO, conta: conta('cc-mae', CPF.estranho), transacoes: [] };
    mundo[ITEM_ANA].transacoes = [pix('a1', 'DEBIT', CPF.ana, CPF.estranho)];
    juntar(banco);
    await cadastrar(BIA, { itemIds: [ITEM_BIA, item2] });
    await sincronizar(ANA);
    expect(lancamento('a1').tipo).toBe('despesa');
  });

  it('sem espaço, o banco de ninguém mais é consultado', async () => {
    await casal();
    banco.docs(Espaco).length = 0;
    clientes = [];
    mundo[ITEM_ANA].transacoes = [pix('a1', 'DEBIT', CPF.ana, CPF.bia)];
    await sincronizar(ANA);
    expect(clientes).toHaveLength(0);
    expect(lancamento('a1').tipo).toBe('despesa');
    expect(lancamento('a1').bruto.contraparteMembro).toBeUndefined();
  });
});

describe('EC-9 — uma sincronização por vez no espaço', () => {
  it('a segunda pessoa recebe 409, a conexão dela não fica presa, e a trava é solta no fim', async () => {
    await casal();
    const espaco = banco.docs(Espaco)[0];
    espaco.sincronizandoDesde = AGORA;
    expect((await sincronizar(BIA)).status).toBe(409);
    expect(banco.docs(ConexaoBancaria).find((c) => c.itemId === ITEM_BIA)).toMatchObject({ sincronizandoDesde: null, status: 'nunca' });
    espaco.sincronizandoDesde = null;
    expect((await sincronizar(BIA)).status).toBe(200);
    expect(espaco.sincronizandoDesde).toBeNull();
  });

  it('processo morto no meio (corte de 120 s) prende por no máximo 5 minutos', async () => {
    await casal();
    await status(BIA);
    banco.docs(Espaco)[0].sincronizandoDesde = AGORA;
    banco.docs(ConexaoBancaria).forEach((c) => { c.sincronizandoDesde = AGORA; });
    agora = new Date(AGORA.getTime() + 5 * 60 * 1000 - 1);
    expect((await sincronizar(BIA)).status).toBe(409);
    agora = new Date(AGORA.getTime() + 5 * 60 * 1000);
    expect((await sincronizar(BIA)).status).toBe(200);
  });

  it('falha durante a sincronização solta as duas travas', async () => {
    await casal();
    Lancamento.bulkWrite.mockRejectedValue(new Error('x'));
    mundo[ITEM_BIA].transacoes = [pix('b', 'DEBIT', null, null)];
    expect((await sincronizar(BIA)).status).toBe(500);
    expect(banco.docs(Espaco)[0].sincronizandoDesde).toBeNull();
    expect(banco.docs(ConexaoBancaria).every((c) => !c.sincronizandoDesde)).toBe(true);
  });
});

describe('RP-20 — devolução do banco na sincronização', () => {
  const loja = (id, type, amount, dia, description) => pix(id, type, null, null, { amount, description, date: `${dia}T15:00:00.000Z` });

  beforeEach(async () => {
    mundo[ITEM_ANA].transacoes = [
      loja('p', 'DEBIT', -400, '2026-08-03', 'PIX ENVIADO   LOJA EXEMPLO'),
      loja('d', 'CREDIT', 150, '2026-08-11', 'PIX DEVOLVIDO   LOJA EXEMPLO'),
    ];
    await casal();
    await sincronizar(ANA);
  });
  const gastoDeAgosto = async () => (await pedir(BIA, 'GET', '/wallet/extrato/2026-08')).body;

  it('abate o gasto e não conta como receita, para as duas pessoas', async () => {
    const { total_receitas, total_despesas } = (await gastoDeAgosto()).resumo;
    expect([total_receitas, total_despesas]).toEqual([0, 250]);
  });

  it('corrige sozinha o mês passado que foi gravado como receita', async () => {
    Object.assign(lancamento('d'), { tipo: 'receita', categoria: 'Outros' });
    await sincronizar(ANA);
    expect(lancamento('d')).toMatchObject({ tipo: 'despesa', direcao: 'entrada' });
  });

  it('acompanha a categoria dada ao pagamento, e o que a pessoa escolheu para ela vence', async () => {
    Object.assign(lancamento('p'), { categoria: 'Casa', categoriaEditada: true });
    await sincronizar(ANA);
    expect(lancamento('d').categoria).toBe('Casa');
    Object.assign(lancamento('d'), { tipo: 'receita', tipoEditado: true, categoria: 'Outros' });
    await sincronizar(ANA);
    expect(lancamento('d')).toMatchObject({ tipo: 'receita', categoria: 'Outros' });
  });
});

describe('EC-10 — categoria aprendida na sincronização', () => {
  it('vale para lançamentos novos das duas pessoas e a sincronização não a desfaz', async () => {
    await casal();
    mundo[ITEM_ANA].transacoes = [pix('p1', 'DEBIT', CPF.ana, CPF.estranho, { description: 'Pix enviado Carlos Lima' })];
    await sincronizar(ANA);
    const r = await pedir(ANA, 'POST', '/regras-categoria', { transacaoId: String(lancamento('p1')._id), categoria: 'Saúde' });
    expect(r.status).toBe(201);

    mundo[ITEM_BIA].transacoes = [pix('p2', 'DEBIT', CPF.bia, CPF.estranho, { description: 'PIX CARLOS LIMA 99988877766', amount: -35 })];
    await sincronizar(BIA);
    agora = new Date(AGORA.getTime() + 60 * 60 * 1000);
    await sincronizar(ANA);
    expect([lancamento('p1').categoria, lancamento('p2').categoria]).toEqual(['Saúde', 'Saúde']);
    expect(lancamento('p2').categoriaEditada).toBe(false);
  });
});
