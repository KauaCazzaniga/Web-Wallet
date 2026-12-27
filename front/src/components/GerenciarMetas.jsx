// Componente: GerenciarMetas
// Responsabilidade: modal de gerenciamento de metas de gastos por categoria e gastos fixos
// Depende de: useFinance, gastosFixos, services/metas

import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import styled, { keyframes } from 'styled-components';
import { X, Trash2, Plus, Sparkles } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { GASTOS_FIXOS_PREFIX } from '../constants/gastosFixos';
import { ehCategoriaDeGasto, formatarCompetencia } from './dashboard/dashboardUtils';
import { combinarLimites, salvarLimites } from '../services/metas';

const fadeIn = keyframes`
  from { opacity: 0; transform: translateY(4px); }
  to   { opacity: 1; transform: translateY(0); }
`;

const ModalOverlay = styled.div`
  position: fixed; inset: 0; background-color: var(--dash-shell);
  display: flex; align-items: center; justify-content: center; z-index: 600;
`;
const ModalContent = styled.div`
  background: var(--dash-surface); border-radius: 1rem;
  width: 100%; max-width: 450px;
  max-height: 90vh;
  display: flex; flex-direction: column;
  border: 1px solid var(--dash-border);
  box-shadow: var(--dash-shadow); animation: ${fadeIn} 0.2s ease;
`;
const ModalBody = styled.div`
  padding: 2rem 2rem 0 2rem;
  overflow-y: auto;
  flex: 1 1 auto;
`;
const ModalHeader = styled.div`
  display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.5rem;
  h3 { font-size: 1.125rem; font-weight: 600; color: var(--dash-heading); }
  button { background: none; border: none; cursor: pointer; color: var(--dash-muted); padding: 0.25rem; border-radius: 0.25rem; &:hover { color: var(--dash-heading); } }
`;
const ModalFooter = styled.div`
  display: flex; justify-content: flex-end; gap: 0.75rem;
  padding: 1.25rem 2rem;
  border-top: 1px solid var(--dash-border);
  flex-shrink: 0;
  background: var(--dash-surface);
  border-radius: 0 0 1rem 1rem;
  button {
    padding: 0.5rem 1.25rem; border-radius: 0.5rem; font-weight: 500;
    cursor: pointer; border: none; font-size: 0.875rem; transition: all 0.15s;
  }
  .cancel { background: var(--dash-surface-muted); color: var(--dash-text); &:hover { filter: brightness(1.04); } }
  .save   { background: var(--btn-bg, linear-gradient(135deg,#2563eb 0%,#60a5fa 100%)); color: var(--btn-text,#fff); border: 1px solid var(--btn-border,transparent); box-shadow: var(--btn-shadow,0 4px 16px rgba(59,130,246,0.35)); &:hover { filter: brightness(1.04); box-shadow: var(--btn-hover-shadow); } }
`;
const GoalItem = styled.div`
  display: flex; align-items: center; gap: 12px;
  padding: 0.85rem 1rem; background: var(--dash-surface-muted); border: 1px solid var(--dash-border);
  border-radius: 0.75rem; margin-bottom: 0.65rem;
  box-shadow: var(--dash-soft-shadow);
  .goal-info {
    display: flex; align-items: center; gap: 12px; flex: 1; min-width: 0; justify-content: space-between;
  }
  span {
    font-size: 0.95rem; color: var(--dash-heading);
    min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  input {
    width: 6rem; padding: 0.6rem 0.8rem; border: 1px solid var(--dash-border-strong);
    border-radius: 0.625rem; font-size: 0.875rem; outline: none; background: var(--dash-input-bg);
    color: var(--dash-heading); -webkit-text-fill-color: var(--dash-heading); flex-shrink: 0;
    &:focus { border-color: var(--dash-primary); box-shadow: 0 0 0 3px rgba(96,165,250,0.15); }
  }
  button { color: #ef4444; border: none; background: none; cursor: pointer; padding: 0.35rem; border-radius: 0.375rem; flex-shrink: 0; display: flex; align-items: center; &:hover { background: #fef2f2; } }
`;
const FormGroup = styled.div`
  display: flex; flex-direction: column; gap: 0.4rem; margin-bottom: 0.875rem;
  label { font-size: 0.75rem; font-weight: 600; color: var(--dash-muted-strong); text-transform: uppercase; letter-spacing: 0.03em; }
  select {
    padding: 0.7rem 0.875rem; border: 1px solid var(--dash-border); border-radius: 0.5rem;
    font-size: 0.875rem; outline: none; background: var(--dash-input-bg); transition: all 0.15s;
    color: var(--dash-heading); -webkit-text-fill-color: var(--dash-heading); appearance: none;
    &:focus { border-color: var(--dash-primary); background: var(--dash-surface); box-shadow: 0 0 0 3px rgba(96,165,250,0.15); }
    option { color: var(--dash-heading); background: var(--dash-surface); }
  }
`;


