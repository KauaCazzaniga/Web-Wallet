// Componente: Investimentos
// Responsabilidade: shell da aba Investimentos — navegação, estado, chamadas de API e
//   composição dos blocos. Toda a apresentação vive em `components/investimentos/*`.
// Depende de: AuthContext, ThemeContext, services/investments, utils/aportes,
//   components/investimentos/*, motion/Reveal

import React, { useState, useContext, useEffect, useCallback } from 'react';
import styled from 'styled-components';
import { useNavigate, useLocation } from 'react-router-dom';
import { AuthContext } from '../contexts/AuthContext';
import { ThemeContext } from '../contexts/ThemeContext';
import {
  Home, TrendingUp, FileText, Settings, LogOut,
  Moon, SunMedium, X, Wallet, CheckCircle, Menu,
} from 'lucide-react';
import {
  listarInvestimentos, criarInvestimento, atualizarInvestimento, removerInvestimento,
  obterConfigInvestimento, salvarConfigInvestimento,
  aportarAtivo, obterAportesPorCompetencia,
} from '../services/investments';
import { derivarEvolucaoAportes, MESES_EVOLUCAO } from '../utils/aportes';
import { APORTE_ATIVO_PAUSADO, MOTIVO_APORTE_PAUSADO, MOTIVO_EVOLUCAO_OCULTA } from '../constants/investimentos';
import { competenciaHoje } from '../components/dashboard/dashboardUtils';
import AvisoFalha from '../components/ui/AvisoFalha';
import Reveal from '../motion/Reveal';
import { DUR_CSS, EASE_CSS } from '../motion/tokens';
import EvolucaoPatrimonialChart from '../components/investimentos/EvolucaoPatrimonialChart';
import InvestimentosKpis from '../components/investimentos/InvestimentosKpis';
import MetaInvestimentoPanel from '../components/investimentos/MetaInvestimentoPanel';
import CarteiraPanel from '../components/investimentos/CarteiraPanel';
import ModalInvestimento from '../components/investimentos/modals/ModalInvestimento';
import ModalAporte from '../components/investimentos/modals/ModalAporte';
import ModalConfirmacao from '../components/investimentos/modals/ModalConfirmacao';
import { Spinner, LoadingBox } from '../components/investimentos/investimentosStyles';

// ─────────────────────────────────────────────────────────────
// APP CONTAINER + CSS VARIABLES
// ─────────────────────────────────────────────────────────────

const NotaEvolucao = styled.p`
  margin: 0; padding: 0.85rem 1rem; border-radius: 0.75rem;
  border: 1px solid var(--dash-border); color: var(--dash-muted);
  font-size: 0.875rem; line-height: 1.5;
`;

