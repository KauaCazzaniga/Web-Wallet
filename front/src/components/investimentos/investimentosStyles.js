// Módulo: investimentosStyles
// Responsabilidade: styled-components compartilhados pelos blocos da aba Investimentos —
//   painel, cabeçalho, botões, estado vazio e campos de formulário dos modais.
//   Todo tempo/curva de transição sai de `motion/tokens`; nenhum número solto aqui.
// Depende de: styled-components, motion/tokens

import styled, { keyframes } from 'styled-components';
import { DUR_CSS, EASE_CSS } from '../../motion/tokens';

// ─────────────────────────────────────────────────────────────
// FEEDBACK DE CARREGAMENTO
// ─────────────────────────────────────────────────────────────

const girar = keyframes`
  from { transform: rotate(0deg); }
  to   { transform: rotate(360deg); }
`;

/**
 * Spinner de carregamento. Precisa ser um styled-component: o nome do keyframe é
 * hasheado em build, então `style={{ animation: 'spin 1s ...' }}` referencia um
 * keyframe que não existe e o ícone nunca gira.
 */
export const Spinner = styled.span`
  display: inline-block;
  animation: ${girar} 1s linear infinite;
  @media (prefers-reduced-motion: reduce) { animation-duration: 3s; }
`;

export const LoadingBox = styled.div`
  display: flex; align-items: center; justify-content: center; gap: 0.5rem;
  padding: 4rem 1rem; color: var(--dash-muted); font-size: 0.9rem;
`;

// ─────────────────────────────────────────────────────────────
// PAINEL
// ─────────────────────────────────────────────────────────────

export const Panel = styled.section`
  background: var(--dash-surface); padding: 1.5rem; border-radius: 0.875rem;
  border: 1px solid var(--dash-border); box-shadow: var(--dash-soft-shadow);
  @media (max-width: 600px) { padding: 1.15rem; }
`;

export const PanelHeader = styled.header`
  display: flex; align-items: flex-start; justify-content: space-between;
  gap: 1rem; margin-bottom: 1.25rem;
`;

export const PanelTitle = styled.div`
  min-width: 0;
  h2 { font-size: 1rem; font-weight: 700; color: var(--dash-heading); }
  p  { font-size: 0.8rem; color: var(--dash-muted); margin-top: 0.2rem; }
`;

export const AddButton = styled.button`
  display: inline-flex; align-items: center; gap: 0.4rem; flex-shrink: 0;
  padding: 0.55rem 1rem; border: none; border-radius: 0.65rem; cursor: pointer;
  font-family: inherit; font-size: 0.8rem; font-weight: 700; color: #fff;
  background: ${p => p.$color
    ? `linear-gradient(135deg, ${p.$color}cc, ${p.$color})`
    : 'linear-gradient(135deg, #2563eb, #60a5fa)'};
  box-shadow: 0 8px 20px ${p => (p.$color ? `${p.$color}44` : 'rgba(37,99,235,0.32)')};
  transition: transform ${DUR_CSS.fast} ${EASE_CSS.out}, filter ${DUR_CSS.fast} ${EASE_CSS.out};
  &:hover { transform: translateY(-2px); filter: brightness(1.08); }
  &:active { transform: translateY(0); }
  @media (prefers-reduced-motion: reduce) { transition: none; &:hover { transform: none; } }
`;

export const IconBtn = styled.button`
  display: flex; align-items: center; justify-content: center;
  padding: 0.4rem; border: none; border-radius: 0.45rem; cursor: pointer;
  background: none; color: var(--dash-muted);
  transition: background ${DUR_CSS.fast} ${EASE_CSS.out}, color ${DUR_CSS.fast} ${EASE_CSS.out};
  &:hover {
    background: ${p => (p.$danger ? 'var(--dash-danger-soft)' : 'var(--dash-primary-soft)')};
    color: ${p => (p.$danger ? '#ef4444' : 'var(--dash-primary)')};
  }
  &:focus-visible { outline: 2px solid var(--dash-primary); outline-offset: 1px; }
`;

export const EmptyState = styled.div`
  text-align: center; padding: 3rem 1rem; color: var(--dash-muted);
  font-size: 0.875rem; display: flex; flex-direction: column; align-items: center;
  p { margin-top: 0.5rem; font-size: 0.8rem; }
`;

// ─────────────────────────────────────────────────────────────
// PROGRESSO — sempre scaleX, nunca width
// ─────────────────────────────────────────────────────────────
// `width` força layout a cada quadro; `scaleX` roda no compositor. É o que mantém
// 60fps no celular, que é onde um app de finanças é realmente usado.

