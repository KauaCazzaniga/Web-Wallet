import React, { useMemo } from 'react';
import styled from 'styled-components';
import { AlertTriangle, FileText, X } from 'lucide-react';
import TransacaoCategorizavel from './TransacaoCategorizavel';
import SeletorDestinoInvestimento from './SeletorDestinoInvestimento';

const Overlay = styled.div`
  position: fixed;
  inset: 0;
  z-index: 600;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(15, 23, 42, 0.76);
`;

const Card = styled.div`
  width: min(1040px, calc(100vw - 2rem));
  max-height: calc(100vh - 3rem);
  overflow: hidden;
  display: grid;
  grid-template-rows: auto auto auto 1fr auto;
  border-radius: 1.25rem;
  border: 1px solid var(--dash-border);
  background: var(--dash-surface);
  box-shadow: var(--dash-shadow);
`;

const Header = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
  padding: 1.35rem 1.5rem 1rem;
  border-bottom: 1px solid var(--dash-border);

  h3 {
    margin: 0 0 0.25rem;
    color: var(--dash-heading);
    font-size: 1.08rem;
  }

  p {
    margin: 0;
    color: var(--dash-muted);
    font-size: 0.84rem;
    line-height: 1.6;
  }
`;

const CloseButton = styled.button`
  border: none;
  background: none;
  color: var(--dash-muted);
  cursor: pointer;
  padding: 0.25rem;
`;

const AvisoDuplicidade = styled.p`
  display: flex; gap: 0.6rem; margin: 0; padding: 0.8rem 1.5rem;
  border-bottom: 1px solid var(--dash-warn-border);
  background: var(--dash-warn-soft); color: var(--dash-warn-text);
  font-size: 0.84rem; line-height: 1.5;
  svg { flex-shrink: 0; margin-top: 0.2rem; }
`;

const Summary = styled.div`
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0.85rem;
  padding: 1rem 1.5rem;
  border-bottom: 1px solid var(--dash-border);

  @media (max-width: 880px) {
    grid-template-columns: 1fr 1fr;
  }
`;

const SummaryItem = styled.div`
  padding: 0.9rem 1rem;
  border-radius: 0.95rem;
  border: 1px solid var(--dash-border);
  background: var(--dash-surface-muted);

  small {
    display: block;
    margin-bottom: 0.32rem;
    color: var(--dash-muted);
    font-size: 0.72rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }

  strong {
    color: var(--dash-heading);
    font-size: 0.9rem;
  }
`;

const List = styled.div`
  overflow-y: auto;
  padding: 1rem 1.5rem 0;
  display: grid;
  gap: 0.85rem;
`;

const Footer = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 1rem 1.5rem 1.35rem;
  border-top: 1px solid var(--dash-border);
`;

const CountText = styled.div`
  color: var(--dash-muted);
  font-size: 0.84rem;
`;

const Actions = styled.div`
  display: flex;
  align-items: center;
  gap: 0.75rem;
`;

const Button = styled.button`
  padding: 0.75rem 1.1rem;
  border-radius: 0.8rem;
  border: ${(props) => (props.$primary ? 'none' : '1px solid var(--dash-border-strong)')};
  background: ${(props) => (props.$primary
    ? 'var(--btn-bg, linear-gradient(135deg, #2563eb 0%, #60a5fa 100%))'
    : 'var(--dash-surface-muted)')};
  color: ${(props) => (props.$primary ? 'var(--btn-text, #ffffff)' : 'var(--dash-heading)')};
  border-color: ${(props) => (props.$primary ? 'var(--btn-border, transparent)' : 'var(--dash-border-strong)')};
  cursor: pointer;
  font-size: 0.88rem;
  font-weight: 700;
  transition: transform 0.18s ease, filter 0.18s ease;

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  &:hover:not(:disabled) {
    transform: translateY(-1px);
    filter: brightness(1.04);
  }
`;

const Item = styled.div`
  display: grid;
  gap: 0.65rem;
`;

const DestinoBox = styled.div`
  padding: 0.85rem 1rem;
  border-radius: 0.95rem;
  border: 1px solid var(--dash-border-strong);
  background: var(--dash-surface-muted);

  > p {
    margin: 0 0 0.6rem;
    color: var(--dash-muted);
    font-size: 0.78rem;
    font-weight: 700;
  }
`;