const AppContainer = styled.div`
  min-height: 100vh; display: flex;
  font-family: "Outfit", "Nunito", sans-serif; color: var(--dash-heading);
  background: ${p => p.$dark
    ? 'radial-gradient(ellipse at 12% 18%, rgba(96,165,250,0.10), transparent 36%), radial-gradient(ellipse at 88% 72%, rgba(59,130,246,0.06), transparent 32%), linear-gradient(180deg, #000000 0%, #02030a 45%, #000000 100%)'
    : '#ffffff'};

  --dash-shell:          ${p => p.$dark ? 'rgba(0,0,0,0.98)'      : '#ffffff'};
  --dash-surface:        ${p => p.$dark ? 'rgba(5,5,12,0.92)'     : '#ffffff'};
  --dash-surface-muted:  ${p => p.$dark ? 'rgba(8,8,18,0.90)'     : '#f8fafc'};
  --dash-border:         ${p => p.$dark ? 'rgba(96,165,250,0.14)' : '#e2e8f0'};
  --dash-border-strong:  ${p => p.$dark ? 'rgba(96,165,250,0.28)' : '#cbd5e1'};
  --dash-heading:        ${p => p.$dark ? '#eff6ff'   : '#0f172a'};
  --dash-text:           ${p => p.$dark ? '#bfdbfe'   : '#334155'};
  --dash-muted:          ${p => p.$dark ? '#7aaacf'   : '#64748b'};
  --dash-muted-strong:   ${p => p.$dark ? '#93c5fd'   : '#475569'};
  --dash-primary:        ${p => p.$dark ? '#60a5fa'   : '#2563eb'};
  --dash-primary-strong: ${p => p.$dark ? '#3b82f6'   : '#1d4ed8'};
  --dash-primary-soft:   ${p => p.$dark ? 'rgba(96,165,250,0.16)' : '#eff6ff'};
  --dash-input-bg:       ${p => p.$dark ? 'rgba(3,7,18,0.95)'     : '#f8fafc'};
  --dash-table-head:     ${p => p.$dark ? 'rgba(5,11,26,0.92)'    : '#f1f5f9'};
  --btn-bg:              ${p => p.$dark ? 'linear-gradient(135deg,#2563eb 0%,#60a5fa 100%)' : 'linear-gradient(135deg,#dbeafe 0%,#bfdbfe 100%)'};
  --btn-text:            ${p => p.$dark ? '#ffffff' : '#1e40af'};
  --btn-border:          ${p => p.$dark ? 'transparent' : 'rgba(147,197,253,0.6)'};
  --btn-shadow:          ${p => p.$dark ? '0 4px 18px rgba(59,130,246,0.40)' : '0 4px 14px rgba(96,165,250,0.18)'};
  --btn-hover-shadow:    ${p => p.$dark ? '0 8px 26px rgba(59,130,246,0.52)' : '0 6px 20px rgba(96,165,250,0.28)'};
  --dash-danger-soft:    ${p => p.$dark ? 'rgba(127,29,29,0.3)'   : '#fef2f2'};
  --dash-danger-border:  ${p => p.$dark ? 'rgba(248,113,113,0.34)': '#fecaca'};
  --dash-shadow:         ${p => p.$dark ? '0 18px 40px rgba(0,4,16,0.55)'  : '0 16px 36px rgba(6,78,59,0.08)'};
  --dash-soft-shadow:    ${p => p.$dark ? '0 10px 28px rgba(0,4,16,0.40)'  : '0 10px 28px rgba(6,78,59,0.05)'};
`;

// ─────────────────────────────────────────────────────────────
// SIDEBAR (shell duplicado entre as 4 páginas — dívida conhecida, item de roadmap)
// ─────────────────────────────────────────────────────────────

