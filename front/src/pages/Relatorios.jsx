import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import styled from 'styled-components';
import { useNavigate, useLocation } from 'react-router-dom';
import { FileText, Home, LogOut, Menu, Moon, Settings, SunMedium, Wallet, TrendingUp, Download } from 'lucide-react';

import { carregarMeses } from '../services/extratos';
import { AuthContext } from '../contexts/AuthContext';
import { ThemeContext } from '../contexts/ThemeContext';
import AvisoFalha from '../components/ui/AvisoFalha';
import FiltroMes from '../components/relatorios/FiltroMes';
import CardsResumo from '../components/relatorios/CardsResumo';
import GraficoBarrasMensal from '../components/relatorios/GraficoBarrasMensal';
import GraficoSaldoAcumulado from '../components/relatorios/GraficoSaldoAcumulado';
import TabelaComparativo from '../components/relatorios/TabelaComparativo';
import CardTaxaPoupanca from '../components/relatorios/CardTaxaPoupanca';
import GraficoInvestimentos from '../components/relatorios/GraficoInvestimentos';
import {
  formatCurrencyBRL,
  getCurrentMonthKey,
  getDefaultReportRange,
  listarNomesDeMeses,
  listMonthsBetween,
  processarMeses,
} from '../utils/relatorioCalc';
import { normalizeTransaction } from '../utils/transaction';
import { rotuloTipo } from '../utils/movimentos';

const AppContainer = styled.div`
  min-height: 100vh;
  display: flex;
  font-family: "Outfit", "Nunito", sans-serif;
  background: ${(props) => props.$dark
    ? 'radial-gradient(ellipse at 12% 0%, rgba(96,165,250,0.10), transparent 38%), radial-gradient(ellipse at 88% 85%, rgba(59,130,246,0.06), transparent 40%), linear-gradient(180deg, #000000 0%, #02030a 50%, #000000 100%)'
    : '#ffffff'};
  color: var(--rel-heading);
  --rel-shell: ${(props) => props.$dark ? 'rgba(0,0,0,0.98)' : '#ffffff'};
  --rel-surface: ${(props) => props.$dark ? 'rgba(5,5,12,0.92)' : '#ffffff'};
  --rel-surface-muted: ${(props) => props.$dark ? 'rgba(8,8,18,0.90)' : '#f8fafc'};
  --rel-border: ${(props) => props.$dark ? 'rgba(96,165,250,0.14)' : '#e2e8f0'};
  --rel-border-strong: ${(props) => props.$dark ? 'rgba(96,165,250,0.28)' : '#cbd5e1'};
  --rel-heading: ${(props) => props.$dark ? '#eff6ff' : '#0f172a'};
  --rel-text: ${(props) => props.$dark ? '#bfdbfe' : '#334155'};
  --rel-muted: ${(props) => props.$dark ? '#7aaacf' : '#64748b'};
  --rel-primary: ${(props) => props.$dark ? '#60a5fa' : '#2563eb'};
  --rel-input-bg: ${(props) => props.$dark ? 'rgba(3,7,18,0.95)' : '#f8fafc'};
  --rel-table-head: ${(props) => props.$dark ? 'rgba(5,11,26,0.92)' : '#f1f5f9'};
  --rel-grid: ${(props) => props.$dark ? 'rgba(96,165,250,0.1)' : '#e2e8f0'};
  --rel-shadow: ${(props) => props.$dark ? '0 18px 40px rgba(0,4,16,0.55)' : '0 16px 36px rgba(15,23,42,0.08)'};
  --rel-soft-shadow: ${(props) => props.$dark ? '0 10px 28px rgba(0,4,16,0.40)' : '0 10px 28px rgba(15,23,42,0.05)'};
  --btn-bg:           ${(props) => props.$dark ? 'linear-gradient(135deg,#2563eb 0%,#60a5fa 100%)' : 'linear-gradient(135deg,#dbeafe 0%,#bfdbfe 100%)'};
  --btn-text:         ${(props) => props.$dark ? '#ffffff' : '#1e40af'};
  --btn-border:       ${(props) => props.$dark ? 'transparent' : 'rgba(147,197,253,0.6)'};
  --btn-shadow:       ${(props) => props.$dark ? '0 4px 18px rgba(59,130,246,0.40)' : '0 4px 14px rgba(96,165,250,0.18)'};
  --btn-hover-shadow: ${(props) => props.$dark ? '0 8px 26px rgba(59,130,246,0.52)' : '0 6px 20px rgba(96,165,250,0.28)'};
`;

