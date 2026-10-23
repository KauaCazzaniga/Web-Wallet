// Testes: montarTextoDaPagina (reconstrução de linha por posição).
// Regra de negócio coberta: um extrato cujo PDF emite um fragmento por glifo
// (caso real do "Extrato Consolidado Inteligente" do Santander) deve ser
// remontado com os espaços certos — datas e valores precisam ficar contíguos
// (`01/09`, `19,96-`), senão nenhum regex do parser casa e a importação falha.
import { describe, it, expect } from 'vitest';
import { montarTextoDaPagina } from './pdfExtractor';

const FONTE = 8;

// Cria um item no formato do pdfjs (getTextContent): transform = [a,b,c,d,x,y],
// width na mesma unidade de x. `a` carrega o tamanho da fonte.
const item = (str, x, width, y = 700) => ({
  str,
  width,
  transform: [FONTE, 0, 0, FONTE, x, y],
});

describe('montarTextoDaPagina — espaçamento por gap horizontal', () => {
  it('remonta data e valor contíguos quando o PDF quebra o texto glifo a glifo', () => {
    // Coordenadas reais medidas no extrato do Santander: os glifos de uma mesma
    // palavra/numero ficam colados (gap ~0,2) e as colunas ficam distantes.
    const itens = [
      item('01', 34.0, 7.31),
      item('/', 41.34, 1.8),
      item('09', 43.14, 7.31),
      item('D', 65.2, 4.75),
      item('EB', 70.15, 8.64),
      item('I', 78.74, 1.81),
      item('TO', 80.55, 9.02),
      item('V', 91.6, 4.45),
      item('I', 95.99, 1.81),
      item('S', 97.79, 4.39),
      item('A', 102.18, 4.45),
      item('19', 200.0, 7.31),
      item(',', 207.46, 1.8),
      item('96', 209.39, 7.31),
      item('-', 216.64, 2.0),
    ];

    expect(montarTextoDaPagina(itens)).toBe('01/09 DEBITO VISA 19,96-');
  });

  it('não insere espaço entre dígitos de um valor milhar (1.726,41)', () => {
    const itens = [
      item('1', 50.0, 4.0),
      item('.', 54.15, 1.8),
      item('726', 56.08, 12.0),
      item(',', 68.23, 1.8),
      item('41', 70.16, 7.31),
    ];

    expect(montarTextoDaPagina(itens)).toBe('1.726,41');
  });

  it('preserva fragmentos no nível de palavra sem fundi-los (sem regressão)', () => {
    // PDFs "normais" emitem uma palavra por fragmento: colunas distantes continuam
    // separadas por um único espaço e nada é concatenado indevidamente.
    const itens = [
      item('02/01', 34.0, 20.0),
      item('COMPRA', 60.0, 30.0),
      item('SUPERMERCADO', 95.0, 50.0),
      item('250,00', 200.0, 25.0),
    ];

    expect(montarTextoDaPagina(itens)).toBe('02/01 COMPRA SUPERMERCADO 250,00');
  });

  it('separa linhas distintas pela posição Y', () => {
    const itens = [
      item('01/09', 34.0, 20.0, 700),
      item('CAETANOS', 60.0, 40.0, 700),
      item('10/09', 34.0, 20.0, 680),
      item('PIX', 60.0, 15.0, 680),
    ];

    expect(montarTextoDaPagina(itens)).toBe('01/09 CAETANOS\n10/09 PIX');
  });
});
