import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import styled from 'styled-components';
import { Download } from 'lucide-react';

import { carregarMeses } from '../services/extratos';
import { AuthContext } from '../contexts/AuthContext';
import { ThemeContext } from '../contexts/ThemeContext';
import Casca from '../components/base/Casca';
import { TituloTela, Nota } from '../components/base/Texto';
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

// Só as cores antigas desta tela (etapa 5): a moldura é a Casca.
const AppContainer = styled.div`
  padding-top: 28px;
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


const ContentWrapper = styled.div`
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

  h2 {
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


export default function Relatorios() {
  const { isDark } = useContext(ThemeContext);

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

  return (
    <Casca titulo="Relatórios">
    <AppContainer $dark={isDark}>
          <ContentWrapper>
            <div>
              <TituloTela>Relatórios</TituloTela>
              {!loading && !nadaCarregou && <Nota>{formatCurrencyBRL(resumo.totalDespesas)} em gastos no período</Nota>}
            </div>
            <SectionCard>
              <SectionHead>
                <div>
                  <h2>Gastos por mês</h2>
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
    </AppContainer>
    </Casca>
  );
}
