// Testes: espaço do casal pelas rotas reais (EC-1 a EC-6). Cada rota é exercida também por uma
// terceira pessoa, que não pode ver nem alterar nada.

import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import User from '../models/User';
import Goal from '../models/Goal';
import Wallet from '../models/Wallet';
import Investment from '../models/Investment';
import Subscription from '../models/Subscription';
import Lancamento from '../models/Lancamento';
import Orcamento from '../models/Orcamento';
import ContaBancaria from '../models/ContaBancaria';
import ConexaoBancaria from '../models/ConexaoBancaria';
import CredencialPluggy from '../models/CredencialPluggy';
import ItemPluggy from '../models/ItemPluggy';
import Espaco from '../models/Espaco';
import ConviteEspaco from '../models/ConviteEspaco';
import { ESCRITAS } from './bancoFalso';
import { ANA, BIA, TERCEIRO, montarBanco, juntar, subir } from './espacoServidor';

let servidor;
let pedir;
let banco;
let ids;

beforeAll(async () => { servidor = await subir(); pedir = servidor.pedir; });
afterAll(() => servidor.fechar());

/** Dados das três pessoas, com o nome da pessoa em cada texto para achar vazamento por busca. */
const semearTudo = () => {
  ids = {};
  for (const [dono, nome, valor] of [[ANA, 'ANA', 100], [BIA, 'BIA', 30], [TERCEIRO, 'CAIO', 7]]) {
    const conexao = banco.semear(ConexaoBancaria, { usuario_id: dono, itemId: `item-${nome}` });
    banco.semear(CredencialPluggy, { _id: dono, cifrado: `cifrado-${nome}` });
    banco.semear(ItemPluggy, { _id: `item-${nome}`, usuario_id: dono });
    const conta = banco.semear(ContaBancaria, {
      usuario_id: dono, conexaoId: conexao._id, idExterno: `conta-${nome}`, banco: `Banco ${nome}`, nome: 'Conta', tipo: 'corrente', saldo: valor,
    });
    const lancamento = banco.semear(Lancamento, {
      usuario_id: dono, contaId: conta._id, origem: 'manual', data_hora: '2026-05-10', competencia: '2026-05',
      tipo: 'despesa', direcao: 'saida', valor, categoria: 'Lazer', descricao: `Compra ${nome}`,
    });
    banco.semear(Lancamento, {
      usuario_id: dono, origem: 'manual', data_hora: '2026-05-11', competencia: '2026-05',
      tipo: 'transferencia', direcao: 'saida', valor, categoria: 'Investimentos', descricao: `Aporte ${nome}`,
    });
    const ativo = banco.semear(Investment, { usuario_id: dono, tipo: 'CDB', nome: `CDB ${nome}`, valor, saldoBase: valor, mesInicio: '2026-01' });
    const cofrinho = banco.semear(Goal, { usuario_id: dono, nome: `Meta ${nome}`, valorMeta: 1000, valorAtual: valor, saldoBase: valor });
    const assinatura = banco.semear(Subscription, {
      usuario_id: dono, nome: `Stream ${nome}`, categoria: 'x', valor, billing_cycle: 'mensal', next_charge_date: '2030-01-01',
    });
    ids[dono] = { conta: conta._id, lancamento: lancamento._id, ativo: ativo._id, cofrinho: cofrinho._id, assinatura: assinatura._id };
  }
};

