// Componente: CategoriasAprendidas
// Responsabilidade: as regras "usar sempre para" da casa (EC-10), com a opção de esquecer cada uma.
// Depende de: services/lancamentos, AvisoContext, components/base

import React, { useCallback, useEffect, useState } from 'react';
import Botao from '../base/Botao';
import Dialogo from '../base/Dialogo';
import IconeCategoria from '../base/IconeCategoria';
import { Item, Lista } from '../base/Lista';
import { Nota } from '../base/Texto';
import AvisoFalha from '../ui/AvisoFalha';
import { useAviso } from '../../contexts/AvisoContext';
import { esquecerRegra, listarRegras } from '../../services/lancamentos';
import { resolveCatDisplay } from '../dashboard/dashboardUtils';

export default function CategoriasAprendidas({ aoFechar }) {
  const { avisar } = useAviso();
  const [regras, setRegras] = useState(null);
  const [falhou, setFalhou] = useState(false);
  const [removendo, setRemovendo] = useState(null);

  const carregar = useCallback(() => listarRegras().then(
    (lista) => { setRegras(lista); setFalhou(false); },
    () => setFalhou(true),
  ), []);
  useEffect(() => { carregar(); }, [carregar]);

  const esquecer = async (regra) => {
    setRemovendo(regra.id);
    try {
      await esquecerRegra(regra.id);
      setRegras((atuais) => atuais.filter((r) => r.id !== regra.id));
      avisar(`Pronto. ${regra.destinatario} voltou a ter a categoria sugerida pelo app.`);
    } catch {
      avisar('Não foi possível esquecer a categoria. Tente de novo.', { tipo: 'erro' });
    } finally {
      setRemovendo(null);
    }
  };

  return (
    <Dialogo titulo="Categorias aprendidas" aoFechar={aoFechar}>
      <Nota>Valem para os lançamentos que chegam do banco. O que você editou à mão não muda.</Nota>
      {falhou && <AvisoFalha onTentar={carregar}>Não foi possível carregar as categorias aprendidas.</AvisoFalha>}
      {!falhou && regras === null && <p role="status">Carregando…</p>}
      {regras?.length === 0 && (
        <p>Nenhuma ainda. Troque a categoria de um lançamento e toque em &quot;Usar sempre para&quot; no aviso que aparece.</p>
      )}
      <Lista>
        {(regras || []).map((r) => (
          <Item key={r.id}>
            <IconeCategoria categoria={r.categoria} />
            <div><strong>{r.destinatario}</strong><small>{resolveCatDisplay(r.categoria).label}</small></div>
            <div>
              <Botao $variante="texto" onClick={() => esquecer(r)} disabled={removendo === r.id} aria-label={`Esquecer ${r.destinatario}`}>Esquecer</Botao>
            </div>
          </Item>
        ))}
      </Lista>
    </Dialogo>
  );
}