const Sidebar = styled.aside`
  width: 240px;
  background: var(--rel-shell);
  border-right: 1px solid var(--rel-border);
  display: flex;
  flex-direction: column;
  padding: 1.5rem 0;
  flex-shrink: 0;
  backdrop-filter: blur(18px);
  position: sticky; top: 0; height: 100vh; overflow-y: auto; align-self: flex-start;
  @media (max-width: 768px) {
    position: fixed; top: 0; left: 0; height: 100vh; z-index: 400; overflow-y: auto;
    transform: ${p => p.$open ? 'translateX(0)' : 'translateX(-100%)'};
    transition: transform 0.25s cubic-bezier(0.4,0,0.2,1);
    box-shadow: ${p => p.$open ? '4px 0 32px rgba(0,0,0,0.35)' : 'none'};
  }
`;
const MobileOverlay = styled.div`
  display: none;
  @media (max-width: 768px) {
    display: ${p => p.$visible ? 'block' : 'none'};
    position: fixed; inset: 0;
    background: rgba(0,0,0,0.5); z-index: 399;
    backdrop-filter: blur(2px);
  }
`;

const LogoArea = styled.div`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0 1.5rem;
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--rel-primary);
  margin-bottom: 2rem;
`;

const NavMenu = styled.nav`
  flex: 1;
  padding: 0 0.75rem;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  position: relative;
`;

const NavItem = styled.button`
  display: flex; align-items: center; gap: 0.75rem;
  padding: 0.72rem 1rem; border: none; border-radius: 0.75rem;
  cursor: pointer; width: 100%; text-align: left; font-size: 0.875rem; flex-shrink: 0;
  transition: background 0.18s ease, box-shadow 0.18s ease, color 0.18s ease;
  background: ${p => p.$active ? 'rgba(96,165,250,0.12)' : 'transparent'};
  color: ${p => p.$active ? 'var(--rel-primary)' : 'var(--rel-muted)'};
  font-weight: ${p => p.$active ? 600 : 500};
  box-shadow: ${p => p.$active
    ? 'inset 0 0 0 1px var(--rel-border-strong), 0 4px 18px rgba(96,165,250,0.15)'
    : 'none'};
  &:hover { background: ${p => p.$active ? 'rgba(96,165,250,0.12)' : 'var(--rel-surface-muted)'}; }
  svg { transition: transform 0.2s ease; flex-shrink: 0;
    ${p => p.$active ? 'transform: scale(1.1);' : ''}
  }
  &:hover:not([disabled]) svg { transform: ${p => p.$active ? 'scale(1.1)' : 'translateX(2px) scale(1.08)'}; }
`;

const SidebarFooter = styled.div`
  padding: 1rem 0.75rem 0;
  margin-top: auto;
  display: grid;
  gap: 0.75rem;
`;

const ActiveBar = styled.div`
  position: absolute; left: 0; width: 3px; height: 2.6rem;
  border-radius: 0 6px 6px 0;
  background: linear-gradient(180deg, #bfdbfe 0%, #60a5fa 100%);
  box-shadow: 0 0 20px rgba(96,165,250,0.65), 0 0 8px rgba(59,130,246,0.4);
  transition: top 0.25s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.2s;
  top: ${p => p.$index * 2.85}rem;
  opacity: ${p => p.$index >= 0 ? 1 : 0};
`;
const SwitchTrack = styled.div`
  width: 3rem; height: 1.65rem; border-radius: 999px; position: relative;
  background: ${p => p.$on ? 'linear-gradient(135deg, #93c5fd 0%, #60a5fa 100%)' : (p.$dark ? 'rgba(8,18,40,.9)' : '#c8e6d8')};
  transition: background 0.2s ease;
`;
const SwitchThumb = styled.div`
  position: absolute; top: 0.17rem; left: ${p => p.$on ? '1.52rem' : '0.17rem'};
  width: 1.3rem; height: 1.3rem; border-radius: 999px; background: #fff;
  display: grid; place-items: center; color: ${p => p.$on ? '#2563eb' : '#64748b'};
  transition: left 0.2s ease; box-shadow: 0 4px 10px rgba(0,8,4,0.22);
`;
const ThemeButton = styled.button`
  display: flex; align-items: center; justify-content: space-between; gap: 0.9rem; width: 100%;
  padding: 0.82rem 1rem; border: none; border-radius: 0.95rem; cursor: pointer;
  background: ${p => p.$dark ? 'rgba(4,13,10,.9)' : '#ffffff'}; color: var(--rel-heading);
  box-shadow: ${p => p.$dark ? '0 14px 30px rgba(0,8,4,.32)' : '0 16px 28px rgba(13,31,24,.07)'};
  border: 1px solid ${p => p.$dark ? 'rgba(96,165,250,.16)' : '#c8e6d8'}; margin-top: 0.65rem;
  transition: transform .22s ease, box-shadow .22s ease, filter .22s ease;
  &:hover { transform: translateY(-4px) scale(1.02); filter: brightness(1.05); }
`;

