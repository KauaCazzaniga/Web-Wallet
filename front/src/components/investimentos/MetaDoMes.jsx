// Componente: MetaDoMes
// Responsabilidade: quanto a pessoa quer investir por mês e quanto já investiu. É dela, não da casa: a renda
//   é dado pessoal. As cores são as inversas das de um limite de gasto (RM-4).
// Depende de: components/base, services/investments, utils/investimentos

import { useState } from 'react';
import styled from 'styled-components';
import Botao from '../base/Botao';
import Campo from '../base/Campo';
import Dialogo, { Acoes } from '../base/Dialogo';
import Dinheiro from '../base/Dinheiro';
import { Secao, Total } from '../base/Lista';
import { Erro, Nota, TituloSecao } from '../base/Texto';
import { salvarConfigInvestimento } from '../../services/investments';
import { lerReais, paraCampo } from '../../utils/dinheiro';
import { metaDoMes } from '../../utils/investimentos';
import { fmtCurrency } from '../dashboard/dashboardUtils';

const Trilho = styled.div`
  height: 10px; margin-bottom: var(--e2); border-radius: 5px; background: var(--trilho); overflow: hidden;
  > i { display: block; height: 100%; border-radius: 5px; background: ${(p) => (p.$bateu ? 'var(--positivo)' : 'var(--acao)')}; }
`;
const Situacao = styled.p`margin: 0 0 var(--e2); font-weight: 700; color: ${(p) => (p.$bateu ? 'var(--positivo)' : 'var(--negativo)')};`;
const Formulario = styled.form`
  display: grid; gap: var(--e4); margin-top: var(--e2);
  input[type='range'] { width: 100%; min-height: 44px; padding: 0; border: 0; background: none; accent-color: var(--acao); }
`;

function EditarMeta({ config, aoSalvar, aoFechar }) {
  const [renda, setRenda] = useState(config.rendaMensal > 0 ? paraCampo(config.rendaMensal) : '');
  const [percentual, setPercentual] = useState(Math.round((config.percentualSugestao ?? 0.1) * 100));
  const [erro, setErro] = useState('');
  const [falha, setFalha] = useState('');
  const [salvando, setSalvando] = useState(false);

  const salvar = async (evento) => {
    evento.preventDefault();
    if (renda.trim() && lerReais(renda) === null) { setErro('Escreva o valor assim: 1.234,56.'); return; }
    setSalvando(true);
    setFalha('');
    try {
      aoSalvar(await salvarConfigInvestimento({ rendaMensal: lerReais(renda) || 0, percentualSugestao: percentual / 100 }));
    } catch (e) {
      setFalha(e?.response?.data?.erro || 'Não foi possível salvar. Tente de novo.');
      setSalvando(false);
    }
  };

  return (
    <Dialogo titulo="Sua meta do mês" aoFechar={aoFechar} bloqueado={salvando}>
      <Formulario noValidate onSubmit={salvar}>
        <Campo rotulo="Sua renda por mês (R$)" dica="Só você vê a sua renda e a sua meta." erro={erro}>
          <Dinheiro autoFocus value={renda} onChange={(e) => { setErro(''); setRenda(e.target.value); }} />
        </Campo>
        <Campo rotulo={`Quanto investir: ${percentual}% da renda`}>
          <input type="range" min="1" max="100" value={percentual} onChange={(e) => setPercentual(Number(e.target.value))} />
        </Campo>
        <p style={{ margin: 0 }} aria-live="polite">Dá {fmtCurrency(metaDoMes(lerReais(renda), percentual))} por mês.</p>
        {falha && <Erro role="alert">{falha}</Erro>}
        <Acoes>
          <Botao onClick={aoFechar} disabled={salvando}>Cancelar</Botao>
          <Botao type="submit" $variante="principal" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</Botao>
        </Acoes>
      </Formulario>
    </Dialogo>
  );
}

/**
 * @param {object} props
 * @param {{ rendaMensal, percentualSugestao, sugestaoMensal }} props.config
 * @param {number|null} props.aportado - só o da pessoa, no mês; null quando o mês não carregou
 * @param {(config: object) => void} props.aoMudar
 */
export default function MetaDoMes({ config, aportado, aoMudar }) {
  const [editando, setEditando] = useState(false);
  const meta = Number(config.sugestaoMensal) || 0;
  const falta = Math.round((meta - (aportado || 0)) * 100) / 100;
  const bateu = falta <= 0;
  return (
    <Secao aria-labelledby="meta">
      <TituloSecao id="meta">Sua meta do mês</TituloSecao>
      {meta === 0 ? (
        <Nota style={{ margin: '4px 0 12px' }}>Diga sua renda e o app sugere quanto investir por mês.</Nota>
      ) : aportado === null ? (
        <Nota style={{ margin: '4px 0 12px' }}>A meta é {fmtCurrency(meta)}. Os aportes deste mês não carregaram.</Nota>
      ) : (
        <>
          <Total style={{ marginBottom: 4 }}>{fmtCurrency(aportado)}</Total>
          <Trilho $bateu={bateu} aria-hidden="true"><i style={{ width: `${Math.max(0, Math.min(100, (aportado / meta) * 100))}%` }} /></Trilho>
          <Situacao $bateu={bateu}>{bateu ? 'Meta batida neste mês.' : `Faltam ${fmtCurrency(falta)} para a meta.`}</Situacao>
          <Nota style={{ marginBottom: 12 }}>A meta é {fmtCurrency(meta)}, {Math.round(config.percentualSugestao * 100)}% da sua renda.</Nota>
        </>
      )}
      <Botao style={{ justifySelf: 'start' }} onClick={() => setEditando(true)}>{meta === 0 ? 'Informar a renda' : 'Mudar a meta'}</Botao>
      {editando && <EditarMeta config={config} aoFechar={() => setEditando(false)} aoSalvar={(nova) => { setEditando(false); aoMudar(nova); }} />}
    </Secao>
  );
}
