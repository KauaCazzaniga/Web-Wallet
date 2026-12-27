// Página: Inicio ("/", só para quem não entrou)
// Responsabilidade: apresentar o Waltrix a um casal. O cadastro é por convite: a página leva a Entrar e
//   explica o que fazer com o link recebido, e nunca a um cadastro aberto.
// Depende de: components/inicio, tokens (variáveis CSS). As cores vêm de styles/EstiloPublico, montado na rota.

import React, { useEffect, useRef } from 'react';
import { PUBLICO } from '../styles/tokens';
import { Pagina, Pular } from '../components/inicio/base';
import Topo from '../components/inicio/Topo';
import Abertura from '../components/inicio/Abertura';
import Conversa from '../components/inicio/Conversa';
import ComoFunciona from '../components/inicio/ComoFunciona';
import CabeNoMes from '../components/inicio/CabeNoMes';
import MesNoPapel from '../components/inicio/MesNoPapel';
import RegrasDaCasa from '../components/inicio/RegrasDaCasa';
import Chamada from '../components/inicio/Chamada';
import Rodape from '../components/inicio/Rodape';
import { useCinema, useMovimento } from '../components/inicio/useCinema';

export default function Inicio() {
  const raiz = useRef(null);
  useCinema(raiz, useMovimento());
  useEffect(() => {
    document.title = 'Waltrix: as contas da casa, na mesma mesa';
    // Quem volta de Entrar para "/#convite" encontra a página ainda sendo montada: o navegador não rola sozinho.
    if (window.location.hash === '#convite') document.getElementById('convite')?.scrollIntoView?.();
  }, []);

  return (
    <Pagina ref={raiz}>
      <meta name="description" content="As contas de vocês dois na mesma mesa. Os dois sabem o que foi pago, por quem e quanto ainda cabe no mês." />
      <meta name="theme-color" content={PUBLICO.claro.fundo} />
      <Pular href="#conteudo">Ir para o conteúdo</Pular>
      <Topo />
      <main id="conteudo" tabIndex={-1}>
        <Abertura />
        <Conversa />
        <ComoFunciona />
        <CabeNoMes />
        <MesNoPapel />
        <RegrasDaCasa />
        <Chamada />
      </main>
      <Rodape />
    </Pagina>
  );
}
