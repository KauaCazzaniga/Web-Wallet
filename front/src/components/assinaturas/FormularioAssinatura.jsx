// Componente: FormularioAssinatura
// Responsabilidade: criar ou editar uma assinatura própria. Pausar e excluir ficam na lista.
// Depende de: components/base, utils/assinaturas, services/subscriptionService

import { useId, useState } from 'react';
import styled from 'styled-components';
import Botao from '../base/Botao';
import Campo from '../base/Campo';
import Dialogo, { Acoes } from '../base/Dialogo';
import Dinheiro from '../base/Dinheiro';
import { Erro } from '../base/Texto';
import { ASSINATURAS } from '../../constants/assinaturas';
import { createSubscription, updateSubscription } from '../../services/subscriptionService';
import { categoriaPeloNome } from '../../utils/assinaturas';
import { erroDeValor, lerReais, paraCampo } from '../../utils/dinheiro';
import { dataCivil } from '../../utils/transaction';

const Formulario = styled.form`
  display: grid; grid-template-columns: 1fr 1fr; gap: var(--e4); margin-top: var(--e2);
  > .largo { grid-column: 1 / -1; }
  @media (max-width: 460px) { > * { grid-column: 1 / -1; } }
`;

const VAZIO = { nome: '', valor: '', billing_cycle: 'mensal', next_charge_date: '', payment_method: '' };
const formularioDe = (a) => (a ? {
  nome: a.nome, valor: paraCampo(a.valor), billing_cycle: a.billing_cycle,
  next_charge_date: dataCivil(a.next_charge_date) || '', payment_method: a.payment_method || '',
} : VAZIO);

const conferir = (form) => {
  const erros = {};
  if (!form.nome.trim()) erros.nome = 'Diga qual é a assinatura.';
  if (erroDeValor(form.valor)) erros.valor = erroDeValor(form.valor);
  if (!form.next_charge_date) erros.next_charge_date = 'Escolha o dia da próxima cobrança.';
  return erros;
};

/**
 * @param {object|null} assinatura - null para criar
 * @param {(salva: object) => void} aoSalvar
 */
export default function FormularioAssinatura({ assinatura, aoSalvar, aoFechar }) {
  const servicos = useId();
  const [form, setForm] = useState(() => formularioDe(assinatura));
  const [erros, setErros] = useState({});
  const [falha, setFalha] = useState('');
  const [salvando, setSalvando] = useState(false);
  const mudar = (campo) => (e) => { setErros((atuais) => ({ ...atuais, [campo]: undefined })); setForm({ ...form, [campo]: e.target.value }); };

  const salvar = async (evento) => {
    evento.preventDefault();
    const encontrados = conferir(form);
    setErros(encontrados);
    setFalha('');
    if (Object.keys(encontrados).length) return;
    setSalvando(true);
    const nome = form.nome.trim();
    const dados = {
      ...form, nome, valor: lerReais(form.valor),
      categoria: assinatura && nome === assinatura.nome ? assinatura.categoria : categoriaPeloNome(nome),
    };
    // A data só vai se mudou: a da tela é a próxima cobrança, e gravá-la trocaria o dia (31 viraria 28 em fevereiro).
    const antes = formularioDe(assinatura);
    if (assinatura && ['next_charge_date', 'billing_cycle'].every((campo) => form[campo] === antes[campo])) delete dados.next_charge_date;
    try {
      aoSalvar(await (assinatura ? updateSubscription(assinatura._id, dados) : createSubscription(dados)));
    } catch (erro) {
      setFalha(erro?.response?.data?.erro || 'Não foi possível salvar. Confira a internet e tente de novo.');
      setSalvando(false);
    }
  };

  return (
    <Dialogo titulo={assinatura ? `Editar ${assinatura.nome}` : 'Nova assinatura'} aoFechar={aoFechar} bloqueado={salvando}>
      <Formulario noValidate onSubmit={salvar}>
        <div className="largo">
          <Campo rotulo="Nome" erro={erros.nome}>
            <input autoFocus list={servicos} maxLength={80} value={form.nome} onChange={mudar('nome')} />
          </Campo>
          <datalist id={servicos}>{ASSINATURAS.map((a) => <option key={a.key} value={a.label} />)}</datalist>
        </div>
        <Campo rotulo="Valor (R$)" erro={erros.valor}>
          <Dinheiro value={form.valor} onChange={mudar('valor')} />
        </Campo>
        <Campo rotulo="Repete">
          <select value={form.billing_cycle} onChange={mudar('billing_cycle')}>
            <option value="mensal">Todo mês</option>
            <option value="anual">Todo ano</option>
          </select>
        </Campo>
        <Campo rotulo="Próxima cobrança" erro={erros.next_charge_date}>
          <input type="date" value={form.next_charge_date} onChange={mudar('next_charge_date')} />
        </Campo>
        <Campo rotulo="Como é paga (opcional)">
          <input maxLength={80} value={form.payment_method} onChange={mudar('payment_method')} />
        </Campo>
        <div className="largo">
          {falha && <Erro role="alert">{falha}</Erro>}
          <Acoes>
            <Botao onClick={aoFechar} disabled={salvando}>Cancelar</Botao>
            <Botao type="submit" $variante="principal" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</Botao>
          </Acoes>
        </div>
      </Formulario>
    </Dialogo>
  );
}
