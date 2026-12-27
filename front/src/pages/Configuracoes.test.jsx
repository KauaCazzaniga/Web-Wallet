// Testes: página Configurações
// Domínio: categorias da casa (só quem criou muda), exportação (nunca incompleta), tema e senha.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import api from '../services/api';
import { competenciaHoje, formatarCompetencia } from '../components/dashboard/dashboardUtils';
import { esquecerExtratos } from '../services/extratos';
import { ANA, BIA, ESPACO, SOZINHA, erroHttp, renderizar, simularApi } from '../testes/renderizar';
import { rotularCompetencia } from '../utils/aportes';
import { somarMeses } from '../utils/relatorio';
import Configuracoes from './Configuracoes';

vi.mock('../services/api', () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() } }));

const atual = competenciaHoje();
const anterior = somarMeses(atual, -1);
const futuro = somarMeses(atual, 1);
const minha = { _id: 'c1', usuario_id: ANA.id, nome: 'Bichos', icone: '🐾' };
const dela = { _id: 'c2', usuario_id: BIA.id, nome: 'Viagens', icone: '✈️' };

const abrir = (rotas = {}, opcoes = { rota: '/configuracoes' }) => {
  const { chamadas } = simularApi(api, {
    'GET /espaco': ESPACO, 'GET /categorias': { categorias: [minha, dela] },
    'GET /wallet/meses': { meses: [futuro, atual, anterior] }, 'GET /wallet/extrato/*': { transacoes: [], limites: {} },
    'GET /investments': { investimentos: [] }, 'GET /subscriptions': [], ...rotas,
  });
  renderizar(<Configuracoes />, opcoes);
  return { chamadas, user: userEvent.setup() };
};

let baixados;
beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  esquecerExtratos();
  baixados = [];
  URL.createObjectURL = vi.fn(() => 'blob:x');
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function clicar() { if (this.download) baixados.push(this.download); });
});
afterEach(() => vi.restoreAllMocks());

