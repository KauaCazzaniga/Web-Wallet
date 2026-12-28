// Testes: possíveis duplicatas na importação de extrato

import { describe, it, expect } from 'vitest';
import { marcarDuplicatas } from './duplicatas';
import { gerarChaveTransacao } from './categorizador';

const doPdf = (o = {}) => ({ data: '2026-05-10', valor: 50, tipo: 'despesa', descricao: 'PIX MARIA', incluir: true, ...o });
const lancada = (o = {}) => ({
  data_hora: '2026-05-10T00:00:00.000Z', valor: 50, tipo: 'despesa', direcao: 'saida', origem: 'pluggy',
  descricao: 'Pix enviado', ...o,
});
const marcas = (lista) => lista.map((t) => t.duplicada);

describe('marcarDuplicatas', () => {
  it('reconhece o lançamento do banco mesmo com outra descrição, e o desmarca', () => {
    expect(marcarDuplicatas([doPdf()], [lancada()])[0]).toMatchObject({ duplicada: true, incluir: false });
  });

  it('transferência do banco também conta, pela direção', () => {
    expect(marcas(marcarDuplicatas([doPdf()], [lancada({ tipo: 'transferencia' })]))).toEqual([true]);
  });

  it.each([
    ['direção', lancada({ tipo: 'receita', direcao: 'entrada' })],
    ['valor', lancada({ valor: 50.01 })],
    ['dia', lancada({ data_hora: '2026-05-11T00:00:00.000Z' })],
  ])('não marca quando muda só o campo %s', (_, tx) => {
    expect(marcarDuplicatas([doPdf()], [tx])[0]).toMatchObject({ duplicada: false, incluir: true });
  });

  it('um lançamento gravado explica uma linha só, e prefere a de mesma descrição', () => {
    const linhas = [doPdf({ descricao: 'Padaria' }), doPdf({ descricao: 'Farmácia' })];
    expect(marcas(marcarDuplicatas(linhas, [lancada({ descricao: 'FARMACIA' })]))).toEqual([false, true]);
  });

  it('marca linha repetida no arquivo e a já importada neste navegador', () => {
    const [primeira, segunda] = marcarDuplicatas([doPdf(), doPdf()], []);
    expect(primeira).toMatchObject({ duplicada: false, incluir: true });
    expect(segunda).toMatchObject({ incluir: false, avisoDuplicata: 'Igual a outra linha deste extrato' });
    expect(marcas(marcarDuplicatas([doPdf()], [], new Set([gerarChaveTransacao(doPdf())])))).toEqual([true]);
  });
});
