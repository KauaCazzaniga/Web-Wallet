// Componente: FormularioVencimento
// Responsabilidade: pôr um vencimento no mural, mudar ou tirar um próprio. O que repete muda em todos os meses.
// Depende de: components/base, services/vencimentos, utils/vencimentos

import { useId, useState } from 'react';
import styled from 'styled-components';
import Botao from '../base/Botao';
import Campo from '../base/Campo';
import Dialogo, { Acoes } from '../base/Dialogo';
import Dinheiro from '../base/Dinheiro';
import Marcar from '../base/Marcar';
import { Erro, Nota } from '../base/Texto';
import { criarVencimento, editarVencimento, excluirVencimento } from '../../services/vencimentos';
import { erroDeValor, lerReais, paraCampo } from '../../utils/dinheiro';
import { AVISOS, AVISOS_PADRAO, REPETICOES } from '../../utils/vencimentos';

const Formulario = styled.form`
  display: grid; grid-template-columns: 1fr 1fr; gap: var(--e4); margin-top: var(--e2);
  > .largo { grid-column: 1 / -1; }
  @media (max-width: 460px) { > * { grid-column: 1 / -1; } }
`;
const Quando = styled.fieldset`
  min-width: 0; margin: 0; padding: 0; border: 0;
  legend { padding: 0; font-weight: 700; color: var(--titulo); }
  > div { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 0 var(--e3); }
  label { font-size: var(--t-corpo); }
`;

const SUGESTOES = ['Aluguel', 'Condomínio', 'Luz', 'Água', 'Gás', 'Internet', 'Celular', 'IPTU', 'IPVA', 'Seguro do carro', 'Escola', 'Plano de saúde'];

const formularioDe = (v, dia) => (v
  ? { titulo: v.titulo, valor: paraCampo(v.valor), data: v.data, repeticao: v.repeticao, avisos: v.avisos }
  : { titulo: '', valor: '', data: dia || '', repeticao: 'unica', avisos: AVISOS_PADRAO });

const conferir = (form) => {
  const erros = {};
  if (!form.titulo.trim()) erros.titulo = 'Diga o que vence.';
  if (!form.data) erros.data = 'Escolha o dia.';
  if (form.valor.trim() && erroDeValor(form.valor)) erros.valor = erroDeValor(form.valor);
  return erros;
};

/**
 * @param {object} props
 * @param {object|null} props.vencimento - null para criar
 * @param {string} [props.dia] - já escolhido no calendário
 * @param {(salvo: object) => void} props.aoSalvar
 * @param {(id: string) => void} props.aoExcluir
 */
