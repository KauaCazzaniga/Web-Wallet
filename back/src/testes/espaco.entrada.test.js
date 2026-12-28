// Testes: entrar e sair do espaço do casal pelas rotas reais. EC-12 (cadastro só com convite, e o
// caminho inteiro da convidada) e EC-13 (sair do espaço), com uma terceira pessoa.

import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User';
import Wallet from '../models/Wallet';
import Investment from '../models/Investment';
import Lancamento from '../models/Lancamento';
import Orcamento from '../models/Orcamento';
import ContaBancaria from '../models/ContaBancaria';
import ConexaoBancaria from '../models/ConexaoBancaria';
import CategoriaPersonalizada from '../models/CategoriaPersonalizada';
import CredencialPluggy from '../models/CredencialPluggy';
import ItemPluggy from '../models/ItemPluggy';
import Espaco from '../models/Espaco';
import ConviteEspaco from '../models/ConviteEspaco';
import emailService from '../controllers/authController.testdeps.js';
import { ESCRITAS } from './bancoFalso';
import { ANA, BIA, TERCEIRO, montarBanco, juntar, subir } from './espacoServidor';

let servidor;
let pedir;
let banco;
let enviados;

beforeAll(async () => { servidor = await subir(); pedir = servidor.pedir; });
afterAll(() => servidor.fechar());
beforeEach(() => {
  banco = montarBanco();
  enviados = [];
  vi.spyOn(emailService, 'sendVerificationEmail').mockImplementation(async (mensagem) => { enviados.push(mensagem); });
});
afterEach(() => {
  for (const metodo of ESCRITAS) expect(Wallet[metodo]).not.toHaveBeenCalled(); // RP-0
  vi.restoreAllMocks();
});

const NOVA = 'nova@teste.com';
const convidar = async (quem = ANA, email = NOVA) => (await pedir(quem, 'POST', '/espaco/convites', { email })).body;
const cadastrar = (convite, o = {}) =>
  pedir(null, 'POST', '/auth/register', { name: 'Nova', email: NOVA, password: 'segredo123', convite, ...o });
const contaDe = (email) => banco.docs(User).find((u) => u.email === email);