describe('categorias da casa', () => {
  it('as dos dois aparecem com quem criou, e só quem criou renomeia ou remove', async () => {
    abrir();
    expect(await screen.findByText('Criada por você')).toBeInTheDocument();
    expect(await screen.findByText('Criada por Bia')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Renomear Bichos' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Renomear Viagens' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remover Viagens' })).not.toBeInTheDocument();
  });

  it('criar envia nome e ícone, e a nova entra na lista', async () => {
    const { user, chamadas } = abrir({ 'POST /categorias': (corpo) => ({ categoria: { _id: 'c3', usuario_id: ANA.id, ...corpo } }) });
    await user.click(await screen.findByRole('button', { name: 'Nova categoria' }));
    await user.type(screen.getByLabelText('Nome'), 'Festas');
    await user.click(screen.getByRole('radio', { name: 'Festa' }));
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByRole('button', { name: 'Renomear Festas' })).toBeInTheDocument();
    expect(chamadas.find((c) => c.rota === 'POST /categorias').corpo).toEqual({ nome: 'Festas', icone: '🎉' });
  });

  it('recusa do servidor aparece com o motivo e mantém o que foi digitado', async () => {
    const { user } = abrir({ 'PATCH /categorias/c1': erroHttp(409, 'Você já tem uma categoria com esse nome.') });
    await user.click(await screen.findByRole('button', { name: 'Renomear Bichos' }));
    await user.clear(screen.getByLabelText('Nome'));
    await user.type(screen.getByLabelText('Nome'), 'Viagens');
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Você já tem uma categoria com esse nome.')).toBeInTheDocument();
    expect(screen.getByLabelText('Nome')).toHaveValue('Viagens');
  });

  it('remover pede confirmação e diz o que acontece com os lançamentos', async () => {
    const { user, chamadas } = abrir({ 'DELETE /categorias/c1': {} });
    await user.click(await screen.findByRole('button', { name: 'Remover Bichos' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('passam para Outros');
    expect(chamadas.some((c) => c.rota.startsWith('DELETE'))).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Remover' }));
    await waitFor(() => expect(screen.queryByText('Bichos')).not.toBeInTheDocument());
  });

  it('sem conseguir carregar, não deixa criar', async () => {
    abrir({ 'GET /categorias': erroHttp(500, 'x') });
    expect(await screen.findByText(/Não foi possível carregar as categorias/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nova categoria' })).toBeDisabled();
  });

  it('categoria desmarcada deixa de aparecer ao lançar, só para quem desmarcou', async () => {
    const { user } = abrir();
    await user.click(await screen.findByRole('button', { name: /Escolher as que aparecem/ }));
    await user.click(screen.getByRole('checkbox', { name: 'Pet' }));
    await user.click(screen.getByRole('button', { name: 'Pronto' }));
    expect(screen.getByRole('button', { name: /1 escondida/ })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('webwallet_hidden_cats:ana'))).toEqual(['Pet']);
  });
});

describe('baixar os dados', () => {
  it('oferece só até o mês atual e busca todo o período pela API', async () => {
    const { user, chamadas } = abrir();
    const ate = await screen.findByLabelText('Até');
    expect(within(ate).queryByRole('option', { name: rotularCompetencia(futuro) })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Planilha' }));
    await waitFor(() => expect(baixados).toEqual([`waltrix_${anterior}_${atual}.csv`]));
    const rotas = chamadas.map((c) => c.rota);
    expect(rotas).toEqual(expect.arrayContaining([`GET /wallet/extrato/${anterior}`, `GET /wallet/extrato/${atual}`]));
    expect(rotas).not.toContain(`GET /wallet/extrato/${futuro}`);
  });

  it('mês que falha é nomeado, nenhum arquivo sai incompleto e dá para tentar de novo', async () => {
    let falhar = true;
    const { user } = abrir({
      [`GET /wallet/extrato/${anterior}`]: () => (falhar ? erroHttp(500, 'x') : { transacoes: [], limites: {} }),
    });
    await user.click(await screen.findByRole('button', { name: 'Planilha' }));
    const aviso = await screen.findByText(/o arquivo não foi gerado/);
    expect(aviso.textContent.toLowerCase()).toContain(formatarCompetencia(anterior).toLowerCase().split(' ')[0]);
    expect(baixados).toEqual([]);
    falhar = false;
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => expect(baixados).toHaveLength(1));
  });

  it('a cópia completa não sai se uma das partes falhar', async () => {
    const { user } = abrir({ 'GET /subscriptions': erroHttp(500, 'x') });
    await user.click(await screen.findByRole('button', { name: 'Cópia completa' }));
    expect(await screen.findByText(/Não foi possível gerar o arquivo/)).toBeInTheDocument();
    expect(baixados).toEqual([]);
  });

  it('quem vem de Relatórios cai direto na seção', async () => {
    abrir({}, { rota: '/configuracoes#exportar' });
    expect(await screen.findByRole('heading', { name: 'Baixar os dados' })).toHaveFocus();
  });
});

describe('conta e aparência', () => {
  it('trocar a senha leva o e-mail pelo estado, nunca pelo endereço', async () => {
    const { user } = abrir({ 'GET /espaco': SOZINHA });
    await user.click(await screen.findByRole('link', { name: 'Trocar a senha' }));
    expect(screen.getByTestId('endereco')).toHaveTextContent(/^\/forgot-password$/);
  });

  it('o tema muda na hora', async () => {
    const { user } = abrir();
    await user.click(await screen.findByRole('button', { name: 'Escuro' }));
    expect(document.documentElement.dataset.tema).toBe('escuro');
  });

  it('limites e jeito de cada um não se repetem aqui', async () => {
    abrir();
    await screen.findByText('Criada por você');
    expect(screen.queryByText(/limite/i, { selector: 'h2' })).not.toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'A sua cor' })).not.toBeInTheDocument();
  });
});
