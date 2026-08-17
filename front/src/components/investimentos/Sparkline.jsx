// Componente: Sparkline
// Responsabilidade: silhueta do patrimônio no hero — um traço, sem eixos, sem interação.
//   É ORNAMENTO, não informação: a leitura numérica exata é do gráfico de Evolução
//   Patrimonial. Por isso é `aria-hidden` e não passa de dois `<path>` SVG.
// Depende de: styled-components, investimentosUtils (`caminhoSparkline`)

import React from 'react';
import styled from 'styled-components';
import { caminhoSparkline } from './investimentosUtils';

const Svg = styled.svg`
  display: block; width: 100%; height: auto; overflow: visible;
  .traco { fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  .area  { fill: currentColor; opacity: 0.18; }
`;

/**
 * Silhueta do patrimônio.
 *
 * @param {number[]} valores - série cronológica
 * @param {number} [largura]
 * @param {number} [altura]
 */
export default function Sparkline({ valores = [], largura = 120, altura = 36, className }) {
  const caminhos = caminhoSparkline(valores, { largura, altura });
  if (!caminhos) return null;

  return (
    <Svg
      className={className}
      viewBox={`0 0 ${largura} ${altura}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <path className="area" d={caminhos.area} />
      <path className="traco" d={caminhos.linha} />
    </Svg>
  );
}
