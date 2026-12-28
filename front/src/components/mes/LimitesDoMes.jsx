// Componente: LimitesDoMes
// Responsabilidade: definir o limite único do mês e os limites por categoria, que são da casa e valem
//   também para os meses seguintes (RP-13).
// Depende de: services/metas, FinanceContext (categorias visíveis), AvisoContext, components/base

import { useMemo, useState } from 'react';
import styled from 'styled-components';
import Botao from '../base/Botao';
import Campo from '../base/Campo';
import Dialogo, { Acoes } from '../base/Dialogo';
import Dinheiro from '../base/Dinheiro';
import { Erro, Nota } from '../base/Texto';
import { useFinance } from '../../context/FinanceContext';
import { useAviso } from '../../contexts/AvisoContext';
import { GASTOS_FIXOS_PREFIX } from '../../constants/gastosFixos';
import { combinarLimites, mudancasDeLimites, salvarLimites } from '../../services/metas';
import { lerReais, paraCampo } from '../../utils/dinheiro';
import { nomeDoMes } from '../../utils/mes';
import { LIMITE_DO_MES, diaHoje, ehCategoriaDeGasto, fmtCurrency, limitesOrcaveis, resolveCatDisplay } from '../dashboard/dashboardUtils';

const Grade = styled.div`
  display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: var(--e4); margin-top: var(--e4);
`;
const Parte = styled.h3`margin: var(--e6) 0 var(--e1); font: 500 var(--t-destaque) var(--f-titulo); color: var(--titulo);`;
const RENDA = ['Salário', 'Receita'];

/** @param {{ mes: string, limites: Record<string, number>, dois: boolean, aoFechar: () => void }} props */
export default function LimitesDoMes({ mes, limites, dois, aoFechar }) {
  const { visibleCats, visibleGastosFix } = useFinance();
  const { avisar } = useAviso();
  const [edicoes, setEdicoes] = useState({});
  const [erros, setErros] = useState({});
  const [salvando, setSalvando] = useState(false);
  const [falha, setFalha] = useState('');

  const comuns = useMemo(() => {
    const visiveis = visibleCats.filter((c) => ehCategoriaDeGasto(c) && !RENDA.includes(c));
    const fixas = visibleGastosFix.map(({ key }) => GASTOS_FIXOS_PREFIX + key);
    // Categoria oculta com limite continua contando na soma: precisa aparecer para poder ser tirada.
    const extras = Object.keys(limites || {}).filter((c) => c !== LIMITE_DO_MES && ehCategoriaDeGasto(c) && ![...visiveis, ...fixas].includes(c));
    return [...visiveis, ...extras, ...fixas];
  }, [visibleCats, visibleGastosFix, limites]);

  const combinados = combinarLimites(limites, edicoes);
  const soma = Object.values(limitesOrcaveis(combinados)).reduce((t, v) => t + v, 0);
  const total = combinados[LIMITE_DO_MES];
  const campo = (chave) => ({
    placeholder: 'Sem limite', value: edicoes[chave] ?? paraCampo(limites?.[chave]),
    onChange: (e) => { setErros({ ...erros, [chave]: undefined }); setEdicoes({ ...edicoes, [chave]: e.target.value }); },
  });

  const salvar = async (evento) => {
    evento.preventDefault();
    const ilegiveis = Object.entries(edicoes).filter(([, texto]) => texto.trim() && lerReais(texto) === null);
    setErros(Object.fromEntries(ilegiveis.map(([chave]) => [chave, 'Escreva o valor assim: 1.234,56.'])));
    setFalha('');
    if (ilegiveis.length) return;
    setSalvando(true);
    try {
      await salvarLimites(mes, mudancasDeLimites(limites, edicoes));
      avisar('Limites salvos.');
      aoFechar();
    } catch (erro) {
      setFalha(erro?.response?.data?.erro || 'Não foi possível salvar. Confira a internet e tente de novo.');
      setSalvando(false);
    }
  };

  return (
    <Dialogo titulo={dois ? 'Limites da casa' : 'Limites do mês'} aoFechar={aoFechar} bloqueado={salvando} largura={680}>
      <form noValidate onSubmit={salvar}>
        <Nota>
          Valem para {nomeDoMes(mes, diaHoje())} e para os meses seguintes, até {dois ? 'um de vocês mudar' : 'você mudar'}.
        </Nota>
        <Grade>
          <Campo
            rotulo="Limite do mês (R$)" erro={erros[LIMITE_DO_MES]}
            dica={!total && soma > 0 ? `Sem valor aqui, vale a soma das categorias: ${fmtCurrency(soma)}.` : 'Tudo o que pode sair no mês, somando todas as categorias.'}
          >
            <Dinheiro autoFocus {...campo(LIMITE_DO_MES)} />
          </Campo>
        </Grade>
        <Parte>Por categoria</Parte>
        <Nota role="status">
          {total && soma > total
            ? `As categorias somam ${fmtCurrency(soma)}, mais do que o limite do mês.`
            : soma > 0 ? `As categorias somam ${fmtCurrency(soma)}.` : 'Se quiser, dê um limite só para o que importa acompanhar.'}
        </Nota>
        <Grade>
          {comuns.map((c) => <Campo key={c} rotulo={resolveCatDisplay(c).label} erro={erros[c]}><Dinheiro {...campo(c)} /></Campo>)}
        </Grade>
        {falha && <Erro role="alert">{falha}</Erro>}
        <Acoes>
          <Botao onClick={aoFechar} disabled={salvando}>Cancelar</Botao>
          <Botao type="submit" $variante="principal" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar limites'}</Botao>
        </Acoes>
      </form>
    </Dialogo>
  );
}
