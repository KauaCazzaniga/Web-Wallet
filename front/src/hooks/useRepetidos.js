// Hook: useRepetidos
// Responsabilidade: os gastos que podem estar contados duas vezes (RP-21), relidos quando algum lançamento muda.
// Depende de: services/repetidos, services/extratos

import { useEffect, useState } from 'react';
import { aoLimparExtratos } from '../services/extratos';
import { listarRepetidos } from '../services/repetidos';

/**
 * Falha não vira aviso: é uma conferência a mais, e a tela não afirma nada quando ela não aparece.
 * @returns {Array<{ nosso: object, doBanco: object }>|null} null enquanto carrega
 */
export function useRepetidos() {
  const [repetidos, setRepetidos] = useState(null);
  useEffect(() => {
    let vale = true;
    const carregar = () => listarRepetidos()
      .then((lista) => vale && setRepetidos(lista))
      .catch(() => vale && setRepetidos((atuais) => atuais || []));
    carregar();
    const parar = aoLimparExtratos(carregar);
    return () => { vale = false; parar(); };
  }, []);
  return repetidos;
}