export const ProgressTrack = styled.div`
  height: ${p => p.$alto ? '8px' : '6px'};
  border-radius: 999px; background: var(--dash-border); overflow: hidden;
`;

export const ProgressFill = styled.div`
  height: 100%; width: 100%; border-radius: 999px;
  transform-origin: left center;
  background: ${p => p.$cor || 'var(--dash-primary)'};
`;

// ─────────────────────────────────────────────────────────────
// FORMULÁRIOS (modais e painel de configuração)
// ─────────────────────────────────────────────────────────────

export const FormGroup = styled.div`
  display: flex; flex-direction: column; gap: 0.4rem; margin-bottom: 0.875rem;
  label {
    font-size: 0.72rem; font-weight: 700; color: var(--dash-muted-strong);
    text-transform: uppercase; letter-spacing: 0.03em;
  }
  input, select {
    padding: 0.7rem 0.875rem; border: 1px solid var(--dash-border); border-radius: 0.5rem;
    font-family: inherit; font-size: 0.875rem; outline: none;
    background: var(--dash-input-bg); color: var(--dash-heading);
    -webkit-text-fill-color: var(--dash-heading); appearance: none;
    transition: border-color ${DUR_CSS.fast} ${EASE_CSS.out}, box-shadow ${DUR_CSS.fast} ${EASE_CSS.out};
    &:focus {
      border-color: var(--dash-primary); background: var(--dash-surface);
      box-shadow: 0 0 0 3px rgba(96,165,250,0.14);
    }
    &:disabled { opacity: 0.7; cursor: not-allowed; }
  }
  select option { color: var(--dash-heading); background: var(--dash-surface); }
  small { color: var(--dash-muted); font-size: 0.75rem; }
`;

export const FormRow = styled.div`
  display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem;
  @media (max-width: 480px) { grid-template-columns: 1fr; }
`;

export const FormActions = styled.div`
  display: flex; justify-content: flex-end; gap: 0.75rem; margin-top: 1.5rem;
  flex-wrap: wrap;
  button {
    padding: 0.55rem 1.25rem; border-radius: 0.5rem; font-family: inherit;
    font-weight: 600; cursor: pointer; border: none; font-size: 0.875rem;
    transition: filter ${DUR_CSS.fast} ${EASE_CSS.out};
    &:disabled { opacity: 0.55; cursor: not-allowed; }
    &:focus-visible { outline: 2px solid var(--dash-primary); outline-offset: 2px; }
  }
  .cancel { background: var(--dash-surface-muted); color: var(--dash-text); &:hover { filter: brightness(1.06); } }
  .save   { background: linear-gradient(135deg, #2563eb, #60a5fa); color: #fff; &:hover { filter: brightness(1.08); } }
  .danger { background: #ef4444; color: #fff; &:hover { filter: brightness(1.08); } }
`;

export const IconPicker = styled.div`
  display: flex; flex-wrap: wrap; gap: 0.4rem; margin-top: 0.25rem;
`;

export const IconChoice = styled.button`
  width: 2.2rem; height: 2.2rem; border-radius: 0.5rem; font-size: 1rem;
  border: 1.5px solid ${p => (p.$selected ? 'var(--dash-primary)' : 'var(--dash-border)')};
  background: ${p => (p.$selected ? 'var(--dash-primary-soft)' : 'var(--dash-input-bg)')};
  cursor: pointer; display: grid; place-items: center;
  transition: border-color ${DUR_CSS.fast} ${EASE_CSS.out}, transform ${DUR_CSS.tap} ${EASE_CSS.out};
  &:hover { border-color: var(--dash-primary); }
  &:active { transform: scale(0.94); }
  @media (prefers-reduced-motion: reduce) { transition: none; &:active { transform: none; } }
`;

export const ColorPicker = styled.div`
  display: flex; flex-wrap: wrap; gap: 0.4rem; margin-top: 0.25rem;
`;

export const ColorChoice = styled.button`
  width: 1.5rem; height: 1.5rem; border-radius: 50%; cursor: pointer; outline: none;
  border: 2px solid ${p => (p.$selected ? 'var(--dash-heading)' : 'transparent')};
  background: ${p => p.$color};
  transition: transform ${DUR_CSS.fast} ${EASE_CSS.out};
  &:hover { transform: scale(1.15); }
  &:focus-visible { outline: 2px solid var(--dash-primary); outline-offset: 2px; }
  @media (prefers-reduced-motion: reduce) { transition: none; &:hover { transform: none; } }
`;
