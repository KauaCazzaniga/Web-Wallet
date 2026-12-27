// Componente: Discos
// Responsabilidade: os dois círculos do sistema e o encontro deles. O encontro é recortado de verdade: cada lado
//   segue o seu círculo, então ele aparece e cresce sozinho quando os dois se aproximam, sem misturar as cores.
// Depende de: tokens (variáveis CSS)
//
// `--ax`/`--ay`: posição do primeiro disco, em partes do próprio tamanho; o segundo é o espelho. O recorte anda com um
// disco e o miolo anda ao contrário, em dobro: por isso os `data-disco` precisam da mesma animação, no mesmo tempo.

import React from 'react';
import styled from 'styled-components';

const Par = styled.div`
  position: absolute; left: 0; top: 0; width: var(--disco); height: var(--disco); margin: calc(var(--disco) / -2);
  > * { position: absolute; inset: 0; border-radius: 50%; }
  > .a { background: var(--p-azul-vivo); } > .b { background: var(--p-rosa-vivo); }
  > .a, > .lente { transform: translate(var(--ax), var(--ay)); }
  > .b, > .anel { transform: translate(calc(var(--ax) * -1), calc(var(--ay) * -1)); }
  > .a::after, > .b::after { content: ''; position: absolute; inset: 6.3%; border-radius: 50%; border: 2px solid var(--p-azul2-vivo); }
  > .b::after { border-color: var(--p-rosa2-vivo); }
  > .lente, > .anel { overflow: hidden; }
  > .lente > i, > .anel > i { position: absolute; inset: 0; border-radius: 50%; }
  > .lente > i {
    transform: translate(calc(var(--ax) * -2), calc(var(--ay) * -2));
    background: linear-gradient(90deg, var(--p-azul-fundo) 2%, var(--superficie) 38%, var(--p-rosa-fundo) 76%);
  }
  > .anel > i { transform: translate(calc(var(--ax) * 2), calc(var(--ay) * 2)); }
  .traco { opacity: var(--traco, 1); position: absolute; inset: 0; border-radius: 50%; border: 3px solid var(--p-rosa-forte); }
  .anel .traco { border-color: var(--p-azul-forte); }
`;

export default function Discos({ className }) {
  return (
    <Par className={className} aria-hidden="true">
      <span className="a" data-disco="1" /><span className="b" data-disco="-1" />
      <span className="lente" data-disco="1"><i data-disco="-2"><b className="traco" /></i></span>
      <span className="anel" data-disco="-1"><i data-disco="2"><b className="traco" /></i></span>
    </Par>
  );
}
