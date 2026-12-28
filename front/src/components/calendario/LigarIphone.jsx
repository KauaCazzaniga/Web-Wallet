// Componente: LigarIphone
// Responsabilidade: criar o endereço secreto do mural e levar a pessoa até a assinatura no calendário do iPhone.
//   O endereço aparece uma vez só, enquanto a janela está aberta (CV-6).
// Depende de: components/base, services/vencimentos, AvisoContext

import React, { useRef, useState } from 'react';
import styled from 'styled-components';
import { CalendarPlus, Copy } from 'lucide-react';
import Botao from '../base/Botao';
import Campo from '../base/Campo';
import Dialogo, { Acoes } from '../base/Dialogo';
import Marcar from '../base/Marcar';
import { Erro, Nota } from '../base/Texto';
import { useAviso } from '../../contexts/AvisoContext';
import { enderecosDoCalendario, ligarAparelho } from '../../services/vencimentos';

const Corpo = styled.div`
  display: grid; gap: var(--e4);
  p { margin: 0; text-wrap: pretty; } label { font-size: var(--t-corpo); }
  ol { display: grid; gap: var(--e2); margin: 0; padding-left: 22px; } li::marker { font-weight: 700; color: var(--titulo); }
`;

/** @param {{ aoLigar: () => void, aoFechar: () => void }} props */
export default function LigarIphone({ aoLigar, aoFechar }) {
  const { avisar } = useAviso();
  const [mostrarValor, setMostrarValor] = useState(false);
  const [enderecos, setEnderecos] = useState(null); // só em memória
  const [falha, setFalha] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const campoRef = useRef(null);

  const ligar = async () => {
    setFalha('');
    setOcupado(true);
    try {
      setEnderecos(enderecosDoCalendario((await ligarAparelho(mostrarValor)).token));
      aoLigar();
    } catch (erro) {
      setFalha(erro?.response?.data?.erro || 'Não foi possível ligar agora. Tente de novo.');
    } finally { setOcupado(false); }
  };
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(enderecos.copiar);
      avisar('Endereço copiado.');
    } catch {
      campoRef.current?.select();
      avisar('Não foi possível copiar sozinho. O endereço está selecionado: copie com o teclado.', { tipo: 'erro' });
    }
  };

  return (
    <Dialogo titulo="Ligar ao calendário do iPhone" aoFechar={aoFechar} bloqueado={ocupado}>
      {!enderecos ? (
        <Corpo>
          <p>Os vencimentos do mural passam a aparecer no app Calendário, com alerta às 9h nos dias que vocês escolherem.</p>
          <p>Abra esta tela <strong>no próprio iPhone</strong>. Cada um liga o seu.</p>
          <Marcar><input type="checkbox" checked={mostrarValor} onChange={(e) => setMostrarValor(e.target.checked)} />Mostrar o valor no alerta</Marcar>
          <Nota>O alerta aparece com a tela bloqueada. Sem marcar, vai só o nome da conta.</Nota>
          {falha && <Erro role="alert">{falha}</Erro>}
          <Acoes>
            <Botao onClick={aoFechar} disabled={ocupado}>Agora não</Botao>
            <Botao $variante="principal" onClick={ligar} disabled={ocupado}>{ocupado ? 'Preparando…' : 'Continuar'}</Botao>
          </Acoes>
        </Corpo>
      ) : (
        <Corpo>
          <ol>
            <li>Toque em <strong>Abrir no Calendário</strong> e confirme em <strong>Assinar</strong>.</li>
            <li>Se aparecer a opção <strong>Remover Alarmes</strong>, deixe desligada. Sem isso, o iPhone não toca.</li>
            <li>Pronto. O iPhone busca as novidades sozinho, algumas vezes por dia.</li>
          </ol>
          <Botao as="a" $variante="principal" href={enderecos.abrir}><CalendarPlus size={18} aria-hidden="true" />Abrir no Calendário</Botao>
          <Campo rotulo="Ou copie o endereço" dica="Quem tiver este endereço vê o mural. Ele só aparece agora; se vazar, desligue e ligue de novo.">
            <input ref={campoRef} readOnly value={enderecos.copiar} onFocus={(e) => e.target.select()} />
          </Campo>
          <Acoes>
            <Botao onClick={copiar}><Copy size={18} aria-hidden="true" />Copiar</Botao>
            <Botao onClick={aoFechar}>Terminei</Botao>
          </Acoes>
        </Corpo>
      )}
    </Dialogo>
  );
}
