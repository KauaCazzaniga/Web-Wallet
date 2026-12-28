// Testes: gastos que entraram duas vezes (RP-21)
import { describe, expect, it } from 'vitest';
import { encontrarRepetidos } from './repetidos';

let n = 0;
const l = (origem, dia, valor, o = {}) => ({
  _id: `l${n += 1}`, usuario_id: 'ana', origem, data_hora: new Date(`2026-12-${dia}T00:00:00Z`), valor, tipo: 'despesa', direcao: 'saida', descricao: 'Compra', ...o,
});
const pares = (...lista) => encontrarRepetidos(lista).map(({ nosso, doBanco }) => [nosso._id, doBanco._id]);

describe('RP-21: o lançado à mão que chegou depois pelo banco', () => {
  it('é apontado com o mesmo valor em até 3 dias, também quando veio de um PDF', () => {
    const [mao, banco] = [l('manual', 10, 37.5), l('pluggy', 13, 37.5)];
    expect(pares(mao, banco)).toEqual([[mao._id, banco._id]]);
    expect(pares(l('pdf', 10, 37.5), banco)).toHaveLength(1);
    expect(pares(l('manual', 10, 37.5), l('pluggy', 14, 37.5))).toEqual([]);
  });

  it.each([
    ['valor diferente', { valor: 37.51 }],
    ['de outra pessoa', { usuario_id: 'bia' }],
    ['dinheiro que entrou', { tipo: 'receita', direcao: 'entrada' }],
    ['transferência, que não conta em dobro', { tipo: 'transferencia' }],
    ['excluído', { deletadoEm: new Date() }],
    ['pendente que sumiu do banco', { ausenteDesde: new Date() }],
  ])('não aponta: %s', (_, diferenca) => {
    expect(pares(l('manual', 10, 37.5), l('pluggy', 10, 37.5, diferenca))).toEqual([]);
  });

  it('dois do banco, ou dois à mão, não são repetidos um do outro', () => {
    expect(pares(l('pluggy', 10, 5), l('pluggy', 10, 5))).toEqual([]);
    expect(pares(l('manual', 10, 5), l('manual', 10, 5))).toEqual([]);
  });

  it('é um para um: um gasto do banco explica um só, primeiro o de mesmo nome e depois o mais próximo', () => {
    const [longe, perto, banco] = [l('manual', 19, 20), l('manual', 21, 20), l('pluggy', 21, 20, { descricao: 'PADARIA' })];
    expect(pares(longe, perto, banco)).toEqual([[perto._id, banco._id]]);
    const nomeado = l('manual', 19, 20, { descricao: 'Padaria' });
    expect(pares(perto, nomeado, banco)).toEqual([[nomeado._id, banco._id]]);
  });

  it('o que a pessoa disse serem dois não é perguntado de novo', () => {
    const banco = l('pluggy', 10, 37.5);
    expect(pares(l('manual', 10, 37.5, { diferenteDe: [banco._id] }), banco)).toEqual([]);
  });
});