const Sidebar = styled.aside`
  width: 240px; background: var(--dash-shell); border-right: 1px solid var(--dash-border);
  display: flex; flex-direction: column; padding: 1.5rem 0; flex-shrink: 0;
  backdrop-filter: blur(18px);
  position: sticky; top: 0; height: 100vh; overflow-y: auto; align-self: flex-start;
  @media (max-width: 768px) {
    position: fixed; top: 0; left: 0; height: 100vh; z-index: 400; overflow-y: auto;
    transform: ${p => p.$open ? 'translateX(0)' : 'translateX(-100%)'};
    transition: transform ${DUR_CSS.base} ${EASE_CSS.out};
    box-shadow: ${p => p.$open ? '4px 0 32px rgba(0,0,0,0.35)' : 'none'};
  }
  @media (prefers-reduced-motion: reduce) { transition: none; }
`;
const MobileOverlay = styled.div`
  display: none;
  @media (max-width: 768px) {
    display: ${p => p.$visible ? 'block' : 'none'};
    position: fixed; inset: 0;
    background: rgba(0,0,0,0.5); z-index: 399; backdrop-filter: blur(2px);
  }
`;
const LogoArea = styled.div`
  display: flex; align-items: center; gap: 0.5rem; padding: 0 1.5rem;
  font-size: 1.25rem; font-weight: 700; color: var(--dash-primary); margin-bottom: 2rem;
`;
const NavMenu = styled.nav`
  flex: 1; padding: 0 0.75rem; display: flex; flex-direction: column; gap: 0.25rem; position: relative;
`;
const NavItem = styled.button`
  display: flex; align-items: center; gap: 0.75rem; padding: 0.72rem 1rem;
  border: none; border-radius: 0.75rem; cursor: pointer; font-family: inherit;
  transition: background ${DUR_CSS.fast} ${EASE_CSS.out}, box-shadow ${DUR_CSS.fast} ${EASE_CSS.out}, color ${DUR_CSS.fast} ${EASE_CSS.out};
  width: 100%; text-align: left; font-size: 0.875rem; flex-shrink: 0;
  background: ${p => p.$active ? 'var(--dash-primary-soft)' : 'transparent'};
  color:      ${p => p.$active ? 'var(--dash-primary)'      : 'var(--dash-muted)'};
  font-weight:${p => p.$active ? '600' : '400'};
  box-shadow: ${p => p.$active
    ? 'inset 0 0 0 1px var(--dash-border-strong), 0 4px 18px rgba(96,165,250,0.13)'
    : 'none'};
  &:hover { background: ${p => p.$active ? 'var(--dash-primary-soft)' : 'var(--dash-surface-muted)'}; }
  svg { transition: transform ${DUR_CSS.fast} ${EASE_CSS.out}; flex-shrink: 0;
    ${p => p.$active ? 'transform: scale(1.1);' : ''}
  }
  &:hover:not([disabled]) svg { transform: ${p => p.$active ? 'scale(1.1)' : 'translateX(2px) scale(1.08)'}; }
  @media (prefers-reduced-motion: reduce) { transition: none; svg { transition: none; } }
`;
const SidebarFooter = styled.div`
  padding: 1rem 0.75rem 0; margin-top: auto; display: grid; gap: 0.75rem;
`;
const LogoutButton = styled.button`
  display: flex; align-items: center; gap: 0.75rem; width: 100%;
  padding: 0.8rem 1rem; border: none; border-radius: 0.75rem; font-family: inherit;
  background: var(--dash-danger-soft); color: #ef4444; cursor: pointer;
  font-size: 0.9rem; font-weight: 600; text-align: left;
  transition: filter ${DUR_CSS.fast} ${EASE_CSS.out};
  box-shadow: inset 0 0 0 1px var(--dash-danger-border);
  &:hover { filter: brightness(1.05); }
`;
const ThemeToggleBox = styled.button`
  display: flex; align-items: center; justify-content: space-between; gap: 0.9rem; width: 100%;
  padding: 0.82rem 1rem; border: none; border-radius: 0.95rem; cursor: pointer; font-family: inherit;
  background: ${p => p.$dark ? 'rgba(10,24,44,.85)' : '#ffffff'}; color: var(--dash-heading);
  box-shadow: ${p => p.$dark ? '0 14px 30px rgba(2,12,27,.28)' : '0 16px 28px rgba(15,23,42,.07)'};
  border: 1px solid ${p => p.$dark ? 'rgba(96,165,250,.18)' : '#d1fae5'}; margin-top: 0.65rem;
  transition: transform ${DUR_CSS.base} ${EASE_CSS.out}, box-shadow ${DUR_CSS.base} ${EASE_CSS.out};
  &:hover { transform: translateY(-4px) scale(1.02); filter: brightness(1.05); }
  @media (prefers-reduced-motion: reduce) { transition: none; &:hover { transform: none; } }
`;
const ThemeToggleMeta = styled.div`
  display: flex; align-items: center; gap: 0.75rem;
  span   { display: block; font-size: 0.76rem; color: var(--dash-muted); margin-top: 0.08rem; }
  strong { display: block; font-size: 0.9rem; }
`;
const SwitchTrack = styled.div`
  width: 3rem; height: 1.65rem; border-radius: 999px; position: relative;
  background: ${p => p.$on ? 'linear-gradient(135deg,#93c5fd,#60a5fa)' : (p.$dark ? 'rgba(8,18,40,.9)' : '#d1fae5')};
  transition: background ${DUR_CSS.base} ${EASE_CSS.out};
`;
const SwitchThumb = styled.div`
  position: absolute; top: 0.17rem; left: ${p => p.$on ? '1.52rem' : '0.17rem'};
  width: 1.3rem; height: 1.3rem; border-radius: 999px; background: #fff;
  display: grid; place-items: center; color: ${p => p.$on ? '#2563eb' : '#64748b'};
  transition: left ${DUR_CSS.base} ${EASE_CSS.out}; box-shadow: 0 4px 10px rgba(15,23,42,0.18);
  @media (prefers-reduced-motion: reduce) { transition: none; }
`;
const ActiveBar = styled.div`
  position: absolute; left: 0; width: 3px; height: 2.6rem;
  border-radius: 0 6px 6px 0;
  background: linear-gradient(180deg, #bfdbfe 0%, #60a5fa 100%);
  box-shadow: 0 0 20px rgba(96, 165, 250, 0.65), 0 0 8px rgba(59, 130, 246, 0.4);
  transition: top ${DUR_CSS.base} ${EASE_CSS.out}, opacity ${DUR_CSS.fast} ${EASE_CSS.out};
  top: ${p => p.$index * (2.6 + 0.25)}rem;
  opacity: ${p => p.$index >= 0 ? 1 : 0};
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
    border-top: 1px solid var(--dash-border);
    padding-bottom: env(safe-area-inset-bottom, 0px);
  }
`;
const BottomNavItem = styled.button`
  flex: 1; display: flex; flex-direction: column;
  align-items: center; justify-content: center; gap: 3px;
  padding: 0.75rem 0; border: none; background: transparent; font-family: inherit;
  color: ${p => p.$active ? 'var(--dash-primary)' : 'var(--dash-muted)'};
  font-size: 0.6rem; font-weight: ${p => p.$active ? '600' : '400'};
  cursor: pointer; transition: color ${DUR_CSS.fast} ${EASE_CSS.out};
  svg { transition: transform ${DUR_CSS.tap} ${EASE_CSS.out}; }
  &:active svg { transform: scale(0.88); }
  @media (prefers-reduced-motion: reduce) { transition: none; svg { transition: none; } }
`;

