// Testes: página Investimentos
// Domínio: Investment — patrimônio é a soma dos ativos, a dona aparece e só ela mexe, o aporte vem dos
//   lançamentos e o que não carregou nunca vira zero. Só o HTTP é simulado.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import api from '../services/api';
import { esquecerExtratos } from '../services/extratos';
import { ESPACO, SOZINHA, erroHttp, renderizar, simularApi } from '../testes/renderizar';
import { competenciaHoje } from '../components/dashboard/dashboardUtils';
import Investimentos from './Investimentos';

vi.mock('../services/api', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() } }));
// RP-12: o padrão dos testes é o de produção (pausado). O aporte segue coberto com a pausa desligada.
const pausa = vi.hoisted(() => ({ ativa: true }));
vi.mock('../constants/investimentos', () => ({
  get APORTE_ATIVO_PAUSADO() { return pausa.ativa; },
  MOTIVO_APORTE_PAUSADO: 'Os valores ficam parados.',
}));

const mes = competenciaHoje();
const CDB = { id: 'a1', usuario_id: 'ana', nome: 'CDB', tipo: 'CDB', taxa: '110% CDI', valor: 1000, rendimento: 50, rendimentoLiquido: 40, rendimentoCalculado: true, indexador: 'CDI', mesInicio: '2026-01' };
const TESOURO = { id: 'b1', usuario_id: 'bia', nome: 'Tesouro Selic', tipo: 'Tesouro', taxa: '', valor: 400, rendimento: 0, rendimentoCalculado: false, mesInicio: '2026-02' };
const aporte = (usuario_id, valor) => ({ usuario_id, valor, categoria: 'Investimentos', tipo: 'transferencia', direcao: 'saida' });

const montar = (rotas = {}) => {
  const uso = simularApi(api, {
    'GET /espaco': ESPACO, 'GET /categorias': { categorias: [] },
    'GET /investments': { investimentos: [CDB, TESOURO] },
    'GET /investments/config': { rendaMensal: 5000, percentualSugestao: 0.1, sugestaoMensal: 500 },
    'GET /wallet/extrato/*': (_, caminho) => ({ transacoes: caminho.endsWith(mes) ? [aporte('ana', 300), aporte('bia', 700)] : [], limites: {} }),
    ...rotas,
  });
  renderizar(<Investimentos />, { rota: '/investimentos' });
  return uso;
};
const secao = async (nome) => within(await screen.findByRole('region', { name: nome }));
const limpo = (el) => el.textContent.replace(/\s/g, ' ');

beforeEach(() => { vi.clearAllMocks(); esquecerExtratos(); localStorage.clear(); pausa.ativa = true; });

describe('patrimônio e donas', () => {
  it('soma os ativos com rendimento e diz quanto é de cada pessoa', async () => {
    const { chamadas } = montar();
    const topo = await secao('Patrimônio');
    expect(topo.getByText('R$ 1.450,00')).toBeInTheDocument();
    expect(topo.getByText('Ana').parentElement).toHaveTextContent('1.050,00');
    expect(topo.getByText('Bia').parentElement).toHaveTextContent('400,00');
    // Os cofrinhos foram descontinuados na interface.
    expect(chamadas.some((c) => c.rota.includes('/goals'))).toBe(false);
  });

  it('mostra a dona de cada ativo e só deixa mexer nos próprios (EC-4)', async () => {
    montar();
    const [cdb, tesouro] = (await secao('Ativos')).getAllByRole('listitem');
    expect(limpo(cdb)).toContain('CDB, 110% CDI, 72% do totalR$ 1.050,00Rendeu R$ 50,00Líquido, R$ 40,00');
    expect(within(cdb).getByRole('img', { name: /Ana/ })).toBeInTheDocument();
    expect(within(cdb).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Editar CDB', 'Excluir CDB']);
    expect(within(tesouro).getByRole('img', { name: /Bia/ })).toBeInTheDocument();
    expect(within(tesouro).queryByRole('button')).not.toBeInTheDocument();
  });

  it('filtra por pessoa, inclusive os aportes', async () => {
    montar();
    await secao('Ativos');
    await userEvent.setup().click(screen.getByRole('button', { name: 'Bia' }));
    expect((await secao('Patrimônio')).getByText('R$ 400,00')).toBeInTheDocument();
    expect((await secao('Aportes por mês')).getByText('R$ 700,00')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Sua meta do mês' })).not.toBeInTheDocument();
  });

  it('sozinha, não há filtro nem avatar', async () => {
    montar({ 'GET /espaco': SOZINHA, 'GET /investments': { investimentos: [CDB] } });
    expect((await secao('Patrimônio')).getByText('Você tem investido')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'De quem' })).not.toBeInTheDocument();
  });

  it('sem ativos, convida a cadastrar', async () => {
    montar({ 'GET /investments': { investimentos: [] } });
    expect(await screen.findByText(/Nenhum ativo ainda/)).toBeInTheDocument();
    expect((await secao('Patrimônio')).getAllByText('R$ 0,00').length).toBeGreaterThan(0);
  });
});