describe('EC-12 — cadastro só com convite', () => {
  it('a convidada cria a conta, confirma o e-mail, entra, vê quem convidou e aceita', async () => {
    const { token } = await convidar();
    expect((await cadastrar(token, { email: ' Nova@Teste.com ' })).status).toBe(200);
    expect(enviados[0]).toMatchObject({ to: NOVA, code: expect.stringMatching(/^\d{6}$/) });

    // O banco em memória não roda o `pre('save')` do modelo, que é quem guarda a senha como hash.
    contaDe(NOVA).password = await bcrypt.hash(contaDe(NOVA).password, 4);

    const entrar = () => pedir(null, 'POST', '/auth/login', { email: NOVA, password: 'segredo123' });
    expect(await entrar()).toMatchObject({ status: 403, body: { needsVerification: true } });
    expect((await pedir(null, 'POST', '/auth/verify-email', { email: NOVA, code: enviados[0].code })).status).toBe(200);
    const { status, body } = await entrar();
    expect(status).toBe(200);
    expect(body.user.password).toBeUndefined();
    const { iat, exp } = jwt.decode(body.token);
    expect((exp - iat) / 86400).toBe(30); // dias até pedir a senha de novo neste aparelho

    const nova = body.user._id;
    expect((await pedir(nova, 'POST', '/espaco/convites/consultar', { token })).body.convidadoPor.nome).toBe('Ana');
    expect((await pedir(nova, 'POST', '/espaco/convites/aceitar', { token })).status).toBe(200);
    expect(banco.docs(Espaco)[0].membros.map(String)).toEqual([ANA, nova]);
  });

  it('sem convite, com convite inventado ou malformado, ninguém cria conta', async () => {
    await convidar();
    for (const convite of [undefined, null, '', 'inventado', { $ne: null }, ['x'], 1]) {
      expect((await cadastrar(convite)).status).toBe(403);
    }
    expect(contaDe(NOVA)).toBeUndefined();
    expect(enviados).toHaveLength(0);
  });

  it('o convite só serve para o e-mail convidado', async () => {
    const { token } = await convidar();
    expect((await cadastrar(token, { email: 'outra@teste.com' })).status).toBe(403);
    expect((await cadastrar(token, { email: { $ne: null } })).status).toBe(400);
    expect(banco.docs(User)).toHaveLength(3);
  });

  it('convite vencido, usado, cancelado ou trocado não serve, e a recusa é sempre a mesma', async () => {
    const recusas = [await cadastrar('inventado')];
    const comMudanca = async (campos) => {
      const { token, convite } = await convidar();
      Object.assign(banco.docs(ConviteEspaco).find((c) => String(c._id) === convite.id), campos);
      recusas.push(await cadastrar(token));
    };
    await comMudanca({ expiraEm: new Date(Date.now() - 1) });
    await comMudanca({ usadoEm: new Date() });
    await comMudanca({ canceladoEm: new Date() });
    const antigo = await convidar();
    await convidar();
    recusas.push(await cadastrar(antigo.token));
    for (const recusa of recusas) expect(recusa).toEqual(recusas[0]);
    expect(recusas[0].status).toBe(403);
    expect(contaDe(NOVA)).toBeUndefined();
  });

  it('cadastrar não gasta o convite', async () => {
    const { token } = await convidar();
    await cadastrar(token);
    expect(banco.docs(ConviteEspaco)[0]).toMatchObject({ usadoEm: null, canceladoEm: null });
    expect((await pedir(ANA, 'GET', '/espaco')).body.convite).not.toBeNull();
  });

  it('quem convidou não descobre se o e-mail tem conta, e a conta pronta não muda nem recebe código', async () => {
    const semConta = await cadastrar((await convidar()).token);
    const antes = { ...contaDe('bia@teste.com') };
    const comConta = await cadastrar((await convidar(ANA, 'bia@teste.com')).token, { email: 'bia@teste.com' });
    expect(comConta.status).toBe(semConta.status);
    expect(comConta.body).toEqual({ ...semConta.body, email: 'bia@teste.com' });
    expect(contaDe('bia@teste.com')).toEqual(antes);
    expect(enviados.map((e) => e.to)).toEqual([NOVA]);
  });

  it('conferir código de conta pronta responde como e-mail sem conta', async () => {
    const conferir = (email) => pedir(null, 'POST', '/auth/verify-email', { email, code: '000000' });
    expect(await conferir('bia@teste.com')).toEqual(await conferir('ninguem@teste.com'));
  });

  it('o token do convite e o erro do banco não vão para o log', async () => {
    const { token } = await convidar();
    const logs = ['log', 'warn', 'error'].map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    User.create.mockRejectedValueOnce(new Error(`falhou com ${token}`));
    const r = await cadastrar(token);
    await cadastrar('inventado');
    expect(r.status).toBe(500);
    expect(r.texto + JSON.stringify(logs.map((l) => l.mock.calls))).not.toContain(token);
  });

  it('senha curta é recusada', async () => {
    expect((await cadastrar((await convidar()).token, { password: '12345' })).status).toBe(400);
    expect(contaDe(NOVA)).toBeUndefined();
  });

  it('entrar responde igual para senha errada e e-mail sem conta', async () => {
    const entrar = (email) => pedir(null, 'POST', '/auth/login', { email, password: 'errada' });
    const resposta = await entrar('bia@teste.com');
    expect(resposta.status).toBe(400);
    expect(await entrar('ninguem@teste.com')).toEqual(resposta);
  });
});