/**
 * @param {object} props
 * @param {string} props.mesSelecionado
 * @param {Record<string, number>|null} props.limites - do servidor; null enquanto não carregou
 * @param {(msg: string, type?: string) => void} props.notify
 */
export default function GerenciarMetas({ mesSelecionado, limites, notify }) {
  const { visibleCats, visibleCatIcons, visibleGastosFix } = useFinance();

  const categoriasComMeta = visibleCats.filter(c => c !== 'Salário' && ehCategoriaDeGasto(c));
  const metaVazia = () => ({ categoria: categoriasComMeta[0] || 'Alimentação', valor: '' });

  const [open, setOpen]         = useState(false);
  const [saving, setSaving]     = useState(false);
  // Só o que a pessoa mudou: o resto continua vindo do servidor, inclusive o que não aparece aqui.
  const [edicoes, setEdicoes]   = useState({});
  const [newGoal, setNewGoal]   = useState(metaVazia);

  const editar = (chave, valor) => setEdicoes(prev => ({ ...prev, [chave]: valor }));
  const atuais = { ...limites, ...edicoes };
  // Meta removida fica como null até salvar; a zerada continua na lista para poder ser digitada.
  const metasNormais = Object.entries(atuais)
    .filter(([cat, valor]) => valor !== null && ehCategoriaDeGasto(cat) && !cat.startsWith(GASTOS_FIXOS_PREFIX));

  const abrir = () => {
    if (!limites) {
      notify('As metas ainda não foram carregadas. Tente de novo em instantes.', 'error');
      return;
    }
    setEdicoes({});
    setNewGoal(metaVazia());
    setOpen(true);
  };

  const handleAddGoal = () => {
    if (!newGoal.valor || Number(newGoal.valor) <= 0)
      return notify('Informe um valor válido', 'error');
    editar(newGoal.categoria, newGoal.valor);
    setNewGoal(metaVazia());
  };

  /** Grava no servidor. Em falha o modal continua aberto, com tudo o que foi digitado. */
  const handleSaveAllGoals = async () => {
    const pendente = Number(newGoal.valor) > 0 ? { [newGoal.categoria]: newGoal.valor } : {};
    setSaving(true);
    try {
      await salvarLimites(mesSelecionado, combinarLimites(limites, { ...edicoes, ...pendente }));
      setOpen(false);
      notify('Metas atualizadas!');
    } catch {
      notify('Não foi possível salvar as metas. Tente de novo.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleClose = () => setOpen(false);

  return (
    <>
      <span
        onClick={abrir}
        style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', cursor: 'pointer',
          fontSize: '0.8rem', color: 'var(--dash-primary)', fontWeight: 500 }}
        role="button"
        tabIndex={0}
        onKeyDown={e => e.key === 'Enter' && abrir()}
      >
        <Sparkles size={14} />
        Gerenciar Metas
      </span>

      {open && createPortal(
        <ModalOverlay onClick={e => e.target === e.currentTarget && handleClose()}>
          <ModalContent>
            <ModalBody>
              <ModalHeader>
                <h3>Gerenciar Metas</h3>
                <button onClick={handleClose}><X size={18} /></button>
              </ModalHeader>

              <p style={{ fontSize: '0.8rem', color: 'var(--dash-muted)', marginBottom: '1rem', lineHeight: 1.5 }}>
                Valem para {formatarCompetencia(mesSelecionado)} e para os meses seguintes, até você mudar.
              </p>

              {/* Metas de categorias normais */}
              <div style={{ marginBottom: '1.25rem' }}>
                {metasNormais.length === 0
                  ? <p style={{ fontSize: '0.875rem', color: 'var(--dash-muted)', textAlign: 'center', padding: '0.75rem 0' }}>
                      Nenhuma meta definida ainda.
                    </p>
                  : metasNormais.map(([cat, val]) => (
                    <GoalItem key={cat}>
                      <div className="goal-info">
                        <span>{visibleCatIcons[cat] || '📦'} <strong>{cat}</strong></span>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={val}
                          onChange={e => editar(cat, e.target.value)}
                          aria-label={`Meta da categoria ${cat}`}
                        />
                      </div>
                      <button onClick={() => editar(cat, null)} title="Remover">
                        <Trash2 size={14} />
                      </button>
                    </GoalItem>
                  ))
                }
              </div>

              {/* Gastos fixos */}
              <div style={{ borderTop: '1px solid var(--dash-border)', paddingTop: '1rem', marginBottom: '1.25rem' }}>
                <p style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--dash-muted-strong)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.75rem' }}>
                  🔗 Gastos Fixos
                </p>
                {visibleGastosFix.map(({ key, label, icon }) => (
                  <GoalItem key={key}>
                    <div className="goal-info">
                      <span>{icon} <strong>{label}</strong></span>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={atuais[GASTOS_FIXOS_PREFIX + key] ?? '0'}
                        onChange={e => editar(GASTOS_FIXOS_PREFIX + key, e.target.value)}
                        aria-label={`Meta de ${label}`}
                      />
                    </div>
                  </GoalItem>
                ))}
              </div>

              {/* Adicionar nova meta */}
              <div style={{ borderTop: '1px solid var(--dash-border)', paddingTop: '1rem', paddingBottom: '1.25rem' }}>
                <p style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--dash-muted-strong)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.75rem' }}>
                  Adicionar nova meta
                </p>
                <FormGroup>
                  <label>Categoria</label>
                  <select value={newGoal.categoria} onChange={e => setNewGoal({ ...newGoal, categoria: e.target.value })}>
                    {categoriasComMeta.map(c =>
                      <option key={c} value={c}>{visibleCatIcons[c] || '📦'} {c}</option>
                    )}
                  </select>
                </FormGroup>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    placeholder="R$ Limite mensal"
                    value={newGoal.valor}
                    onChange={e => setNewGoal({ ...newGoal, valor: e.target.value })}
                    style={{
                      flex: 1, padding: '0.7rem 0.875rem', border: '1px solid var(--dash-border)',
                      borderRadius: '0.5rem', fontSize: '0.875rem', outline: 'none',
                      background: 'var(--dash-input-bg)', color: 'var(--dash-heading)',
                      WebkitTextFillColor: 'var(--dash-heading)',
                    }}
                  />
                  <button
                    onClick={handleAddGoal}
                    style={{
                      background: 'var(--btn-bg, linear-gradient(135deg, #2563eb 0%, #60a5fa 100%))',
                      color: 'var(--btn-text, #fff)',
                      border: '1px solid var(--btn-border, transparent)',
                      borderRadius: '0.5rem',
                      padding: '0 1rem', cursor: 'pointer', display: 'flex', alignItems: 'center',
                    }}
                  >
                    <Plus size={18} />
                  </button>
                </div>
              </div>
            </ModalBody>

            <ModalFooter>
              <button className="cancel" onClick={handleClose} disabled={saving}>Fechar</button>
              <button className="save" onClick={handleSaveAllGoals} disabled={saving}>
                {saving ? 'Salvando...' : 'Salvar tudo'}
              </button>
            </ModalFooter>
          </ModalContent>
        </ModalOverlay>,
        // Portal para o container temático do Dashboard (não document.body): escapa do
        // stacking context dos panels transformados E mantém as variáveis --dash-* no escopo.
        document.getElementById('dashboard-root') || document.body
      )}
    </>
  );
}
