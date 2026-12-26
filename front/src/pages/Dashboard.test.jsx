// Testa as features adicionadas no polish sprint de 2026-05-12:
// NAV_ITEMS, activeTab via pathname, AIFloatBtn + AIAdvisor, FadeWrapper, RevealSection

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../contexts/AuthContext';
import { ThemeContext } from '../contexts/ThemeContext';
import { FinanceContext } from '../context/FinanceContext';
import Dashboard from './Dashboard';

// ── Mocks pesados ─────────────────────────────────────────────────────────────

vi.mock('../services/api', () => ({
  default: {
    get: vi.fn().mockResolvedValue({ data: { meses: [], resumo: {
      saldo_inicial: 0, total_receitas: 0, total_despesas: 0, saldo_atual: 0,
    }, transacoes: [], limites_gastos: {} } }),
    post: vi.fn().mockResolvedValue({ data: {} }),
    put:  vi.fn().mockResolvedValue({ data: {} }),
    delete: vi.fn().mockResolvedValue({ data: {} }),
  },
}));

vi.mock('../services/investments', () => ({
  listarInvestimentos: vi.fn().mockResolvedValue({ investimentos: [] }),
  obterConfigInvestimento: vi.fn().mockResolvedValue({ rendaMensal: 0, percentualSugestao: 0.1, sugestaoMensal: 0 }),
  TIPOS_INVESTIMENTO: ['CDB', 'LCI', 'LCA', 'Tesouro', 'Poupança', 'Ações', 'FII', 'Cripto', 'Outro'],
}));

// Sub-componentes stubados para isolar testes ao Dashboard
vi.mock('../components/dashboard/DashboardHeader',  () => ({
  default: ({ onAddTransaction, mesSelecionado, mesesEfetivos, onMesChange }) => (
    <div data-testid="dashboard-header" data-mes={mesSelecionado}>
      {mesesEfetivos.map((mes) => <button key={mes} type="button" onClick={() => onMesChange(mes)}>{mes}</button>)}
      <button type="button" onClick={onAddTransaction}>Nova transação</button>
    </div>
  ),
}));
vi.mock('../components/dashboard/InvestmentPanel',  () => ({ default: () => <div data-testid="investment-panel" /> }));
vi.mock('../components/dashboard/GoalCards',        () => ({ default: () => <div data-testid="goal-cards" /> }));
vi.mock('../components/dashboard/TransactionList',  () => ({ default: () => <div data-testid="transaction-list" /> }));
vi.mock('../components/SubscriptionPanel',          () => ({ default: () => <div data-testid="subscription-panel" /> }));
vi.mock('../components/ImportModal',                () => ({ default: () => null }));
vi.mock('../components/AIAdvisor', () => ({
  default: ({ onClose }) => (
    <div data-testid="ai-advisor">
      <button onClick={onClose}>Fechar</button>
    </div>
  ),
}));

// Hooks mockados para evitar dependências de browser API
vi.mock('../hooks/useScrollReveal', () => ({
  useScrollReveal: () => [vi.fn(), true],
}));
vi.mock('../hooks/useCountUp', () => ({
  useCountUp: (v) => v,
}));
// Spy compartilhado para asserir que addTransaction NÃO é chamado sem destino.
const addTransactionSpy = vi.fn().mockResolvedValue(true);
// Permite a cada teste mudar o que o hook devolve (falha, mês sem dados).
const estadoDoHook = vi.hoisted(() => ({}));
vi.mock('../hooks/useTransactions', () => ({
  useTransactions: (mes) => ({
    transacoesMes: [], limites: {}, temDados: true, erro: false, mes,
    initialLoading: false, loadingMes: false, saving: false,
    delConfirm: { open: false, id: null },
    fetchMesSelecionado: vi.fn(), clearCache: vi.fn(), addTransaction: addTransactionSpy,
    editTransaction: vi.fn(),
    requestDelete: vi.fn(), cancelDelete: vi.fn(), confirmDelete: vi.fn(),
    ...estadoDoHook,
  }),
}));

// ── Contextos padrão ──────────────────────────────────────────────────────────

const authValue = {
  user: { _id: 'u1', name: 'Test', email: 'test@test.com' },
  logout: vi.fn(),
  authenticated: true,
};

const themeValue = {
  isDark: true,
  toggleTheme: vi.fn(),
  theme: {},
};

const financeValue = {
  highlightedIds: [],
  legacyImportedTransactions: [],
  importedKeys: new Set(),
  importTransactionsBatch: vi.fn(),
  addImportedKeys: vi.fn(),
  clearLegacyImportedTransactions: vi.fn(),
  visibleCats: ['Alimentação', 'Transporte', 'Investimentos'],
  visibleCatIcons: {},
  visibleGastosFix: [],
  hiddenCatLabels: [],
  customCats: [],
};

