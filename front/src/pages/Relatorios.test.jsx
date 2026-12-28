// Testes: página Relatórios
// Domínio: Lancamento — quanto, em quê e quem; mês que não carregou é nomeado e nunca vira zero.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import api from '../services/api';
import { esquecerExtratos, limparExtratos, obterExtrato } from '../services/extratos';
import { ESPACO, SOZINHA, renderizar, simularApi } from '../testes/renderizar';
import { somarMeses } from '../utils/mes';
import { listarNomesDeMeses } from '../utils/relatorio';
import { competenciaHoje } from '../components/dashboard/dashboardUtils';
import Relatorios from './Relatorios';

vi.mock('../services/api', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() } }));

const atual = competenciaHoje();
const passado = somarMeses(atual, -1);
const anterior = somarMeses(atual, -2);
const nome = (mes) => listarNomesDeMeses([mes]);
const foraDoAr = new Set();
const transacoes = (mes) => [
  { _id: `${mes}a`, usuario_id: 'ana', descricao: 'Mercado', categoria: 'Alimentação', tipo: 'despesa', direcao: 'saida', valor: mes === passado ? 150 : 100 },
  { _id: `${mes}b`, usuario_id: 'bia', descricao: 'Tinta', categoria: 'Casa', tipo: 'despesa', direcao: 'saida', valor: 40 },
  { _id: `${mes}c`, usuario_id: 'ana', descricao: 'Salário', categoria: 'Salário', tipo: 'receita', direcao: 'entrada', valor: 1000 },
];

const montar = (rotas = {}) => {
  const uso = simularApi(api, {
    'GET /espaco': ESPACO, 'GET /categorias': { categorias: [] }, 'GET /contas': { contas: [] },
    'GET /wallet/extrato/*': (_, caminho) => {
      const mes = caminho.split('/').pop();
      if (foraDoAr.has(mes)) throw new Error('rede');
      return { transacoes: transacoes(mes), limites: {} };
    },
    ...rotas,
  });
  renderizar(<Relatorios />, { rota: '/relatorios' });
  return uso;
};
const resumo = async () => within(await screen.findByRole('region', { name: 'Quanto gastamos' }));
const limpo = (el) => el.textContent.replace(/\s/g, ' ');

beforeEach(() => { vi.clearAllMocks(); esquecerExtratos(); foraDoAr.clear(); localStorage.clear(); });

describe('quanto, em quê e quem', () => {
  it('abre com o total do período, quem gastou e em quê', async () => {
    montar();
    const topo = await resumo();
    expect(topo.getByRole('heading')).toHaveTextContent(/vocês gastaram$/);
    expect(topo.getByText('R$ 890,00')).toBeInTheDocument();
    // Cinco meses fechados: quatro de 140 e um de 190.
    expect(topo.getByText('R$ 150,00')).toBeInTheDocument();
    expect(topo.getByText('Só Ana').closest('div')).toHaveTextContent('650,00');
    expect(topo.getByText('Casa').closest('div')).toHaveTextContent('240,00');
    const emQue = within(screen.getByRole('region', { name: 'Em quê' }));
    expect(emQue.getAllByRole('listitem').map(limpo)).toEqual(['AlimentaçãoR$ 650,0073% do total', 'CasaR$ 240,0027% do total']);
  });

  it('escolher um mês faz a tela falar dele e comparar com o anterior', async () => {
    const user = userEvent.setup();
    montar();
    await user.click((await resumo()).getByRole('button', { name: new RegExp(`^${nome(passado)}`) }));
    const topo = await resumo();
    expect(topo.getByText('R$ 190,00')).toBeInTheDocument();
    expect(limpo(topo.getByText(/a mais/))).toMatch(/^R\$ 50,00 a mais \(36%\) que em/);
    expect(limpo(screen.getByRole('region', { name: /^Em quê, em/ }))).toContain('AlimentaçãoR$ 150,00R$ 50,00 a mais');
    await user.click(topo.getByRole('button', { name: 'Ver o período todo' }));
    expect((await resumo()).getByText('R$ 890,00')).toBeInTheDocument();
  });

  it('o mês em curso não é comparado', async () => {
    montar();
    await userEvent.setup().click((await resumo()).getByRole('button', { name: new RegExp(`^${nome(atual)}, em curso`) }));
    expect((await resumo()).getByText('O mês ainda não acabou.')).toBeInTheDocument();
    expect((await resumo()).queryByText(/a mais|a menos/)).not.toBeInTheDocument();
  });

  it('filtra por pessoa', async () => {
    montar();
    await resumo();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Bia' }));
    const topo = await resumo();
    expect(topo.getByRole('heading')).toHaveTextContent(/Bia gastou$/);
    // O gasto e o que faltou: nada entrou para ela.
    expect(topo.getAllByText('R$ 240,00')).toHaveLength(2);
    expect(topo.queryByText('Só Ana')).not.toBeInTheDocument();
  });

  it('quem usa sozinho não vê filtro nem divisão', async () => {
    montar({ 'GET /espaco': SOZINHA });
    expect((await resumo()).getByRole('heading')).toHaveTextContent(/você gastou$/);
    expect(screen.queryByRole('group', { name: 'De quem' })).not.toBeInTheDocument();
  });

  it('a tabela compara os meses e leva a cada um', async () => {
    montar();
    await resumo();
    const linhas = within(screen.getByRole('table', { name: 'Mês a mês' })).getAllByRole('row');
    expect(limpo(linhas[1])).toContain('Mês em curso');
    expect(limpo(linhas[2])).toMatch(/R\$ 190,00R\$ 50,00 a mais \(36%\)Entrou R\$ 1\.000,00Sobrou R\$ 810,00$/);
    expect(within(linhas[2]).getByRole('link')).toHaveAttribute('href', `/mes?mes=${passado}`);
  });
});

