// Componente: SubscriptionPanel
// Responsabilidade: painel acordeão de assinaturas no Dashboard — lista, resumo e ações
// Depende de: subscriptionService.js, assinaturas.js, SubscriptionCard, SubscriptionFormModal,
//   ModalConfirmacao

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import styled, { keyframes } from 'styled-components';
import { getSubscriptions, deleteSubscription } from '../services/subscriptionService';
import { formatCurrencyBRL } from '../utils/relatorioCalc';
import SubscriptionCard from './SubscriptionCard';
import SubscriptionFormModal from './SubscriptionFormModal';
import ModalConfirmacao from './investimentos/modals/ModalConfirmacao';

// ── Styled components ─────────────────────────────────────────────────────────

const Panel = styled.section`
  background: var(--dash-surface);
  border: 1px solid var(--dash-border);
  border-radius: 14px;
  overflow: hidden;
  box-shadow: var(--dash-soft-shadow);
  transition: border-color 0.2s;

  &:hover {
    border-color: var(--dash-primary-strong);
  }
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px;
  cursor: pointer;
  background: ${(p) =>
    p.$open
      ? 'linear-gradient(90deg, rgba(29,78,216,.14) 0%, transparent 100%)'
      : 'transparent'};
  border-bottom: ${(p) => (p.$open ? '1px solid var(--dash-border)' : 'none')};
  user-select: none;
  transition: background 0.2s;
`;

const HeaderLeft = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
`;

const HeaderTitle = styled.span`
  font-size: 14px;
  font-weight: 600;
  color: var(--dash-heading);
`;

const Badge = styled.span`
  font-size: 11px;
  background: var(--dash-primary-soft);
  color: var(--dash-primary);
  border: 1px solid rgba(96, 165, 250, 0.3);
  border-radius: 20px;
  padding: 2px 8px;
  font-weight: 500;
`;

const HeaderRight = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
`;

const TotalMensal = styled.div`
  font-size: 15px;
  font-weight: 700;
  color: var(--dash-heading);

  span {
    font-size: 11px;
    color: var(--dash-muted);
    font-weight: 400;
    margin-right: 4px;
  }
`;

const Chevron = styled.span`
  color: var(--dash-primary);
  font-size: 12px;
  transition: transform 0.2s;
  transform: ${(p) => (p.$open ? 'rotate(0deg)' : 'rotate(180deg)')};
`;

const SummaryBar = styled.div`
  display: flex;
  border-bottom: 1px solid var(--dash-border);
  background: var(--dash-surface-muted);
`;

const SumItem = styled.div`
  flex: 1;
  padding: 10px 16px;
  border-right: 1px solid var(--dash-border);
  text-align: center;

  &:last-child {
    border-right: none;
  }
`;

const SumLabel = styled.div`
  font-size: 10px;
  color: var(--dash-muted);
  text-transform: uppercase;
  letter-spacing: 0.6px;
  margin-bottom: 4px;
`;

const SumValue = styled.div`
  font-size: 14px;
  font-weight: 600;
  color: ${(p) => (p.$accent ? 'var(--dash-primary)' : p.$warn ? '#f59e0b' : 'var(--dash-heading)')};
`;

const Body = styled.div`
  padding: 16px 20px;
`;

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
  gap: 12px;
  margin-bottom: 14px;
`;

const shimmer = keyframes`
  0%   { transform: translateX(-100%) skewX(-12deg); }
  100% { transform: translateX(220%)  skewX(-12deg); }