beforeEach(() => { banco = montarBanco(); });
afterEach(() => {
  for (const metodo of ESCRITAS) expect(Wallet[metodo]).not.toHaveBeenCalled(); // RP-0
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const LEITURAS = [
  '/wallet/extrato/2026-05', '/wallet/dashboard', '/contas', '/investments', '/investments/goals', '/subscriptions',
];

describe('EC-3 — leitura', () => {
  beforeEach(semearTudo);

  it.each(LEITURAS)('%s: sem espaço, cada um vê só o que é seu', async (rota) => {
    const { status, texto } = await pedir(ANA, 'GET', rota);
    expect(status).toBe(200);
    expect(texto).toContain('ANA');
    expect(texto).not.toMatch(/BIA|CAIO/);
  });

  it.each(LEITURAS)('%s: no espaço, as duas veem tudo das duas, com o dono; a terceira pessoa não', async (rota) => {
    juntar(banco);
    for (const quem of [ANA, BIA]) {
      const { texto } = await pedir(quem, 'GET', rota);
      for (const esperado of ['ANA', 'BIA', ANA, BIA]) expect(texto).toContain(esperado);
      expect(texto).not.toMatch(new RegExp(`CAIO|${TERCEIRO}`));
    }
    const { texto } = await pedir(TERCEIRO, 'GET', rota);
    expect(texto).toContain('CAIO');
    expect(texto).not.toMatch(/ANA|BIA/);
  });

  it.each(LEITURAS)('%s: ?membro= filtra dentro do espaço e recusa quem é de fora', async (rota) => {
    juntar(banco);
    const { texto } = await pedir(ANA, 'GET', `${rota}?membro=${BIA}`);
    expect(texto).toContain('BIA');
    expect(texto).not.toContain('ANA');
    expect((await pedir(ANA, 'GET', `${rota}?membro=${TERCEIRO}`)).status).toBe(403);
    expect((await pedir(TERCEIRO, 'GET', `${rota}?membro=${ANA}`)).status).toBe(403);
  });

  it.each([`membro=${ANA}&membro=${TERCEIRO}`, 'membro=null', 'membro=%7B%22%24ne%22%3Anull%7D'])('filtro malformado (%s) é recusado', async (query) => {
    juntar(banco);
    expect((await pedir(ANA, 'GET', `/wallet/extrato/2026-05?${query}`)).status).toBe(403);
  });

  it('totais do mês e lista de meses somam só as pessoas do espaço', async () => {
    juntar(banco);
    banco.semear(Lancamento, {
      usuario_id: TERCEIRO, origem: 'manual', data_hora: '2026-09-01', competencia: '2026-09', tipo: 'despesa', direcao: 'saida', valor: 1, categoria: 'x', descricao: 'x',
    });
    expect((await pedir(BIA, 'GET', '/wallet/extrato/2026-05')).body.resumo.total_despesas).toBe(130);
    expect((await pedir(BIA, 'GET', '/wallet/meses')).body.meses).toEqual(['2026-05']);
  });

  it('sem token, nenhuma rota responde dados', async () => {
    for (const rota of [...LEITURAS, '/espaco', '/pluggy/credenciais']) expect((await pedir(null, 'GET', rota)).status).toBe(401);
  });
});

describe('EC-2 — falha fechada', () => {
  beforeEach(semearTudo);

  it.each([
    ['vazio', []], ['só com uma pessoa', [ANA]], ['com três pessoas', [ANA, BIA, TERCEIRO]], ['com pessoa repetida', [ANA, ANA]], ['com membro nulo', [ANA, null]],
  ])('espaço %s não dá acesso a ninguém além de si', async (_, membros) => {
    banco.docs(Espaco).push({ _id: 'e', membros });
    const { status, texto } = await pedir(ANA, 'GET', '/wallet/extrato/2026-05');
    expect(status).toBe(200);
    expect(texto).toContain('ANA');
    expect(texto).not.toMatch(/BIA|CAIO/);
  });

  it('se o espaço não puder ser lido, a rota falha em vez de adivinhar', async () => {
    vi.spyOn(Espaco, 'findOne').mockImplementation(() => { throw new Error('caiu'); });
    const { status, texto } = await pedir(ANA, 'GET', '/wallet/extrato/2026-05');
    expect(status).toBe(500);
    expect(texto).not.toContain('ANA');
  });

  it('o corpo da requisição não escolhe o dono nem o espaço', async () => {
    const corpo = { competencia: '2026-05', tipo: 'despesa', categoria: 'Lazer', valor: 5, descricao: 'Novo', usuario_id: BIA, membros: [BIA], espaco: { membros: [BIA] } };
    const { body } = await pedir(TERCEIRO, 'POST', '/wallet/transacao', corpo);
    expect(body.transacao.usuario_id).toBe(TERCEIRO);
  });

  it('entrar no espaço vale já na requisição seguinte, com o mesmo login', async () => {
    expect((await pedir(BIA, 'GET', '/investments')).texto).not.toContain('ANA');
    juntar(banco);
    expect((await pedir(BIA, 'GET', '/investments')).texto).toContain('ANA');
  });
});

describe('EC-4 — alteração', () => {
  beforeEach(() => { semearTudo(); juntar(banco); });
  const compraDaAna = () => banco.docs(Lancamento).find((l) => l._id === ids[ANA].lancamento);

  it('a outra pessoa troca a categoria, e o lançamento continua de quem lançou', async () => {
    const { status, body } = await pedir(BIA, 'PATCH', `/wallet/transacao/${ids[ANA].lancamento}`, { categoria: 'Casa' });
    expect(status).toBe(200);
    expect(body.transacao).toMatchObject({ categoria: 'Casa', usuario_id: ANA, valor: 100 });
    expect(body.resumo.total_despesas).toBe(130);
  });

  it.each([{ valor: 1 }, { categoria: 'Casa', valor: 1 }, { descricao: 'x' }, { data_hora: '2026-06-01' }, { tipo: 'receita' }, { direcao: 'entrada' }])(
    'a outra pessoa não altera %j', async (corpo) => {
      expect((await pedir(BIA, 'PATCH', `/wallet/transacao/${ids[ANA].lancamento}`, corpo)).status).toBe(403);
      expect(compraDaAna()).toMatchObject({ valor: 100, categoria: 'Lazer', descricao: 'Compra ANA', competencia: '2026-05', tipo: 'despesa' });
    });

  it('a outra pessoa não exclui, por nenhuma das rotas', async () => {
    expect((await pedir(BIA, 'DELETE', `/wallet/transacao/${ids[ANA].lancamento}`)).status).toBe(403);
    expect((await pedir(BIA, 'DELETE', `/wallet/2026-05/transacao/${ids[ANA].lancamento}`)).status).toBe(403);
    expect(compraDaAna().deletadoEm).toBeNull();
  });

  it('exclusão em lote, enquanto existir, nunca alcança a outra pessoa', async () => {
    await pedir(BIA, 'DELETE', '/wallet/2026-05/transacoes');
    expect(banco.docs(Lancamento).filter((l) => l.deletadoEm).every((l) => String(l.usuario_id) === BIA)).toBe(true);
  });

  it('a terceira pessoa não edita nem a categoria', async () => {
    for (const rota of [`/wallet/transacao/${ids[ANA].lancamento}`, `/wallet/2026-05/transacao/${ids[ANA].lancamento}`]) {
      expect((await pedir(TERCEIRO, 'PATCH', rota, { categoria: 'Casa' })).status).toBe(403);
      expect((await pedir(TERCEIRO, 'DELETE', rota)).status).toBe(403);
    }
    expect(compraDaAna()).toMatchObject({ categoria: 'Lazer', deletadoEm: null });
  });

  it.each([['a outra pessoa', BIA], ['a terceira pessoa', TERCEIRO]])('%s não altera ativo, cofrinho nem assinatura', async (_, quem) => {
    const alvo = ids[ANA];
    const antes = JSON.stringify([Investment, Goal, Subscription].map((M) => banco.docs(M)));
    for (const [metodo, rota, corpo] of [
      ['PUT', `/investments/${alvo.ativo}`, { nome: 'X' }], ['DELETE', `/investments/${alvo.ativo}`],
      ['PUT', `/investments/goals/${alvo.cofrinho}`, { nome: 'X' }], ['DELETE', `/investments/goals/${alvo.cofrinho}`],
      ['PATCH', `/investments/goals/${alvo.cofrinho}/depositar`, { valor: 10 }],
      ['PUT', `/subscriptions/${alvo.assinatura}`, { nome: 'X' }], ['DELETE', `/subscriptions/${alvo.assinatura}`],
    ]) expect((await pedir(quem, metodo, rota, corpo)).status, `${metodo} ${rota}`).toBe(404);
    expect(JSON.stringify([Investment, Goal, Subscription].map((M) => banco.docs(M)))).toBe(antes);
  });

  it('aporte não pode ser vinculado ao destino de outra pessoa', async () => {
    const corpo = {
      competencia: '2026-05', tipo: 'despesa', categoria: 'Investimentos', valor: 5, descricao: 'x',
      investimentoRef: { destinoTipo: 'cofrinho', destinoId: String(ids[ANA].cofrinho) },
    };
    expect((await pedir(BIA, 'POST', '/wallet/transacao', corpo)).status).toBe(404);
    expect((await pedir(TERCEIRO, 'POST', '/wallet/transacoes/importar', { transacoes: [corpo] })).status).toBe(404);
  });

  it('lançamento novo é de quem lançou e o resumo é o da casa', async () => {
    const { body } = await pedir(BIA, 'POST', '/wallet/transacao', { competencia: '2026-05', tipo: 'despesa', categoria: 'Lazer', valor: 5, descricao: 'Novo' });
    expect(body.transacao.usuario_id).toBe(BIA);
    expect(body.resumo.total_despesas).toBe(135);
  });
});

describe('EC-5 — conta conjunta', () => {
  beforeEach(semearTudo);
  const marcar = (quem, dono, corpo = { conjunta: true }) => pedir(quem, 'PATCH', `/contas/${ids[dono].conta}`, corpo);

  it('aparece no filtro das duas pessoas, com os lançamentos dela', async () => {
    juntar(banco);
    expect((await marcar(ANA, ANA)).body).toEqual({ _id: String(ids[ANA].conta), usuario_id: ANA, conjunta: true });
    expect((await pedir(BIA, 'GET', `/contas?membro=${BIA}`)).body.contas.map((c) => c.conjunta).sort()).toEqual([false, true]);
    const { texto } = await pedir(BIA, 'GET', `/wallet/extrato/2026-05?membro=${BIA}`);
    expect(texto).toContain('Compra ANA');
    expect(texto).not.toContain('Aporte ANA'); // não é da conta conjunta
  });

  it('só quem conectou marca; a terceira pessoa nem sabe que existe', async () => {
    juntar(banco);
    expect((await marcar(BIA, ANA)).status).toBe(403);
    expect((await marcar(TERCEIRO, ANA)).status).toBe(404);
    expect((await marcar(ANA, ANA, { conjunta: 'sim' })).status).toBe(400);
    expect((await pedir(ANA, 'PATCH', '/contas/abc', { conjunta: true })).status).toBe(404);
    expect(banco.docs(ContaBancaria).some((c) => c.conjunta)).toBe(false);
  });

  it('sem espaço não há com quem dividir', async () => {
    expect((await marcar(ANA, ANA)).status).toBe(409);
  });

  it('conta de terceiro marcada como conjunta não entra no espaço', async () => {
    juntar(banco);
    banco.docs(ContaBancaria).find((c) => c._id === ids[TERCEIRO].conta).conjunta = true;
    for (const rota of ['/contas', '/wallet/extrato/2026-05']) expect((await pedir(ANA, 'GET', `${rota}?membro=${ANA}`)).texto).not.toContain('CAIO');
  });

  it('avisa quando as duas conectaram a mesma conta', async () => {
    juntar(banco);
    for (const dono of [ANA, BIA]) Object.assign(banco.docs(ContaBancaria).find((c) => c._id === ids[dono].conta), { chaveNumero: 'h', banco: 'Inter' });
    expect((await pedir(ANA, 'GET', '/contas')).body.contas.map((c) => c.repetida)).toEqual([true, true]);
  });
});

describe('EC-6 — limite mensal único da casa', () => {
  const orcar = (usuario_id, competencia, valor) => banco.semear(Orcamento, { usuario_id, competencia, limites: [{ categoria: 'Lazer', valor }] });
  const limites = async (quem, competencia = '2026-05') => (await pedir(quem, 'GET', `/wallet/extrato/${competencia}`)).body.limites;
  const definir = (quem, valor) => pedir(quem, 'PUT', '/wallet/2026-05/limites', { limites: { Lazer: valor } });
  const mudar = (quem, mudancas, competencia = '2026-05') => pedir(quem, 'PATCH', `/wallet/${competencia}/limites`, { mudancas });

  it('RP-13: quem salva por último não desfaz o limite que a outra pessoa mudou', async () => {
    orcar(ANA, '2026-05', 500);
    juntar(banco);
    // As duas abriram a janela com Lazer 500: cada uma manda só o que mudou.
    expect((await mudar(ANA, { Lazer: 650 })).status).toBe(200);
    expect((await mudar(BIA, { Pet: 80 })).body).toEqual({ Lazer: 650, Pet: 80 });
    expect(await limites(ANA)).toEqual({ Lazer: 650, Pet: 80 });
  });

  it('mudar um limite em um mês que herda mantém os outros e não mexe no mês de origem', async () => {
    banco.semear(Orcamento, { usuario_id: ANA, competencia: '2026-04', limites: [{ categoria: 'Lazer', valor: 500 }, { categoria: 'gastos_fixos.aluguel', valor: 1500 }] });
    juntar(banco);
    expect((await mudar(BIA, { 'gastos_fixos.aluguel': 1600, __total__: 7000 })).body)
      .toEqual({ Lazer: 500, 'gastos_fixos.aluguel': 1600, __total__: 7000 });
    expect(await limites(ANA, '2026-04')).toEqual({ Lazer: 500, 'gastos_fixos.aluguel': 1500 });
  });

  it('null tira o limite; zero, negativo, pedido vazio e mês inválido são recusados', async () => {
    orcar(ANA, '2026-05', 500);
    expect((await mudar(ANA, { Lazer: null, Pet: 80 })).body).toEqual({ Pet: 80 });
    expect((await mudar(ANA, { Pet: 0 })).status).toBe(400);
    expect((await mudar(ANA, { Pet: -5 })).status).toBe(400);
    expect((await mudar(ANA, {})).status).toBe(400);
    expect((await mudar(ANA, { Pet: 5 }, '2026-5')).status).toBe(400);
    expect(await limites(ANA)).toEqual({ Pet: 80 });
  });

  it('um terceiro e quem está sem espaço mudam só o próprio orçamento', async () => {
    orcar(ANA, '2026-05', 500);
    juntar(banco);
    expect((await mudar(TERCEIRO, { Lazer: 50 })).body).toEqual({ Lazer: 50 });
    expect(await limites(ANA)).toEqual({ Lazer: 500 });
    expect((await mudar(null, { Lazer: 1 })).status).toBe(401);
  });

  it('com dois orçamentos no mês, vale o de quem convidou, e nenhum é apagado', async () => {
    orcar(ANA, '2026-05', 500);
    orcar(BIA, '2026-05', 900);
    juntar(banco);
    expect(await limites(ANA)).toEqual({ Lazer: 500 });
    expect(await limites(BIA)).toEqual({ Lazer: 500 });
    await definir(BIA, 650);
    expect(await limites(ANA)).toEqual({ Lazer: 650 });
    expect(banco.docs(Orcamento)).toHaveLength(2);
    expect(banco.docs(Orcamento).find((o) => String(o.usuario_id) === BIA).limites[0].valor).toBe(900);
  });

  it('se quem convidou não tem orçamento, vale o da outra pessoa até alguém definir o da casa', async () => {
    orcar(BIA, '2026-04', 900);
    juntar(banco);
    expect(await limites(ANA)).toEqual({ Lazer: 900 });
    await definir(BIA, 700);
    expect(await limites(ANA)).toEqual({ Lazer: 700 });
    expect(await limites(ANA, '2026-04')).toEqual({ Lazer: 900 });
  });

  it('sem espaço, e para a terceira pessoa, o orçamento é o próprio', async () => {
    orcar(ANA, '2026-05', 500);
    await definir(TERCEIRO, 50);
    juntar(banco);
    expect(await limites(TERCEIRO)).toEqual({ Lazer: 50 });
    expect(await limites(ANA)).toEqual({ Lazer: 500 });
    await pedir(BIA, 'POST', '/wallet/iniciar', { competencia: '2026-07' });
    expect(banco.docs(Orcamento).find((o) => o.competencia === '2026-07')).toMatchObject({ limites: [{ categoria: 'Lazer', valor: 500 }] });
  });
});

describe('EC-1 — convite', () => {
  const convidar = (quem = ANA, email = 'Bia@Teste.com') => pedir(quem, 'POST', '/espaco/convites', { email });
  const aceitar = (quem, token) => pedir(quem, 'POST', '/espaco/convites/aceitar', { token });
  const consultar = (quem, token) => pedir(quem, 'POST', '/espaco/convites/consultar', { token });

  it('a convidada confere quem convidou, aceita, e as duas passam a dividir o espaço', async () => {
    const { status, body } = await convidar();
    expect(status).toBe(201);
    expect((await consultar(BIA, body.token)).body.convidadoPor).toEqual({ nome: 'Ana', email: 'ana@teste.com' });
    expect((await aceitar(BIA, body.token)).status).toBe(200);
    const espaco = (await pedir(ANA, 'GET', '/espaco')).body;
    expect(espaco).toMatchObject({ podeConvidar: false, convite: null });
    expect(espaco.membros).toEqual([
      { id: ANA, nome: 'Ana', email: 'ana@teste.com', voce: true, cor: 'azul', formato: 'linhas' },
      { id: BIA, nome: 'Bia', email: 'bia@teste.com', voce: false, cor: 'rosa', formato: 'blocos' },
    ]);
  });

  it('só o hash do token é gravado, e o token aparece uma única vez', async () => {
    const { token } = (await convidar()).body;
    expect(token).toHaveLength(43);
    expect(JSON.stringify(banco.docs(ConviteEspaco))).not.toContain(token);
    const depois = (await pedir(ANA, 'GET', '/espaco')).texto;
    expect(depois).toContain('bia@teste.com');
    expect(depois).not.toMatch(new RegExp(`${token}|tokenHash|${banco.docs(ConviteEspaco)[0].tokenHash}`));
  });

  it('outro e-mail não aceita nem consulta, mesmo com o token, e não fica sabendo do estado', async () => {
    const { token } = (await convidar()).body;
    const antes = await aceitar(TERCEIRO, token);
    expect(antes.status).toBe(403);
    expect((await consultar(TERCEIRO, token)).texto).not.toMatch(/ana@/i);
    await aceitar(BIA, token);
    expect(await aceitar(TERCEIRO, token)).toEqual(antes);
    expect(banco.docs(Espaco)).toHaveLength(1);
  });

  it('e-mail convidado mas não verificado não aceita', async () => {
    const { token } = (await convidar()).body;
    banco.docs(User).find((u) => String(u._id) === BIA).emailVerified = false;
    expect((await aceitar(BIA, token)).status).toBe(403);
    expect(banco.docs(Espaco)).toHaveLength(0);
  });

  it('convite vencido não vale', async () => {
    const { token } = (await convidar()).body;
    banco.docs(ConviteEspaco)[0].expiraEm = new Date(Date.now() - 1);
    expect((await aceitar(BIA, token)).status).toBe(410);
    expect((await pedir(ANA, 'GET', '/espaco')).body.convite).toBeNull();
  });

  it('vence em 24 horas', async () => {
    const { expiraEm } = (await convidar()).body.convite;
    expect(Math.abs(new Date(expiraEm) - Date.now() - 24 * 3600000)).toBeLessThan(60000);
  });

  it('convite reutilizado não vale, nem em dois aceites simultâneos', async () => {
    const { token } = (await convidar()).body;
    const status = (await Promise.all([aceitar(BIA, token), aceitar(BIA, token)])).map((r) => r.status);
    expect(status.filter((s) => s === 200)).toHaveLength(1);
    expect((await aceitar(BIA, token)).status).toBe(410);
    expect(banco.docs(Espaco)).toHaveLength(1);
  });

  it('convite cancelado, ou trocado por um novo, não vale', async () => {
    const primeiro = (await convidar()).body;
    const segundo = (await convidar()).body;
    expect((await aceitar(BIA, primeiro.token)).status).toBe(410);
    expect((await pedir(TERCEIRO, 'DELETE', `/espaco/convites/${segundo.convite.id}`)).status).toBe(404);
    expect((await pedir(BIA, 'DELETE', `/espaco/convites/${segundo.convite.id}`)).status).toBe(404);
    expect((await pedir(ANA, 'DELETE', `/espaco/convites/${segundo.convite.id}`)).status).toBe(200);
    expect((await aceitar(BIA, segundo.token)).status).toBe(410);
  });

  it('ninguém entra em um segundo espaço, nem um terceiro entra no do casal', async () => {
    const paraCaio = (await convidar(ANA, 'caio@teste.com')).body.token;
    const deCaio = (await convidar(TERCEIRO, 'bia@teste.com')).body.token;
    juntar(banco);
    expect((await aceitar(TERCEIRO, paraCaio)).status).toBe(409);
    expect((await aceitar(BIA, deCaio)).status).toBe(409);
    expect((await convidar(ANA, 'caio@teste.com')).status).toBe(409);
    expect(banco.docs(Espaco)).toHaveLength(1);
  });

  it('dois aceites simultâneos de convites diferentes não põem a pessoa em dois espaços', async () => {
    const deAna = (await convidar(ANA)).body.token;
    const deCaio = (await convidar(TERCEIRO)).body.token;
    const status = (await Promise.all([aceitar(BIA, deAna), aceitar(BIA, deCaio)])).map((r) => r.status).sort();
    expect(status).toEqual([200, 409]);
    expect(banco.docs(Espaco)).toHaveLength(1);
  });

  it('se gravar o espaço falhar, o convite continua valendo', async () => {
    const { token } = (await convidar()).body;
    Espaco.create.mockRejectedValueOnce(new Error('rede'));
    expect((await aceitar(BIA, token)).status).toBe(500);
    expect((await aceitar(BIA, token)).status).toBe(200);
  });

  it('não revela se o e-mail convidado tem conta, e não aceita o próprio', async () => {
    const [comConta, semConta] = [await convidar(ANA, 'bia@teste.com'), await convidar(ANA, 'nao@existe.com')];
    expect(Object.keys(comConta.body)).toEqual(Object.keys(semConta.body));
    expect(comConta.status).toBe(semConta.status);
    expect((await convidar(ANA, 'ANA@teste.com')).status).toBe(400);
  });

  it.each([{ token: { $ne: null } }, { token: '' }, {}, { token: 'nao-existe' }])('token %j não acha convite nenhum', async (corpo) => {
    await convidar();
    expect([400, 404]).toContain((await pedir(BIA, 'POST', '/espaco/convites/aceitar', corpo)).status);
    expect(banco.docs(Espaco)).toHaveLength(0);
  });
});

describe('RP-21 — gastos que entraram duas vezes', () => {
  let mao;
  let doBanco;
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-05-20T12:00:00Z'), toFake: ['Date'] });
    const dados = { usuario_id: ANA, competencia: '2026-05', tipo: 'despesa', direcao: 'saida', valor: 37.5 };
    mao = banco.semear(Lancamento, { ...dados, origem: 'manual', data_hora: '2026-05-10', categoria: 'Lazer', descricao: 'Feira com a mãe' });
    doBanco = banco.semear(Lancamento, { ...dados, origem: 'pluggy', idExterno: 'x1', data_hora: '2026-05-11', categoria: 'Compras', descricao: 'COMPRA DEBITO 123' });
  });
  const listar = async (quem) => (await pedir(quem, 'GET', '/wallet/repetidos')).body.repetidos;
  const decidir = (quem, acao) => pedir(quem, 'POST', `/wallet/repetidos/${acao}`, { nossoId: String(mao._id), doBancoId: String(doBanco._id) });
  const visiveis = () => banco.docs(Lancamento).filter((l) => !l.deletadoEm);

  it('os dois da casa veem; um terceiro e quem está sem espaço, não', async () => {
    expect(await listar(BIA)).toEqual([]);
    juntar(banco);
    for (const quem of [ANA, BIA]) expect(await listar(quem)).toMatchObject([{ nosso: { descricao: 'Feira com a mãe' }, doBanco: { descricao: 'COMPRA DEBITO 123' } }]);
    expect(await listar(TERCEIRO)).toEqual([]);
    expect((await pedir(null, 'GET', '/wallet/repetidos')).status).toBe(401);
  });

  it('só a dona decide', async () => {
    juntar(banco);
    for (const acao of ['juntar', 'separar']) {
      for (const quem of [BIA, TERCEIRO]) expect((await decidir(quem, acao)).status).toBe(404);
    }
    expect(visiveis()).toHaveLength(2);
    expect(banco.docs(Lancamento).some((l) => l.diferenteDe?.length)).toBe(false);
  });

  it('é o mesmo: fica o do banco, com o nome e a categoria que ela deu, protegidos da sincronização', async () => {
    expect((await decidir(ANA, 'juntar')).status).toBe(200);
    expect(visiveis()).toHaveLength(1);
    expect(visiveis()[0]).toMatchObject({ idExterno: 'x1', descricao: 'Feira com a mãe', categoria: 'Lazer', categoriaEditada: true, descricaoEditada: true });
    expect(await listar(ANA)).toEqual([]);
    expect((await decidir(ANA, 'juntar')).status).toBe(404); // segundo toque
    expect((await pedir(ANA, 'GET', '/wallet/extrato/2026-05')).body.resumo.total_despesas).toBe(37.5);
  });

  it('o que ela já tinha corrigido no do banco continua', async () => {
    Object.assign(banco.docs(Lancamento).find((l) => l.idExterno), { categoria: 'Casa', categoriaEditada: true });
    await decidir(ANA, 'juntar');
    expect(visiveis()[0].categoria).toBe('Casa');
  });

  it('são dois: os dois contam, e não pergunta de novo', async () => {
    expect((await decidir(ANA, 'separar')).status).toBe(200);
    expect(await listar(ANA)).toEqual([]);
    expect(visiveis()).toHaveLength(2);
  });

  it('não junta o que não é igual, nem aceita identificador inválido', async () => {
    banco.docs(Lancamento).find((l) => l.idExterno).valor = 90;
    expect((await decidir(ANA, 'juntar')).status).toBe(409);
    expect((await pedir(ANA, 'POST', '/wallet/repetidos/juntar', { nossoId: { $ne: null }, doBancoId: 'x' })).status).toBe(404);
    expect(visiveis()).toHaveLength(2);
  });
});
