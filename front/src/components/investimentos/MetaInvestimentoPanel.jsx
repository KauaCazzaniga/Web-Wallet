// Componente: MetaInvestimentoPanel
// Responsabilidade: bloco "Meta do mês" da aba Investimentos — o MetaInvestimentoCard é o
//   protagonista e a configuração (renda + percentual) fica atrás de um botão "Editar".
//   Antes, o formulário ocupava espaço nobre no topo: é coisa que se configura uma vez.
// Depende de: dashboard/MetaInvestimentoCard, investimentosStyles, motion/*

import React, { useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import { AnimatePresence, motion } from 'motion/react';
import { SlidersHorizontal, X } from 'lucide-react';
import MetaInvestimentoCard from '../dashboard/MetaInvestimentoCard';
import { FormGroup, FormActions } from './investimentosStyles';
import { DUR, DUR_CSS, EASE, EASE_CSS } from '../../motion/tokens';
import { useReducedMotion } from '../../motion/useReducedMotion';
import { fmt } from './investimentosUtils';

const ID_CONFIG = 'meta-investimento-config';

// ─────────────────────────────────────────────────────────────
// STYLED
// ─────────────────────────────────────────────────────────────

const Bloco = styled.div`
  display: flex; flex-direction: column; gap: 0.65rem;
`;

const Barra = styled.div`
  display: flex; align-items: center; justify-content: space-between;
  gap: 0.75rem; flex-wrap: wrap;
  padding: 0.7rem 1rem; border-radius: 0.75rem;
  background: var(--dash-surface-muted); border: 1px solid var(--dash-border);
`;

const Resumo = styled.p`
  font-size: 0.78rem; color: var(--dash-muted); min-width: 0;
  strong { color: var(--dash-muted-strong); font-weight: 700; }
`;

const BotaoEditar = styled.button`
  display: inline-flex; align-items: center; gap: 0.4rem; flex-shrink: 0;
  padding: 0.45rem 0.85rem; border-radius: 0.55rem; cursor: pointer;
  font-family: inherit; font-size: 0.78rem; font-weight: 700;
  color: var(--dash-primary); background: var(--dash-primary-soft);
  border: 1px solid var(--dash-border-strong);
  transition: filter ${DUR_CSS.fast} ${EASE_CSS.out}, transform ${DUR_CSS.tap} ${EASE_CSS.out};
  &:hover { filter: brightness(1.08); }
  &:active { transform: scale(0.97); }
  &:focus-visible { outline: 2px solid var(--dash-primary); outline-offset: 2px; }
  @media (prefers-reduced-motion: reduce) { transition: none; &:active { transform: none; } }
`;

const Config = styled(motion.div)`
  padding: 1.25rem; border-radius: 0.875rem;
  background: var(--dash-surface); border: 1px solid var(--dash-border);
  box-shadow: var(--dash-soft-shadow);
`;

const SliderRow = styled.div`
  display: flex; align-items: center; gap: 0.875rem;
  input[type="range"] { flex: 1; accent-color: var(--dash-primary); cursor: pointer; }
`;

const SliderValue = styled.strong`
  font-size: 0.95rem; font-weight: 700; color: var(--dash-primary);
  min-width: 3rem; text-align: right; font-variant-numeric: tabular-nums;
`;

const SugestaoBox = styled.div`
  margin-top: 0.25rem; padding: 0.85rem 1.1rem; border-radius: 0.65rem;
  background: var(--dash-primary-soft); border: 1px solid var(--dash-border-strong);
  display: flex; align-items: center; justify-content: space-between; gap: 0.75rem;
  span   { font-size: 0.78rem; color: var(--dash-muted-strong); font-weight: 600; }
  strong { font-size: 1.15rem; font-weight: 700; color: var(--dash-primary); font-variant-numeric: tabular-nums; }
`;

// ─────────────────────────────────────────────────────────────
// COMPONENTE
// ─────────────────────────────────────────────────────────────

/**
 * Bloco da meta mensal de investimento.
 *
 * @param {number|null} aportadoNoMes - aporte líquido da competência (ledger); null = não carregou
 * @param {Function} onTentarDeNovo  - recarrega quando o aporte não pôde ser lido
 * @param {number}   sugestaoMensal - renda × percentual (0 = renda não configurada)
 * @param {string}   rendaInput     - valor cru do input de renda (string, controlado pela página)
 * @param {number}   percentInt     - percentual inteiro do slider (1..100)
 * @param {boolean}  salvando
 * @param {Function} onChangeRenda   - (valor: string) => void
 * @param {Function} onChangePercent - (inteiro: number) => void
 * @param {Function} onSalvar        - () => Promise<boolean> — true fecha o editor
 */
export default function MetaInvestimentoPanel({
  aportadoNoMes = 0,
  onTentarDeNovo,
  sugestaoMensal = 0,
  rendaInput = '',
  percentInt = 10,
  salvando = false,
  onChangeRenda,
  onChangePercent,
  onSalvar,
}) {
  const reduzido = useReducedMotion();
  const [editando, setEditando] = useState(false);
  const rendaRef = useRef(null);

  // Abrir o editor sem levar o foco até o campo obrigaria o usuário a caçar o input —
  // é o mesmo motivo pelo qual o CTA "Informe sua renda" abre este bloco.
  useEffect(() => {
    if (editando) rendaRef.current?.focus();
  }, [editando]);

  const renda = Math.max(0, Number(rendaInput) || 0);

  async function salvar() {
    const sucesso = await onSalvar?.();
    if (sucesso !== false) setEditando(false);
  }

  const transicao = reduzido
    ? { duration: DUR.fast, ease: EASE.out }
    : { duration: DUR.base, ease: EASE.out };

  return (
    <Bloco>
      <MetaInvestimentoCard
        aportadoNoMes={aportadoNoMes}
        falhou={aportadoNoMes === null}
        onTentarDeNovo={onTentarDeNovo}
        sugestaoMensal={sugestaoMensal}
        onConfigurarRenda={() => setEditando(true)}
      />

      <Barra>
        <Resumo>
          {renda > 0
            ? <>Sugestão de <strong>{percentInt}%</strong> sobre a renda de <strong>{fmt(renda)}</strong></>
            : <>Renda mensal ainda não configurada</>}
        </Resumo>
        <BotaoEditar
          type="button"
          onClick={() => setEditando(aberto => !aberto)}
          aria-expanded={editando}
          aria-controls={ID_CONFIG}
        >
          {editando ? <X size={14} aria-hidden="true" /> : <SlidersHorizontal size={14} aria-hidden="true" />}
          {editando ? 'Fechar' : 'Editar meta'}
        </BotaoEditar>
      </Barra>

      <AnimatePresence initial={false}>
        {editando && (
          <Config
            id={ID_CONFIG}
            // Só opacidade e deslocamento: animar `height` forçaria layout a cada quadro.
            initial={{ opacity: 0, y: reduzido ? 0 : -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: reduzido ? 0 : -8 }}
            transition={transicao}
          >
            <FormGroup>
              <label htmlFor="meta-renda">Renda mensal (R$)</label>
              <input
                id="meta-renda"
                ref={rendaRef}
                type="number" min="0" step="0.01" placeholder="0,00"
                value={rendaInput}
                onChange={e => onChangeRenda?.(e.target.value)}
              />
            </FormGroup>

            <FormGroup>
              <label htmlFor="meta-percentual">Percentual de sugestão</label>
              <SliderRow>
                <input
                  id="meta-percentual"
                  type="range" min="1" max="100" step="1"
                  value={percentInt}
                  onChange={e => onChangePercent?.(Number(e.target.value))}
                />
                <SliderValue>{percentInt}%</SliderValue>
              </SliderRow>
            </FormGroup>

            <SugestaoBox>
              <span>Sugestão de aporte mensal</span>
              <strong>{fmt(sugestaoMensal)}</strong>
            </SugestaoBox>

            <FormActions>
              <button type="button" className="cancel" disabled={salvando} onClick={() => setEditando(false)}>
                Cancelar
              </button>
              <button type="button" className="save" disabled={salvando} onClick={salvar}>
                {salvando ? 'Salvando…' : 'Salvar meta'}
              </button>
            </FormActions>
          </Config>
        )}
      </AnimatePresence>
    </Bloco>
  );
}
