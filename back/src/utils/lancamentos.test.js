// Testes: regras puras do ledger (RP-3, RP-9, RP-10, RP-11, RP-14)

import { describe, it, expect } from 'vitest';
import {
  competenciaDe, diaCivil, somarMeses, diaNaCompetencia, calcularResumo, contribuicao,
  normalizarMovimento, resolverEdicaoDeTipo,
} from './lancamentos';
import { proximaCobranca } from './assinaturas';

describe('dia civil e competência em São Paulo', () => {
  it('compra às 22h do dia 31 em São Paulo fica no mês em que foi feita', () => {
    expect(competenciaDe('2026-04-01T01:00:00.000Z')).toBe('2026-03');
  });

  it('data sem hora já é o dia civil e não recua para o mês anterior', () => {
    expect(diaCivil('2026-05-01')).toBe('2026-05-01');
    expect(diaCivil(new Date('2026-05-01T00:00:00.000Z'))).toBe('2026-05-01');
  });

  it('data inexistente ou vazia não vira data', () => {
    expect(diaCivil('2026-02-31')).toBeNull();
    expect(diaCivil('ontem')).toBeNull();
    expect(diaCivil(null)).toBeNull();
  });

  it('somar meses não estoura o fim do mês e atravessa o ano', () => {
    expect(somarMeses('2026-01-31', 1)).toBe('2026-02-28');
    expect(somarMeses('2028-01-31', 1)).toBe('2028-02-29');
    expect(somarMeses('2026-11-30', 3)).toBe('2027-02-28');
    expect(somarMeses('2026-01-15', -2)).toBe('2025-11-15');
  });

  it('lançamento sem data em outro mês cai dentro da competência pedida', () => {
    expect(diaNaCompetencia('2026-02', new Date('2026-12-31T12:00:00Z'))).toBe('2026-02-28');
  });
});

describe('RP-9 — totais do mês', () => {
  it('transferência não entra em receitas nem despesas', () => {
    expect(calcularResumo([
      { tipo: 'receita', valor: 1000 }, { tipo: 'despesa', valor: 300.1 }, { tipo: 'despesa', valor: 0.2 },
      { tipo: 'transferencia', valor: 5000 },
    ])).toEqual({ saldo_inicial: 0, total_receitas: 1000, total_despesas: 300.3, resultado: 699.7, saldo_atual: 699.7 });
  });
});

describe('RP-20 — estorno de cartão abate das despesas', () => {
  const compra = { tipo: 'despesa', direcao: 'saida', valor: 100 };
  const estorno = { tipo: 'despesa', direcao: 'entrada', valor: 100, categoria: 'Compras', origem: 'pluggy', bruto: { fatura: '2026-05' } };

  it('compra estornada por inteiro não conta como gasto nem como receita', () => {
    expect(calcularResumo([compra, estorno])).toMatchObject({ total_receitas: 0, total_despesas: 0, resultado: 0 });
  });

  it('estorno de compra de outro mês deixa a despesa do mês negativa, sem virar receita', () => {
    expect(calcularResumo([estorno])).toMatchObject({ total_receitas: 0, total_despesas: -100, resultado: 100 });
  });

  it('trocar a categoria de um estorno não o transforma em gasto', () => {
    expect(resolverEdicaoDeTipo(estorno, { categoria: 'Lazer' }, () => 'Outros'))
      .toEqual({ tipo: 'despesa', direcao: 'entrada', categoria: 'Lazer' });
  });

  it('desmarcar transferência em um crédito do cartão volta a ser estorno, não receita', () => {
    const marcado = { ...estorno, tipo: 'transferencia', categoria: 'Transferência' };
    expect(resolverEdicaoDeTipo(marcado, { tipo: 'receita' }, () => 'Compras'))
      .toEqual({ tipo: 'despesa', direcao: 'entrada', categoria: 'Compras' });
  });
});

describe('RP-20 — devolução de um gasto, marcada pela pessoa', () => {
  const pix = { tipo: 'receita', direcao: 'entrada', valor: 150, categoria: 'Outros', origem: 'pluggy' };
  const devolucao = { tipo: 'despesa', direcao: 'entrada' };
  const editar = (atual, pedido) => resolverEdicaoDeTipo(atual, pedido, () => 'Outros');

  it('o Pix que voltou diminui o gasto da categoria escolhida e deixa de ser receita', () => {
    const marcado = { ...pix, ...editar(pix, { ...devolucao, categoria: 'Casa' }) };
    expect(marcado).toMatchObject({ ...devolucao, categoria: 'Casa' });
    expect(calcularResumo([{ tipo: 'despesa', direcao: 'saida', valor: 400 }, marcado])).toMatchObject({ total_receitas: 0, total_despesas: 250 });
  });

  it('dá para voltar atrás, e também marcar a partir de uma transferência', () => {
    expect(editar({ ...pix, ...devolucao }, { tipo: 'receita' })).toMatchObject({ tipo: 'receita', direcao: 'entrada' });
    expect(editar({ ...pix, tipo: 'transferencia', categoria: 'Transferência' }, { ...devolucao, categoria: 'Casa' })).toEqual({ ...devolucao, categoria: 'Casa' });
  });

  it('dinheiro que saiu do banco não vira devolução; no lançado à mão, a pessoa corrige o sentido', () => {
    const saiu = { ...pix, tipo: 'despesa', direcao: 'saida' };
    expect(editar(saiu, devolucao)).toMatchObject({ tipo: 'despesa', direcao: 'saida' });
    expect(editar({ ...saiu, origem: 'manual' }, devolucao)).toMatchObject(devolucao);
    expect(editar({ ...saiu, ...devolucao, origem: 'manual' }, { tipo: 'despesa', direcao: 'saida' })).toMatchObject({ tipo: 'despesa', direcao: 'saida' });
  });

  it('no cartão, o que entra nunca vira receita', () => {
    expect(editar({ ...pix, ...devolucao, bruto: { fatura: '2026-05' } }, { tipo: 'receita' })).toMatchObject(devolucao);
  });

  it('lançada à mão já como devolução', () => {
    expect(normalizarMovimento({ ...devolucao, categoria: 'Casa' })).toEqual(devolucao);
    expect(normalizarMovimento({ tipo: 'receita', direcao: 'saida', categoria: 'Salário' })).toEqual({ tipo: 'receita', direcao: 'entrada' });
  });
});