const EmptyState = styled.div`
  padding: 2rem 1rem 2.6rem;
  text-align: center;
  color: var(--dash-muted);
  display: grid;
  gap: 0.65rem;
  place-items: center;
`;

const formatPeriod = (periodo) => {
  if (!periodo?.inicio && !periodo?.fim) return 'Período não identificado';
  return `${periodo?.inicio || '—'} até ${periodo?.fim || '—'}`;
};

export default function ImportModal({
  open,
  parsedData,
  categories,
  saving = false,
  onClose,
  onConfirm,
  onChangeCategory,
  onChangeType,
  onToggleInclude,
  temConexaoBancaria = false,
  destinos = {},
  onChangeDestino,
}) {
  const transactions = useMemo(
    () => parsedData?.transacoes || [],
    [parsedData?.transacoes],
  );
  const includedCount = useMemo(
    () => transactions.filter((transaction) => transaction.incluir).length,
    [transactions],
  );
  // Decisão #4 / RW-1: bloqueia confirmação enquanto alguma linha selecionada de
  // Investimentos estiver sem destino atribuído.
  const investimentoSemDestino = useMemo(
    () => transactions.some(
      (t) => t.incluir && t.categoria === 'Investimentos' && !destinos[t.idLocal],
    ),
    [transactions, destinos],
  );

  if (!open) return null;

  return (
    <Overlay onClick={(event) => event.target === event.currentTarget && onClose()}>
      <Card>
        <Header>
          <div>
            <h3>Revisar transações do extrato</h3>
            <p>
              Confirme as categorias e escolha o que importar. As possíveis duplicatas vêm
              desmarcadas: toque em Manter se forem lançamentos diferentes.
            </p>
          </div>
          <CloseButton type="button" onClick={onClose} aria-label="Fechar">
            <X size={18} />
          </CloseButton>
        </Header>

        {/* Sempre presente para não deslocar as faixas do grid */}
        <div>
          {temConexaoBancaria && (
            <AvisoDuplicidade role="note">
              <AlertTriangle size={16} aria-hidden="true" />
              Você tem um banco conectado. Se este extrato for dele, algumas transações podem entrar
              duas vezes. As que reconhecemos vêm desmarcadas; confira as outras.
            </AvisoDuplicidade>
          )}
        </div>

        <Summary>
          <SummaryItem>
            <small>Banco</small>
            <strong>{parsedData?.banco || 'Não identificado'}</strong>
          </SummaryItem>
          <SummaryItem>
            <small>Período</small>
            <strong>{formatPeriod(parsedData?.periodo)}</strong>
          </SummaryItem>
          <SummaryItem>
            <small>Total extraído</small>
            <strong>{transactions.length} transações</strong>
          </SummaryItem>
          <SummaryItem>
            <small>Observações</small>
            <strong>{parsedData?.observacoes || 'Nenhuma inconsistência relevante'}</strong>
          </SummaryItem>
        </Summary>

        <List>
          {transactions.length === 0 ? (
            <EmptyState>
              <FileText size={28} />
              Nenhuma transação pronta para revisão.
            </EmptyState>
          ) : transactions.map((transaction) => (
            <Item key={transaction.idLocal}>
              <TransacaoCategorizavel
                transaction={transaction}
                categories={categories}
                onChangeCategory={onChangeCategory}
                onChangeType={onChangeType}
                onToggleInclude={onToggleInclude}
              />
              {transaction.categoria === 'Investimentos' && (
                <DestinoBox>
                  <p>Destino do investimento</p>
                  <SeletorDestinoInvestimento
                    onChange={(destino) => onChangeDestino?.(transaction.idLocal, destino)}
                  />
                </DestinoBox>
              )}
            </Item>
          ))}
        </List>

        <Footer>
          <CountText>
            {investimentoSemDestino
              ? 'Escolha um destino para cada linha de Investimentos'
              : `${includedCount} transações serão importadas`}
          </CountText>
          <Actions>
            <Button type="button" onClick={onClose} disabled={saving}>Cancelar</Button>
            <Button type="button" $primary onClick={onConfirm} disabled={saving || includedCount === 0 || investimentoSemDestino}>
              {saving ? 'Salvando...' : `Confirmar ${includedCount} transações`}
            </Button>
          </Actions>
        </Footer>
      </Card>
    </Overlay>
  );
}
