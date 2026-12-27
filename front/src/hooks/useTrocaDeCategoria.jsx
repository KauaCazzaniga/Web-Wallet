// Hook: useTrocaDeCategoria
// Responsabilidade: trocar a categoria com desfazer e oferecer "Usar sempre para <destinatário>"
//   (EC-10). Devolve o diálogo pronto para a tela renderizar.
// Depende de: services/lancamentos, AvisoContext, DialogoCategoria

import React, { useCallback, useState } from 'react';
import DialogoCategoria from '../components/lancamentos/DialogoCategoria';
import { useAviso } from '../contexts/AvisoContext';
import { ensinarCategoria, esquecerRegra, trocarCategoria } from '../services/lancamentos';
import { resolveCatDisplay } from '../components/dashboard/dashboardUtils';

const motivo = (erro, padrao) => erro?.response?.data?.erro || padrao;
const quantos = (n) => (n === 0 ? '' : n === 1 ? ' Mais 1 lançamento mudou junto.' : ` Mais ${n} lançamentos mudaram junto.`);

/** @returns {{ abrir: (lancamento: object) => void, dialogo: React.ReactNode }} */
export function useTrocaDeCategoria() {
  const { avisar } = useAviso();
  const [lancamento, setLancamento] = useState(null);

  const esquecer = useCallback(async (regra) => {
    try {
      await esquecerRegra(regra.id);
      avisar(`Pronto. ${regra.destinatario} voltou a ter a categoria sugerida pelo app.`);
    } catch (erro) {
      avisar(motivo(erro, 'Não foi possível desfazer. Tente de novo.'), { tipo: 'erro' });
    }
  }, [avisar]);

  const ensinar = useCallback(async (alvo, categoria) => {
    try {
      const { regra, atualizados } = await ensinarCategoria(alvo._id, categoria);
      avisar(
        `Combinado: ${regra.destinatario} sempre em ${resolveCatDisplay(categoria).label}.${quantos(atualizados)}`,
        { acoes: [{ nome: 'Desfazer', aoClicar: () => esquecer(regra) }] },
      );
    } catch (erro) {
      avisar(motivo(erro, 'Não foi possível guardar a regra. Tente de novo.'), { tipo: 'erro' });
    }
  }, [avisar, esquecer]);

  const desfazer = useCallback(async (alvo) => {
    try {
      await trocarCategoria(alvo._id, alvo.categoria);
      avisar(`${alvo.descricao}: de volta em ${resolveCatDisplay(alvo.categoria).label}.`);
    } catch (erro) {
      avisar(motivo(erro, 'Não foi possível desfazer. Tente de novo.'), { tipo: 'erro' });
    }
  }, [avisar]);

  const escolher = async (categoria) => {
    const alvo = lancamento;
    setLancamento(null);
    try {
      await trocarCategoria(alvo._id, categoria);
      avisar(`${alvo.descricao}: agora em ${resolveCatDisplay(categoria).label}.`, {
        acoes: [
          ...(alvo.destinatario ? [{ nome: `Usar sempre para ${alvo.destinatario}`, aoClicar: () => ensinar(alvo, categoria) }] : []),
          { nome: 'Desfazer', aoClicar: () => desfazer(alvo) },
        ],
      });
    } catch (erro) {
      avisar(motivo(erro, 'Não foi possível trocar a categoria. Tente de novo.'), { tipo: 'erro' });
    }
  };

  return {
    abrir: setLancamento,
    dialogo: lancamento && (
      <DialogoCategoria lancamento={lancamento} aoEscolher={escolher} aoFechar={() => setLancamento(null)} />
    ),
  };
}