const INV_NAV_ITEMS = [
  { id: 'dashboard', icon: Home,       label: 'Dashboard',     path: '/dashboard' },
  { id: 'invest',   icon: TrendingUp,  label: 'Investimentos', path: '/investimentos' },
  { id: 'reports',  icon: FileText,    label: 'Relatórios',    path: '/relatorios' },
  { id: 'settings', icon: Settings,    label: 'Configurações', path: '/configuracoes' },
];

// ─────────────────────────────────────────────────────────────
// LAYOUT PRINCIPAL
// ─────────────────────────────────────────────────────────────

const MainContent = styled.main`flex: 1; display: flex; flex-direction: column; overflow: hidden; min-width: 0;`;
const TopBar = styled.header`
  min-height: 64px; padding: 0 1.75rem; border-bottom: 1px solid var(--dash-border);
  background: var(--dash-shell); backdrop-filter: blur(18px);
  display: flex; align-items: center; justify-content: space-between;
  flex-shrink: 0;
  @media (max-width: 768px) { padding: 0.75rem 1rem; }
`;
const TopBarLeft = styled.div`display: flex; align-items: center; gap: 0.75rem;`;
const MobileMenuBtn = styled.button`
  display: none;
  @media (max-width: 768px) {
    display: flex; align-items: center; justify-content: center;
    background: none; border: none; cursor: pointer;
    color: var(--dash-muted); padding: 0.25rem;
  }
`;
const PageTitle = styled.div`
  h1 { font-size: 1.125rem; font-weight: 700; color: var(--dash-heading); }
  p  { font-size: 0.8rem; color: var(--dash-muted); margin-top: 0.1rem; }
`;
const ContentArea = styled.div`
  flex: 1; padding: 1.75rem; overflow-y: auto;
  @media (max-width: 768px) {
    padding: 1rem;
    padding-bottom: calc(5rem + env(safe-area-inset-bottom, 0px));
  }
`;
const ContentWrapper = styled.div`
  max-width: 1100px; margin: 0 auto; display: flex; flex-direction: column; gap: 1.5rem;
`;

const ToastContainer = styled.div`
  position: fixed; bottom: 2rem; right: 2rem; z-index: 300;
  display: flex; flex-direction: column; gap: 0.5rem;
`;
const Toast = styled.div`
  background: ${p => p.$type === 'error' ? '#ef4444' : '#3b82f6'};
  color: #fff; padding: 0.875rem 1.25rem; border-radius: 0.5rem;
  font-weight: 500; font-size: 0.875rem; min-width: 240px;
  display: flex; align-items: center; gap: 0.75rem;
  box-shadow: 0 8px 24px rgba(0,0,0,0.15);
`;

// ─────────────────────────────────────────────────────────────
// COMPONENTE PRINCIPAL
// ─────────────────────────────────────────────────────────────

