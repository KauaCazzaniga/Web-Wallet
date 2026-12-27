// Testes: relatorio
// Domínio: Lancamento — quanto, em quê e quem, por mês, sem inventar número para mês que não carregou.

import { describe, expect, it } from 'vitest';
import { comparar, listarNomesDeMeses, marcasDoEixo, mesesAte, montarRelatorio, valorCurto } from './relatorio';

const PESSOAS = [{ id: 'ana', curto: 'Ana' }, { id: 'bia', curto: 'Bia' }];
const CONTAS = [{ _id: 'c1', usuario_id: 'ana', conjunta: false }, { _id: 'c2', usuario_id: 'ana', conjunta: true }];
const gasto = (usuario_id, valor, extra = {}) => ({ usuario_id, valor, categoria: 'Lazer', tipo: 'despesa', direcao: 'saida', ...extra });
const mes = (competencia, ...transacoes) => ({ competencia, extrato: { transacoes, limites: {} } });
const montar = (meses, extra = {}) => montarRelatorio({ meses, contas: CONTAS, pessoas: PESSOAS, filtro: '', hoje: '2026-12-10', ...extra });

describe('quanto', () => {
  it('soma os gastos e o que entrou, sem transferência e com o estorno abatendo', () => {
    const { total } = montar([mes('2026-11',
      gasto('ana', 100), gasto('bia', 30, { direcao: 'entrada' }),
      { usuario_id: 'ana', valor: 1000, categoria: 'Salário', tipo: 'receita', direcao: 'entrada' },
      { usuario_id: 'ana', valor: 500, categoria: 'Investimentos', tipo: 'transferencia', direcao: 'saida' })]);
    expect(total).toMatchObject({ gasto: 70, receita: 1000, resultado: 930 });
  });

  it('a média é por mês fechado, a partir do primeiro com lançamento', () => {
    const { media, linhas } = montar([mes('2026-08'), mes('2026-09', gasto('ana', 100)), mes('2026-10'), mes('2026-11', gasto('ana', 50)), mes('2026-12', gasto('ana', 900))]);
    expect(media).toBe(50);
    expect(linhas[0].mes).toBe('2026-09');
  });

  it('só com o mês em curso, não há média', () => {
    expect(montar([mes('2026-12', gasto('ana', 900))]).media).toBeNull();
  });
});

describe('quem', () => {
  it('separa a casa do que é só de cada pessoa, e as partes somam o total', () => {
    const { total } = montar([mes('2026-11', gasto('ana', 40), gasto('bia', 25), gasto('ana', 200, { contaId: 'c2' }), gasto('bia', 60, { categoria: 'Casa' }))]);
    expect(total).toMatchObject({ gasto: 325, casa: 260, so: { ana: 40, bia: 25 } });
  });

  it('com filtro, fica só o que é da pessoa; a conta conjunta é das duas', () => {
    const { total } = montar([mes('2026-11', gasto('ana', 40), gasto('bia', 25), gasto('ana', 200, { contaId: 'c2' }))], { filtro: 'bia' });
    expect(total.gasto).toBe(225);
  });
});

describe('comparação com o mês anterior', () => {
  it('diz quanto mudou no total e em cada categoria', () => {
    const { linhas } = montar([mes('2026-10', gasto('ana', 100)), mes('2026-11', gasto('ana', 150), gasto('bia', 20, { categoria: 'Pet' }))]);
    expect(linhas[1].mudanca).toEqual({ valor: 70, percentual: 70 });
    expect(linhas[1].categorias.map((c) => [c.chave, c.mudanca.valor])).toEqual([['Lazer', 50], ['Pet', 20]]);
  });

  it('não compara o mês em curso, que ainda não acabou', () => {
    expect(montar([mes('2026-11', gasto('ana', 100)), mes('2026-12', gasto('ana', 10))]).linhas[1].mudanca).toBeNull();
  });

  it('mês que não carregou fica fora dos totais e da comparação do seguinte', () => {
    const { linhas, total, media } = montar([mes('2026-09', gasto('ana', 100)), { competencia: '2026-10', extrato: null }, mes('2026-11', gasto('ana', 200))]);
    expect(linhas[1]).toMatchObject({ mes: '2026-10', semDados: true });
    expect(linhas[2].mudanca).toBeNull();
    expect(total.gasto).toBe(300);
    expect(media).toBe(150);
  });

  it('não dá percentual sobre base zero ou negativa', () => {
    expect(comparar(50, 0)).toEqual({ valor: 50, percentual: null });
    expect(comparar(50, -10).percentual).toBeNull();
    expect(comparar(50, undefined)).toBeNull();
  });
});

describe('apresentação', () => {
  it('lista os meses do período, atravessando o ano', () => {
    expect(mesesAte('2026-02', 4)).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
    expect(listarNomesDeMeses(['2026-01', '2026-03'])).toBe('janeiro de 2026 e março de 2026');
  });

  it('abrevia o dinheiro do eixo e usa marcas redondas que cobrem o maior valor', () => {
    expect(valorCurto(1250).replace(/\s/g, ' ')).toBe('R$ 1,3 mil');
    expect(valorCurto(850)).toBe('R$ 850');
    expect(marcasDoEixo(5055)).toEqual([0, 2000, 4000, 6000]);
    expect(marcasDoEixo(0)).toEqual([0, 100]);
  });
});
