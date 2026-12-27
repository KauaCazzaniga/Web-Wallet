// Testes: página Configurações
// Domínio: Orcamento (metas só no servidor, falha aparece), categorias personalizadas e exportação.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../contexts/AuthContext';
import { ThemeContext } from '../contexts/ThemeContext';
import { FinanceContext } from '../context/FinanceContext';
import api from '../services/api';
import { esquecerExtratos } from '../services/extratos';
import { LIMITE_DO_MES, competenciaHoje } from '../components/dashboard/dashboardUtils';
import { somarMeses as shiftMonthKey } from '../utils/relatorio';
import Configuracoes from './Configuracoes';

vi.mock('../components/base/Navegacao', () => ({ default: () => null }));
vi.mock('../services/api', () => ({ default: { get: vi.fn(), put: vi.fn() } }));

const atual = competenciaHoje();
const anterior = shiftMonthKey(atual, -1);
const futuro = shiftMonthKey(atual, 1);

const pet = { key: 'c1', label: 'Pet', icon: '🐾', isDefault: false };
let finance;

async function abrir(aba) {
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={['/configuracoes']}>
      <AuthContext.Provider value={{ user: { _id: 'u1' }, logout: vi.fn() }}>
        <ThemeContext.Provider value={{ isDark: true, toggleTheme: vi.fn() }}>
          <FinanceContext.Provider value={finance}><Configuracoes /></FinanceContext.Provider>
        </ThemeContext.Provider>
      </AuthContext.Provider>
    </MemoryRouter>,
  );
  if (aba) await user.click(screen.getByRole('button', { name: aba }));
  return user;
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  esquecerExtratos();
  finance = {
    hiddenCatLabels: [], setHiddenCatLabels: vi.fn(), hiddenGfKeys: [], setHiddenGfKeys: vi.fn(),
    customCats: [pet], categoriasFalharam: false, recarregarCategorias: vi.fn(),
    criarCategoria: vi.fn(), renomearCategoria: vi.fn(), removerCategoria: vi.fn(),
  };
  api.get.mockImplementation(async (url) => {
    if (url === '/wallet/meses') return { data: { meses: [futuro, atual, anterior] } };
    return { data: { transacoes: [], limites: { Alimentação: 500 } } };
  });
});

describe('Metas', () => {
  it('mostra e grava os limites do servidor no mês atual', async () => {
    api.put.mockResolvedValue({ data: {} });
    const user = await abrir('Metas');
    const campo = await screen.findByLabelText('Limite de Alimentação');
    expect(campo).toHaveValue(500);
    fireEvent.change(campo, { target: { value: '800' } });
    await user.click(screen.getByRole('button', { name: /Salvar todas as metas/ }));
    expect(await screen.findByText('Salvo com sucesso!')).toBeInTheDocument();
    expect(api.put).toHaveBeenCalledWith(`/wallet/${atual}/limites`, { limites: { Alimentação: 800 } });
  });

  it('falha ao salvar aparece como falha e mantém o que foi digitado', async () => {
    api.put.mockRejectedValue(new Error('rede'));
    const user = await abrir('Metas');
    const campo = await screen.findByLabelText('Limite de Alimentação');
    fireEvent.change(campo, { target: { value: '800' } });
    await user.click(screen.getByRole('button', { name: /Salvar todas as metas/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível salvar as metas');
    expect(screen.queryByText('Salvo com sucesso!')).not.toBeInTheDocument();
    expect(campo).toHaveValue(800);
  });

  it('metas que não carregaram não aparecem zeradas nem podem ser salvas por cima', async () => {
    api.get.mockRejectedValue(new Error('rede'));
    await abrir('Metas');
    expect(await screen.findByText('Não foi possível carregar suas metas.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Limite de Alimentação')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Salvar todas as metas/ })).not.toBeInTheDocument();
  });
});

describe('Categorias personalizadas', () => {
  it('remover pede confirmação e diz o que acontece com os lançamentos', async () => {
    const user = await abrir();
    await user.click(screen.getByRole('button', { name: 'Remover Pet' }));
    expect(finance.removerCategoria).not.toHaveBeenCalled();
    expect(screen.getByRole('alertdialog')).toHaveTextContent('passam para Outros');
    await user.click(screen.getByRole('button', { name: 'Remover categoria' }));
    await waitFor(() => expect(finance.removerCategoria).toHaveBeenCalledWith('c1'));
  });

  it('recusa do servidor ao renomear aparece com o motivo', async () => {
    finance.renomearCategoria.mockRejectedValue({ response: { data: { erro: 'Nome em uso.' } } });
    const user = await abrir();
    await user.click(screen.getByRole('button', { name: 'Renomear Pet' }));
    fireEvent.change(screen.getByLabelText('Novo nome de Pet'), { target: { value: 'Bichos' } });
    await user.click(screen.getByRole('button', { name: 'Salvar nome' }));
    expect(await screen.findByText('Nome em uso.')).toBeInTheDocument();
  });
});

describe('Exportação', () => {
  it('sugere só até o mês atual, mesmo havendo parcelas futuras', async () => {
    const user = await abrir('Exportar dados');
    const baixar = await screen.findByRole('button', { name: /Baixar CSV/ });
    await waitFor(() => expect(baixar).toBeEnabled());
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    const clique = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    await user.click(baixar);
    await waitFor(() => expect(clique).toHaveBeenCalled());
    clique.mockRestore();
    const rotas = api.get.mock.calls.map(([url]) => url);
    expect(rotas).toEqual(expect.arrayContaining([`/wallet/extrato/${anterior}`, `/wallet/extrato/${atual}`]));
    expect(rotas).not.toContain(`/wallet/extrato/${futuro}`);
  });

  it('no backup, o limite do mês sai à parte e não como categoria', async () => {
    api.get.mockImplementation(async (url) => {
      if (url === '/wallet/meses') return { data: { meses: [atual] } };
      if (url === '/investments') return { data: { investimentos: [] } };
      return { data: { transacoes: [], limites: { [LIMITE_DO_MES]: 4000, Lazer: 300 } } };
    });
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    const clique = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const user = await abrir('Exportar dados');
    const baixar = await screen.findByRole('button', { name: /Baixar JSON/ });
    await waitFor(() => expect(baixar).toBeEnabled());
    await user.click(baixar);
    await waitFor(() => expect(URL.createObjectURL).toHaveBeenCalled());
    clique.mockRestore();
    const texto = await new Promise((ler) => {
      const leitor = new FileReader();
      leitor.onload = () => ler(leitor.result);
      leitor.readAsText(URL.createObjectURL.mock.calls[0][0]);
    });
    expect(JSON.parse(texto.replace(/^\uFEFF/, ''))).toMatchObject({ limiteDoMes: 4000, metas: { Lazer: 300 } });
    expect(texto).not.toContain(LIMITE_DO_MES);
  });

  it('não gera arquivo incompleto quando um mês falha', async () => {
    api.get.mockImplementation(async (url) => {
      if (url === '/wallet/meses') return { data: { meses: [atual, anterior] } };
      if (url.endsWith(anterior)) throw new Error('rede');
      return { data: { transacoes: [], limites: {} } };
    });
    URL.createObjectURL = vi.fn();
    const user = await abrir('Exportar dados');
    const baixar = await screen.findByRole('button', { name: /Baixar CSV/ });
    await waitFor(() => expect(baixar).toBeEnabled());
    await user.click(baixar);
    expect(await screen.findByRole('alert')).toHaveTextContent('O arquivo não foi gerado');
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });
});