const ThemeMeta = styled.div`
  display: flex;
  align-items: center;
  gap: 0.75rem;

  strong {
    display: block;
    font-size: 0.9rem;
  }

  span {
    display: block;
    font-size: 0.76rem;
    color: var(--rel-muted);
  }
`;

const LogoutButton = styled.button`
  display: flex; align-items: center; gap: 0.75rem; width: 100%;
  padding: 0.8rem 1rem; border: none; border-radius: 0.75rem;
  background: ${p => p.$dark ? 'rgba(127,29,29,0.3)' : '#fef2f2'}; color: #ef4444; cursor: pointer;
  font-size: 0.9rem; font-weight: 600; text-align: left; transition: all 0.15s;
  box-shadow: inset 0 0 0 1px ${p => p.$dark ? 'rgba(248,113,113,0.34)' : '#fecaca'};
  &:hover { filter: brightness(1.05); }
  svg { transition: transform 0.2s ease, filter 0.2s ease; }
  &:hover svg { transform: translateY(-2px) scale(1.08); filter: brightness(1.15); }
`;

const MainContent = styled.main`
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
`;

const Header = styled.header`
  min-height: 64px;
  background: var(--rel-shell);
  border-bottom: 1px solid var(--rel-border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 1.75rem;
  flex-shrink: 0;
  backdrop-filter: blur(18px);
  gap: 0.75rem;
  @media (max-width: 768px) { padding: 0.75rem 1rem; flex-wrap: wrap; }
`;
const HamburgerBtn = styled.button`
  display: none; align-items: center; justify-content: center;
  width: 36px; height: 36px; border: 1px solid var(--rel-border);
  border-radius: 0.5rem; background: var(--rel-surface); color: var(--rel-heading);
  cursor: pointer; flex-shrink: 0; transition: background 0.15s;
  &:hover { background: var(--rel-surface-muted); }
  @media (max-width: 768px) { display: flex; }
`;

const HeaderTitle = styled.h2`
  font-size: 1.125rem;
  font-weight: 600;
  color: var(--rel-heading);
`;

const HeaderMeta = styled.div`
  color: var(--rel-muted);
  font-size: 0.84rem;
  @media (max-width: 768px) { display: none; }
`;

const ContentArea = styled.div`
  flex: 1;
  padding: 1.75rem;
  overflow-y: auto;
  @media (max-width: 768px) {
    padding: 1rem;
    padding-bottom: calc(5rem + env(safe-area-inset-bottom, 0px));
  }
`;

const ContentWrapper = styled.div`
  max-width: 1180px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
`;

const SectionCard = styled.section`
  padding: 1.5rem;
  border-radius: 1.2rem;
  border: 1px solid var(--rel-border);
  background: var(--rel-shell);
  box-shadow: var(--rel-shadow);
`;

const SectionHead = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 1.25rem;

  h1 {
    margin: 0 0 0.35rem;
    font-size: 1.4rem;
    color: var(--rel-heading);
  }

  p {
    margin: 0;
    color: var(--rel-muted);
    line-height: 1.6;
  }
