// Componente: SairDaCasa
// Responsabilidade: desfazer a casa (EC-13), explicando antes o que muda para cada um.
// Depende de: services/espaco, EspacoContext, FinanceContext, components/base

import React, { useState } from 'react';
import styled from 'styled-components';
import Botao from '../base/Botao';
import Dialogo, { Acoes } from '../base/Dialogo';
import Painel from '../base/Painel';
import { TituloSecao } from '../base/Texto';
import { useFinance } from '../../context/FinanceContext';
import { useAviso } from '../../contexts/AvisoContext';
import { useCorDaCasa, useEspaco } from '../../contexts/EspacoContext';
import { sairDoEspaco } from '../../services/espaco';
import { limparExtratos } from '../../services/extratos';

const Efeitos = styled.ul`display: grid; gap: var(--e2); margin: 0; padding-left: 20px;`;

/** @param {{ aoSair: () => void }} props - recarrega as contas, que mudam de lista */
export default function SairDaCasa({ aoSair }) {
  const { pessoas, outra, receber } = useEspaco();
  const { corDaCasa } = useCorDaCasa();
  const { recarregarCategorias } = useFinance();
  const { avisar } = useAviso();
  const [perguntando, setPerguntando] = useState(false);
  const [saindo, setSaindo] = useState(false);
  // Os membros vêm na ordem do espaço: a primeira pessoa é quem convidou, e o orçamento é o dela (EC-6).
  const [quemConvidou] = pessoas;

  const sair = async () => {
    setSaindo(true);
    try {
      const espaco = await sairDoEspaco();
      avisar(`Pronto. Você e ${outra.curto} não dividem mais a casa. Cada um ficou com o que é seu.`);
      limparExtratos();
      recarregarCategorias();
      aoSair();
      receber(espaco); // por último: esta seção some quando a casa volta a ter uma pessoa
    } catch (erro) {
      avisar(erro?.response?.data?.erro || 'Não foi possível sair agora. Tente de novo.', { tipo: 'erro' });
      setSaindo(false);
    }
  };

  return (
    <Painel aria-labelledby="sair">
      <TituloSecao id="sair">Deixar de dividir a casa</TituloSecao>
      <p style={{ margin: '4px 0 16px' }}>Cada um volta a usar o Waltrix sozinho, com o que é seu.</p>
      <Botao $variante="perigo" onClick={() => setPerguntando(true)}>Sair da casa</Botao>
      {perguntando && (
        <Dialogo titulo={`Deixar de dividir a casa com ${outra.curto}?`} aoFechar={() => setPerguntando(false)} bloqueado={saindo}>
          <Efeitos>
            <li>Você e {outra.curto} deixam de ver as contas e os lançamentos um do outro.</li>
            <li>Nada é apagado: cada um fica com os próprios lançamentos, contas, investimentos e assinaturas.</li>
            <li>Os limites do mês ficam com {quemConvidou.voce ? 'você' : quemConvidou.curto}, que fez o convite.</li>
            {corDaCasa && <li>A cor da casa também. Quem aceitou o convite volta à cor que tinha antes.</li>}
            <li>Conta conjunta passa a aparecer só para quem a conectou.</li>
            <li>Vale na hora para os dois. Para voltar, é só um convidar o outro de novo.</li>
          </Efeitos>
          <Acoes>
            <Botao onClick={() => setPerguntando(false)} disabled={saindo}>Continuar na casa</Botao>
            <Botao $variante="perigo" onClick={sair} disabled={saindo}>{saindo ? 'Saindo…' : 'Sair da casa'}</Botao>
          </Acoes>
        </Dialogo>
      )}
    </Painel>
  );
}