`;

const AddBtn = styled.button`
  width: 100%;
  padding: 12px;
  background: linear-gradient(
    135deg,
    rgba(96, 165, 250, 0.06) 0%,
    rgba(59, 130, 246, 0.10) 100%
  );
  border: 1px solid var(--dash-primary-strong);
  border-radius: 10px;
  color: var(--dash-primary);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  position: relative;
  overflow: hidden;
  letter-spacing: 0.2px;
  transition:
    transform 0.22s cubic-bezier(0.34, 1.56, 0.64, 1),
    box-shadow 0.22s ease,
    background 0.22s ease,
    border-color 0.22s ease,
    color 0.22s ease;

  &::before {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(
      135deg,
      rgba(96, 165, 250, 0.0) 0%,
      rgba(96, 165, 250, 0.14) 50%,
      rgba(96, 165, 250, 0.0) 100%
    );
    opacity: 0;
    transition: opacity 0.22s ease;
  }

  &::after {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    width: 40%;
    height: 100%;
    background: linear-gradient(
      90deg,
      transparent,
      rgba(147, 197, 253, 0.22),
      transparent
    );
    transform: translateX(-100%) skewX(-12deg);
  }

  &:hover {
    transform: translateY(-3px) scale(1.005);
    background: linear-gradient(
      135deg,
      rgba(96, 165, 250, 0.14) 0%,
      rgba(59, 130, 246, 0.20) 100%
    );
    border-color: var(--dash-primary);
    color: var(--dash-primary);
    box-shadow:
      0 6px 20px rgba(59, 130, 246, 0.30),
      0 2px 6px rgba(0, 8, 4, 0.28),
      inset 0 1px 0 rgba(147, 197, 253, 0.18);

    &::before { opacity: 1; }
    &::after  { animation: ${shimmer} 0.55s ease forwards; }
  }

  &:active {
    transform: translateY(-1px) scale(1.002);
    box-shadow:
      0 3px 10px rgba(59, 130, 246, 0.22),
      0 1px 3px rgba(0, 8, 4, 0.2);
    transition-duration: 0.08s;
  }
`;

const StateMsg = styled.div`
  text-align: center;
  padding: 32px 16px;
  color: var(--dash-muted);
  font-size: 13px;
