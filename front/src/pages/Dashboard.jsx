import React, { useState, useEffect, useCallback, useContext, useMemo } from "react";
import { useToast } from '../hooks/useToast';
import { useTransactions } from '../hooks/useTransactions';
import styled, { css, keyframes } from "styled-components";
import { useNavigate, useLocation } from "react-router-dom";
import api from '../services/api';
import { listarInvestimentos, listarCofrinhos, obterConfigInvestimento } from '../services/investments';
import SeletorDestinoInvestimento from '../components/SeletorDestinoInvestimento';
import { AuthContext } from '../contexts/AuthContext';
import { ThemeContext } from '../contexts/ThemeContext';
import { useFinance } from '../context/FinanceContext';
import ImportModal from '../components/ImportModal';
import {
  Home, ArrowUpCircle, ArrowDownCircle, Wallet,
  Plus, AlertTriangle, X, Trash2, Settings, FileText, CheckCircle, LogOut, Moon, SunMedium, TrendingUp, Sparkles,
} from "lucide-react";
import { GASTOS_FIXOS, GASTOS_FIXOS_PREFIX } from '../constants/gastosFixos';
import { CATEGORIAS_IMPORTACAO, gerarChaveTransacao, prepararTransacoesImportadas } from '../utils/categorizador';
import { extractTextFromPdf } from '../utils/pdfExtractor';
import { somarAportes } from '../utils/aportes';
import { parseBankStatement } from '../utils/geminiParser';
import { mensagemErroImportacao } from '../utils/erroImportacao';

// sub-componentes do Dashboard
import { useScrollReveal } from '../hooks/useScrollReveal';
import { useCountUp } from '../hooks/useCountUp';
import AIAdvisor from '../components/AIAdvisor';
import DashboardHeader from '../components/dashboard/DashboardHeader';
import InvestmentPanel from '../components/dashboard/InvestmentPanel';
import GoalCards from '../components/dashboard/GoalCards';
import MetaInvestimentoCard from '../components/dashboard/MetaInvestimentoCard';
import TransactionList from '../components/dashboard/TransactionList';
import SubscriptionPanel from '../components/SubscriptionPanel';

// estilos e utilitários compartilhados
import { ModalOverlay, ModalContent, ModalHeader, FormGroup, ModalFooter } from '../components/dashboard/dashboardStyles';
import {
  EMPTY_IMPORT_STATE,
  CAT_ICONS, CATS, fmt, fmtCurrency, competenciaHoje, formatarCompetencia,
  getTransactionRawDate, getTransactionCompetencia, resolveCatDisplay,
  ehCategoriaDeGasto, agregarGastosPorCategoria, somarDespesasOrcaveis,
} from '../components/dashboard/dashboardUtils';

// ── Animações ────────────────────────────────────────────────────────────────
const slideIn = keyframes`
  from { transform: translateX(100%); opacity: 0; }
  to   { transform: translateX(0);    opacity: 1; }
`;
const fadeIn = keyframes`
  from { opacity: 0; transform: translateY(4px); }
  to   { opacity: 1; transform: translateY(0); }
`;

// ── Toasts ───────────────────────────────────────────────────────────────────
const ToastContainer = styled.div`
  position: fixed;
  bottom: calc(2rem + env(safe-area-inset-bottom, 0px));
  right: 2rem;
  z-index: 200;
  display: flex; flex-direction: column; gap: 0.5rem;

  @media (max-width: 768px) {
    bottom: calc(5.5rem + env(safe-area-inset-bottom, 0px));
    right: 1rem;
    left: 1rem;
  }
`;
const Toast = styled.div`
  background-color: ${p => p.$type === 'error' ? '#ef4444' : '#3b82f6'};
  color: white; padding: 0.875rem 1.25rem; border-radius: 0.5rem;
  display: flex; align-items: center; gap: 0.75rem;
  box-shadow: 0 8px 24px rgba(0,0,0,0.15);
  animation: ${slideIn} 0.25s ease-out; font-weight: 500; font-size: 0.875rem; min-width: 240px;
`;

// ── Layout ───────────────────────────────────────────────────────────────────
const AppContainer = styled.div`
  min-height: 100vh; display: flex;
  font-family: "Outfit", "Nunito", sans-serif; color: var(--dash-heading);
  background: ${p => p.$dark
    ? 'radial-gradient(ellipse at 12% 0%, rgba(96,165,250,0.10), transparent 38%), radial-gradient(ellipse at 88% 85%, rgba(59,130,246,0.06), transparent 40%), linear-gradient(180deg, #000000 0%, #02030a 50%, #000000 100%)'
    : '#ffffff'};
  --dash-shell:         ${p => p.$dark ? 'rgba(0,0,0,0.98)'      : '#ffffff'};
  --dash-surface:       ${p => p.$dark ? 'rgba(5,5,12,0.92)'     : '#ffffff'};
  --dash-surface-muted: ${p => p.$dark ? 'rgba(8,8,18,0.90)'     : '#f8fafc'};
  --dash-border:        ${p => p.$dark ? 'rgba(96,165,250,0.14)' : '#e2e8f0'};
  --dash-border-strong: ${p => p.$dark ? 'rgba(96,165,250,0.28)' : '#cbd5e1'};
  --dash-heading:       ${p => p.$dark ? '#eff6ff'   : '#0f172a'};
  --dash-text:          ${p => p.$dark ? '#bfdbfe'   : '#334155'};
  --dash-muted:         ${p => p.$dark ? '#7aaacf'   : '#64748b'};
  --dash-muted-strong:  ${p => p.$dark ? '#a8c8e4'   : '#475569'};
  --dash-primary:       ${p => p.$dark ? '#60a5fa'   : '#2563eb'};
  --dash-primary-strong:${p => p.$dark ? '#3b82f6'   : '#1d4ed8'};
  --dash-primary-soft:  ${p => p.$dark ? 'rgba(96,165,250,0.15)' : '#eff6ff'};
  --dash-input-bg:      ${p => p.$dark ? 'rgba(3,7,18,0.95)'     : '#f8fafc'};
  --dash-table-head:    ${p => p.$dark ? 'rgba(5,11,26,0.92)'    : '#f1f5f9'};
  --btn-bg:             ${p => p.$dark ? 'linear-gradient(135deg,#2563eb 0%,#60a5fa 100%)' : 'linear-gradient(135deg,#dbeafe 0%,#bfdbfe 100%)'};
  --btn-text:           ${p => p.$dark ? '#ffffff' : '#1e40af'};
  --btn-border:         ${p => p.$dark ? 'transparent' : 'rgba(147,197,253,0.6)'};
  --btn-shadow:         ${p => p.$dark ? '0 4px 18px rgba(59,130,246,0.40)' : '0 4px 14px rgba(96,165,250,0.18)'};
  --btn-hover-shadow:   ${p => p.$dark ? '0 8px 26px rgba(59,130,246,0.52)' : '0 6px 20px rgba(96,165,250,0.28)'};
  --dash-danger-soft:   ${p => p.$dark ? 'rgba(127,29,29,0.3)'   : '#fef2f2'};
  --dash-danger-border: ${p => p.$dark ? 'rgba(248,113,113,0.34)': '#fecaca'};
  --dash-shadow:        ${p => p.$dark ? '0 18px 40px rgba(0,4,16,0.55)'   : '0 16px 36px rgba(13,31,24,0.09)'};
  --dash-soft-shadow:   ${p => p.$dark ? '0 10px 28px rgba(0,4,16,0.40)'   : '0 10px 28px rgba(13,31,24,0.06)'};
`;
const Sidebar = styled.aside`
  width: 240px; background: var(--dash-shell); border-right: 1px solid var(--dash-border);
  display: flex; flex-direction: column; padding: 1.5rem 0; flex-shrink: 0;
  backdrop-filter: blur(24px);
  /* Mantém sidebar presa ao topo; footer sempre visível */
  position: sticky; top: 0; height: 100vh; overflow-y: auto; align-self: flex-start;
  @media (max-width: 768px) {
    position: fixed; top: 0; left: 0; height: 100vh; z-index: 400; overflow-y: auto;
    transform: ${p => p.$open ? 'translateX(0)' : 'translateX(-100%)'};
    transition: transform 0.28s cubic-bezier(0.4,0,0.2,1);
    box-shadow: ${p => p.$open ? '8px 0 48px rgba(0,8,4,0.55)' : 'none'};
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
  display: flex; align-items: center; gap: 0.625rem; padding: 0 1.5rem;
  font-size: 1.35rem; font-weight: 800; margin-bottom: 2rem;
  background: linear-gradient(135deg, #bfdbfe 0%, #60a5fa 55%, #3b82f6 100%);
  -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text;
  letter-spacing: -0.02em;
`;
const NavMenu = styled.nav`
  flex: 1; padding: 0 0.75rem; display: flex; flex-direction: column; gap: 0.25rem;
  position: relative;
`;
const NavItem = styled.button`
  display: flex; align-items: center; gap: 0.75rem; padding: 0.72rem 1rem;
  border: none; border-radius: 0.75rem; cursor: pointer;
  transition: background 0.18s ease, box-shadow 0.18s ease, color 0.18s ease;
  width: 100%; text-align: left; font-size: 0.875rem; flex-shrink: 0; font-weight: 500;
  background: ${p => p.$active ? 'var(--dash-primary-soft)' : 'transparent'};
  color: ${p => p.$active ? 'var(--dash-primary)' : 'var(--dash-muted)'};
  font-weight: ${p => p.$active ? '600' : '500'};
  box-shadow: ${p => p.$active
    ? 'inset 0 0 0 1px var(--dash-border-strong), 0 4px 18px rgba(96,165,250,0.15)'
    : 'none'};
  &:hover { background: ${p => p.$active ? 'var(--dash-primary-soft)' : 'var(--dash-surface-muted)'}; }
  svg { transition: transform 0.2s ease; flex-shrink: 0;
    ${p => p.$active ? 'transform: scale(1.1);' : ''}
  }
  &:hover:not([disabled]) svg { transform: ${p => p.$active ? 'scale(1.1)' : 'translateX(2px) scale(1.08)'}; }
`;
const SidebarFooter = styled.div`padding: 1rem 0.75rem 0; margin-top: auto; display: grid; gap: 0.75rem;`;
const LogoutButton = styled.button`
  display: flex; align-items: center; gap: 0.75rem; width: 100%;
  padding: 0.8rem 1rem; border: none; border-radius: 0.75rem;
  background: var(--dash-danger-soft); color: #ef4444; cursor: pointer;
  font-size: 0.9rem; font-weight: 600; text-align: left; transition: all 0.15s;
  box-shadow: inset 0 0 0 1px var(--dash-danger-border);
  &:hover { filter: brightness(1.05); }
  svg { transition: transform 0.2s ease, filter 0.2s ease; }
  &:hover svg { transform: translateY(-2px) scale(1.08); filter: brightness(1.15); }
`;
const ThemeToggleBox = styled.button`
  display: flex; align-items: center; justify-content: space-between; gap: 0.9rem; width: 100%;
  padding: 0.82rem 1rem; border: none; border-radius: 0.95rem; cursor: pointer;
  background: ${p => p.$dark ? 'rgba(10,24,44,.85)' : '#ffffff'}; color: var(--dash-heading);
  box-shadow: ${p => p.$dark ? '0 14px 30px rgba(2,12,27,.28)' : '0 16px 28px rgba(15,23,42,.07)'};
  border: 1px solid ${p => p.$dark ? 'rgba(96,165,250,.16)' : '#d1fae5'}; margin-top: 0.65rem;
  transition: transform .22s ease, box-shadow .22s ease, filter .22s ease;
  &:hover { transform: translateY(-4px) scale(1.02); filter: brightness(1.05); }
`;
const ThemeToggleMeta = styled.div`
  display: flex; align-items: center; gap: 0.75rem;
  span   { display: block; font-size: 0.76rem; color: var(--dash-muted); margin-top: 0.08rem; }
  strong { display: block; font-size: 0.9rem; }
`;
const SwitchTrack = styled.div`
  width: 3rem; height: 1.65rem; border-radius: 999px; position: relative;
  background: ${p => p.$on ? 'linear-gradient(135deg, #93c5fd 0%, #60a5fa 100%)' : (p.$dark ? 'rgba(8,18,40,.9)' : '#c8e6d8')};
  transition: background 0.2s ease;
`;
const SwitchThumb = styled.div`
  position: absolute; top: 0.17rem; left: ${p => p.$on ? '1.52rem' : '0.17rem'};
  width: 1.3rem; height: 1.3rem; border-radius: 999px; background: #fff;
  display: grid; place-items: center; color: ${p => p.$on ? '#3b82f6' : '#64748b'};
  transition: left 0.2s ease; box-shadow: 0 4px 10px rgba(0,8,4,0.22);
`;
const MainContent  = styled.main`flex: 1; display: flex; flex-direction: column; overflow: hidden; min-width: 0;`;
const ContentArea  = styled.div`
  flex: 1; padding: 1.75rem; overflow-y: auto;
  @media (max-width: 768px) {
    padding: 1rem;
    padding-bottom: calc(5rem + env(safe-area-inset-bottom, 0px));
  }
`;
const ContentWrapper = styled.div`max-width: 1100px; margin: 0 auto; display: flex; flex-direction: column; gap: 1.5rem;`;

