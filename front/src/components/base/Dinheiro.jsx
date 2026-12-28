// Componente: Dinheiro
// Responsabilidade: o campo de valor em reais, usado dentro de `Campo`. Ao sair dele, o valor aparece por
//   inteiro ("7.000,00"), para a pessoa ver o que o app entendeu. Quem usa lê o texto com `lerReais`.
// Depende de: utils/dinheiro

import { lerReais, paraCampo } from '../../utils/dinheiro';

/** @param {{ value: string, onChange: (evento: { target: { value: string } }) => void }} props */
export default function Dinheiro({ value, onChange, ...resto }) {
  const completar = () => {
    const inteiro = lerReais(value) === null ? value : paraCampo(value);
    if (inteiro !== value) onChange({ target: { value: inteiro } });
  };
  // Nunca type="number": ele lê "7.000" como 7.
  return <input type="text" inputMode="decimal" autoComplete="off" placeholder="0,00" {...resto} value={value} onChange={onChange} onBlur={completar} />;
}
