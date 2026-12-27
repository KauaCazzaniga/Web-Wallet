// Hook: useMigracaoDeImportacoes
// Responsabilidade: ao abrir o app, levar para a conta as importações antigas deste navegador.
// Depende de: services/importacao, FinanceContext, AvisoContext

import { useEffect, useRef } from 'react';
import { useFinance } from '../context/FinanceContext';
import { useAviso } from '../contexts/AvisoContext';
import { migrarImportacoesLocais } from '../services/importacao';

export function useMigracaoDeImportacoes() {
  const { legacyImportedTransactions: antigas, clearLegacyImportedTransactions } = useFinance();
  const { avisar } = useAviso();
  // Uma tentativa por abertura. Ref, e não estado: mudar o estado reexecutaria o efeito.
  const tentouRef = useRef(false);

  useEffect(() => {
    if (!antigas.length || tentouRef.current) return;
    tentouRef.current = true;
    migrarImportacoesLocais(antigas, clearLegacyImportedTransactions).then(
      (gravadas) => { if (gravadas.length) avisar(`${gravadas.length} transações antigas deste navegador foram salvas na sua conta.`); },
      () => avisar('Não foi possível salvar na sua conta as importações antigas deste navegador.', { tipo: 'erro' }),
    );
  }, [antigas, clearLegacyImportedTransactions, avisar]);
}
