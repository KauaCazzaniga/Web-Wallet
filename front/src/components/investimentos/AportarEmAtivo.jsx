// Componente: AportarEmAtivo
// Responsabilidade: registrar um aporte em um ativo existente (RI-1). Só é aberto com
//   `APORTE_ATIVO_PAUSADO` desligado (RP-12).
// Depende de: components/base, services/investments

import React, { useState } from 'react';
import Botao from '../base/Botao';
import Campo from '../base/Campo';
import Dialogo, { Acoes } from '../base/Dialogo';
import { Erro, Nota } from '../base/Texto';
import { aportarAtivo } from '../../services/investments';

export default function AportarEmAtivo({ ativo, aoSalvar, aoFechar }) {
  const [valor, setValor] = useState('');
  const [erro, setErro] = useState('');
  const [falha, setFalha] = useState('');
  const [salvando, setSalvando] = useState(false);

  const salvar = async (evento) => {
    evento.preventDefault();
    if (!(Number(valor) > 0)) { setErro('Digite um valor maior que zero.'); return; }
    setSalvando(true);
    setFalha('');
    try {
      aoSalvar(await aportarAtivo(ativo.id, Number(valor)));
    } catch (e) {
      setFalha(e?.response?.data?.erro || 'Não foi possível registrar o aporte. Tente de novo.');
      setSalvando(false);
    }
  };

  return (
    <Dialogo titulo={`Aportar em ${ativo.nome}`} aoFechar={aoFechar} bloqueado={salvando}>
      <form noValidate onSubmit={salvar} style={{ display: 'grid', gap: 16 }}>
        <Campo rotulo="Valor (R$)" erro={erro}>
          <input autoFocus type="number" inputMode="decimal" min="0.01" step="0.01" placeholder="0,00" value={valor} onChange={(e) => { setErro(''); setValor(e.target.value); }} />
        </Campo>
        <Nota>Entra nos lançamentos deste mês como transferência: não conta como gasto.</Nota>
        {falha && <Erro role="alert">{falha}</Erro>}
        <Acoes>
          <Botao onClick={aoFechar} disabled={salvando}>Cancelar</Botao>
          <Botao type="submit" $variante="principal" disabled={salvando}>{salvando ? 'Registrando…' : 'Aportar'}</Botao>
        </Acoes>
      </form>
    </Dialogo>
  );
}