describe('ativos congelados (RP-12)', () => {
  it('pausado, a ação de aportar não aparece e um aviso curto explica', async () => {
    montar();
    await secao('Ativos');
    expect(screen.queryByRole('button', { name: /Aportar/ })).not.toBeInTheDocument();
    expect(screen.getByText('Os valores ficam parados.')).toBeInTheDocument();
  });

  it('com a pausa desligada, o aporte recalcula o ativo e relê os lançamentos (RI-1)', async () => {
    pausa.ativa = false;
    const user = userEvent.setup();
    const { chamadas } = montar({ 'PATCH /investments/a1/aportar': { investimento: { ...CDB, valor: 1500 } } });
    await secao('Ativos');
    await user.click(screen.getByRole('button', { name: 'Aportar em CDB' }));
    await user.click(screen.getByRole('button', { name: 'Aportar' }));
    expect(screen.getByText('Digite um valor maior que zero.')).toBeInTheDocument();
    const antes = chamadas.filter((c) => c.rota.endsWith(mes)).length;
    await user.type(screen.getByLabelText('Valor (R$)'), '500');
    await user.click(screen.getByRole('button', { name: 'Aportar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(chamadas.find((c) => c.rota.startsWith('PATCH')).corpo).toEqual({ valor: 500 });
    await waitFor(() => expect(chamadas.filter((c) => c.rota.endsWith(mes)).length).toBeGreaterThan(antes));
  });
});

describe('meta do mês', () => {
  it('conta só o que a própria pessoa aportou', async () => {
    montar();
    const meta = await secao('Sua meta do mês');
    // A outra pessoa aportou 700: não entra.
    expect(meta.getByText('R$ 300,00')).toBeInTheDocument();
    expect(meta.getByText('Faltam R$ 200,00 para a meta.')).toBeInTheDocument();
  });

  it('salva a renda e o percentual como fração (RM-2)', async () => {
    const user = userEvent.setup();
    const { chamadas } = montar({ 'PUT /investments/config': { rendaMensal: 3000, percentualSugestao: 0.1, sugestaoMensal: 300 } });
    await user.click((await secao('Sua meta do mês')).getByRole('button', { name: 'Mudar a meta' }));
    const renda = screen.getByLabelText('Sua renda por mês (R$)');
    await user.clear(renda);
    await user.type(renda, '3000');
    expect(screen.getByText('Dá R$ 300,00 por mês.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Meta batida neste mês.')).toBeInTheDocument();
    expect(chamadas.find((c) => c.rota.startsWith('PUT')).corpo).toEqual({ rendaMensal: 3000, percentualSugestao: 0.1 });
  });

  it('mantém o que foi digitado quando o servidor recusa', async () => {
    const user = userEvent.setup();
    montar({ 'PUT /investments/config': () => { throw erroHttp(400, 'Percentual inválido.'); } });
    await user.click((await secao('Sua meta do mês')).getByRole('button', { name: 'Mudar a meta' }));
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Percentual inválido.')).toBeInTheDocument();
    expect(screen.getByLabelText('Sua renda por mês (R$)')).toHaveValue('5.000,00');
  });

  it('sem renda informada, pede a renda', async () => {
    montar({ 'GET /investments/config': { rendaMensal: 0, percentualSugestao: 0.1, sugestaoMensal: 0 } });
    expect((await secao('Sua meta do mês')).getByRole('button', { name: 'Informar a renda' })).toBeInTheDocument();
  });
});

describe('cadastro de ativo', () => {
  it('cria com o valor que já estava investido (RI-6)', async () => {
    const user = userEvent.setup();
    const { chamadas } = montar({ 'POST /investments': (corpo) => ({ investimento: { ...corpo, id: 'n1', usuario_id: 'ana', rendimento: 0 } }) });
    await secao('Ativos');
    await user.click(screen.getByRole('button', { name: 'Novo ativo' }));
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(screen.getByText('Dê um nome ao ativo.')).toBeInTheDocument();
    expect(screen.getByText('Digite quanto já está investido.')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Nome'), 'LCI');
    await user.type(screen.getByLabelText('Quanto já está investido (R$)'), '250');
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('LCI entrou na carteira.')).toBeInTheDocument();
    expect(chamadas.find((c) => c.rota === 'POST /investments').corpo).toEqual({ tipo: 'CDB', nome: 'LCI', taxa: '', mesInicio: mes, valor: 250 });
    expect((await secao('Patrimônio')).getByText('R$ 1.700,00')).toBeInTheDocument();
  });

  it('edita sem mandar o valor (RI-3) nem o rendimento calculado (RR-1)', async () => {
    const user = userEvent.setup();
    const { chamadas } = montar({ 'PUT /investments/a1': (corpo) => ({ investimento: { ...CDB, ...corpo } }) });
    await secao('Ativos');
    await user.click(screen.getByRole('button', { name: 'Editar CDB' }));
    expect(screen.queryByLabelText(/Rendimento/)).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Nome'), ' novo');
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('CDB novo')).toBeInTheDocument();
    expect(chamadas.find((c) => c.rota.startsWith('PUT')).corpo).toEqual({ tipo: 'CDB', nome: 'CDB novo', taxa: '110% CDI', mesInicio: '2026-01' });
  });

  it('com taxa que o servidor não calcula, o rendimento é informado à mão', async () => {
    const user = userEvent.setup();
    const { chamadas } = montar({
      'GET /investments': { investimentos: [{ ...TESOURO, usuario_id: 'ana' }] },
      'PUT /investments/b1': (corpo) => ({ investimento: { ...TESOURO, usuario_id: 'ana', ...corpo } }),
    });
    await secao('Ativos');
    await user.click(screen.getByRole('button', { name: 'Editar Tesouro Selic' }));
    const campo = screen.getByLabelText('Rendimento até hoje (R$)');
    await user.clear(campo);
    await user.type(campo, '12.5');
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(chamadas.find((c) => c.rota.startsWith('PUT'))?.corpo.rendimento).toBe(12.5));
  });

  it('só tira da lista depois de o servidor confirmar a exclusão', async () => {
    const user = userEvent.setup();
    let falhar = true;
    montar({ 'DELETE /investments/a1': () => { if (falhar) throw erroHttp(500, 'x'); return {}; } });
    await secao('Ativos');
    await user.click(screen.getByRole('button', { name: 'Excluir CDB' }));
    await user.click(screen.getByRole('button', { name: 'Excluir' }));
    expect(await screen.findByText(/Não foi possível excluir CDB/)).toBeInTheDocument();
    falhar = false;
    await user.click(screen.getByRole('button', { name: 'Excluir' }));
    expect(await screen.findByText('CDB excluído.')).toBeInTheDocument();
    expect((await secao('Ativos')).getAllByRole('listitem')).toHaveLength(1);
  });
});

describe('quando a API falha', () => {
  it('ativos que não carregam não viram patrimônio zero e podem ser tentados de novo', async () => {
    let fora = true;
    montar({ 'GET /investments': () => { if (fora) throw erroHttp(500, 'x'); return { investimentos: [CDB] }; } });
    expect(await screen.findByText('Não foi possível carregar os ativos.')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Patrimônio' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Novo ativo' })).not.toBeInTheDocument();
    fora = false;
    await userEvent.setup().click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await secao('Patrimônio')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText(/Não foi possível/)).not.toBeInTheDocument());
  });

  it('meta que não carrega não aparece como renda por informar', async () => {
    montar({ 'GET /investments/config': () => { throw erroHttp(500, 'x'); } });
    expect(await screen.findByText('Não foi possível carregar a sua meta.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Informar a renda' })).not.toBeInTheDocument();
  });

  it('mês que falhou aparece como falha, e não como aporte zero', async () => {
    montar({ 'GET /wallet/extrato/*': (_, caminho) => { if (caminho.endsWith(mes)) throw erroHttp(500, 'x'); return { transacoes: [aporte('ana', 10)], limites: {} }; } });
    expect(await screen.findByText('Não foi possível carregar os aportes de todos os meses.')).toBeInTheDocument();
    expect((await secao('Aportes por mês')).getByText('Não carregou')).toBeInTheDocument();
    expect((await secao('Sua meta do mês')).getByText(/aportes deste mês não carregaram/)).toBeInTheDocument();
  });
});
