// Componente: Exportar
// Responsabilidade: baixar os dados da casa, em planilha ou em cópia completa. Mês que não carregou é
//   nomeado e nenhum arquivo sai incompleto.
// Depende de: services (extratos, investments, subscriptionService, api), utils/exportacao, EspacoContext

import React, { useCallback, useEffect, useState } from 'react';
import styled from 'styled-components';
import { Download } from 'lucide-react';
import Botao from '../base/Botao';
import Campo from '../base/Campo';
import Painel from '../base/Painel';
import { Nota, TituloSecao } from '../base/Texto';
import AvisoFalha from '../ui/AvisoFalha';
import { competenciaHoje } from '../dashboard/dashboardUtils';
import { useFinance } from '../../context/FinanceContext';
import { useAviso } from '../../contexts/AvisoContext';
import { useEspaco } from '../../contexts/EspacoContext';
import api from '../../services/api';
import { carregarMeses, obterExtrato } from '../../services/extratos';
import { listarInvestimentos } from '../../services/investments';
import { getSubscriptions } from '../../services/subscriptionService';
import { rotularCompetencia } from '../../utils/aportes';
import { mesesEntre, montarCopia, montarCsv } from '../../utils/exportacao';
import { listarNomesDeMeses } from '../../utils/relatorio';

const Periodo = styled.div`display: grid; grid-template-columns: 1fr 1fr; gap: var(--e3); margin: var(--e4) 0;`;
const Botoes = styled.div`display: flex; flex-wrap: wrap; gap: var(--e3); > * { flex: 1 0 auto; }`;

const baixar = (conteudo, nome, tipo) => {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const link = Object.assign(document.createElement('a'), { href: url, download: nome });
  link.click();
  URL.revokeObjectURL(url);
};

export default function Exportar() {
  const hoje = competenciaHoje();
  const { customCats, categoriasFalharam } = useFinance();
  const { pessoaDe, temEspaco } = useEspaco();
  const { avisar } = useAviso();
  // null: ainda não carregou.
  const [meses, setMeses] = useState(null);
  const [mesesFalharam, setMesesFalharam] = useState(false);
  const [de, setDe] = useState('');
  const [ate, setAte] = useState('');
  const [gerando, setGerando] = useState('');
  const [falha, setFalha] = useState(null); // { texto, formato }

  const carregar = useCallback(() => api.get('/wallet/meses').then(({ data }) => {
    // Mês à frente só tem parcelas a vencer: não é oferecido.
    const lista = (data?.meses || []).filter((m) => m <= hoje).sort();
    setMeses(lista);
    setMesesFalharam(false);
    setDe(lista[0] || '');
    setAte(lista[lista.length - 1] || '');
  }, () => setMesesFalharam(true)), [hoje]);
  useEffect(() => { carregar(); }, [carregar]);

  const gerar = async (formato) => {
    setFalha(null);
    setGerando(formato);
    try {
      const carga = await carregarMeses(mesesEntre(de, ate), { ignorarCache: true });
      const faltaram = carga.filter((m) => m.falhou).map((m) => m.competencia);
      if (faltaram.length) {
        setFalha({ formato, texto: `Não foi possível buscar ${listarNomesDeMeses(faltaram)}. Para não sair incompleto, o arquivo não foi gerado.` });
        return;
      }
      const transacoes = carga.flatMap((m) => m.extrato.transacoes.map((t) => ({ ...t, competencia: m.competencia })));
      if (formato === 'csv') {
        baixar(montarCsv(transacoes, (id) => pessoaDe(id)?.curto || ''), `waltrix_${de}_${ate}.csv`, 'text/csv;charset=utf-8');
      } else {
        if (categoriasFalharam) throw new Error('categorias não carregadas');
        const [{ limites }, { investimentos }, assinaturas] = await Promise.all([obterExtrato(hoje), listarInvestimentos(), getSubscriptions()]);
        const copia = montarCopia({ de, ate, transacoes, limites, investimentos, assinaturas, categorias: customCats });
        baixar(JSON.stringify(copia, null, 2), `waltrix_copia_${hoje}.json`, 'application/json');
      }
      avisar('Arquivo baixado.');
    } catch {
      setFalha({ formato, texto: 'Não foi possível gerar o arquivo. Confira a internet e tente de novo.' });
    } finally {
      setGerando('');
    }
  };

  const opcoes = (lista) => lista.map((m) => <option key={m} value={m}>{rotularCompetencia(m)}</option>);
  const botao = (formato, texto, variante) => (
    <Botao $variante={variante} onClick={() => gerar(formato)} disabled={Boolean(gerando)}>
      <Download size={18} aria-hidden="true" />{gerando === formato ? 'Gerando…' : texto}
    </Botao>
  );

  return (
    <Painel aria-labelledby="exportar">
      <TituloSecao id="exportar" tabIndex={-1}>Baixar os dados</TituloSecao>
      {mesesFalharam ? (
        <div style={{ marginTop: 16 }}><AvisoFalha onTentar={carregar}>Não foi possível carregar os meses.</AvisoFalha></div>
      ) : !meses ? <p role="status" style={{ marginTop: 12 }}>Carregando os meses…</p>
        : meses.length === 0 ? <p style={{ marginTop: 12 }}>Ainda não há lançamentos para baixar.</p> : (
          <>
            <Periodo>
              <Campo rotulo="De">
                <select value={de} onChange={(e) => { setDe(e.target.value); if (e.target.value > ate) setAte(e.target.value); }}>{opcoes(meses)}</select>
              </Campo>
              <Campo rotulo="Até">
                <select value={ate} onChange={(e) => setAte(e.target.value)}>{opcoes(meses.filter((m) => m >= de))}</select>
              </Campo>
            </Periodo>
            <Botoes>
              {botao('csv', 'Planilha', 'principal')}
              {botao('json', 'Cópia completa')}
            </Botoes>
            {falha && <div style={{ marginTop: 16 }}><AvisoFalha onTentar={() => gerar(falha.formato)}>{falha.texto}</AvisoFalha></div>}
            <Nota style={{ marginTop: 12 }}>
              A planilha (CSV) traz os lançamentos{temEspaco && ' dos dois'} e abre no Excel ou no Google Planilhas. A cópia completa (JSON)
              leva também limites, investimentos, assinaturas e categorias criadas.
            </Nota>
          </>
        )}
    </Painel>
  );
}
