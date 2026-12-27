// Componente: Convite
// Responsabilidade: convidar a outra pessoa. O link aparece uma única vez, logo depois de criado.
// Depende de: services/espaco, EspacoContext, utils/convite, components/base

import React, { useRef, useState } from 'react';
import styled from 'styled-components';
import { Copy, UserPlus } from 'lucide-react';
import Botao from '../base/Botao';
import Campo from '../base/Campo';
import Painel from '../base/Painel';
import { Erro, Nota, TituloSecao } from '../base/Texto';
import { useAviso } from '../../contexts/AvisoContext';
import { useEspaco } from '../../contexts/EspacoContext';
import { cancelarConvite, criarConvite } from '../../services/espaco';
import { linkDoConvite } from '../../utils/convite';
import { diaPorExtenso } from '../../utils/lancamentos';
import { dataCivil } from '../../utils/transaction';
import { diaHoje } from '../dashboard/dashboardUtils';

const Corpo = styled.div`display: grid; gap: var(--e4); max-width: 560px; margin-top: var(--e2);`;
const EmLinha = styled.form`
  display: flex; align-items: flex-end; flex-wrap: wrap; gap: var(--e3);
  > :first-child { flex: 1 1 260px; }
  button { min-height: 48px; }
`;

export default function Convite() {
  const { convite, recarregar } = useEspaco();
  const { avisar } = useAviso();
  const [email, setEmail] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  // Só em memória: recarregar a página já não mostra o link de novo.
  const [link, setLink] = useState('');
  const linkRef = useRef(null);

  const convidar = async (evento) => {
    evento.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) { setErro('Digite o e-mail da pessoa, como nome@exemplo.com.'); return; }
    setErro('');
    setOcupado(true);
    try {
      const { token } = await criarConvite(email.trim());
      setLink(linkDoConvite(token));
      await recarregar();
    } catch (falha) {
      setErro(falha?.response?.data?.erro || 'Não foi possível criar o convite. Tente de novo.');
    } finally {
      setOcupado(false);
    }
  };

  const cancelar = async () => {
    setOcupado(true);
    try {
      await cancelarConvite(convite.id);
      setLink('');
      setEmail('');
      await recarregar();
      avisar('Convite cancelado. O link enviado não funciona mais.');
    } catch (falha) {
      avisar(falha?.response?.data?.erro || 'Não foi possível cancelar. Tente de novo.', { tipo: 'erro' });
    } finally {
      setOcupado(false);
    }
  };

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(link);
      avisar('Link copiado. Agora é só enviar para a pessoa.');
    } catch {
      linkRef.current?.select();
      avisar('Não foi possível copiar sozinho. O link está selecionado: copie com o teclado.', { tipo: 'erro' });
    }
  };

  return (
    <Painel aria-labelledby="convite">
      <TituloSecao id="convite">Convide quem divide a casa com você</TituloSecao>
      <Corpo>
        {!convite && (
          <>
            <p>A pessoa entra com a própria conta e a própria senha. Depois do aceite, vocês veem as contas e os lançamentos um do outro.</p>
            <EmLinha noValidate onSubmit={convidar}>
              <Campo rotulo="E-mail da pessoa" erro={erro}>
                <input type="email" autoComplete="off" value={email} onChange={(e) => { setErro(''); setEmail(e.target.value); }} />
              </Campo>
              <Botao type="submit" $variante="principal" disabled={ocupado}><UserPlus size={18} aria-hidden="true" />{ocupado ? 'Criando…' : 'Criar convite'}</Botao>
            </EmLinha>
            <Nota>O convite só funciona com esse e-mail. Se ela ainda não tem conta, pode criar uma com ele.</Nota>
          </>
        )}
        {convite && (
          <>
            <p>Convite aberto para <strong>{convite.email}</strong>, válido até {diaPorExtenso(dataCivil(convite.expiraEm), diaHoje())}.</p>
            {link ? (
              <>
                <EmLinha as="div">
                  <Campo rotulo="Link do convite" dica="Envie agora. Por segurança, ele não aparece de novo.">
                    <input ref={linkRef} readOnly value={link} onFocus={(e) => e.target.select()} />
                  </Campo>
                </EmLinha>
                <div><Botao $variante="principal" onClick={copiar}><Copy size={18} aria-hidden="true" />Copiar link</Botao></div>
              </>
            ) : <Nota>O link apareceu uma vez, quando o convite foi criado. Se ele se perdeu, cancele e crie outro.</Nota>}
            <div><Botao onClick={cancelar} disabled={ocupado}>Cancelar convite</Botao></div>
          </>
        )}
        {convite && erro && <Erro role="alert">{erro}</Erro>}
      </Corpo>
    </Painel>
  );
}