// ── Scroll reveal ─────────────────────────────────────────────────────────────
const RevealSection = styled.div`
  opacity: ${p => p.$visible ? 1 : 0};
  transform: ${p => p.$visible ? 'translateY(0)' : 'translateY(20px)'};
  transition: opacity 0.55s ease ${p => p.$delay || 0}ms,
              transform 0.55s cubic-bezier(0.4, 0, 0.2, 1) ${p => p.$delay || 0}ms;
`;

// ── Fade on month change ──────────────────────────────────────────────────────
const FadeWrapper = styled.div`
  opacity: ${p => p.$fading ? 0 : 1};
  transition: opacity ${p => p.$fading ? '120ms' : '250ms'} ease;
`;

// ── Sidebar animated active bar ───────────────────────────────────────────────
const ActiveBar = styled.div`
  position: absolute;
  left: 0;
  width: 3px;
  height: 2.6rem;
  border-radius: 0 6px 6px 0;
  background: linear-gradient(180deg, #bfdbfe 0%, #60a5fa 100%);
  box-shadow: 0 0 20px rgba(96, 165, 250, 0.65), 0 0 8px rgba(59, 130, 246, 0.4);
  transition: top 0.25s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.2s;
  top: ${p => p.$index * (2.6 + 0.25)}rem;
  opacity: ${p => p.$index >= 0 ? 1 : 0};
`;

// ── Bottom navigation (mobile) ────────────────────────────────────────────────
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
    border-top: 1px solid var(--dash-border);
    padding-bottom: env(safe-area-inset-bottom, 0px);
  }
`;

const BottomNavItem = styled.button`
  flex: 1; display: flex; flex-direction: column;
  align-items: center; justify-content: center; gap: 3px;
  padding: 0.75rem 0; border: none; background: transparent;
  color: ${p => p.$active ? 'var(--dash-primary)' : 'var(--dash-muted)'};
  font-size: 0.6rem; font-weight: ${p => p.$active ? '600' : '400'};
  cursor: pointer; transition: color 0.15s;
  svg { transition: transform 0.2s ease; }
  &:active svg { transform: scale(0.88); }
`;

// ── AI floating button ────────────────────────────────────────────────────────
const AIFloatBtn = styled.button`
  position: fixed;
  right: 1.5rem;
  bottom: calc(5.5rem + env(safe-area-inset-bottom, 0px));
  z-index: 450;
  width: 3rem; height: 3rem;
  border-radius: 50%;
  background: linear-gradient(135deg, #93c5fd, #3b82f6);
  border: 1px solid rgba(147,197,253,0.3);
  display: flex; align-items: center; justify-content: center;
  color: white;
  cursor: pointer;
  box-shadow: 0 8px 24px rgba(59,130,246,0.45);
  transition: transform 0.2s ease, box-shadow 0.2s ease;
  &:hover { transform: scale(1.12) translateY(-3px); box-shadow: 0 16px 36px rgba(59,130,246,0.6); }
  @media (min-width: 769px) { bottom: 2rem; }
`;

// ── Skeleton ─────────────────────────────────────────────────────────────────
const SkeletonShimmer = styled.div`
  border-radius: 0.875rem;
  background: var(--dash-surface);
  border: 1px solid var(--dash-border);
  overflow: hidden;
  position: relative;

  &::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(
      125deg,
      transparent 0%,
      transparent 30%,
      rgba(96, 165, 250, 0.06) 50%,
      transparent 70%,
      transparent 100%
    );
    background-size: 300% 100%;
    animation: diagShimmer 1.6s ease-in-out infinite;
  }

  @keyframes diagShimmer {
    0%   { background-position: 200% 0; }
    100% { background-position: -200% 0; }
  }
`;
const SkeletonCard = styled(SkeletonShimmer)`height: 7rem;`;
const SkeletonPanel = styled(SkeletonShimmer)`height: 14rem;`;

// ── KPI Cards ────────────────────────────────────────────────────────────────
const KpiGrid = styled.div`
  display: grid; gap: 1.25rem; grid-template-columns: repeat(1, 1fr);
  @media (min-width: 768px) { grid-template-columns: repeat(3, 1fr); }
