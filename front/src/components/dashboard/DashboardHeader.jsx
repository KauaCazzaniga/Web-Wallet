import React from 'react';
import styled from 'styled-components';
import { Plus, Menu } from 'lucide-react';
import ImportButton from '../ImportButton';
import { formatarCompetencia } from './dashboardUtils';

// ── Styled ────────────────────────────────────────────────────────────────────
const Header = styled.header`
  min-height: 64px; background: var(--dash-shell); border-bottom: 1px solid var(--dash-border);
  display: flex; align-items: center; justify-content: space-between;
  padding: 0 1.75rem; flex-shrink: 0; gap: 0.75rem; flex-wrap: wrap;
  backdrop-filter: blur(18px);
  @media (max-width: 768px) { padding: 0.75rem 1rem; }
`;
const HeaderLeft = styled.div`display: flex; align-items: center; gap: 0.625rem;`;
const HeaderTitle = styled.h2`font-size: 1.125rem; font-weight: 600; color: var(--dash-heading); white-space: nowrap;`;
const HamburgerBtn = styled.button`
  display: none; align-items: center; justify-content: center;
  width: 36px; height: 36px; border: 1px solid var(--dash-border);
  border-radius: 0.5rem; background: var(--dash-surface); color: var(--dash-heading);
  cursor: pointer; flex-shrink: 0; transition: background 0.15s;
  &:hover { background: var(--dash-surface-muted); }
  @media (max-width: 768px) { display: flex; }
`;
const HeaderActions = styled.div`
  display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap; justify-content: flex-end;
`;
const AddButton = styled.button`
  background: var(--btn-bg, linear-gradient(135deg, #2563eb 0%, #60a5fa 100%));
  color: var(--btn-text, #fff);
  padding: 0.5rem 1.1rem; border-radius: 0.625rem;
  font-size: 0.875rem; font-weight: 600;
  border: 1px solid var(--btn-border, transparent);
  cursor: pointer; display: flex; align-items: center; gap: 0.5rem;
  box-shadow: var(--btn-shadow, 0 6px 20px rgba(59,130,246,0.35));
  transition: filter 0.18s ease, transform 0.18s ease, box-shadow 0.18s ease;
  font-family: inherit;
  &:hover:not(:disabled) { filter: brightness(1.04); transform: translateY(-1px); box-shadow: var(--btn-hover-shadow, 0 10px 28px rgba(59,130,246,0.5)); }
  &:disabled { opacity: 0.45; cursor: not-allowed; }
  svg { transition: transform 0.2s ease; }
  &:hover:not(:disabled) svg { transform: translateY(-1px) scale(1.1); }
`;
const BtnText = styled.span`@media (max-width: 480px) { display: none; }`;
const MonthSelectorWrap = styled.div`display: flex; align-items: center; gap: 0.5rem; flex: 1; min-width: 0;`;
const MonthSelect = styled.select`
  appearance: none; -webkit-appearance: none;
  padding: 0.5rem 2.25rem 0.5rem 0.875rem;
  border: 1px solid var(--dash-border); border-radius: 0.65rem;
  background-color: var(--dash-surface);
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%237aac96' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");
  background-repeat: no-repeat; background-position: right 0.6rem center;
  color: var(--dash-heading); font-size: 0.875rem; font-weight: 700; font-family: inherit;
  outline: none; cursor: pointer; box-shadow: var(--dash-soft-shadow);
  transition: border-color 0.15s, box-shadow 0.15s; min-width: 11rem;
  max-width: 100%; flex: 1; letter-spacing: -0.01em;
  &:focus { border-color: var(--dash-primary); box-shadow: 0 0 0 3px rgba(96,165,250,0.15); }
  option { font-weight: 400; background: var(--dash-surface); color: var(--dash-heading); }
  @media (max-width: 480px) { min-width: 0; font-size: 0.8rem; padding: 0.45rem 2rem 0.45rem 0.75rem; }
`;
const MesBadge = styled.span`
  display: inline-flex; align-items: center;
  padding: 0.22rem 0.65rem; border-radius: 99px;
  font-size: 0.7rem; font-weight: 700; letter-spacing: 0.05em;
  text-transform: uppercase; white-space: nowrap;
  background: ${p => p.$hoje ? 'var(--dash-primary-soft)' : p.$dark ? 'rgba(120,80,0,0.25)' : '#fef3c7'};
  border: 1px solid ${p => p.$hoje ? 'var(--dash-primary)' : p.$dark ? 'rgba(251,191,36,0.35)' : '#fcd34d'};
  color: ${p => p.$hoje ? 'var(--dash-primary)' : p.$dark ? '#fcd34d' : '#92400e'};
  @media (max-width: 480px) { display: none; }
`;

// ── Componente ────────────────────────────────────────────────────────────────
const rotuloDoMes = (mes, mesAtual) => {
  if (mes === mesAtual) return 'Hoje';
  return mes > mesAtual ? 'A vencer' : 'Histórico';
};

export default function DashboardHeader({
  mesSelecionado,
  mesesEfetivos,
  mesAtual,
  isDark,
  onMesChange,
  importingExtract,
  onImportFile,
  onError,
  onAddTransaction,
  onMenuToggle,
}) {
  // Mês à frente só existe por causa de parcela: dá para consultar, não para lançar.
  const ehMesFuturo = mesSelecionado > mesAtual;
  const futuros = mesesEfetivos.filter(mes => mes > mesAtual).reverse();
  const opcao = mes => <option key={mes} value={mes}>{formatarCompetencia(mes)}</option>;
  return (
    <Header>
      <HeaderLeft>
        <HamburgerBtn onClick={onMenuToggle} aria-label="Abrir menu">
          <Menu size={18} />
        </HamburgerBtn>
        <HeaderTitle>Visão Geral</HeaderTitle>
      </HeaderLeft>

      <MonthSelectorWrap>
        <MonthSelect aria-label="Mês" value={mesSelecionado} onChange={e => onMesChange(e.target.value)}>
          {mesesEfetivos.filter(mes => mes <= mesAtual).map(opcao)}
          {futuros.length > 0 && <optgroup label="Parcelas a vencer">{futuros.map(opcao)}</optgroup>}
          <option value="__add__">＋ Adicionar mês</option>
        </MonthSelect>
        <MesBadge $hoje={mesSelecionado === mesAtual} $dark={isDark}>
          {rotuloDoMes(mesSelecionado, mesAtual)}
        </MesBadge>
      </MonthSelectorWrap>

      <HeaderActions>
        <ImportButton
          loading={importingExtract}
          disabled={ehMesFuturo}
          onSelectFile={onImportFile}
          onError={onError}
        />
        <AddButton onClick={onAddTransaction} disabled={ehMesFuturo}>
          <Plus size={15} /> <BtnText>Nova Transação</BtnText>
        </AddButton>
      </HeaderActions>
    </Header>
  );
}
