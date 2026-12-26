// Testes: patrimônio nas telas Dashboard e Investimentos
// Domínio: Investment — os cofrinhos foram descontinuados: as telas carregam sem buscá-los e o
//   patrimônio soma só os ativos. Aqui só o HTTP é simulado; os serviços são os reais.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../contexts/AuthContext';
import { ThemeContext } from '../contexts/ThemeContext';
import { FinanceContext } from '../context/FinanceContext';
import api from '../services/api';
import Dashboard from './Dashboard';
import Investimentos from './Investimentos';

vi.mock('../services/api', () => ({ default: { get: vi.fn() } }));

const RESPOSTAS = {
  '/investments': { investimentos: [
    { id: 'a1', nome: 'CDB Inter', tipo: 'CDB', taxa: '110% CDI', valor: 1000, rendimento: 50, mesInicio: '2026-01' },
  ] },
  '/investments/config': { rendaMensal: 0, percentualSugestao: 0.1, sugestaoMensal: 0 },
  '/pluggy/status': { disponivel: false },
  '/subscriptions': [],
  '/wallet/meses': { meses: [] },
};
const VAZIA = { transacoes: [], resumo: {}, limites: {}, total: 0 };

const finance = {
  highlightedIds: [], legacyImportedTransactions: [], importedKeys: new Set(), metas: {},
  gastosFixosMetas: {}, visibleCats: ['Outros'], visibleCatIcons: {}, visibleGastosFix: [],
  hiddenCatLabels: {}, customCats: [], clearLegacyImportedTransactions: vi.fn(),
};

const montar = (pagina) => render(
  <MemoryRouter>
    <AuthContext.Provider value={{ user: { _id: 'u1' }, logout: vi.fn(), authenticated: true }}>
      <ThemeContext.Provider value={{ isDark: true, toggleTheme: vi.fn() }}>
        <FinanceContext.Provider value={finance}>{pagina}</FinanceContext.Provider>
      </ThemeContext.Provider>
    </AuthContext.Provider>
  </MemoryRouter>,
);
const rotasChamadas = () => api.get.mock.calls.map(([url]) => url);

beforeEach(() => {
  vi.clearAllMocks();
  api.get.mockImplementation(async (url) => ({ data: RESPOSTAS[url] ?? VAZIA }));
});

describe('Patrimônio só com ativos', () => {
  it('Investimentos carrega sem buscar cofrinhos', async () => {
    montar(<Investimentos />);
    await screen.findByText('CDB Inter');
    const hero = within(document.querySelector('[data-variacao]'));
    expect(hero.getByText('R$ 1.050,00')).toBeInTheDocument();
    expect(rotasChamadas()).toContain('/investments');
    expect(rotasChamadas()).not.toContain('/investments/goals');
    expect(screen.queryByText(/cofrinho/i)).not.toBeInTheDocument();
  });

  it('Dashboard carrega sem buscar cofrinhos', async () => {
    montar(<Dashboard />);
    await waitFor(() => expect(screen.getByText('Capital').parentElement).toHaveTextContent(/1\.050,00/));
    expect(rotasChamadas()).not.toContain('/investments/goals');
    expect(screen.queryByText(/cofrinho/i)).not.toBeInTheDocument();
  });
});
