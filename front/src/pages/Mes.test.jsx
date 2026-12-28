// Testes: tela Mês
// Domínio: Orcamento e Lancamento da casa: quanto ainda dá para gastar, de quem é o quê e cada estado.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import api from '../services/api';
import { esquecerExtratos } from '../services/extratos';
import { limparTentativas } from '../hooks/useSincronizacaoBancaria';
import { ANA, BIA, ESPACO, SOZINHA, erroHttp, renderizar, simularApi } from '../testes/renderizar';
import Mes from './Mes';

vi.mock('../services/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn(), defaults: { headers: {} } },
}));

const gasto = (id, usuario_id, categoria, valor, extra = {}) => ({
  _id: id, usuario_id, categoria, valor, tipo: 'despesa', direcao: 'saida', descricao: `Compra ${id}`,
  data: '2026-12-05', competencia: '2026-12', origem: 'pluggy', ...extra,
});
const CONTAS = {
  contas: [
    { _id: 'c1', usuario_id: ANA.id, banco: 'Banco Um', tipo: 'corrente', numeroFinal: '11', saldo: 1000, atualizadaEm: '2026-12-10T12:00:00Z' },
    { _id: 'c2', usuario_id: BIA.id, banco: 'Banco Dois', tipo: 'cartao', numeroFinal: '22', saldo: 700, fatura: { valor: 300, vencimento: '2026-12-20', futuras: 0 } },
  ],
  totalDisponivel: 1000, totalCartoes: 700, totalFaturas: 300,
};
const LANCAMENTOS = [
  gasto('mercado', ANA.id, 'Alimentação', 300),
  gasto('farmacia', BIA.id, 'Saúde', 100),
  gasto('luz', BIA.id, 'gastos_fixos.energia', 200),
];

const montar = (rotas = {}, opcoes) => {
  const servidor = simularApi(api, {
    'GET /espaco': ESPACO,
    'GET /categorias': { categorias: [] },
    'GET /wallet/meses': { meses: ['2026-12', '2026-11'] },
    'GET /wallet/extrato/2026-12': { transacoes: LANCAMENTOS, limites: { __total__: 2000 } },
    'GET /subscriptions': [],
    'GET /vencimentos': { vencimentos: [] },
    'GET /contas': CONTAS,
    'GET /pluggy/status': { disponivel: false },
    ...rotas,
  });
  renderizar(<Mes />, opcoes);
  return servidor;
};
const pronta = () => screen.findByRole('heading', { name: 'Para onde foi' });

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  esquecerExtratos();
  limparTentativas();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 10, 9));
});
afterEach(() => vi.useRealTimers());

describe('Quanto ainda dá para gastar', () => {
  it('desconta do limite da casa o que os dois gastaram e as assinaturas que ainda vão cair', async () => {
    montar({ 'GET /subscriptions': [
      { _id: 's1', nome: 'Netflix', valor: 40, billing_cycle: 'mensal', status: 'ativo', next_charge_date: '2026-12-20', usuario_id: ANA.id, createdAt: '2026-01-01' },
    ] });
    await pronta();
    // 2000 - 600 - 40 = 1360, em 22 dias contando hoje.
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('1.360,00');
    expect(screen.getByText(/por dia até quinta, dia 31/)).toHaveTextContent('61,81 por dia');
    expect(within(screen.getByRole('region', { name: 'Ainda vai cair' })).getByText('Netflix')).toBeInTheDocument();
  });

  it('sem limite não inventa um valor e oferece definir', async () => {
    const { chamadas } = montar({
      'GET /wallet/extrato/2026-12': { transacoes: LANCAMENTOS, limites: {} },
      'PATCH /wallet/2026-12/limites': {},
    });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Definir limite' }));
    const janela = await screen.findByRole('dialog', { name: 'Limites da casa' });
    await user.type(within(janela).getByLabelText('Limite do mês (R$)'), '7.000');
    await user.click(within(janela).getByRole('button', { name: 'Salvar limites' }));
    // Sete mil, e não sete: o ponto é de milhar.
    await waitFor(() => expect(chamadas.find((c) => c.rota.startsWith('PATCH'))?.corpo).toEqual({ mudancas: { __total__: 7000 } }));
  });

  it('limite ilegível fica na janela com a explicação, sem gravar', async () => {
    const { chamadas } = montar({ 'GET /wallet/extrato/2026-12': { transacoes: LANCAMENTOS, limites: {} } });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Definir limite' }));
    const janela = await screen.findByRole('dialog', { name: 'Limites da casa' });
    await user.type(within(janela).getByLabelText('Limite do mês (R$)'), '7.0.0');
    await user.click(within(janela).getByRole('button', { name: 'Salvar limites' }));
    expect(await within(janela).findByText('Escreva o valor assim: 1.234,56.')).toBeInTheDocument();
    expect(chamadas.some((c) => c.rota.startsWith('PATCH'))).toBe(false);
  });

  it('limite estourado diz quanto passou, sem valor por dia', async () => {
    montar({ 'GET /wallet/extrato/2026-12': { transacoes: LANCAMENTOS, limites: { __total__: 500 } } });
    await pronta();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/passa.* R\$ 100,00/i);
    expect(screen.queryByText(/por dia até/)).not.toBeInTheDocument();
  });

  it('sem conferir as assinaturas, avisa que elas não foram descontadas', async () => {
    montar({ 'GET /subscriptions': erroHttp(500) });
    await pronta();
    expect(screen.getByText(/Não foi possível conferir as assinaturas/)).toBeInTheDocument();
  });
});