export default function Investimentos() {
  const navigate   = useNavigate();
  const location   = useLocation();
  const { logout } = useContext(AuthContext);
  const { isDark, toggleTheme } = useContext(ThemeContext);

  const activeTab = React.useMemo(() => {
    if (location.pathname.startsWith('/investimentos')) return 'invest';
    if (location.pathname.startsWith('/relatorios')) return 'reports';
    if (location.pathname.startsWith('/configuracoes')) return 'settings';
    return 'dashboard';
  }, [location.pathname]);

  // Competência corrente. Usa o helper canônico (hora LOCAL) — `toISOString()` é UTC e
  // viraria o mês cedo demais no fuso do Brasil, desalinhando do backend nos dias 30/31.
  const mesAtual = competenciaHoje();

  // ── State de dados (API) ──────────────────────────────────
  const [investimentos, setInvestimentos] = useState([]);
  // Série de aportes lida do ledger: [{ competencia, aporte }] em ordem cronológica.
  const [aportesPorMes, setAportesPorMes] = useState([]);
  const [loading, setLoading]             = useState(true);
  // O que já foi lido pelo menos uma vez. Sem isso não há o que mostrar no lugar da falha.
  const [lido, setLido]                   = useState({ ativos: false, config: false });
  const [falhou, setFalhou]               = useState(false);
  const [tentando, setTentando]           = useState(false);
  const [saving, setSaving]               = useState(false);

  // ── UI ────────────────────────────────────────────────────
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [toast, setToast]             = useState({ show: false, message: '', type: 'success' });

  // ── Modais ────────────────────────────────────────────────
  const [invModal, setInvModal]   = useState(false);
  const [invEdit, setInvEdit]     = useState(null);
  const [invForm, setInvForm]     = useState({ tipo: 'CDB', nome: '', taxa: '', valor: '', rendimento: '', mesInicio: '' });
  const [invDelId, setInvDelId]   = useState(null);

  // O modal com alvo guarda `{ aberto, alvo }` em vez de só o alvo: o alvo precisa
  // continuar preenchido enquanto a saída animada roda, senão o nome some no meio do fade.
  const [aporteModal, setAporteModal] = useState({ aberto: false, alvo: null }); // alvo: { id, nome }
  const [aporteValor, setAporteValor] = useState('');

  // ── Config: meta de investimento (renda + percentual) ─────
  // rendaMensal em R$; percentualSugestao em 0..1 (0.10 = 10%). A UI usa percentual inteiro.
  const [rendaInput, setRendaInput]   = useState('');
  const [percentInt, setPercentInt]   = useState(10);
  const [savingCfg, setSavingCfg]     = useState(false);

  // ── Helpers ──────────────────────────────────────────────
  const notify = useCallback((message, type = 'success') => {
    setToast({ show: true, message, type });
    setTimeout(() => setToast(t => ({ ...t, show: false })), 3500);
  }, []);

  // ── Carga inicial via API ─────────────────────────────────
  // Cada parte é independente: a que falha é avisada e mantém o último dado, sem derrubar as outras.
  const carregarDados = useCallback(async () => {
    setTentando(true);
    const [resInv, resCfg, resAportes] = await Promise.allSettled([
      listarInvestimentos(),
      obterConfigInvestimento(),
      obterAportesPorCompetencia(mesAtual),
    ]);
    if (resInv.status === 'fulfilled') {
      setInvestimentos(resInv.value?.investimentos || []);
      setLido(l => ({ ...l, ativos: true }));
    }
    if (resCfg.status === 'fulfilled') {
      const cfg = resCfg.value;
      if (cfg) {
        setRendaInput(cfg.rendaMensal > 0 ? String(cfg.rendaMensal) : '');
        setPercentInt(Math.round((cfg.percentualSugestao ?? 0.10) * 100));
      }
      setLido(l => ({ ...l, config: true }));
    }
    if (resAportes.status === 'fulfilled') setAportesPorMes(resAportes.value || []);
    setFalhou([resInv, resCfg].some(r => r.status === 'rejected'));
    setTentando(false);
    setLoading(false);
  }, [mesAtual]);

  useEffect(() => { carregarDados(); }, [carregarDados]);

  /**
   * Recarrega apenas a série de aportes do ledger. Toda mutação que cria/remove uma
   * transação vinculada (aporte em ativo) precisa chamar isto: sem o refetch o "Aporte do Mês" e a evolução patrimonial ficam defasados até o
   * próximo mount da página.
   */
  const recarregarAportes = useCallback(async () => {
    try {
      setAportesPorMes(await obterAportesPorCompetencia(mesAtual) || []);
    } catch {
      // Falha no refetch não invalida a mutação já confirmada — a próxima carga corrige.
    }
  }, [mesAtual]);

  // ── Derivados ────────────────────────────────────────────
  const patrimonioTotal = investimentos.reduce((s, i) => s + i.valor + (i.rendimento || 0), 0);
  const rendimentoTotal = investimentos.reduce((s, i) => s + (i.rendimento || 0), 0);

  // Aporte do mês corrente lido do LEDGER (transações 'Investimentos' da competência).
  // Não derivar de `mesInicio`: esse campo é o mês de criação do ativo, então aporte em
  // ativo antigo não contaria.
  // Mês que não carregou vem null e aparece como falha, nunca como zero.
  const aporteMes = aportesPorMes.find(a => a.competencia === mesAtual)?.aporte ?? null;
  const aportesFalharam = aportesPorMes.length === 0 || aportesPorMes.some(a => a.falhou);

  // Evolução patrimonial derivada da mesma série do ledger, ancorada no patrimônio atual.
  const evolucao = derivarEvolucaoAportes(aportesPorMes, patrimonioTotal);

  // sugestaoMensal = rendaMensal × percentual (RM-1), arredondada a 2 casas.
  const rendaMensal    = Math.max(0, Number(rendaInput) || 0);
  const percentual     = Math.min(100, Math.max(0, percentInt)) / 100;
  const sugestaoMensal = Math.round(rendaMensal * percentual * 100) / 100;

  /**
   * Salva a config da meta mensal.
   * @returns {Promise<boolean>} true em sucesso — o painel só fecha o editor quando salvou.
   */
  async function salvarConfig() {
    if (percentInt <= 0 || percentInt > 100) {
      notify('O percentual deve estar entre 1% e 100%.', 'error');
      return false;
    }
    setSavingCfg(true);
    try {
      const cfg = await salvarConfigInvestimento({
        rendaMensal: Math.max(0, Number(rendaInput) || 0),
        percentualSugestao: percentInt / 100,
      });
      if (cfg) {
        setRendaInput(cfg.rendaMensal > 0 ? String(cfg.rendaMensal) : '');
        setPercentInt(Math.round((cfg.percentualSugestao ?? 0.10) * 100));
      }
      notify('Meta de investimento salva!');
      return true;
    } catch (err) {
      notify(err?.response?.data?.erro || 'Erro ao salvar configuração.', 'error');
      return false;
    } finally {
      setSavingCfg(false);
    }
  }

  // ── CRUD Investimentos ────────────────────────────────────
  function abrirInvModal(inv = null) {
    if (inv) {
      setInvEdit(inv.id);
      setInvForm({
        tipo: inv.tipo, nome: inv.nome, taxa: inv.taxa, valor: String(inv.valor),
        // RR-1: só faz sentido editar o rendimento quando ele NÃO é derivado da curva.
        rendimento: inv.rendimentoCalculado ? '' : String(inv.rendimento ?? ''),
        mesInicio: inv.mesInicio,
      });
    } else {
      setInvEdit(null);
      setInvForm({ tipo: 'CDB', nome: '', taxa: '', valor: '', rendimento: '', mesInicio: mesAtual });
    }
    setInvModal(true);
  }

  async function salvarInv() {
    if (!invForm.nome.trim()) { notify('Preencha o nome do ativo.', 'error'); return; }

    setSaving(true);
    try {
      if (invEdit) {
        // RI-3: `valor` é derivado dos aportes e o PUT o rejeita com 400. Só metadados
        // vão no payload — para mudar o saldo o caminho é "Aportar" (transação vinculada).
        const { tipo, nome, taxa, mesInicio } = invForm;
        // RR-1: `rendimento` só entra no payload quando o ativo é de rendimento manual —
        // com indexador reconhecido o backend responde 400, como já faz com `valor` (RI-3).
        const alvo = investimentos.find(i => i.id === invEdit);
        const payload = { tipo, nome, taxa, mesInicio };
        if (!alvo?.rendimentoCalculado && invForm.rendimento !== '') {
          payload.rendimento = Number(invForm.rendimento) || 0;
        }
        const atualizado = await atualizarInvestimento(invEdit, payload);
        setInvestimentos(prev => prev.map(i => i.id === invEdit ? atualizado : i));
        notify('Investimento atualizado.');
      } else {
        // Na criação o valor é o saldo pré-existente do ativo (vira `saldoBase` no backend).
        const valor = Number(invForm.valor);
        if (!valor || valor <= 0) { notify('Informe o valor já aportado neste ativo.', 'error'); return; }
        // Na criação o rendimento nunca vai no payload: se a taxa for reconhecida o
        // backend rejeita (RR-1), e se não for a primeira leitura já devolve 0.
        const { rendimento: _ignorado, ...metadados } = invForm;
        const novo = await criarInvestimento({ ...metadados, valor });
        setInvestimentos(prev => [...prev, novo]);
        notify('Investimento registrado!');
      }
      setInvModal(false);
    } catch (err) {
      notify(err?.response?.data?.erro || 'Erro ao salvar investimento.', 'error');
    } finally {
      setSaving(false);
    }
  }

  /**
   * Registra um aporte no ativo (RI-1): cria uma transferência vinculada no extrato
   * do mês e reprojeta o `valor`. Refaz a leitura do ledger para o hero, o indicador do
   * mês e a evolução patrimonial refletirem o aporte imediatamente.
   */
  async function aportar() {
    const valor = Number(aporteValor);
    if (!valor || valor <= 0) { notify('Informe um valor de aporte maior que zero.', 'error'); return; }
    setSaving(true);
    try {
      const alvo = aporteModal.alvo;
      const atualizado = await aportarAtivo(alvo.id, valor);
      setInvestimentos(prev => prev.map(i => i.id === alvo.id ? atualizado : i));
      setAporteModal(m => ({ ...m, aberto: false }));
      setAporteValor('');
      notify('Aporte registrado!');
      await recarregarAportes();
    } catch (err) {
      notify(err?.response?.data?.erro || 'Erro ao registrar aporte.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function excluirInv() {
    setSaving(true);
    try {
      await removerInvestimento(invDelId);
      setInvestimentos(prev => prev.filter(i => i.id !== invDelId));
      notify('Investimento removido.');
    } catch {
      notify('Erro ao remover investimento.', 'error');
    } finally {
      setSaving(false);
      setInvDelId(null);
    }
  }

  // ─────────────────────────────────────────────────────────
  // RENDER
  // ─────────────────────────────────────────────────────────
  return (
    <AppContainer $dark={isDark}>

      {/* ── Sidebar ── */}
      <MobileOverlay $visible={sidebarOpen} onClick={() => setSidebarOpen(false)} />
      <Sidebar $open={sidebarOpen}>
        <LogoArea><Wallet size={22} aria-hidden="true" /> Waltrix</LogoArea>
        <NavMenu>
          <ActiveBar $index={1} />
          <NavItem onClick={() => { navigate('/dashboard'); setSidebarOpen(false); }}>
            <Home size={17} aria-hidden="true" /> Dashboard
          </NavItem>
          <NavItem $active onClick={() => setSidebarOpen(false)}>
            <TrendingUp size={17} aria-hidden="true" /> Investimentos
          </NavItem>
          <NavItem onClick={() => { navigate('/relatorios'); setSidebarOpen(false); }}>
            <FileText size={17} aria-hidden="true" /> Relatórios
          </NavItem>
          <NavItem onClick={() => { navigate('/configuracoes'); setSidebarOpen(false); }}>
            <Settings size={17} aria-hidden="true" /> Configurações
          </NavItem>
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
          <LogoutButton onClick={logout} title="Sair">
            <LogOut size={18} aria-hidden="true" /> Sair
          </LogoutButton>
        </SidebarFooter>
      </Sidebar>

      {/* ── Main ── */}
      <MainContent>
        <TopBar>
          <TopBarLeft>
            <MobileMenuBtn onClick={() => setSidebarOpen(true)} aria-label="Abrir menu">
              <Menu size={22} aria-hidden="true" />
            </MobileMenuBtn>
            <PageTitle>
              <h1>Investimentos</h1>
            </PageTitle>
          </TopBarLeft>
        </TopBar>

        <ContentArea>
          <ContentWrapper>

            {loading ? (
              <LoadingBox>
                <Spinner aria-hidden="true">⏳</Spinner>
                Carregando seus dados…
              </LoadingBox>
            ) : (
              <>
                {(falhou || aportesFalharam) && (
                  <AvisoFalha onTentar={carregarDados} tentando={tentando}>
                    {!lido.ativos
                      ? 'Não foi possível carregar seus investimentos.'
                      : falhou
                        ? 'Não foi possível atualizar todos os dados. O que aparece abaixo pode estar desatualizado.'
                        : 'Não foi possível carregar os aportes de todos os meses.'}
                  </AvisoFalha>
                )}

                {/* 1 e 2 — hero patrimonial e faixa de indicadores */}
                {lido.ativos && <InvestimentosKpis
                  patrimonioTotal={patrimonioTotal}
                  aporteMes={aporteMes}
                  rendimentoTotal={rendimentoTotal}
                  evolucao={evolucao}
                  aportesPorMes={aportesPorMes}
                  semHistorico={APORTE_ATIVO_PAUSADO}
                />}

                {/* 3 — a peça que conta a história de crescimento vem logo abaixo do hero */}
                {lido.ativos && (APORTE_ATIVO_PAUSADO
                  ? <NotaEvolucao>{MOTIVO_EVOLUCAO_OCULTA}</NotaEvolucao>
                  : (
                    <Reveal>
                      <EvolucaoPatrimonialChart dados={evolucao} meses={MESES_EVOLUCAO} />
                    </Reveal>
                  ))}

                {/* 4 — meta do mês; a configuração fica atrás do botão editar */}
                {lido.config && <Reveal>
                  <MetaInvestimentoPanel
                    aportadoNoMes={aporteMes}
                    onTentarDeNovo={carregarDados}
                    sugestaoMensal={sugestaoMensal}
                    rendaInput={rendaInput}
                    percentInt={percentInt}
                    salvando={savingCfg}
                    onChangeRenda={setRendaInput}
                    onChangePercent={setPercentInt}
                    onSalvar={salvarConfig}
                  />
                </Reveal>}

                {/* 5 — carteira */}
                {lido.ativos && <CarteiraPanel
                  investimentos={investimentos}
                  total={patrimonioTotal}
                  motivoAportePausado={APORTE_ATIVO_PAUSADO ? MOTIVO_APORTE_PAUSADO : undefined}
                  onNovo={() => abrirInvModal()}
                  onAportar={(inv) => { setAporteModal({ aberto: true, alvo: { id: inv.id, nome: inv.nome } }); setAporteValor(''); }}
                  onEditar={(inv) => abrirInvModal(inv)}
                  onExcluir={(inv) => setInvDelId(inv.id)}
                />}
              </>
            )}

          </ContentWrapper>
        </ContentArea>
      </MainContent>

      <BottomNavBar $dark={isDark}>
        {INV_NAV_ITEMS.map(item => (
          <BottomNavItem
            key={item.id}
            $active={activeTab === item.id}
            onClick={() => navigate(item.path)}
          >
            <item.icon size={20} aria-hidden="true" />
            {item.label}
          </BottomNavItem>
        ))}
      </BottomNavBar>

      {/* ── Toasts ── */}
      {toast.show && (
        <ToastContainer>
          <Toast $type={toast.type} role="status">
            {toast.type === 'error' ? <X size={16} aria-hidden="true" /> : <CheckCircle size={16} aria-hidden="true" />}
            {toast.message}
          </Toast>
        </ToastContainer>
      )}

      {/* ── Modais ── */}
      <ModalInvestimento
        aberto={invModal}
        edicao={!!invEdit}
        form={invForm}
        congelado={APORTE_ATIVO_PAUSADO}
        derivado={invEdit ? investimentos.find(i => i.id === invEdit) : null}
        salvando={saving}
        onChangeCampo={(campo, valor) => setInvForm(f => ({ ...f, [campo]: valor }))}
        onSalvar={salvarInv}
        onFechar={() => setInvModal(false)}
      />

      <ModalAporte
        aberto={aporteModal.aberto}
        ativo={aporteModal.alvo}
        valor={aporteValor}
        salvando={saving}
        onChangeValor={setAporteValor}
        onConfirmar={aportar}
        onFechar={() => setAporteModal(m => ({ ...m, aberto: false }))}
      />

      <ModalConfirmacao
        aberto={!!invDelId}
        titulo="Excluir investimento"
        processando={saving}
        onConfirmar={excluirInv}
        onFechar={() => setInvDelId(null)}
      />

    </AppContainer>
  );
}