`;
const KpiCard = styled.div`
  background: ${p => p.$dark
    ? 'rgba(5,5,14,0.72)'
    : 'rgba(255,255,255,0.88)'};
  backdrop-filter: blur(24px);
  -webkit-backdrop-filter: blur(24px);
  padding: 1.375rem 1.5rem;
  border-radius: 1rem;
  border: 1px solid ${p => p.$dark
    ? 'rgba(96,165,250,0.12)'
    : 'rgba(168,212,188,0.55)'};
  box-shadow: ${p => p.$dark
    ? '0 8px 32px rgba(0,4,16,0.55), inset 0 1px 0 rgba(96,165,250,0.07)'
    : '0 8px 24px rgba(13,31,24,0.08), inset 0 1px 0 rgba(255,255,255,0.95)'};
  transition: transform 0.22s ease, box-shadow 0.22s ease;

  &:hover {
    transform: translateY(-4px);
    box-shadow: ${p => p.$dark
      ? '0 20px 48px rgba(0,4,16,0.65), inset 0 1px 0 rgba(96,165,250,0.12)'
      : '0 18px 36px rgba(13,31,24,0.12)'};
  }
`;
const HighlightCard = styled(KpiCard)`
  background: linear-gradient(135deg, #1e3a8a 0%, #2563eb 45%, #3b82f6 100%);
  border-color: rgba(147,197,253,0.25);
  box-shadow: 0 18px 40px rgba(59,130,246,0.35), inset 0 1px 0 rgba(147,197,253,0.2);
`;
const KpiHeader = styled.div`
  display: flex; align-items: center; justify-content: space-between; margin-bottom: 0.875rem;
  h3 { font-size: 0.7rem; font-weight: 600; color: var(--dash-muted); text-transform: uppercase; letter-spacing: 0.08em; }
`;
const HiHeader = styled(KpiHeader)`h3 { color: rgba(209,250,229,0.8); }`;
const IconBox = styled.div`
  padding: 0.45rem; border-radius: 0.5rem; display: flex; align-items: center; justify-content: center;
  transition: transform .22s ease, box-shadow .22s ease, filter .22s ease;
  ${p => p.$t === 'in'  && css`background: #d1fae5; color: #065f46;`}
  ${p => p.$t === 'out' && css`background: #fee2e2; color: #b91c1c;`}
  ${p => p.$t === 'bal' && css`background: rgba(255,255,255,0.18); color: #d1fae5;`}
  &:hover { transform: translateY(-4px) scale(1.1); filter: brightness(1.1); box-shadow: 0 12px 24px rgba(96,165,250,0.2); }
`;
const KpiVal = styled.p`
  font-size: 1.85rem; font-weight: 700; color: var(--dash-heading); line-height: 1;
  letter-spacing: -0.03em; font-variant-numeric: tabular-nums;
`;
const HiVal  = styled(KpiVal)`color: #fff;`;
// Nota sob o KPI de Despesas: o card é saída de caixa total (inclui aportes), enquanto o
// painel de Orçamento conta só consumo. Sem esta linha os dois números parecem divergir.
const KpiHint = styled.p`
  margin-top: 0.45rem; font-size: 0.7rem; line-height: 1.35; color: var(--dash-muted);
`;

// ── Modais inline ─────────────────────────────────────────────────────────────
const DeleteModal = ({ onConfirm, onCancel }) => (
  <ModalOverlay>
    <ModalContent $sm>
      <ModalHeader>
        <h3>Excluir transação</h3>
        <button onClick={onCancel}><X size={18} /></button>
      </ModalHeader>
      <p style={{ fontSize: '0.875rem', color: 'var(--dash-text)', lineHeight: 1.6, marginBottom: '0.5rem' }}>
        Tem certeza? <strong style={{ color: 'var(--dash-heading)' }}>Esta ação não pode ser desfeita.</strong>
      </p>
      <ModalFooter>
        <button className="cancel" onClick={onCancel}>Cancelar</button>
        <button className="danger" onClick={onConfirm}>Excluir</button>
      </ModalFooter>
    </ModalContent>
  </ModalOverlay>
);

const ConfirmActionModal = ({ title, message, confirmLabel, onConfirm, onCancel }) => (
  <ModalOverlay>
    <ModalContent $sm>
      <ModalHeader>
        <h3>{title}</h3>
        <button onClick={onCancel}><X size={18} /></button>
      </ModalHeader>
      <p style={{ fontSize: '0.875rem', color: 'var(--dash-text)', lineHeight: 1.6, marginBottom: '0.5rem' }}>
        {message} <strong style={{ color: 'var(--dash-heading)' }}>Esta ação não pode ser desfeita.</strong>
      </p>
      <ModalFooter>
        <button className="cancel" onClick={onCancel}>Cancelar</button>
        <button className="danger" onClick={onConfirm}>{confirmLabel}</button>
      </ModalFooter>
    </ModalContent>
  </ModalOverlay>
);

// ── Navegação ─────────────────────────────────────────────────────────────────
const NAV_ITEMS = [
  { id: 'dashboard', icon: Home,        label: 'Dashboard',     path: '/dashboard' },
  { id: 'invest',   icon: TrendingUp,   label: 'Investimentos', path: '/investimentos' },
  { id: 'reports',  icon: FileText,     label: 'Relatórios',    path: '/relatorios' },
  { id: 'settings', icon: Settings,     label: 'Configurações', path: '/configuracoes' },
];

// ── Dashboard ─────────────────────────────────────────────────────────────────
function DashboardContent() {
  const navigate = useNavigate();
  const location = useLocation();
  const { logout } = useContext(AuthContext);
  const { isDark, toggleTheme } = useContext(ThemeContext);
  const {
    highlightedIds,
    legacyImportedTransactions,
    importedKeys,
    metas,
    gastosFixosMetas,
    salvarMetas,
    importTransactionsBatch,
    addImportedKeys,
    clearLegacyImportedTransactions,
    visibleCats,
    visibleCatIcons,
    visibleGastosFix,
    hiddenCatLabels,
    customCats,
  } = useFinance();

  const activeTab = useMemo(() => {
    if (location.pathname.startsWith('/investimentos')) return 'invest';
    if (location.pathname.startsWith('/relatorios')) return 'reports';
    if (location.pathname.startsWith('/configuracoes')) return 'settings';
    return 'dashboard';
  }, [location.pathname]);
  const activeIndex = NAV_ITEMS.findIndex(n => n.id === activeTab);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [fading, setFading]           = useState(false);
  const [aiOpen, setAiOpen]           = useState(false);

  // Modais
  const [txModal, setTxModal] = useState(false);
  const [importModal, setImportModal] = useState(false);
  const [importingExtract, setImportingExtract] = useState(false);
  const [importingSave, setImportingSave] = useState(false);
  const [migratingLegacyImports, setMigratingLegacyImports] = useState(false);
  const [importData, setImportData] = useState(EMPTY_IMPORT_STATE);

  // Formulários
  const [txForm, setTxForm] = useState({ tipo: 'despesa', valor: '', descricao: '', categoria: 'Alimentação' });
  // Destino de investimento da Nova Transação (quando categoria === 'Investimentos')
  const [txDestino, setTxDestino] = useState(null);
  // Edição de transação — editTx guarda a transação sendo editada (null = modal fechado)
  const [editTx, setEditTx] = useState(null);
  const [editForm, setEditForm] = useState({ categoria: 'Alimentação', valor: '', data: '' });
  const [investmentModal, setInvestmentModal] = useState(false);
  const [savingInvestment, setSavingInvestment] = useState(false);
  const [investmentForm, setInvestmentForm] = useState({ mes: competenciaHoje(), valor: '', descricao: '' });
  // Destino de investimento do modal Registrar Aporte (unificação — decisão #5)
  const [investDestino, setInvestDestino] = useState(null);
  // Destinos de investimento por linha do import (idLocal → { investimentoRef | novoDestino })
  const [importDestinos, setImportDestinos] = useState({});

  // Toast — via hook reutilizável
  const { toast, notify } = useToast();

  // Mês selecionado
  const [mesSelecionado, setMesSelecionado] = useState(() => {
    try {
      const saved = localStorage.getItem('webwallet_mes_selecionado');
      if (saved && /^\d{4}-\d{2}$/.test(saved)) return saved;
    } catch { /* ignora */ }
    return competenciaHoje();
  });
  const [mesesDisponiveis, setMesesDisponiveis] = useState([]);
  const [addMesModal, setAddMesModal] = useState(false);
  const [addMesForm, setAddMesForm] = useState(() => {
    const hoje = new Date();
    return { ano: hoje.getFullYear(), mes: hoje.getMonth() + 1 };
  });

  // Gastos fixos — acordeão
  const [gastosFixosAberto, setGastosFixosAberto] = useState(() => {
    try {
      const saved = localStorage.getItem('webwallet_gastosfixos_aberto');
      if (saved !== null) return saved === 'true';
    } catch { /* ignora */ }
    return false;
  });

  // Gastos personalizados — acordeão
  const [gastosPersonalizadosAberto, setGastosPersonalizadosAberto] = useState(() => {
    try {
      const saved = localStorage.getItem('webwallet_gastospers_aberto');
      if (saved !== null) return saved === 'true';
    } catch { /* ignora */ }
    return false;
  });

  // Total investido (acumulado até mês selecionado — via wallet transactions)
  const [totalInvestido, setTotalInvestido] = useState(0);
  // Total do portfólio cadastrado na aba Investimentos (/investments API)
  const [portfolioTotal, setPortfolioTotal] = useState(0);
  // Total acumulado nos cofrinhos
  const [cofrinhoTotal, setCofrinhoTotal] = useState(0);
  // Sugestão mensal de investimento (renda × percentual — config do usuário)
  const [sugestaoMensal, setSugestaoMensal] = useState(0);

  // ── Helpers ──────────────────────────────────────────────────────────────

  const mesAtual   = competenciaHoje();
  const ehMesAtual = mesSelecionado === mesAtual;

  const labelMes = useMemo(() => {
    const [y, m] = mesSelecionado.split('-').map(Number);
    const d = new Date(y, m - 1, 1);
    const s = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(d);
    return s.charAt(0).toUpperCase() + s.slice(1);
  }, [mesSelecionado]);

  const handleMesSelecionadoChange = useCallback((next) => {
    if (!/^\d{4}-\d{2}$/.test(next)) return;
    setFading(true);
    setTimeout(() => {
      setMesSelecionado(next);
      try { localStorage.setItem('webwallet_mes_selecionado', next); } catch { /* ignora */ }
      setFading(false);
    }, 120);
  }, []);

  const handleHeaderMesChange = useCallback((val) => {
    if (val === '__add__') setAddMesModal(true);
    else handleMesSelecionadoChange(val);
  }, [handleMesSelecionadoChange]);

  // ── Fetch meses disponíveis ───────────────────────────────────────────────
  const fetchMesesDisponiveis = useCallback(async () => {
    try {
      const { data } = await api.get('/wallet/meses');
      setMesesDisponiveis(data.meses || []);
    } catch { setMesesDisponiveis([]); }
  }, []);

  useEffect(() => { fetchMesesDisponiveis(); }, [fetchMesesDisponiveis]);

  // Semeia metas do backend quando localStorage está vazio (sessão nova / outro browser)
  const handleLimitesLoaded = useCallback((limitesBackend) => {
    if (!limitesBackend || Object.keys(limitesBackend).length === 0) return;
    const metasVazias = Object.keys(metas).length === 0 && Object.keys(gastosFixosMetas).length === 0;
    if (!metasVazias) return;
    const novasMetas = {};
    const novosGfMetas = {};
    Object.entries(limitesBackend).forEach(([k, v]) => {
      if (k.startsWith(GASTOS_FIXOS_PREFIX)) {
        novosGfMetas[k.slice(GASTOS_FIXOS_PREFIX.length)] = Number(v);
      } else {
        novasMetas[k] = Number(v);
      }
    });
    salvarMetas(novasMetas, novosGfMetas);
  }, [metas, gastosFixosMetas, salvarMetas]);

  // ── Transações — estado, fetch e CRUD ─────────────────────────────────────
  const {
    transactions,
    transacoesMes,
    resumoMes,
    initialLoading: loading,
    loadingMes,
    saving,
    delConfirm,
    fetchMesSelecionado,
    clearCache,
    addTransaction,
    editTransaction,
    requestDelete,
    cancelDelete,
    confirmDelete,
    requestDeleteAll,
    confirmDeleteAll,
  } = useTransactions(mesSelecionado, { notify, onMesesChanged: fetchMesesDisponiveis, onLimitesLoaded: handleLimitesLoaded });

  // ── Escape fecha o modal ativo ────────────────────────────────────────────
  // (declarado após useTransactions para que delConfirm já esteja inicializado)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (editTx)               { setEditTx(null); return; }
      if (txModal)              { setTxModal(false); return; }
      if (investmentModal)      { setInvestmentModal(false); setInvestmentForm({ mes: competenciaHoje(), valor: '', descricao: '' }); return; }
      if (addMesModal)          { setAddMesModal(false); return; }
      if (delConfirm.open)      { cancelDelete(); return; }
      if (importModal)          { setImportModal(false); setImportData(EMPTY_IMPORT_STATE); return; }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [editTx, txModal, investmentModal, addMesModal, delConfirm.open, importModal, cancelDelete]);

  const handleAddMes = () => {
    const comp = `${addMesForm.ano}-${String(addMesForm.mes).padStart(2, '0')}`;
    const hoje = new Date();
    const eFuturo = addMesForm.ano > hoje.getFullYear() ||
      (addMesForm.ano === hoje.getFullYear() && addMesForm.mes > hoje.getMonth() + 1);
    if (eFuturo) { notify('Não é possível adicionar um mês futuro.', 'error'); return; }
    if (mesesDisponiveis.includes(comp)) { notify('Este mês já está na lista.', 'error'); return; }
    const novosMeses = [...mesesDisponiveis, comp].sort((a, b) => b.localeCompare(a));
    setMesesDisponiveis(novosMeses);
    handleMesSelecionadoChange(comp);
    setAddMesModal(false);
  };

  // ── Total investido acumulado (wallet transactions) ──────────────────────
  useEffect(() => {
    const comp = mesSelecionado || competenciaHoje();
    api.get(`/wallet/total-investido?ate=${comp}`)
      .then(res => setTotalInvestido(Number(res.data?.total || 0)))
      .catch(err => {
        console.error('[Dashboard] Erro ao buscar total investido:', err?.message);
      });
  }, [transactions, mesSelecionado]);

  // ── Portfólio + cofrinhos (/investments — aba Investimentos) ─────────────
  // Os saldos de ativos/cofrinhos ("goals") são derivados do ledger no backend
  // (recalcularSaldoDestino). Por isso, além de montar/voltar à aba, é preciso
  // re-buscar após cada aporte feito aqui no Dashboard — senão o painel exibe o
  // saldo do destino desatualizado (integração Investimentos ↔ goals).
  const refetchPatrimonio = useCallback(() => {
    listarInvestimentos()
      .then(res => {
        const total = (res.investimentos || [])
          .reduce((sum, inv) => sum + Number(inv.valor || 0) + Number(inv.rendimento || 0), 0);
        setPortfolioTotal(total);
      })
      .catch(() => {});
    listarCofrinhos()
      .then(res => {
        const total = (res.cofrinhos || [])
          .reduce((sum, c) => sum + Number(c.atual || 0), 0);
        setCofrinhoTotal(total);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    refetchPatrimonio();
    document.addEventListener('visibilitychange', refetchPatrimonio);
    return () => document.removeEventListener('visibilitychange', refetchPatrimonio);
  }, [refetchPatrimonio]);

  // ── Config da meta de investimento mensal (renda × percentual) ────────────
  // Recarrega ao montar e ao voltar para a aba, pois a renda pode ter sido
  // configurada na página Investimentos.
  useEffect(() => {
    const fetchConfig = () => {
      obterConfigInvestimento()
        .then(cfg => setSugestaoMensal(Number(cfg?.sugestaoMensal || 0)))
        .catch(() => {});
    };
    fetchConfig();
    document.addEventListener('visibilitychange', fetchConfig);
    return () => document.removeEventListener('visibilitychange', fetchConfig);
  }, []);

  // ── Migração de importações legadas ──────────────────────────────────────
  const fetchTransactionsByCompetencia = useCallback(async (competencias = []) => {
    const unicas = Array.from(new Set(competencias.filter(Boolean)));
    const respostas = await Promise.all(unicas.map(async (comp) => {
      try {
        const { data } = await api.get(`/wallet/extrato/${comp}`);
        return data?.transacoes || [];
      } catch (error) {
        if (error?.response?.status === 404) return [];
        throw error;
      }
    }));
    return respostas.flat();
  }, []);

  useEffect(() => {
    if (!legacyImportedTransactions.length || migratingLegacyImports) return;
    let cancelled = false;

    const migrar = async () => {
      setMigratingLegacyImports(true);
      try {
        const competenciasLegadas = Array.from(new Set(
          legacyImportedTransactions.map(tx => getTransactionCompetencia(tx)).filter(Boolean),
        ));
        const transacoesServidor = await fetchTransactionsByCompetencia(competenciasLegadas);
        const chavesExistentes = new Set(
          transacoesServidor.map(tx => gerarChaveTransacao({
            data: String(getTransactionRawDate(tx) || '').slice(0, 10),
            valor: tx.valor, descricao: tx.descricao,
          })),
        );
        const payload = legacyImportedTransactions.reduce((acc, tx) => {
          const comp = getTransactionCompetencia(tx);
          if (!comp) return acc;
          const chave = gerarChaveTransacao({
            data: String(getTransactionRawDate(tx) || '').slice(0, 10),
            valor: tx.valor, descricao: tx.descricao,
          });
          if (chavesExistentes.has(chave)) return acc;
          chavesExistentes.add(chave);
          acc.push({
            tipo: tx.tipo, categoria: tx.categoria, valor: Number(tx.valor),
            descricao: tx.descricao, tags: Array.isArray(tx.tags) ? tx.tags : [],
            competencia: comp, data_hora: String(getTransactionRawDate(tx) || '').slice(0, 10),
          });
          return acc;
        }, []);

        if (payload.length) {
          const { data } = await api.post('/wallet/transacoes/importar', { transacoes: payload });
          if (!cancelled) {
            await importTransactionsBatch(data?.transacoes || []);
            clearCache();
            await fetchMesSelecionado({ silent: true, skipCache: true });
            notify(`${payload.length} transações antigas foram migradas para o banco.`);
          }
        }
        if (!cancelled) clearLegacyImportedTransactions();
      } catch {
        if (!cancelled) notify('Não foi possível migrar importações antigas para o banco', 'error');
      } finally {
        if (!cancelled) setMigratingLegacyImports(false);
      }
    };

    migrar();
    return () => { cancelled = true; };
  }, [
    clearLegacyImportedTransactions, fetchMesSelecionado, fetchTransactionsByCompetencia,
    importTransactionsBatch, legacyImportedTransactions, mesSelecionado, migratingLegacyImports, notify,
  ]);

  // ── Import de extrato PDF ─────────────────────────────────────────────────
  const closeImportModal = () => { setImportModal(false); setImportData(EMPTY_IMPORT_STATE); setImportDestinos({}); };

  const handleImportFile = async (file) => {
    setImportingExtract(true);
    try {
      const textoExtraido = await extractTextFromPdf(file);
      const parsed = await parseBankStatement(textoExtraido);
      const transacoesPreparadas = prepararTransacoesImportadas(parsed.transacoes);

      if (!transacoesPreparadas.length) throw new Error('Nenhuma transação identificada neste extrato');

      const competenciasExtrato = Array.from(new Set(
        transacoesPreparadas.map(tx => tx.data?.slice(0, 7)).filter(Boolean),
      ));
      const transacoesServidor = await fetchTransactionsByCompetencia(competenciasExtrato);
      const chavesExistentes = new Set([
        ...transacoesServidor.map(tx => gerarChaveTransacao({
          data: String(getTransactionRawDate(tx) || '').slice(0, 10),
          valor: tx.valor, descricao: tx.descricao,
        })),
        ...importedKeys,
      ]);
      const chavesNoArquivo = new Set();
      const transacoesComDeduplicacao = transacoesPreparadas.map(tx => {
        const chave = gerarChaveTransacao(tx);
        const duplicada = chavesExistentes.has(chave) || chavesNoArquivo.has(chave);
        chavesNoArquivo.add(chave);
        return { ...tx, duplicada, avisoDuplicata: duplicada ? 'Possível duplicata' : null };
      });

      setImportData({ ...parsed, total_transacoes: transacoesComDeduplicacao.length, transacoes: transacoesComDeduplicacao });
      setImportModal(true);
    } catch (err) {
      notify(mensagemErroImportacao(err, 'Erro ao importar extrato'), 'error');
    } finally {
      setImportingExtract(false);
    }
  };

  const handleImportCategoryChange = (idLocal, categoria) => {
    setImportData(cur => ({ ...cur, transacoes: cur.transacoes.map(tx => tx.idLocal === idLocal ? { ...tx, categoria } : tx) }));
  };
  const handleImportTypeChange = (idLocal, tipo) => {
    setImportData(cur => ({ ...cur, transacoes: cur.transacoes.map(tx => tx.idLocal === idLocal ? { ...tx, tipo } : tx) }));
  };
  const handleToggleImportedSelection = (idLocal) => {
    setImportData(cur => ({ ...cur, transacoes: cur.transacoes.map(tx => tx.idLocal === idLocal ? { ...tx, incluir: !tx.incluir } : tx) }));
  };
  const handleImportDestinoChange = (idLocal, destino) => {
    setImportDestinos(cur => ({ ...cur, [idLocal]: destino }));
  };
  const handleConfirmImport = async () => {
    const selecionadas = importData.transacoes.filter(tx => tx.incluir);
    if (!selecionadas.length) { notify('Selecione ao menos uma transação para importar', 'error'); return; }
    // Decisão #4 / RW-1: toda linha 'Investimentos' exige destino antes de confirmar.
    const semDestino = selecionadas.some(
      tx => tx.categoria === 'Investimentos' && !importDestinos[tx.idLocal],
    );
    if (semDestino) {
      notify('Escolha um destino para cada linha de Investimentos', 'error');
      return;
    }
    setImportingSave(true);
    try {
      const payload = selecionadas.map(tx => ({
        tipo: tx.tipo, categoria: tx.categoria, valor: Number(tx.valor), descricao: tx.descricao,
        tags: Array.isArray(tx.tags) ? tx.tags : [],
        competencia: tx.data?.slice(0, 7) || mesSelecionado || competenciaHoje(), data_hora: tx.data,
        ...(tx.categoria === 'Investimentos' ? (importDestinos[tx.idLocal] || {}) : {}),
      }));
      const { data } = await api.post('/wallet/transacoes/importar', { transacoes: payload });
      const adicionadas = await importTransactionsBatch(data?.transacoes || []);
      addImportedKeys(selecionadas.map(tx => gerarChaveTransacao(tx)));
      closeImportModal();
      clearCache();
      await fetchMesSelecionado({ silent: true, skipCache: true });
      fetchMesesDisponiveis();
      // Linhas de Investimentos no import alteram saldos de cofrinhos/ativos.
      if (selecionadas.some(tx => tx.categoria === 'Investimentos')) refetchPatrimonio();
      notify(`${adicionadas.length} transações importadas com sucesso`);
    } catch (err) {
      notify(mensagemErroImportacao(err, 'Não foi possível salvar as transações importadas'), 'error');
    } finally {
      setImportingSave(false);
    }
  };

  // ── Salvar transação ──────────────────────────────────────────────────────
  const handleSaveTransaction = async () => {
    const desc = txForm.descricao.trim();
    if (!desc) return notify('Informe uma descrição', 'error');
    if (!txForm.valor) return notify('Informe o valor', 'error');
    if (Number(txForm.valor) <= 0) return notify('O valor deve ser maior que zero', 'error');
    // RW-1 / decisão #5: categoria 'Investimentos' exige destino.
    if (txForm.categoria === 'Investimentos' && !txDestino) {
      return notify('Escolha um destino para o investimento', 'error');
    }
    const extra = txForm.categoria === 'Investimentos' ? (txDestino || {}) : {};
    const ok = await addTransaction({ ...txForm, descricao: desc, ...extra });
    if (ok) {
      // Aporte atualiza o saldo do destino (cofrinho/ativo) no backend — re-busca
      // os totais do painel de patrimônio para refletir o novo saldo do "goal".
      if (txForm.categoria === 'Investimentos') refetchPatrimonio();
      setTxModal(false);
      setTxForm({ tipo: 'despesa', valor: '', descricao: '', categoria: 'Alimentação' });
      setTxDestino(null);
    }
  };

  // ── Editar transação ──────────────────────────────────────────────────────
  // Abre o modal pré-preenchido. A data vem como "YYYY-MM-DD" para o input type="date".
  const openEditTransaction = useCallback((tx) => {
    setEditForm({
      categoria: tx.categoria || 'Outros',
      valor: String(tx.valor ?? ''),
      data: String(getTransactionRawDate(tx) || '').slice(0, 10),
    });
    setEditTx(tx);
  }, []);

  const closeEditTransaction = () => setEditTx(null);

  const handleSaveEdit = async () => {
    if (!editForm.valor || Number(editForm.valor) <= 0) return notify('Informe um valor válido', 'error');
    if (!editForm.categoria) return notify('Selecione uma categoria', 'error');
    const changes = {
      categoria: editForm.categoria,
      valor: Number(editForm.valor),
      ...(editForm.data ? { data_hora: editForm.data } : {}),
    };
    const ok = await editTransaction(editTx._id, changes);
    if (ok) closeEditTransaction();
  };

  // ── Investimentos ─────────────────────────────────────────────────────────
  const resetInvestmentForm = () => { setInvestmentForm({ mes: competenciaHoje(), valor: '', descricao: '' }); setInvestDestino(null); };
  const openInvestmentModal = () => { resetInvestmentForm(); setInvestmentModal(true); };
  const handleSaveInvestment = async () => {
    if (!investmentForm.valor || Number(investmentForm.valor) <= 0) {
      notify('Informe um valor válido para o aporte', 'error'); return;
    }
    // RW-1 / decisão #5: aporte agora exige destino concreto (unificação).
    if (!investDestino) {
      notify('Escolha um destino para o aporte', 'error'); return;
    }
    setSavingInvestment(true);
    try {
      await api.post('/wallet/transacao', {
        competencia: investmentForm.mes || competenciaHoje(),
        tipo: 'despesa', categoria: 'Investimentos',
        valor: Number(investmentForm.valor), descricao: investmentForm.descricao || 'Aporte',
        ...investDestino,
      });
      setInvestmentModal(false);
      resetInvestmentForm();
      clearCache();
      await fetchMesSelecionado({ silent: true, skipCache: true });
      fetchMesesDisponiveis();
      refetchPatrimonio();
      notify('Aporte registrado com sucesso!');
    } catch {
      notify('Não foi possível registrar o aporte', 'error');
    } finally {
      setSavingInvestment(false);
    }
  };

  const toggleGastosFixos = useCallback(() => {
    setGastosFixosAberto(prev => {
      const next = !prev;
      try { localStorage.setItem('webwallet_gastosfixos_aberto', String(next)); } catch { /* ignora */ }
      return next;
    });
  }, []);

  const toggleGastosPersonalizados = useCallback(() => {
    setGastosPersonalizadosAberto(prev => {
      const next = !prev;
      try { localStorage.setItem('webwallet_gastospers_aberto', String(next)); } catch { /* ignora */ }
      return next;
    });
  }, []);

  // ── Logout ────────────────────────────────────────────────────────────────
  const handleLogout = () => { logout(); navigate('/login', { replace: true }); };

  // ── Dados derivados ───────────────────────────────────────────────────────
  const mesesEfetivos = useMemo(() => {
    const set = new Set(mesesDisponiveis);
    if (!set.has(mesSelecionado)) return [mesSelecionado, ...mesesDisponiveis].sort((a, b) => b.localeCompare(a));
    return mesesDisponiveis;
  }, [mesesDisponiveis, mesSelecionado]);

  const kpiReceitas = useMemo(
    () => transacoesMes.filter(t => t.tipo === 'receita').reduce((acc, t) => acc + Number(t.valor || 0), 0),
    [transacoesMes],
  );
  const kpiDespesas = useMemo(
    () => transacoesMes.filter(t => t.tipo === 'despesa').reduce((acc, t) => acc + Number(t.valor || 0), 0),
    [transacoesMes],
  );
  const kpiSaldo = Number(resumoMes.saldo_inicial || 0) + kpiReceitas - kpiDespesas;

  // Gasto por categoria — aporte de investimento fica de fora (não é consumo).
  const gastosAtuais = useMemo(() => agregarGastosPorCategoria(transacoesMes), [transacoesMes]);

  // Descarta uma meta de Investimentos porventura salva antes desta regra, para ela não
  // voltar a somar em `totalOrcamento` nem reaparecer como card de categoria.
  const limites = useMemo(() => {
    const result = {};
    Object.entries(metas).forEach(([k, v]) => { if (ehCategoriaDeGasto(k)) result[k] = v; });
    Object.entries(gastosFixosMetas).forEach(([k, v]) => { result[GASTOS_FIXOS_PREFIX + k] = v; });
    return result;
  }, [metas, gastosFixosMetas]);

  const customCatLabels = useMemo(() => new Set(customCats.map(c => c.label)), [customCats]);

  const todasCategorias = Array.from(new Set([
    ...Object.keys(gastosAtuais),
    ...Object.keys(limites),
  ])).filter(c => c !== 'Salário' && c !== 'Receita' && ehCategoriaDeGasto(c) && !String(c).startsWith(GASTOS_FIXOS_PREFIX) && !String(c).startsWith('assinaturas.') && !hiddenCatLabels.includes(c) && !customCatLabels.has(c));

  const gpGastos = useMemo(() => {
    const result = {};
    customCats.forEach(({ label }) => { result[label] = Number(gastosAtuais[label] || 0); });
    return result;
  }, [gastosAtuais, customCats]);

  const gpMetas = useMemo(() => {
    const result = {};
    customCats.forEach(({ label }) => { result[label] = Number(limites[label] || 0); });
    return result;
  }, [limites, customCats]);

  const gpTotalGasto = useMemo(() => Object.values(gpGastos).reduce((a, b) => a + b, 0), [gpGastos]);
  const gpTotalMeta  = useMemo(() => customCats.reduce((acc, { label }) => {
    const m = gpMetas[label]; return m > 0 ? acc + m : acc;
  }, 0), [gpMetas, customCats]);
  const gpTotalPct   = gpTotalMeta > 0 ? (gpTotalGasto / gpTotalMeta) * 100 : -1;

  const gfGastos = useMemo(() => {
    const result = {};
    visibleGastosFix.forEach(({ key }) => { result[key] = Number(gastosAtuais[GASTOS_FIXOS_PREFIX + key] || 0); });
    return result;
  }, [gastosAtuais, visibleGastosFix]);

  const gfMetas = useMemo(() => {
    const result = {};
    visibleGastosFix.forEach(({ key }) => { result[key] = Number(limites[GASTOS_FIXOS_PREFIX + key] || 0); });
    return result;
  }, [limites, visibleGastosFix]);

  const gfTotalGasto = useMemo(() => Object.values(gfGastos).reduce((a, b) => a + b, 0), [gfGastos]);
  const gfTotalMeta  = useMemo(() => visibleGastosFix.reduce((acc, { key }) => {
    const m = gfMetas[key]; return m > 0 ? acc + m : acc;
  }, 0), [gfMetas, visibleGastosFix]);
  const gfTotalPct   = gfTotalMeta > 0 ? (gfTotalGasto / gfTotalMeta) * 100 : -1;

  const totalOrcamento = Object.values(limites).reduce((a, b) => a + Number(b), 0);

  // Despesa que o orçamento cobre: exclui aportes. `kpiDespesas` (KPI e saldo) continua
  // sendo a saída de caixa total, senão `saldo_inicial + receitas − despesas` deixaria de
  // fechar com o resumo do backend.
  const despesasOrcamento = useMemo(() => somarDespesasOrcaveis(transacoesMes), [transacoesMes]);

  const acima = totalOrcamento > 0 && despesasOrcamento > totalOrcamento;

  // Aporte líquido do mês pela regra única do ledger (despesa entra, receita é saque).
  // Mesma função usada pela aba Investimentos — as duas telas não podem divergir.
  const aporteMesSelecionado = useMemo(() => somarAportes(transacoesMes), [transacoesMes]);

  // ── Auto-abertura acordeão se alerta ─────────────────────────────────────
  useEffect(() => {
    const alerta = visibleGastosFix.some(({ key }) => {
      const meta = gfMetas[key];
      if (meta <= 0) return false;
      return (gfGastos[key] / meta) * 100 >= 85;
    });
    if (alerta) {
      setGastosFixosAberto(true);
      try { localStorage.setItem('webwallet_gastosfixos_aberto', 'true'); } catch { /* ignora */ }
    }
  }, [gfGastos, gfMetas]);

  useEffect(() => {
    const alerta = customCats.some(({ label }) => {
      const meta = gpMetas[label];
      if (!meta || meta <= 0) return false;
      return (gpGastos[label] / meta) * 100 >= 85;
    });
    if (alerta) {
      setGastosPersonalizadosAberto(true);
      try { localStorage.setItem('webwallet_gastospers_aberto', 'true'); } catch { /* ignora */ }
    }
  }, [gpGastos, gpMetas, customCats]);

  // ── Scroll reveal ─────────────────────────────────────────────────────────
  const [refKpi, visKpi]   = useScrollReveal();
  const [refInv, visInv]   = useScrollReveal();
  const [refGoal, visGoal] = useScrollReveal();
  const [refSub, visSub]   = useScrollReveal();
  const [refTx, visTx]     = useScrollReveal();

  // ── Contadores animados ───────────────────────────────────────────────────
  const animReceitas = useCountUp(kpiReceitas);
  const animDespesas = useCountUp(kpiDespesas);
  const animSaldo    = useCountUp(kpiSaldo);

  // ── Loading skeleton ─────────────────────────────────────────────────────
  if (loading) return (
    <AppContainer $dark={isDark}>
      <MainContent style={{ width: '100%' }}>
        <ContentArea>
          <ContentWrapper>
            <KpiGrid>
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
            </KpiGrid>
            <SkeletonPanel />
            <SkeletonPanel style={{ height: '22rem' }} />
          </ContentWrapper>
        </ContentArea>
      </MainContent>
    </AppContainer>
  );

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <AppContainer id="dashboard-root" $dark={isDark}>

      <MobileOverlay $visible={sidebarOpen} onClick={() => setSidebarOpen(false)} />

      {/* Toast */}
      {toast.show && (
        <ToastContainer>
          <Toast $type={toast.type}>
            {toast.type === 'error' ? <AlertTriangle size={16} /> : <CheckCircle size={16} />}
            {toast.message}
          </Toast>
        </ToastContainer>
      )}

      {/* Modal: adicionar mês */}
      {addMesModal && (
        <ModalOverlay onClick={e => e.target === e.currentTarget && setAddMesModal(false)}>
          <ModalContent $sm>
            <ModalHeader>
              <h3>Adicionar mês</h3>
              <button onClick={() => setAddMesModal(false)}><X size={18} /></button>
            </ModalHeader>
            <FormGroup>
              <label>Mês</label>
              <select value={addMesForm.mes} onChange={e => setAddMesForm(f => ({ ...f, mes: Number(e.target.value) }))}>
                {Array.from({ length: 12 }, (_, i) => i + 1).map(m => {
                  const nome = new Intl.DateTimeFormat('pt-BR', { month: 'long' }).format(new Date(2000, m - 1, 1));
                  return <option key={m} value={m}>{nome.charAt(0).toUpperCase() + nome.slice(1)}</option>;
                })}
              </select>
            </FormGroup>
            <FormGroup>
              <label>Ano</label>
              <input type="number" value={addMesForm.ano} min={2000} max={new Date().getFullYear()}
                onChange={e => setAddMesForm(f => ({ ...f, ano: Number(e.target.value) }))} />
            </FormGroup>
            <ModalFooter>
              <button className="cancel" onClick={() => setAddMesModal(false)}>Cancelar</button>
              <button className="save" onClick={handleAddMes}>Confirmar</button>
            </ModalFooter>
          </ModalContent>
        </ModalOverlay>
      )}

      {/* Modal: confirmar exclusão simples */}
      {delConfirm.open && delConfirm.mode === 'single' && (
        <DeleteModal
          onConfirm={confirmDelete}
          onCancel={cancelDelete}
        />
      )}

      {/* Modal: confirmar exclusão em massa */}
      {delConfirm.open && delConfirm.mode === 'all' && (
        <ConfirmActionModal
          title="Excluir todas as transações"
          message={`Tem certeza que deseja excluir todas as ${delConfirm.count} transações deste mês?`}
          confirmLabel="Excluir tudo"
          onConfirm={confirmDeleteAll}
          onCancel={cancelDelete}
        />
      )}

      {/* Modal: nova transação */}
      {txModal && (
        <ModalOverlay onClick={e => { if (e.target === e.currentTarget) { setTxModal(false); setTxDestino(null); } }}>
          <ModalContent>
            <ModalHeader>
              <h3>Nova Transação</h3>
              <button onClick={() => { setTxModal(false); setTxDestino(null); }}><X size={18} /></button>
            </ModalHeader>
            <FormGroup>
              <label htmlFor="tx-tipo">Tipo</label>
              <select id="tx-tipo" aria-label="Tipo da transação" value={txForm.tipo} onChange={e => setTxForm({ ...txForm, tipo: e.target.value })}>
                <option value="despesa">Despesa</option>
                <option value="receita">Receita</option>
              </select>
            </FormGroup>
            <FormGroup>
              <label htmlFor="tx-desc">Descrição</label>
              <input id="tx-desc" autoFocus type="text" placeholder="Ex: Conta de Luz" aria-label="Descrição da transação"
                value={txForm.descricao} onChange={e => setTxForm({ ...txForm, descricao: e.target.value })} />
            </FormGroup>
            <FormGroup>
              <label htmlFor="tx-valor">Valor (R$)</label>
              <input id="tx-valor" type="number" min="0.01" step="0.01" placeholder="0,00" aria-label="Valor em reais"
                value={txForm.valor} onChange={e => setTxForm({ ...txForm, valor: e.target.value })} />
            </FormGroup>
            <FormGroup>
              <label htmlFor="tx-cat">Categoria</label>
              <select id="tx-cat" aria-label="Categoria da transação" value={txForm.categoria}
                onChange={e => {
                  const categoria = e.target.value;
                  setTxForm({ ...txForm, categoria });
                  if (categoria !== 'Investimentos') setTxDestino(null);
                }}>
                {visibleCats.filter(c => !customCatLabels.has(c)).map(c => <option key={c} value={c}>{visibleCatIcons[c]} {c}</option>)}
                {visibleGastosFix.length > 0 && (
                  <optgroup label="── Gastos Fixos ──">
                    {visibleGastosFix.map(({ key, label, icon }) => (
                      <option key={key} value={GASTOS_FIXOS_PREFIX + key}>{icon} {label}</option>
                    ))}
                  </optgroup>
                )}
                {customCats.length > 0 && (
                  <optgroup label="── Gastos Personalizados ──">
                    {customCats.map(({ label, icon }) => (
                      <option key={label} value={label}>{icon} {label}</option>
                    ))}
                  </optgroup>
                )}
              </select>
            </FormGroup>
            {/* Roteamento de aporte — destino obrigatório quando categoria é Investimentos (RW-1) */}
            {txForm.categoria === 'Investimentos' && (
              <FormGroup>
                <SeletorDestinoInvestimento value={txDestino} onChange={setTxDestino} />
              </FormGroup>
            )}
            <ModalFooter>
              <button className="cancel" onClick={() => { setTxModal(false); setTxDestino(null); }} disabled={saving}>Cancelar</button>
              <button className="save" onClick={handleSaveTransaction} disabled={saving}>
                {saving ? 'Salvando...' : 'Salvar'}
              </button>
            </ModalFooter>
          </ModalContent>
        </ModalOverlay>
      )}

      {/* Modal: editar transação */}
      {editTx && (
        <ModalOverlay onClick={e => e.target === e.currentTarget && closeEditTransaction()}>
          <ModalContent>
            <ModalHeader>
              <h3>Editar Transação</h3>
              <button onClick={closeEditTransaction}><X size={18} /></button>
            </ModalHeader>
            <FormGroup>
              <label htmlFor="edit-desc">Descrição</label>
              <input id="edit-desc" type="text" value={editTx.descricao || ''} disabled aria-label="Descrição da transação (não editável)" />
            </FormGroup>
            <FormGroup>
              <label htmlFor="edit-data">Data</label>
              <input id="edit-data" type="date" aria-label="Data da transação"
                value={editForm.data} onChange={e => setEditForm({ ...editForm, data: e.target.value })} />
            </FormGroup>
            <FormGroup>
              <label htmlFor="edit-valor">Valor (R$)</label>
              <input id="edit-valor" type="number" min="0.01" step="0.01" placeholder="0,00" aria-label="Valor em reais"
                value={editForm.valor} onChange={e => setEditForm({ ...editForm, valor: e.target.value })} />
            </FormGroup>
            <FormGroup>
              <label htmlFor="edit-cat">Categoria</label>
              <select id="edit-cat" aria-label="Categoria da transação" value={editForm.categoria} onChange={e => setEditForm({ ...editForm, categoria: e.target.value })}>
                {/* Preserva a categoria atual quando ela não está nas opções padrão (ex.: assinaturas.* ou custom removida) */}
                {!(
                  visibleCats.filter(c => !customCatLabels.has(c)).includes(editForm.categoria) ||
                  visibleGastosFix.some(({ key }) => GASTOS_FIXOS_PREFIX + key === editForm.categoria) ||
                  customCats.some(({ label }) => label === editForm.categoria)
                ) && (
                  <option value={editForm.categoria}>
                    {resolveCatDisplay(editForm.categoria).icon} {resolveCatDisplay(editForm.categoria).label}
                  </option>
                )}
                {visibleCats.filter(c => !customCatLabels.has(c)).map(c => <option key={c} value={c}>{visibleCatIcons[c]} {c}</option>)}
                {visibleGastosFix.length > 0 && (
                  <optgroup label="── Gastos Fixos ──">
                    {visibleGastosFix.map(({ key, label, icon }) => (
                      <option key={key} value={GASTOS_FIXOS_PREFIX + key}>{icon} {label}</option>
                    ))}
                  </optgroup>
                )}
                {customCats.length > 0 && (
                  <optgroup label="── Gastos Personalizados ──">
                    {customCats.map(({ label, icon }) => (
                      <option key={label} value={label}>{icon} {label}</option>
                    ))}
                  </optgroup>
                )}
              </select>
            </FormGroup>
            <ModalFooter>
              <button className="cancel" onClick={closeEditTransaction} disabled={saving}>Cancelar</button>
              <button className="save" onClick={handleSaveEdit} disabled={saving}>
                {saving ? 'Salvando...' : 'Salvar'}
              </button>
            </ModalFooter>
          </ModalContent>
        </ModalOverlay>
      )}

      {/* Modal: registrar aporte */}
      {investmentModal && (
        <ModalOverlay onClick={e => { if (e.target === e.currentTarget) { setInvestmentModal(false); resetInvestmentForm(); } }}>
          <ModalContent $sm>
            <ModalHeader>
              <h3>Registrar aporte</h3>
              <button onClick={() => { setInvestmentModal(false); resetInvestmentForm(); }}><X size={18} /></button>
            </ModalHeader>
            <FormGroup>
              <label htmlFor="inv-mes">Mês/Ano</label>
              <input id="inv-mes" type="month" aria-label="Mês e ano do aporte" value={investmentForm.mes}
                onChange={e => setInvestmentForm({ ...investmentForm, mes: e.target.value })} />
            </FormGroup>
            <FormGroup>
              <label htmlFor="inv-valor">Valor</label>
              <input id="inv-valor" type="number" min="0.01" step="0.01" placeholder="0,00" aria-label="Valor do aporte em reais"
                value={investmentForm.valor}
                onChange={e => setInvestmentForm({ ...investmentForm, valor: e.target.value })} />
            </FormGroup>
            <FormGroup>
              <label htmlFor="inv-desc">Descrição</label>
              <input id="inv-desc" type="text" placeholder="Ex: CDB, Ações" aria-label="Descrição do aporte"
                value={investmentForm.descricao}
                onChange={e => setInvestmentForm({ ...investmentForm, descricao: e.target.value })} />
            </FormGroup>
            {/* Destino obrigatório do aporte (RW-1 / decisão #5) */}
            <FormGroup>
              <SeletorDestinoInvestimento value={investDestino} onChange={setInvestDestino} />
            </FormGroup>
            <ModalFooter>
              <button className="cancel" onClick={() => { setInvestmentModal(false); resetInvestmentForm(); }} disabled={savingInvestment}>Cancelar</button>
              <button className="save" onClick={handleSaveInvestment} disabled={savingInvestment}>
                {savingInvestment ? 'Salvando...' : 'Salvar'}
              </button>
            </ModalFooter>
          </ModalContent>
        </ModalOverlay>
      )}

      {/* Assistente IA — desativado temporariamente */}

      {/* Import Modal */}
      <ImportModal
        open={importModal} parsedData={importData} categories={CATEGORIAS_IMPORTACAO}
        saving={importingSave} onClose={closeImportModal} onConfirm={handleConfirmImport}
        onChangeCategory={handleImportCategoryChange} onChangeType={handleImportTypeChange}
        onToggleInclude={handleToggleImportedSelection}
        destinos={importDestinos} onChangeDestino={handleImportDestinoChange}
      />

      {/* Sidebar */}
      <Sidebar $open={sidebarOpen}>
        <LogoArea><Wallet size={22} /> Waltrix</LogoArea>
        <NavMenu>
          <ActiveBar $index={activeIndex} />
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
          <ThemeToggleBox onClick={toggleTheme} title="Alternar tema" $dark={isDark}>
            <ThemeToggleMeta>
              {isDark ? <Moon size={18} color="#93c5fd" /> : <SunMedium size={18} color="#059669" />}
              <div>
                <strong>Mode</strong>
                <span>{isDark ? 'Dark Mode' : 'Light Mode'}</span>
              </div>
            </ThemeToggleMeta>
            <SwitchTrack $on={isDark} $dark={isDark}>
              <SwitchThumb $on={isDark}>
                {isDark ? <Moon size={12} /> : <SunMedium size={12} />}
              </SwitchThumb>
            </SwitchTrack>
          </ThemeToggleBox>
          <LogoutButton onClick={handleLogout} title="Sair">
            <LogOut size={18} /> Sair
          </LogoutButton>
        </SidebarFooter>
      </Sidebar>

      {/* Main */}
      <MainContent>
        <DashboardHeader
          mesSelecionado={mesSelecionado}
          mesesEfetivos={mesesEfetivos}
          ehMesAtual={ehMesAtual}
          isDark={isDark}
          onMesChange={handleHeaderMesChange}
          importingExtract={importingExtract}
          onImportFile={handleImportFile}
          onError={(msg) => notify(msg, 'error')}
          onAddTransaction={() => setTxModal(true)}
          onMenuToggle={() => setSidebarOpen(prev => !prev)}
        />

        <ContentArea>
          <FadeWrapper $fading={fading}>
          <ContentWrapper>

            {/* KPI cards — ref no KpiGrid para não acumular opacity com os filhos */}
            <KpiGrid ref={refKpi}>
              <RevealSection $visible={visKpi} $delay={0}>
                <KpiCard $dark={isDark}>
                  <KpiHeader>
                    <h3>Receitas</h3>
                    <IconBox $t="in"><ArrowUpCircle size={18} /></IconBox>
                  </KpiHeader>
                  <KpiVal>R$ {fmt(animReceitas)}</KpiVal>
                </KpiCard>
              </RevealSection>
              <RevealSection $visible={visKpi} $delay={80}>
                <KpiCard $dark={isDark}>
                  <KpiHeader>
                    <h3>Despesas</h3>
                    <IconBox $t="out"><ArrowDownCircle size={18} /></IconBox>
                  </KpiHeader>
                  <KpiVal>R$ {fmt(animDespesas)}</KpiVal>
                  {aporteMesSelecionado > 0 && (
                    <KpiHint>
                      Inclui R$ {fmt(aporteMesSelecionado)} em aportes, que não entram no orçamento.
                    </KpiHint>
                  )}
                </KpiCard>
              </RevealSection>
              <RevealSection $visible={visKpi} $delay={160}>
                <HighlightCard $dark={isDark}>
                  <HiHeader>
                    <h3>Saldo do Mês</h3>
                    <IconBox $t="bal"><Wallet size={18} /></IconBox>
                  </HiHeader>
                  <HiVal>R$ {fmt(animSaldo)}</HiVal>
                </HighlightCard>
              </RevealSection>
            </KpiGrid>

            {/* Investimentos */}
            <RevealSection ref={refInv} $visible={visInv} $delay={40}>
              <InvestmentPanel
                totalInvestido={totalInvestido}
                portfolioTotal={portfolioTotal}
                cofrinhoTotal={cofrinhoTotal}
                aporteMesSelecionado={aporteMesSelecionado}
                ehMesAtual={ehMesAtual}
                onRegisterAporte={openInvestmentModal}
              />
            </RevealSection>

            {/* Orçamento + categorias */}
            <RevealSection ref={refGoal} $visible={visGoal} $delay={40}>
              <GoalCards
                totalDespesas={despesasOrcamento}
                totalOrcamento={totalOrcamento}
                acima={acima}
                todasCategorias={todasCategorias}
                gastosAtuais={gastosAtuais}
                limites={limites}
                mesSelecionado={mesSelecionado}
                notify={notify}
                gastosFixosAberto={gastosFixosAberto}
                toggleGastosFixos={toggleGastosFixos}
                gfGastos={gfGastos}
                gfMetas={gfMetas}
                gfTotalGasto={gfTotalGasto}
                gfTotalMeta={gfTotalMeta}
                gfTotalPct={gfTotalPct}
                gastosPersonalizadosAberto={gastosPersonalizadosAberto}
                toggleGastosPersonalizados={toggleGastosPersonalizados}
                gpGastos={gpGastos}
                gpMetas={gpMetas}
                gpTotalGasto={gpTotalGasto}
                gpTotalMeta={gpTotalMeta}
                gpTotalPct={gpTotalPct}
                onLimitesUpdated={clearCache}
              />
            </RevealSection>

            {/* Meta de investimento mensal — semântica de cores invertida (RM-4) */}
            <RevealSection $visible={visGoal} $delay={80}>
              <MetaInvestimentoCard
                aportadoNoMes={aporteMesSelecionado}
                sugestaoMensal={sugestaoMensal}
                onConfigurarRenda={() => navigate('/investimentos')}
              />
            </RevealSection>

            {/* Assinaturas recorrentes */}
            <RevealSection ref={refSub} $visible={visSub} $delay={40}>
              <SubscriptionPanel notify={notify} />
            </RevealSection>

            {/* Tabela de transações — key={labelMes} reseta filtros/paginação ao trocar de mês */}
            <RevealSection ref={refTx} $visible={visTx} $delay={40}>
              <TransactionList
                key={labelMes}
                transacoesMes={transacoesMes}
                loadingMes={loadingMes}
                labelMes={labelMes}
                highlightedIds={highlightedIds}
                onEdit={openEditTransaction}
                onDelete={requestDelete}
                onDeleteAll={requestDeleteAll}
                onAddFirst={() => setTxModal(true)}
              />
            </RevealSection>

          </ContentWrapper>
          </FadeWrapper>
        </ContentArea>
      </MainContent>

      {/* Bottom Nav — mobile only */}
      <BottomNavBar $dark={isDark}>
        {NAV_ITEMS.map(item => (
          <BottomNavItem
            key={item.id}
            $active={activeTab === item.id}
            onClick={() => navigate(item.path)}
            aria-label={item.label}
          >
            <item.icon size={20} />
            <span>{item.label}</span>
          </BottomNavItem>
        ))}
      </BottomNavBar>
    </AppContainer>
  );
}

export default function Dashboard() {
  return <DashboardContent />;
}