describe('Contas do mural', () => {
  const luz = { _id: 'v1', titulo: 'Luz', valor: 360, data: '2026-12-15', repeticao: 'mensal', avisos: [0], pagos: [], usuario_id: BIA.id };

  it('uma segunda linha diz quanto sobra reservando o que falta pagar, sem mudar o número principal', async () => {
    montar({ 'GET /vencimentos': { vencimentos: [luz] } });
    await pronta();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('1.400,00');
    expect(screen.getByText(/^Reservando/)).toHaveTextContent('Reservando R$ 360,00 das contas do mural ainda não marcadas como pagas, sobram R$ 1.040,00.');
  });

  it('sem conseguir ler o mural, avisa em vez de calar', async () => {
    montar({ 'GET /vencimentos': erroHttp(500) });
    await pronta();
    expect(screen.getByText('Não foi possível conferir as contas do mural.')).toBeInTheDocument();
  });
});

describe('De quem é', () => {
  it('os círculos separam o de cada um e as contas da casa, e dizem o que é "da casa"', async () => {
    montar();
    await pronta();
    expect(screen.getByText(/contas fixas, a categoria Casa e o que sai de conta conjunta/i)).toBeInTheDocument();
  });

  it('o filtro por pessoa muda categorias, lançamentos e contas', async () => {
    montar();
    await pronta();
    expect(screen.getByText('Compra farmacia')).toBeInTheDocument();
    await userEvent.setup().click(within(screen.getByRole('group', { name: 'De quem' })).getByRole('button', { name: 'Ana' }));
    expect(screen.getByText('Compra mercado')).toBeInTheDocument();
    expect(screen.queryByText('Compra farmacia')).not.toBeInTheDocument();
    expect(screen.queryByText(/Banco Dois/)).not.toBeInTheDocument();
  });

  it('o formato das categorias é guardado para a própria pessoa', async () => {
    const { chamadas } = montar({ 'PATCH /espaco/preferencias': { ...ESPACO, membros: [{ ...ANA, formato: 'blocos' }, BIA] } });
    await pronta();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Blocos' }));
    await waitFor(() => expect(chamadas.find((c) => c.rota.startsWith('PATCH'))?.corpo).toEqual({ formato: 'blocos' }));
    expect(screen.getByRole('button', { name: 'Blocos' })).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('Contas e faturas', () => {
  it('a fatura aparece com o vencimento e nunca somada ao saldo', async () => {
    montar();
    await pronta();
    expect(screen.getAllByText(/1\.000,00/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/300,00/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/1\.300,00/)).not.toBeInTheDocument();
    expect(screen.queryByText(/ 700,00/)).not.toBeInTheDocument();
  });
});

describe('Fatura já paga', () => {
  const comFatura = (fatura) => ({ 'GET /contas': { contas: [CONTAS.contas[0], { ...CONTAS.contas[1], fatura: { vencimento: '2026-12-20', futuras: 0, ...fatura } }] } });

  it('a paga antes do vencimento não aparece como a pagar', async () => {
    montar(comFatura({ total: 300, pago: 300, valor: 0 }));
    await pronta();
    expect(within(screen.getByRole('region', { name: 'Faturas a pagar' })).getByText('Paga')).toBeInTheDocument();
  });

  it('a paga em parte mostra só o que falta', async () => {
    montar(comFatura({ total: 300, pago: 80, valor: 220 }));
    await pronta();
    const faturas = screen.getByRole('region', { name: 'Faturas a pagar' });
    expect(faturas).toHaveTextContent('220,00');
    expect(faturas).toHaveTextContent('já pagos R$ 80,00');
  });
});

describe('Bancos dos dois', () => {
  const conexao = (id, usuario_id, dadosDe, extra = {}) => ({ id, usuario_id, nome: `Banco ${id}`, status: 'ok', erro: null, dadosDe, ...extra });
  const status = (...conexoes) => ({ 'GET /pluggy/status': { disponivel: true, configurado: true, precisaSincronizar: false, conexoes } });

  it('banco da outra pessoa parado há dias é avisado junto do número, dizendo quem resolve', async () => {
    montar(status(conexao('Um', ANA.id, '2026-12-10T08:00:00'), conexao('Dois', BIA.id, '2026-12-06T08:00:00')));
    await pronta();
    expect(await screen.findByText(/Pode faltar gasto recente/)).toHaveTextContent('Banco Dois de Bia não traz novidade há 4 dias. Peça para Bia atualizar o banco no Meu Pluggy.');
    expect(screen.getByText(/Última busca nos bancos/)).toHaveTextContent('Banco Um de Ana hoje às 08:00, Banco Dois de Bia 06/12 às 08:00');
  });

  it('gasto que pode estar em dobro é avisado junto do número, com o caminho para conferir', async () => {
    montar({ 'GET /wallet/repetidos': { repetidos: [{ nosso: {}, doBanco: {} }, { nosso: {}, doBanco: {} }] } });
    await pronta();
    expect(screen.getByText(/2 gastos podem estar contados duas vezes/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Conferir' })).toHaveAttribute('href', '/lancamentos');
  });

  it('com os bancos em dia, nada é avisado', async () => {
    montar(status(conexao('Um', ANA.id, '2026-12-09T08:00:00')));
    await pronta();
    expect(await screen.findByText(/Última busca nos bancos/)).toHaveTextContent('Banco Um ontem');
    expect(screen.queryByText(/Pode faltar gasto/)).not.toBeInTheDocument();
  });
});

describe('Uma pessoa só', () => {
  it('funciona sem filtro por pessoa e convida a formar a casa', async () => {
    montar({
      'GET /espaco': SOZINHA,
      'GET /wallet/extrato/2026-12': { transacoes: [LANCAMENTOS[0]], limites: { __total__: 2000 } },
    });
    await pronta();
    expect(screen.queryByRole('group', { name: 'De quem' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Formar a nossa casa' })).toHaveAttribute('href', '/casa');
    expect(screen.queryByText(/Bia/)).not.toBeInTheDocument();
  });
});

describe('Estados', () => {
  it('enquanto carrega, anuncia o mês e não mostra zeros', async () => {
    montar({ 'GET /wallet/extrato/2026-12': () => new Promise(() => {}) });
    expect(await screen.findByRole('status', { name: 'Carregando dezembro' })).toBeInTheDocument();
    expect(screen.queryByText(/R\$/)).not.toBeInTheDocument();
  });

  it('falha oferece tentar de novo e se recupera', async () => {
    let foraDoAr = true;
    montar({ 'GET /wallet/extrato/2026-12': () => (foraDoAr ? erroHttp(500) : { transacoes: LANCAMENTOS, limites: { __total__: 2000 } }) });
    expect(await screen.findByText('Não foi possível carregar dezembro.')).toBeInTheDocument();
    expect(screen.queryByText(/R\$/)).not.toBeInTheDocument();
    foraDoAr = false;
    await userEvent.setup().click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await pronta();
    expect(screen.queryByText('Não foi possível carregar dezembro.')).not.toBeInTheDocument();
  });

  it('mês sem gastos diz como começar', async () => {
    montar({ 'GET /wallet/extrato/2026-12': { transacoes: [], limites: { __total__: 2000 } }, 'GET /contas': { contas: [] } });
    await pronta();
    expect(screen.getByText(/Ainda não há gastos em dezembro/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Conectar um banco' })).toHaveAttribute('href', '/casa');
    expect(screen.getByRole('link', { name: 'Importar um extrato' })).toHaveAttribute('href', '/lancamentos');
  });

  it('mês futuro mostra só as parcelas a vencer', async () => {
    montar(
      { 'GET /wallet/extrato/2027-01': { transacoes: [gasto('sofa', ANA.id, 'Casa', 250, { competencia: '2027-01' })], limites: { __total__: 2000 } } },
      { rota: '/mes?mes=2027-01' },
    );
    expect(await screen.findByText(/compras parceladas que já estão certas/)).toBeInTheDocument();
    expect(screen.queryByText(/por dia até/)).not.toBeInTheDocument();
    expect(screen.queryByText('Entrou e saiu')).not.toBeInTheDocument();
  });

  it('banco com falha avisa sem bloquear a tela', async () => {
    montar({
      'GET /pluggy/status': { disponivel: true, configurado: true, precisaSincronizar: true, conexoes: [{ id: 'k1', nome: 'Banco Um', status: 'ok' }] },
      'POST /pluggy/conexoes/k1/sincronizar': erroHttp(502, 'fora'),
    });
    await pronta();
    expect(await screen.findByText(/Não foi possível sincronizar/)).toBeInTheDocument();
    expect(screen.getByText('Compra mercado')).toBeInTheDocument();
  });
});