export default function FormularioVencimento({ vencimento, dia, aoSalvar, aoExcluir, aoFechar }) {
  const sugestoes = useId();
  const [form, setForm] = useState(() => formularioDe(vencimento, dia));
  const [erros, setErros] = useState({});
  const [falha, setFalha] = useState('');
  const [ocupado, setOcupado] = useState(''); // 'salvar' | 'excluir'
  const [confirmando, setConfirmando] = useState(false);
  const mudar = (campo) => (e) => { setErros((atuais) => ({ ...atuais, [campo]: undefined })); setForm({ ...form, [campo]: e.target.value }); };
  const alternarAviso = (dias) => setForm({ ...form, avisos: form.avisos.includes(dias) ? form.avisos.filter((d) => d !== dias) : [...form.avisos, dias] });
  const repete = vencimento && vencimento.repeticao !== 'unica';

  const tentar = async (acao, tarefa, mensagem) => {
    setFalha('');
    setOcupado(acao);
    try {
      await tarefa();
    } catch (erro) {
      setFalha(erro?.response?.data?.erro || mensagem);
      setOcupado('');
    }
  };
  const salvar = (evento) => {
    evento.preventDefault();
    const encontrados = conferir(form);
    setErros(encontrados);
    if (Object.keys(encontrados).length) return;
    const dados = { ...form, titulo: form.titulo.trim(), valor: lerReais(form.valor) };
    tentar('salvar', async () => aoSalvar(await (vencimento ? editarVencimento(vencimento._id, dados) : criarVencimento(dados))),
      'Não foi possível salvar. Confira a internet e tente de novo.');
  };
  const excluir = () => tentar('excluir', async () => { await excluirVencimento(vencimento._id); aoExcluir(vencimento._id); },
    'Não foi possível excluir. Confira a internet e tente de novo.');

  if (confirmando) {
    return (
      <Dialogo key="excluir" titulo={`Excluir ${vencimento.titulo}?`} aoFechar={() => setConfirmando(false)} bloqueado={Boolean(ocupado)}>
        <p style={{ margin: 0 }}>{repete ? 'Ele sai do mural em todos os meses, e os avisos param.' : 'Ele sai do mural, e os avisos param.'}</p>
        {falha && <Erro role="alert">{falha}</Erro>}
        <Acoes>
          <Botao onClick={() => setConfirmando(false)} disabled={Boolean(ocupado)}>Manter</Botao>
          <Botao $variante="perigo" onClick={excluir} disabled={Boolean(ocupado)}>{ocupado ? 'Excluindo…' : 'Excluir'}</Botao>
        </Acoes>
      </Dialogo>
    );
  }

  return (
    <Dialogo key="form" titulo={vencimento ? `Editar ${vencimento.titulo}` : 'Novo vencimento'} aoFechar={aoFechar} bloqueado={Boolean(ocupado)}>
      <Formulario noValidate onSubmit={salvar}>
        {repete && <Nota className="largo">Este se repete: o que mudar aqui vale para todos os meses.</Nota>}
        <div className="largo">
          <Campo rotulo="O que vence" erro={erros.titulo}>
            <input autoFocus list={sugestoes} maxLength={60} value={form.titulo} onChange={mudar('titulo')} />
          </Campo>
          <datalist id={sugestoes}>{SUGESTOES.map((s) => <option key={s} value={s} />)}</datalist>
        </div>
        <Campo rotulo={form.repeticao === 'unica' ? 'Dia' : 'Primeira vez'} erro={erros.data}>
          <input type="date" min="2000-01-01" max="2100-12-31" value={form.data} onChange={mudar('data')} />
        </Campo>
        <Campo rotulo="Repete">
          <select value={form.repeticao} onChange={mudar('repeticao')}>{REPETICOES.map((r) => <option key={r.valor} value={r.valor}>{r.nome}</option>)}</select>
        </Campo>
        <div className="largo">
          <Campo rotulo="Valor em reais (opcional)" erro={erros.valor} dica="Deixe em branco se muda todo mês.">
            <Dinheiro value={form.valor} onChange={mudar('valor')} />
          </Campo>
        </div>
        <Quando className="largo">
          <legend>Quando avisar</legend>
          <div>
            {AVISOS.map(({ dias, nome }) => (
              <Marcar key={dias}><input type="checkbox" checked={form.avisos.includes(dias)} onChange={() => alternarAviso(dias)} />{nome}</Marcar>
            ))}
          </div>
          <Nota>{form.avisos.length ? 'De manhã, por e-mail e no calendário do iPhone de quem ligou. Se vencer sem ninguém marcar como pago, vai mais um e-mail no dia seguinte.' : 'Sem aviso: ele só aparece no mural.'}</Nota>
        </Quando>
        <div className="largo">
          {falha && <Erro role="alert">{falha}</Erro>}
          <Acoes>
            {vencimento && <Botao $variante="perigo" style={{ marginRight: 'auto' }} onClick={() => { setFalha(''); setConfirmando(true); }} disabled={Boolean(ocupado)}>Excluir</Botao>}
            <Botao onClick={aoFechar} disabled={Boolean(ocupado)}>Cancelar</Botao>
            <Botao type="submit" $variante="principal" disabled={Boolean(ocupado)}>{ocupado ? 'Salvando…' : 'Salvar'}</Botao>
          </Acoes>
        </div>
      </Formulario>
    </Dialogo>
  );
}
