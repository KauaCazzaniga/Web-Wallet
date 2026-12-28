// Componente: BancoParado
// Responsabilidade: dizer, perto do número principal do Mês, que pode faltar gasto: o banco de um dos dois está
//   sem novidade há dias, e só a dona dele resolve, no Meu Pluggy.
// Depende de: utils/contas, EspacoContext

import { Nota } from '../base/Texto';
import { useEspaco } from '../../contexts/EspacoContext';
import { bancosParados } from '../../utils/contas';

/** @param {{ conexoes: object[] }} props - de `useSincronizacaoBancaria` */
export default function BancoParado({ conexoes }) {
  const { pessoaDe } = useEspaco();
  return bancosParados(conexoes).map((c) => {
    const dona = pessoaDe(c.usuario_id);
    return (
      <Nota key={c.id}>
        Pode faltar gasto recente: {dona.voce ? `o seu ${c.nome}` : `${c.nome} de ${dona.curto}`} não traz novidade há {c.dias} dias.{' '}
        {dona.voce ? 'Atualize o banco no ' : `Peça para ${dona.curto} atualizar o banco no `}
        <a href="https://meu.pluggy.ai" target="_blank" rel="noopener noreferrer">Meu Pluggy</a>.
      </Nota>
    );
  });
}
