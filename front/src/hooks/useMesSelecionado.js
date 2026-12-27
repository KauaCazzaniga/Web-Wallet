// Hook: useMesSelecionado
// Responsabilidade: o mês em foco nas telas Mês e Lançamentos, guardado em `?mes=` (o atual não aparece
//   no endereço, então abrir o app é sempre abrir no mês atual), e os meses que têm lançamento.
// Depende de: api, services/extratos, utils/mes, react-router-dom

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../services/api';
import { aoLimparExtratos } from '../services/extratos';
import { opcoesDeMes } from '../utils/mes';
import { diaHoje } from '../components/dashboard/dashboardUtils';

/**
 * @returns {{ mes: string, hoje: string, ehFuturo: boolean, opcoes: object, definirMes: Function }}
 *   Se a lista de meses falhar, as setas continuam funcionando.
 */
export function useMesSelecionado() {
  const [busca, setBusca] = useSearchParams();
  const [meses, setMeses] = useState([]);
  const hoje = diaHoje();
  const atual = hoje.slice(0, 7);
  const pedido = busca.get('mes');
  const mes = /^\d{4}-(0[1-9]|1[0-2])$/.test(pedido || '') ? pedido : atual;

  useEffect(() => {
    let vivo = true;
    const carregar = () => api.get('/wallet/meses').then(
      ({ data }) => { if (vivo) setMeses(data?.meses || []); },
      () => {},
    );
    carregar();
    const parar = aoLimparExtratos(carregar);
    return () => { vivo = false; parar(); };
  }, []);

  const definirMes = useCallback((novo) => setBusca((anterior) => {
    const proxima = new URLSearchParams(anterior);
    if (novo === atual) proxima.delete('mes'); else proxima.set('mes', novo);
    return proxima;
  }, { replace: true }), [setBusca, atual]);

  const opcoes = useMemo(() => opcoesDeMes({ mes, meses, hoje }), [mes, meses, hoje]);
  return { mes, hoje, ehFuturo: mes > atual, opcoes, definirMes };
}