describe('período', () => {
  it('não oferece mês futuro, que só tem parcela a vencer', async () => {
    montar();
    await resumo();
    expect(within(screen.getByLabelText('Até')).getAllByRole('option')[0]).toHaveValue(atual);
  });

  it('muda a quantidade de meses e o último mês', async () => {
    const user = userEvent.setup();
    const { chamadas } = montar();
    await resumo();
    await user.click(screen.getByRole('button', { name: '3 meses' }));
    await user.selectOptions(screen.getByLabelText('Até'), somarMeses(atual, -8));
    await waitFor(() => expect(chamadas.some((c) => c.rota.endsWith(somarMeses(atual, -10)))).toBe(true));
    expect(within((await resumo()).getByRole('list', { name: 'Gastos por mês' })).getAllByRole('listitem')).toHaveLength(3);
  });
});

describe('quando a API falha', () => {
  it('nomeia o mês que faltou e o deixa fora do total e da média', async () => {
    foraDoAr.add(anterior);
    montar();
    expect(await screen.findByText(new RegExp(`Não foi possível carregar ${nome(anterior)}`))).toBeInTheDocument();
    const topo = await resumo();
    expect(topo.getByText('R$ 750,00')).toBeInTheDocument();
    expect(topo.getByText('Não carregou')).toBeInTheDocument();
  });

  it('sem nenhum mês, mostra o erro no lugar de zeros', async () => {
    montar({ 'GET /wallet/extrato/*': () => { throw new Error('rede'); } });
    expect(await screen.findByText('Não foi possível carregar este período.')).toBeInTheDocument();
    expect(screen.queryByText(/R\$\s0,00/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Não há lançamentos/)).not.toBeInTheDocument();
  });

  it('tentar de novo busca só o que faltou e tira o aviso', async () => {
    foraDoAr.add(anterior);
    const { chamadas } = montar();
    await resumo();
    foraDoAr.clear();
    chamadas.length = 0;
    await userEvent.setup().click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => expect(screen.queryByText(/Não foi possível/)).not.toBeInTheDocument());
    expect(chamadas.filter((c) => c.rota.includes('extrato'))).toHaveLength(1);
    expect((await resumo()).getByText('R$ 890,00')).toBeInTheDocument();
  });

  it('mantém o último dado do mês que não atualizou', async () => {
    simularApi(api, { 'GET /wallet/extrato/*': { transacoes: transacoes(anterior), limites: {} } });
    await obterExtrato(anterior);
    limparExtratos();
    foraDoAr.add(anterior);
    montar();
    expect(await screen.findByText(/são os últimos carregados/)).toBeInTheDocument();
    expect((await resumo()).getByText('R$ 890,00')).toBeInTheDocument();
  });

  it('avisa quando não sabe quais contas são conjuntas', async () => {
    montar({ 'GET /contas': () => { throw new Error('rede'); } });
    expect(await screen.findByText(/Não foi possível conferir as contas conjuntas/)).toBeInTheDocument();
  });
});
