// Util: encontro
// Responsabilidade: geometria dos dois círculos da tela Mês. A área de cada círculo é o que a pessoa
//   pagou só para si mais as contas da casa; a área da interseção é a casa.
// Depende de: nada (função pura)

const RAIO_MAIOR = 150;
/** Largura mínima da interseção, em unidades do desenho, para caber o valor escrito dentro dela. */
const LARGURA_DO_TEXTO = 158;

/** Área comum a dois círculos com centros à distância `d`. */
export const areaComum = (ra, rb, d) => {
  if (d >= ra + rb) return 0;
  if (d <= Math.abs(ra - rb)) return Math.PI * Math.min(ra, rb) ** 2;
  const x = Math.acos((d * d + ra * ra - rb * rb) / (2 * d * ra));
  const y = Math.acos((d * d + rb * rb - ra * ra) / (2 * d * rb));
  return ra * ra * (x - Math.sin(2 * x) / 2) + rb * rb * (y - Math.sin(2 * y) / 2);
};

/** Distância entre os centros que produz a área comum pedida. A área só diminui com a distância. */
const distanciaPara = (ra, rb, alvo) => {
  let perto = 0;
  let longe = ra + rb;
  for (let i = 0; i < 50; i += 1) {
    const meio = (perto + longe) / 2;
    if (areaComum(ra, rb, meio) > alvo) perto = meio; else longe = meio;
  }
  return perto;
};

/**
 * @param {{ a: number, b: number, casa: number }} valores - só da primeira, só da segunda, da casa.
 *   Negativo (mais estorno do que gasto) conta como zero no desenho.
 * @returns {{ ra, rb, xa, xb, y, largura, altura, meio, cabeTexto }|null} null sem nada a desenhar
 */
export const montarCirculos = ({ a, b, casa }) => {
  const [va, vb, vc] = [a, b, casa].map((v) => Math.max(0, Number(v) || 0));
  const maior = Math.max(va, vb) + vc;
  if (!maior) return null;

  const escala = RAIO_MAIOR / Math.sqrt(maior / Math.PI);
  const ra = escala * Math.sqrt((va + vc) / Math.PI);
  const rb = escala * Math.sqrt((vb + vc) / Math.PI);
  const d = distanciaPara(ra, rb, vc * escala * escala);

  // Um círculo pode ficar inteiro dentro do outro, então as bordas saem dos dois.
  const esquerda = Math.min(-ra, d - rb);
  const direita = Math.max(ra, d + rb);
  const [inicio, fim] = [Math.max(-ra, d - rb), Math.min(ra, d + rb)];
  return {
    ra, rb,
    xa: -esquerda,
    xb: d - esquerda,
    y: Math.max(ra, rb),
    largura: direita - esquerda,
    altura: 2 * Math.max(ra, rb),
    meio: (inicio + fim) / 2 - esquerda,
    cabeTexto: vc > 0 && fim - inicio >= LARGURA_DO_TEXTO,
  };
};
