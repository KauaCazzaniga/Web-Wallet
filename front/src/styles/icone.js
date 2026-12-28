// Módulo: styles/icone
// Responsabilidade: o ícone do Waltrix: dois "V", um de cada pessoa, que juntos formam o W. O da aba do navegador segue
//   a cor da casa (EC-14); os do celular são os PNGs de `public/`, feitos deste mesmo desenho, e não mudam.
// Depende de: styles/tokens

import { NEUTROS, TINTA } from './tokens';

/** Mais firmes que os tons do site: a aba tem 16 px. */
const CORES = { um: '#4A97DE', outro: '#EC6A95', encontro: TINTA.claro };

const UM = 'M104 164 188 352 272 164';
const OUTRO = 'M240 164 324 352 408 164';

/** O desenho em um quadro de 512. Onde os dois se cruzam, a cor é a do texto: azul e rosa fundidos dariam roxo. */
export const desenhoDoIcone = ({ um, outro, encontro } = CORES) =>
  '<g fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="66">'
  + `<mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="512" height="512"><path d="${UM}" stroke="#fff"/></mask>`
  + `<path d="${UM}" stroke="${um}"/><path d="${OUTRO}" stroke="${outro}"/><path d="${OUTRO}" stroke="${encontro}" mask="url(#m)"/></g>`;

const variaveis = ({ um, outro, encontro }) => `svg{--um:${um};--outro:${outro};--encontro:${encontro}}`;
const daPaleta = ({ pessoas, titulo }) => ({ um: pessoas.claro.forte, outro: pessoas.escuro.forte, encontro: titulo });

/**
 * O ícone da aba, sem fundo. Quem diz se a aba é clara ou escura é o aparelho, não o tema do site.
 * @param {object|null} [paleta] - de `paletaDaCasa`; sem ela, azul e rosa, igual a `public/favicon.svg`
 * @returns {string} SVG completo
 */
export const iconeDaAba = (paleta) => {
  const claro = paleta ? daPaleta(paleta.claro) : CORES;
  const escuro = paleta ? daPaleta(paleta.escuro) : { ...CORES, encontro: NEUTROS.escuro.titulo };
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="66 68 380 380">'
    + `<style>${variaveis(claro)}@media(prefers-color-scheme:dark){${variaveis(escuro)}}</style>`
    + `${desenhoDoIcone({ um: 'var(--um)', outro: 'var(--outro)', encontro: 'var(--encontro)' })}</svg>`;
};