describe('EC-13 — sair do espaço', () => {
  const sair = (quem) => pedir(quem, 'POST', '/espaco/sair');
  const extrato = async (quem) => (await pedir(quem, 'GET', '/wallet/extrato/2026-05')).body.transacoes.map((t) => t.descricao).sort();

  beforeEach(() => {
    juntar(banco);
    for (const [dono, nome] of [[ANA, 'da Ana'], [BIA, 'da Bia'], [TERCEIRO, 'do Caio']]) {
      const conexao = banco.semear(ConexaoBancaria, { usuario_id: dono, itemId: `item-${nome}` });
      banco.semear(CredencialPluggy, { _id: dono, cifrado: 'x' });
      banco.semear(ItemPluggy, { _id: `item-${nome}`, usuario_id: dono });
      const conta = banco.semear(ContaBancaria, {
        usuario_id: dono, conexaoId: conexao._id, idExterno: `c-${nome}`, banco: 'Banco', nome, tipo: 'corrente', saldo: 10, conjunta: dono === ANA,
      });
      banco.semear(Lancamento, {
        usuario_id: dono, contaId: conta._id, origem: 'manual', data_hora: '2026-05-10', competencia: '2026-05',
        tipo: 'despesa', direcao: 'saida', valor: 10, categoria: 'Lazer', descricao: nome,
      });
      banco.semear(Investment, { usuario_id: dono, tipo: 'CDB', nome, valor: 10, saldoBase: 10, mesInicio: '2026-01' });
    }
    banco.semear(Orcamento, { usuario_id: ANA, competencia: '2026-05', limites: [{ categoria: 'Lazer', valor: 500 }] });
    banco.semear(CategoriaPersonalizada, { usuario_id: BIA, nome: 'Feira', chave: 'feira' });
  });

  it.each([['quem convidou', ANA], ['quem aceitou', BIA]])('%s pode sair, e na hora cada pessoa volta a ver só o que é seu', async (_, quem) => {
    expect(await extrato(ANA)).toEqual(['da Ana', 'da Bia']);
    const r = await sair(quem);
    expect(r).toMatchObject({ status: 200, body: { espacoId: null, podeConvidar: true } });
    expect(r.body.membros.map((m) => m.id)).toEqual([quem]);
    expect(await extrato(ANA)).toEqual(['da Ana']);
    expect(await extrato(BIA)).toEqual(['da Bia']);
    expect((await pedir(BIA, 'GET', '/investments')).texto).not.toContain('da Ana');
    expect((await pedir(BIA, 'GET', `/wallet/extrato/2026-05?membro=${ANA}`)).status).not.toBe(200);
  });

  it('nada é apagado: só o vínculo some', async () => {
    const modelos = [Lancamento, Investment, Orcamento, ContaBancaria, CategoriaPersonalizada, User];
    const foto = () => JSON.stringify(modelos.map((m) => banco.docs(m)));
    const antes = foto();
    await sair(BIA);
    expect(foto()).toBe(antes);
    expect(banco.docs(Espaco)).toHaveLength(0);
  });

  it('o orçamento da casa fica com quem convidou', async () => {
    await sair(ANA);
    const limites = async (quem) => (await pedir(quem, 'GET', '/wallet/extrato/2026-05')).body.limites;
    expect(await limites(ANA)).toEqual({ Lazer: 500 });
    expect(await limites(BIA)).toEqual({});
  });

  it('conta marcada como conjunta passa a ser só de quem é a dona, e volta a valer se voltarem a dividir', async () => {
    const conjuntas = async (quem) => (await pedir(quem, 'GET', '/contas')).body.contas.map((c) => [c.nome, c.conjunta]);
    expect(await conjuntas(ANA)).toEqual(expect.arrayContaining([['da Ana', true]]));
    await sair(BIA);
    expect(await conjuntas(ANA)).toEqual([['da Ana', false]]);
    expect(await conjuntas(BIA)).toEqual([['da Bia', false]]);
    juntar(banco);
    expect(await conjuntas(BIA)).toEqual(expect.arrayContaining([['da Ana', true]]));
  });

  it('as duas saindo ao mesmo tempo dá certo para as duas', async () => {
    const respostas = await Promise.all([sair(ANA), sair(BIA)]);
    expect(respostas.map((r) => [r.status, r.body.espacoId])).toEqual([[200, null], [200, null]]);
    expect(banco.docs(Espaco)).toHaveLength(0);
  });

  it('uma terceira pessoa não desfaz o espaço de ninguém, nem mandando o id', async () => {
    const id = String(banco.docs(Espaco)[0]._id);
    const r = await pedir(TERCEIRO, 'POST', '/espaco/sair', { espacoId: id, usuario_id: ANA });
    expect(r.body.membros.map((m) => m.id)).toEqual([TERCEIRO]);
    expect(banco.docs(Espaco)).toHaveLength(1);
    expect((await pedir(null, 'POST', '/espaco/sair')).status).toBe(401);
  });

  it('depois de sair dá para convidar e aceitar de novo', async () => {
    await sair(BIA);
    const { token } = await convidar(BIA, 'ana@teste.com');
    expect((await pedir(ANA, 'POST', '/espaco/convites/aceitar', { token })).status).toBe(200);
    expect(banco.docs(Espaco)[0].membros.map(String)).toEqual([BIA, ANA]);
  });
});