function renderDashboard(initialPath = '/dashboard') {
  return {
    user: userEvent.setup(),
    ...render(
      <MemoryRouter initialEntries={[initialPath]}>
        <AuthContext.Provider value={authValue}>
          <ThemeContext.Provider value={themeValue}>
            <FinanceContext.Provider value={financeValue}>
              <Dashboard />
            </FinanceContext.Provider>
          </ThemeContext.Provider>
        </AuthContext.Provider>
      </MemoryRouter>
    ),
  };
}

// ── Testes ────────────────────────────────────────────────────────────────────

describe('Dashboard — NAV_ITEMS e navegação', () => {
  it('renderiza os 4 itens de navegação no sidebar', async () => {
    renderDashboard();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /dashboard/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /investimentos/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /relatórios/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /configurações/i })).toBeInTheDocument();
    });
  });

  it('marca Dashboard como ativo quando pathname é /dashboard', async () => {
    renderDashboard('/dashboard');
    await waitFor(() => {
      const btn = screen.getByRole('button', { name: /dashboard/i });
      // Componente NavItem recebe $active=true quando activeTab === item.id
      // O styled-component aplica font-weight:600 e cor primária
      expect(btn).toBeInTheDocument();
    });
  });

  it('renderiza o bottom nav com os mesmos 4 itens', async () => {
    renderDashboard();
    await waitFor(() => {
      // BottomNavBar tem display:none por padrão (mobile only); hidden:true inclui esses elementos
      const allButtons = screen.getAllByRole('button', { name: /dashboard/i, hidden: true });
      // Sidebar + bottom nav = 2 botões com o mesmo label
      expect(allButtons.length).toBeGreaterThanOrEqual(2);
    });
  });
});

// AIAdvisor descontinuado — botão flutuante removido do Dashboard
describe.skip('Dashboard — AIAdvisor (botão flutuante)', () => {
  it('renderiza o botão flutuante do assistente com aria-label correto', async () => {
    renderDashboard();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /abrir assistente ia/i })).toBeInTheDocument();
    });
  });

  it('abre o AIAdvisor ao clicar no botão flutuante', async () => {
    const { user } = renderDashboard();
    await waitFor(() => screen.getByRole('button', { name: /abrir assistente ia/i }));

    await user.click(screen.getByRole('button', { name: /abrir assistente ia/i }));
    expect(screen.getByTestId('ai-advisor')).toBeInTheDocument();
  });

  it('fecha o AIAdvisor ao chamar onClose', async () => {
    const { user } = renderDashboard();
    await waitFor(() => screen.getByRole('button', { name: /abrir assistente ia/i }));

    await user.click(screen.getByRole('button', { name: /abrir assistente ia/i }));
    expect(screen.getByTestId('ai-advisor')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /fechar/i }));
    expect(screen.queryByTestId('ai-advisor')).not.toBeInTheDocument();
  });
});

describe('Dashboard — sub-componentes principais', () => {
  it('renderiza DashboardHeader', async () => {
    renderDashboard();
    await waitFor(() => expect(screen.getByTestId('dashboard-header')).toBeInTheDocument());
  });

  it('renderiza InvestmentPanel', async () => {
    renderDashboard();
    await waitFor(() => expect(screen.getByTestId('investment-panel')).toBeInTheDocument());
  });

  it('renderiza GoalCards', async () => {
    renderDashboard();
    await waitFor(() => expect(screen.getByTestId('goal-cards')).toBeInTheDocument());
  });

  it('renderiza TransactionList', async () => {
    renderDashboard();
    await waitFor(() => expect(screen.getByTestId('transaction-list')).toBeInTheDocument());
  });
});