`;

// ── Helpers ───────────────────────────────────────────────────────────────────

function calcularResumo(subs) {
  const ativas = subs.filter((s) => s.status === 'ativo');
  const totalMensal = ativas.reduce((acc, s) => {
    return acc + (s.billing_cycle === 'anual' ? s.valor / 12 : s.valor);
  }, 0);
  const projecaoAnual = Math.round(totalMensal * 12 * 100) / 100;
  const maiorGasto = ativas.reduce(
    (max, s) => (!max || s.valor > max.valor ? s : max),
    null,
  );
  return {
    totalMensal: Math.round(totalMensal * 100) / 100,
    projecaoAnual,
    maiorGasto: maiorGasto?.nome || '—',
    qtdAtivas: ativas.length,
  };
}

// ── Componente ────────────────────────────────────────────────────────────────

/** @param {{ notify: Function, sempreAberto?: boolean }} props - `sempreAberto`: na página própria, sem o acordeão */
export default function SubscriptionPanel({ notify, sempreAberto = false }) {
  const [expandido, setAberto] = useState(() => {
    try {
      return localStorage.getItem('webwallet_assinaturas_aberto') === 'true';
    } catch {
      return false;
    }
  });

  const aberto = sempreAberto || expandido;

  const [subs, setSubs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const [formModal, setFormModal] = useState(null); // null | 'new' | subscription object

  // O alvo fica preenchido durante a animação de saída, senão o nome some no meio dela.
  const [exclusao, setExclusao] = useState({ aberto: false, alvo: null });
  const [excluindo, setExcluindo] = useState(false);

  const toggleAberto = useCallback(() => {
    setAberto((prev) => {
      try {
        localStorage.setItem('webwallet_assinaturas_aberto', String(!prev));
      } catch { /* sem armazenamento: vale só agora */ }
      return !prev;
    });
  }, []);

  const fetchSubs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getSubscriptions();
      setSubs(data);
    } catch {
      setError('Não foi possível carregar as assinaturas.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSubs();
  }, [fetchSubs]);

  const resumo = useMemo(() => calcularResumo(subs), [subs]);

  function handleSaved(savedSub) {
    setSubs((prev) => {
      const idx = prev.findIndex((s) => s._id === savedSub._id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = savedSub;
        return next;
      }
      return [...prev, savedSub];
    });
    setFormModal(null);
  }

  async function confirmarExclusao() {
    const { alvo } = exclusao;
    setExcluindo(true);
    try {
      await deleteSubscription(alvo._id);
      setSubs((prev) => prev.filter((s) => s._id !== alvo._id));
      setExclusao({ aberto: false, alvo });
      notify('Assinatura excluída.', 'success');
    } catch {
      notify('Não foi possível excluir a assinatura. Tente de novo.', 'error');
    } finally {
      setExcluindo(false);
    }
  }

  return (
    <>
      <Panel>
        {!sempreAberto && <Header $open={aberto} onClick={toggleAberto}>
          <HeaderLeft>
            <span>📱</span>
            <HeaderTitle>Assinaturas</HeaderTitle>
            {resumo.qtdAtivas > 0 && (
              <Badge>{resumo.qtdAtivas} {resumo.qtdAtivas === 1 ? 'ativa' : 'ativas'}</Badge>
            )}
          </HeaderLeft>
          <HeaderRight>
            {resumo.totalMensal > 0 && (
              <TotalMensal>
                <span>mensal</span>
                {formatCurrencyBRL(resumo.totalMensal)}
              </TotalMensal>
            )}
            <Chevron $open={aberto}>▲</Chevron>
          </HeaderRight>
        </Header>}

        {aberto && (
          <>
            {resumo.qtdAtivas > 0 && (
              <SummaryBar>
                <SumItem>
                  <SumLabel>Total mensal</SumLabel>
                  <SumValue>{formatCurrencyBRL(resumo.totalMensal)}</SumValue>
                </SumItem>
                <SumItem>
                  <SumLabel>Projeção anual</SumLabel>
                  <SumValue $accent>{formatCurrencyBRL(resumo.projecaoAnual)}</SumValue>
                </SumItem>
                <SumItem>
                  <SumLabel>Maior gasto</SumLabel>
                  <SumValue $warn>{resumo.maiorGasto}</SumValue>
                </SumItem>
                <SumItem>
                  <SumLabel>Ativas</SumLabel>
                  <SumValue>{resumo.qtdAtivas}</SumValue>
                </SumItem>
              </SummaryBar>
            )}

            <Body>
              {loading && <StateMsg>Carregando assinaturas...</StateMsg>}

              {error && !loading && (
                <StateMsg>
                  {error}{' '}
                  <button
                    onClick={fetchSubs}
                    style={{ color: 'var(--dash-primary)', background: 'none', border: 'none', cursor: 'pointer' }}
                  >
                    Tentar novamente
                  </button>
                </StateMsg>
              )}

              {!loading && !error && subs.length === 0 && (
                <StateMsg>Nenhuma assinatura cadastrada ainda.</StateMsg>
              )}

              {!loading && !error && subs.length > 0 && (
                <Grid>
                  {subs.map((sub) => (
                    <SubscriptionCard
                      key={sub._id}
                      subscription={sub}
                      onEdit={setFormModal}
                      onDelete={(alvo) => setExclusao({ aberto: true, alvo })}
                    />
                  ))}
                </Grid>
              )}

              <AddBtn onClick={() => setFormModal('new')}>＋ Nova assinatura</AddBtn>
            </Body>
          </>
        )}
      </Panel>

      {formModal && (
        <SubscriptionFormModal
          subscription={formModal === 'new' ? null : formModal}
          onClose={() => setFormModal(null)}
          onSaved={handleSaved}
          notify={notify}
        />
      )}

      {createPortal(
        <ModalConfirmacao
          aberto={exclusao.aberto}
          titulo="Excluir assinatura"
          descricao={`${exclusao.alvo?.nome} sai da lista e do total mensal. As cobranças já feitas continuam no extrato.`}
          processando={excluindo}
          onConfirmar={confirmarExclusao}
          onFechar={() => setExclusao((e) => ({ ...e, aberto: false }))}
        />,
        document.getElementById('dashboard-root') || document.body,
      )}
    </>
  );
}