`;

const ExportBtn = styled.button`
  display: inline-flex; align-items: center; gap: 0.45rem;
  padding: 0.55rem 1rem; border-radius: 0.5rem; font-size: 0.82rem; font-weight: 600;
  border: 1px solid var(--rel-border-strong); color: var(--rel-primary);
  background: transparent; cursor: pointer; transition: all 0.15s;
  &:hover { background: var(--rel-surface-muted); border-color: var(--rel-primary); }
  &:disabled { opacity: 0.55; cursor: not-allowed; }
`;

const ChartsGrid = styled.div`
  display: grid;
  gap: 1.25rem;
`;

const EmptyState = styled.div`
  padding: 2rem 1rem 1rem;
  text-align: center;
  color: var(--rel-muted);

  strong {
    display: block;
    color: var(--rel-heading);
    margin-bottom: 0.45rem;
  }
`;

const LoadingState = styled.div`
  padding: 2rem 1rem 1rem;
  text-align: center;
  color: var(--rel-muted);
`;

const BottomNavBar = styled.nav`
  display: none;
  @media (max-width: 768px) {
    display: flex;
    position: fixed;
    bottom: 0; left: 0; right: 0;
    z-index: 500;
    background: ${p => p.$dark ? 'rgba(5, 12, 26, 0.97)' : 'rgba(255, 255, 255, 0.97)'};
    backdrop-filter: blur(20px);
    -webkit-backdrop-filter: blur(20px);
    border-top: 1px solid var(--rel-border);
    padding-bottom: env(safe-area-inset-bottom, 0px);
  }
`;
const BottomNavItem = styled.button`
  flex: 1; display: flex; flex-direction: column;
  align-items: center; justify-content: center; gap: 3px;
  padding: 0.75rem 0; border: none; background: transparent;
  color: ${p => p.$active ? 'var(--rel-primary)' : 'var(--rel-muted)'};
  font-size: 0.6rem; font-weight: ${p => p.$active ? '600' : '400'};
  cursor: pointer; transition: color 0.15s;
  svg { transition: transform 0.2s ease; }
  &:active svg { transform: scale(0.88); }