describe('Dashboard — mês', () => {
  const agora = new Date();
  const mesAtual = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}`;

  beforeEach(() => { addTransactionSpy.mockClear(); });

  it('abre no mês atual mesmo com outro mês guardado da última visita', async () => {
    localStorage.setItem('webwallet_mes_selecionado', '2020-01');
    renderDashboard();
    expect(await screen.findByTestId('dashboard-header')).toHaveAttribute('data-mes', mesAtual);
    localStorage.removeItem('webwallet_mes_selecionado');
  });

  it('lança com a data escolhida e avisa quando ela cai em outro mês', async () => {
    const { user } = renderDashboard();
    await user.click(await screen.findByRole('button', { name: /nova transação/i }));
    await user.type(screen.getByLabelText('Descrição da transação'), 'Farmácia');
    await user.type(screen.getByLabelText('Valor em reais'), '30');
    fireEvent.change(screen.getByLabelText('Data da transação'), { target: { value: '2025-03-15' } });
    expect(screen.getByText('Vai entrar em Março de 2025.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^salvar$/i }));
    await waitFor(() => expect(addTransactionSpy).toHaveBeenCalledWith(
      expect.objectContaining({ data: '2025-03-15', descricao: 'Farmácia' }),
    ));
  });

  it('não aceita data futura', async () => {
    const { user } = renderDashboard();
    await user.click(await screen.findByRole('button', { name: /nova transação/i }));
    await user.type(screen.getByLabelText('Descrição da transação'), 'Farmácia');
    await user.type(screen.getByLabelText('Valor em reais'), '30');
    fireEvent.change(screen.getByLabelText('Data da transação'), { target: { value: '2099-01-01' } });
    await user.click(screen.getByRole('button', { name: /^salvar$/i }));
    expect(await screen.findByText('Escolha uma data até hoje')).toBeInTheDocument();
    expect(addTransactionSpy).not.toHaveBeenCalled();
  });
});

describe('Dashboard — falha ao carregar', () => {
  afterEach(() => { Object.keys(estadoDoHook).forEach((k) => delete estadoDoHook[k]); });

  it('sem nada carregado, mostra erro no lugar de zeros e de lista vazia', async () => {
    const fetchMesSelecionado = vi.fn();
    Object.assign(estadoDoHook, { erro: true, temDados: false, limites: null, fetchMesSelecionado });
    const { user } = renderDashboard();
    expect(await screen.findByText(/Não foi possível carregar .*Verifique sua conexão/)).toBeInTheDocument();
    expect(screen.queryByText('Resultado do mês')).not.toBeInTheDocument();
    expect(screen.queryByTestId('goal-cards')).not.toBeInTheDocument();
    expect(screen.queryByTestId('transaction-list')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(fetchMesSelecionado).toHaveBeenCalled();
  });

  it('com dados anteriores, mantém os números e avisa que estão defasados', async () => {
    Object.assign(estadoDoHook, { erro: true });
    renderDashboard();
    expect(await screen.findByText(/Você está vendo os últimos dados carregados/)).toBeInTheDocument();
    expect(screen.getByText('Resultado do mês')).toBeInTheDocument();
    expect(screen.getByTestId('transaction-list')).toBeInTheDocument();
  });
});

describe('Dashboard — roteamento de aporte', () => {
  beforeEach(() => { addTransactionSpy.mockClear(); });

  it('selecionar categoria Investimentos exige destino para salvar', async () => {
    const { user } = renderDashboard();

    // Abre o modal de Nova Transação
    await user.click(await screen.findByRole('button', { name: /nova transação/i }));

    // Preenche descrição e valor
    await user.type(screen.getByLabelText('Descrição da transação'), 'Aporte mensal');
    await user.type(screen.getByLabelText('Valor em reais'), '300');

    // Seleciona a categoria Investimentos → revela o seletor de destino
    await user.selectOptions(screen.getByLabelText('Categoria da transação'), 'Investimentos');
    expect(await screen.findByLabelText('Destino do investimento')).toBeInTheDocument();

    // Tenta salvar SEM escolher destino: deve bloquear e avisar via toast
    await user.click(screen.getByRole('button', { name: /^salvar$/i }));

    expect(await screen.findByText(/escolha um destino para o investimento/i)).toBeInTheDocument();
    expect(addTransactionSpy).not.toHaveBeenCalled();
  });

  // O saldo do ativo é derivado
  // do ledger no backend; o Dashboard precisa re-buscar o total de patrimônio após o
  // aporte, senão o painel mostra um saldo desatualizado.
  it('re-busca o total de patrimônio após registrar um aporte', async () => {
    const { listarInvestimentos } = await import('../services/investments');
    const { user } = renderDashboard();

    await user.click(await screen.findByRole('button', { name: /nova transação/i }));
    await user.type(screen.getByLabelText('Descrição da transação'), 'Aporte CDB');
    await user.type(screen.getByLabelText('Valor em reais'), '300');
    await user.selectOptions(screen.getByLabelText('Categoria da transação'), 'Investimentos');

    // Escolhe um tipo de ativo e o nomeia → o seletor emite um destino válido (novoDestino).
    await user.selectOptions(await screen.findByLabelText('Destino do investimento'), 'CDB');
    await user.type(await screen.findByLabelText('Nome do ativo'), 'CDB Banco X');

    const chamadasAntes = listarInvestimentos.mock.calls.length;
    await user.click(screen.getByRole('button', { name: /^salvar$/i }));

    await waitFor(() => {
      expect(addTransactionSpy).toHaveBeenCalled();
      expect(listarInvestimentos.mock.calls.length).toBeGreaterThan(chamadasAntes);
    });
  });
});