describe('RP-10 — categoria de investimento vira transferência', () => {
  it('despesa é saída e receita é entrada', () => {
    expect(normalizarMovimento({ tipo: 'despesa', categoria: 'Investimentos' })).toEqual({ tipo: 'transferencia', direcao: 'saida' });
    expect(normalizarMovimento({ tipo: 'receita', categoria: 'Investimentos' })).toEqual({ tipo: 'transferencia', direcao: 'entrada' });
  });

  it('categoria de consumo mantém o tipo informado', () => {
    expect(normalizarMovimento({ tipo: 'despesa', categoria: 'Lazer' })).toEqual({ tipo: 'despesa', direcao: 'saida' });
  });

  it('saída do caixa soma no destino e entrada subtrai', () => {
    expect(contribuicao({ direcao: 'saida', valor: 10 })).toBe(10);
    expect(contribuicao({ direcao: 'entrada', valor: 10 })).toBe(-10);
  });
});

describe('edição de tipo', () => {
  const base = { tipo: 'despesa', direcao: 'saida', categoria: 'Outros', origem: 'pluggy' };
  const editar = (atual, pedido) => resolverEdicaoDeTipo({ ...base, ...atual }, pedido, () => 'Alimentação');

  it('marcar como transferência mantém a direção atual e troca a categoria sugerida', () => {
    expect(editar({}, { tipo: 'transferencia' })).toEqual({ tipo: 'transferencia', direcao: 'saida', categoria: 'Transferência' });
  });

  it('marcar como transferência aceita outra direção e respeita categoria escolhida', () => {
    expect(editar({ categoria: 'Lazer', categoriaEditada: true }, { tipo: 'transferencia', direcao: 'entrada' }))
      .toEqual({ tipo: 'transferencia', direcao: 'entrada', categoria: 'Lazer' });
  });

  it('desmarcar transferência deriva o tipo da direção, mesmo que outro seja pedido', () => {
    expect(editar({ tipo: 'transferencia', direcao: 'entrada', categoria: 'Transferência' }, { tipo: 'despesa' }))
      .toEqual({ tipo: 'receita', direcao: 'entrada', categoria: 'Alimentação' });
  });

  it('aplicação classificada por engano volta a ser despesa', () => {
    expect(editar({ tipo: 'transferencia', categoria: 'Investimentos' }, { tipo: 'despesa', categoria: 'Investimentos' }))
      .toEqual({ tipo: 'despesa', direcao: 'saida', categoria: 'Alimentação' });
  });

  it('mudar a categoria para Investimentos torna o lançamento transferência', () => {
    expect(editar({}, { categoria: 'Investimentos' })).toEqual({ tipo: 'transferencia', direcao: 'saida', categoria: 'Investimentos' });
  });

  it('lançamento vinculado a cofrinho nunca deixa de ser transferência', () => {
    expect(editar({ tipo: 'transferencia', categoria: 'Investimentos', investimentoRef: { destinoId: 'x' } }, { tipo: 'despesa' }).tipo)
      .toBe('transferencia');
  });

  it('trocar receita por despesa troca a direção', () => {
    expect(editar({ tipo: 'receita', direcao: 'entrada' }, { tipo: 'despesa' }).direcao).toBe('saida');
  });
});

describe('RP-14 — próxima cobrança de assinatura', () => {
  const hoje = new Date('2026-12-26T12:00:00Z');
  const dia = (d, ciclo = 'mensal', ref = hoje) => new Date(proximaCobranca(d, ciclo, ref)).toISOString().slice(0, 10);

  it('cobrança vencida avança até a próxima data', () => {
    expect(dia('2026-10-10')).toBe('2027-01-10');
    expect(dia('2026-12-10')).toBe('2027-01-10');
    expect(dia('2024-03-05', 'anual')).toBe('2027-03-05');
  });

  it('cobrança de hoje ou futura não muda', () => {
    expect(dia('2026-12-26')).toBe('2026-12-26');
    expect(dia('2027-02-01')).toBe('2027-02-01');
  });

  it('dia 31 encolhe em fevereiro e volta a 31 em março', () => {
    expect(dia('2026-01-31', 'mensal', new Date('2026-02-10T12:00:00Z'))).toBe('2026-02-28');
    expect(dia('2026-01-31', 'mensal', new Date('2026-03-05T12:00:00Z'))).toBe('2026-03-31');
  });
});