`;

const NAV_ITEMS = [
  { id: 'dashboard', icon: Home,       label: 'Dashboard',     path: '/dashboard' },
  { id: 'invest',   icon: TrendingUp,  label: 'Investimentos', path: '/investimentos' },
  { id: 'reports',  icon: FileText,    label: 'Relatórios',    path: '/relatorios' },
  { id: 'settings', icon: Settings,    label: 'Configurações', path: '/configuracoes' },
];


export default function Relatorios() {
  const navigate = useNavigate();
  const location = useLocation();
  const { logout } = useContext(AuthContext);
  const { isDark, toggleTheme } = useContext(ThemeContext);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const activeTab = useMemo(() => {
    if (location.pathname.startsWith('/investimentos')) return 'invest';
    if (location.pathname.startsWith('/relatorios')) return 'reports';
    if (location.pathname.startsWith('/configuracoes')) return 'settings';
    return 'dashboard';
  }, [location.pathname]);
  const [periodo, setPeriodo] = useState(getDefaultReportRange);
  // Guarda o período a que os meses pertencem: enquanto for outro, a tela está carregando.
  const [carga, setCarga] = useState({ periodo: null, meses: [] });
  const loading = carga.periodo !== periodo;
  const carregados = carga.meses;
  const [tentando, setTentando] = useState(false);
  // Trocar o período rápido dispara duas cargas: só a última vale.
  const pedidoRef = useRef(0);

  const carregarPeriodo = useCallback((alvo) => {
    const pedido = ++pedidoRef.current;
    carregarMeses(listMonthsBetween(alvo.inicio, alvo.fim)).then((meses) => {
      if (pedido !== pedidoRef.current) return;
      setCarga({ periodo: alvo, meses });
      setTentando(false);
    });
  }, []);

  useEffect(() => { carregarPeriodo(periodo); }, [carregarPeriodo, periodo]);

  const tentarDeNovo = () => {
    setTentando(true);
    carregarPeriodo(periodo);
  };

  const { serverTransactions, mesesComDados, semDados, desatualizados } = useMemo(() => ({
    serverTransactions: carregados
      // O extrato pedido é o mês em que a transação conta, mesmo quando a data é de outro.
      .flatMap(({ competencia, extrato }) => (extrato?.transacoes || []).map((tx) => ({ competencia, ...tx })))
      .map(normalizeTransaction)
      .filter((transaction) => transaction.data && transaction.descricao),
    mesesComDados: carregados.filter((m) => m.extrato).map((m) => m.competencia),
    semDados: carregados.filter((m) => !m.extrato).map((m) => m.competencia),
    desatualizados: carregados.filter((m) => m.falhou && m.extrato).map((m) => m.competencia),
  }), [carregados]);

  const nadaCarregou = semDados.length > 0 && mesesComDados.length === 0;
  const temFalha = semDados.length > 0 || desatualizados.length > 0;

  // Mês futuro só tem parcela a vencer: fora dos relatórios. Campo limpo mantém o período atual.
  const mesAtual = getCurrentMonthKey();
  const mudarPeriodo = (campo, value) => {
    if (!value) return;
    const mes = value > mesAtual ? mesAtual : value;
    setPeriodo((current) => ({
      inicio: campo === 'inicio' || mes < current.inicio ? mes : current.inicio,
      fim: campo === 'fim' || mes > current.fim ? mes : current.fim,
    }));
  };

  const mesesProcessados = useMemo(
    () => processarMeses(serverTransactions, periodo.inicio, periodo.fim, semDados),
    [periodo.fim, periodo.inicio, semDados, serverTransactions],
  );

  const resumo = useMemo(() => {
    const totalReceitas = mesesProcessados.reduce((acc, item) => acc + item.receita, 0);
    const totalDespesas = mesesProcessados.reduce((acc, item) => acc + item.despesa, 0);
    const saldoPeriodo = totalReceitas - totalDespesas;
    const mediaMensalGastos = mesesProcessados.length ? totalDespesas / mesesProcessados.length : 0;

    return {
      totalReceitas,
      totalDespesas,
      saldoPeriodo,
      mediaMensalGastos,
    };
  }, [mesesProcessados]);

  const hasTransactions = serverTransactions.length > 0;

  const investimentosTransacoes = useMemo(
    () => serverTransactions.filter((tx) => tx.categoria === 'Investimentos'),
    [serverTransactions],
  );

  /**
   * Gera e faz o download de um arquivo CSV com todas as transações do período.
   * @param {Array} transacoes - lista de transações normalizadas do período
   * @param {string} inicio - "YYYY-MM" início do período
   * @param {string} fim    - "YYYY-MM" fim do período
   */
  const exportarCSV = useCallback(() => {
    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const header = ['Data', 'Descrição', 'Categoria', 'Tipo', 'Valor (R$)'].map(escapeCsv).join(',');
    const rows = serverTransactions.map(tx => [
      escapeCsv(tx.data || ''),
      escapeCsv(tx.descricao || ''),
      escapeCsv(tx.categoria || ''),
      escapeCsv(rotuloTipo(tx)),
      escapeCsv(Number(tx.valor || 0).toFixed(2).replace('.', ',')),
    ].join(','));
    const csv = [header, ...rows].join('\r\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `transacoes_${periodo.inicio}_${periodo.fim}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }, [serverTransactions, periodo.inicio, periodo.fim]);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <AppContainer $dark={isDark}>
      <MobileOverlay $visible={sidebarOpen} onClick={() => setSidebarOpen(false)} />
      <Sidebar $open={sidebarOpen}>
        <LogoArea><Wallet size={22} /> Waltrix</LogoArea>
        <NavMenu>
          <ActiveBar $index={NAV_ITEMS.findIndex(n => n.id === activeTab)} />
          {NAV_ITEMS.map(item => (
            <NavItem
              key={item.id}
              $active={activeTab === item.id}
              onClick={() => { navigate(item.path); setSidebarOpen(false); }}
            >
              <item.icon size={17} /> {item.label}
            </NavItem>
          ))}
        </NavMenu>
        <SidebarFooter>
          <ThemeButton onClick={toggleTheme} title="Alternar tema" $dark={isDark}>
            <ThemeMeta>
              {isDark ? <Moon size={18} color="#bfdbfe" /> : <SunMedium size={18} color="#60a5fa" />}
              <div>
                <strong>Mode</strong>
                <span>{isDark ? 'Dark Mode' : 'Light Mode'}</span>
              </div>
            </ThemeMeta>
            <SwitchTrack $on={isDark} $dark={isDark}>
              <SwitchThumb $on={isDark}>
                {isDark ? <Moon size={12} /> : <SunMedium size={12} />}
              </SwitchThumb>
            </SwitchTrack>
          </ThemeButton>
          <LogoutButton type="button" onClick={handleLogout} $dark={isDark}>
            <LogOut size={18} /> Sair
          </LogoutButton>
        </SidebarFooter>
      </Sidebar>

      <MainContent>
        <Header>
          <HamburgerBtn onClick={() => setSidebarOpen(prev => !prev)} aria-label="Abrir menu">
            <Menu size={18} />
          </HamburgerBtn>
          <HeaderTitle>Relatórios</HeaderTitle>
          {!loading && !nadaCarregou && (
            <HeaderMeta>{formatCurrencyBRL(resumo.totalDespesas)} em gastos no período</HeaderMeta>
          )}
        </Header>

        <ContentArea>
          <ContentWrapper>
            <SectionCard>
              <SectionHead>
                <div>
                  <h1>Gastos por Mês</h1>
                  <p>Analise receitas, despesas e o resultado de cada mês do intervalo. Transferências não entram.</p>
                </div>
                {hasTransactions && (
                  <ExportBtn
                    type="button" onClick={exportarCSV} disabled={temFalha || loading}
                    aria-label="Exportar transações como CSV"
                    title={temFalha ? 'Disponível quando todos os meses carregarem' : undefined}
                  >
                    <Download size={14} /> Exportar CSV
                  </ExportBtn>
                )}
              </SectionHead>

              <FiltroMes
                inicio={periodo.inicio}
                fim={periodo.fim}
                max={mesAtual}
                onChangeInicio={(value) => mudarPeriodo('inicio', value)}
                onChangeFim={(value) => mudarPeriodo('fim', value)}
              />
            </SectionCard>

            {!loading && temFalha && (
              <AvisoFalha onTentar={tentarDeNovo} tentando={tentando}>
                {nadaCarregou ? 'Não foi possível carregar os dados do período.' : (
                  <>
                    {semDados.length > 0 && `Não foi possível carregar ${listarNomesDeMeses(semDados)}. Os totais abaixo não incluem ${semDados.length > 1 ? 'esses meses' : 'esse mês'}. `}
                    {desatualizados.length > 0 && `Não foi possível atualizar ${listarNomesDeMeses(desatualizados)}: você está vendo os últimos dados carregados.`}
                  </>
                )}
              </AvisoFalha>
            )}

            {!loading && !nadaCarregou && <CardsResumo resumo={resumo} />}

            {loading ? (
              <SectionCard>
                <LoadingState>Carregando dados do período selecionado...</LoadingState>
              </SectionCard>
            ) : nadaCarregou ? null : !hasTransactions ? (
              <SectionCard>
                <EmptyState>
                  <strong>{temFalha ? 'Nenhuma transação nos meses que carregaram' : 'Nenhuma transação encontrada neste período'}</strong>
                  Ajuste o filtro de datas para visualizar outros meses.
                </EmptyState>
              </SectionCard>
            ) : (
              <>
                <ChartsGrid>
                  <GraficoBarrasMensal data={mesesProcessados} mediaDespesas={resumo.mediaMensalGastos} />
                  <GraficoSaldoAcumulado data={mesesProcessados} />
                </ChartsGrid>

                <CardTaxaPoupanca data={mesesProcessados} />

                <TabelaComparativo data={mesesProcessados} resumo={resumo} />
              </>
            )}

            {!loading && !nadaCarregou && (
              <GraficoInvestimentos transacoes={investimentosTransacoes} meses={mesesComDados} />
            )}
          </ContentWrapper>
        </ContentArea>
      </MainContent>

      <BottomNavBar $dark={isDark}>
        {NAV_ITEMS.map(item => (
          <BottomNavItem
            key={item.id}
            $active={activeTab === item.id}
            onClick={() => navigate(item.path)}
          >
            <item.icon size={20} />
            {item.label}
          </BottomNavItem>
        ))}
      </BottomNavBar>
    </AppContainer>
  );
}
