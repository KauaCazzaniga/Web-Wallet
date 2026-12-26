import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  resolveCatDisplay, CAT_ICONS, CATS, parseDate,
  ehCategoriaDeGasto, agregarGastosPorCategoria, somarDespesasOrcaveis,
  limitesOrcaveis, montarQuebra, dataSugerida, diaHoje,
} from './dashboardUtils';
import { CATEGORIAS_IMPORTACAO } from '../../utils/categorizador';

// ── CAT_ICONS ─────────────────────────────────────────────────────────────────

describe('CAT_ICONS', () => {
  it('toda categoria comum da importação é selecionável e tem ícone', () => {
    const comuns = CATEGORIAS_IMPORTACAO.filter((c) => !c.startsWith('gastos_fixos.'));
    expect([...CATS].sort()).toEqual([...comuns].sort());
  });

  it('inclui "Assinaturas Online" com ícone 📱', () => {
    expect(CAT_ICONS['Assinaturas Online']).toBe('📱');
  });

  it('CATS inclui "Assinaturas Online"', () => {
    expect(CATS).toContain('Assinaturas Online');
  });

  // RW-1: "Investimentos" é categoria de primeira classe — precisa estar em CATS
  // para aparecer no select de Nova Transação/Editar e habilitar o SeletorDestino.
  it('inclui "Investimentos" com ícone 📈', () => {
    expect(CAT_ICONS['Investimentos']).toBe('📈');
  });

  it('CATS inclui "Investimentos" (habilita roteamento de aporte na Nova Transação)', () => {
    expect(CATS).toContain('Investimentos');
  });
});

// ── ehCategoriaDeGasto ────────────────────────────────────────────────────────

describe('ehCategoriaDeGasto — o que entra no orçamento mensal', () => {
  it('exclui "Investimentos": aporte é patrimônio, não consumo', () => {
    expect(ehCategoriaDeGasto('Investimentos')).toBe(false);
  });

  it('exclui "Transferência": o dinheiro só trocou de conta', () => {
    expect(ehCategoriaDeGasto('Transferência')).toBe(false);
  });

  it('não oferece "Transferência" como categoria de uma despesa nova', () => {
    expect(CATS).not.toContain('Transferência');
    expect(resolveCatDisplay('Transferência')).toEqual({ label: 'Transferência', icon: '🔁' });
  });

  it('aceita categorias de consumo comuns', () => {
    expect(ehCategoriaDeGasto('Alimentação')).toBe(true);
    expect(ehCategoriaDeGasto('Transporte')).toBe(true);
  });

  it('aceita gastos fixos e assinaturas, que continuam orçáveis', () => {
    expect(ehCategoriaDeGasto('gastos_fixos.aluguel')).toBe(true);
    expect(ehCategoriaDeGasto('assinaturas.netflix')).toBe(true);
  });

  it('aceita categoria custom criada pelo usuário', () => {
    expect(ehCategoriaDeGasto('Pet')).toBe(true);
  });

  it('não quebra com categoria ausente', () => {
    expect(ehCategoriaDeGasto(undefined)).toBe(true);
    expect(ehCategoriaDeGasto(null)).toBe(true);
  });

  it('excluir do orçamento não remove "Investimentos" de CATS', () => {
    // A categoria precisa continuar selecionável ao lançar a transação (RW-1), senão o
    // SeletorDestinoInvestimento nunca renderiza. Só o orçamento a ignora.
    expect(CATS).toContain('Investimentos');
    expect(ehCategoriaDeGasto('Investimentos')).toBe(false);
  });
});

// ── Agregações do orçamento ───────────────────────────────────────────────────

describe('agregarGastosPorCategoria', () => {
  const transacoes = [
    { tipo: 'despesa', categoria: 'Alimentação', valor: 300 },
    { tipo: 'despesa', categoria: 'Alimentação', valor: 200 },
    { tipo: 'despesa', categoria: 'Investimentos', valor: 1000 },
    { tipo: 'despesa', categoria: 'assinaturas.netflix', valor: 40 },
    { tipo: 'despesa', categoria: 'assinaturas.spotify', valor: 20 },
    { tipo: 'receita', categoria: 'Salário', valor: 5000 },
  ];

  it('não cria categoria de gasto para aportes de investimento', () => {
    expect(agregarGastosPorCategoria(transacoes)).not.toHaveProperty('Investimentos');
  });

  it('soma as despesas da mesma categoria', () => {
    expect(agregarGastosPorCategoria(transacoes)['Alimentação']).toBe(500);
  });

  it('estorno de cartão abate da categoria e do total do orçamento (RP-20)', () => {
    const txs = [
      { tipo: 'despesa', direcao: 'saida', categoria: 'Compras', valor: 100 },
      { tipo: 'despesa', direcao: 'entrada', categoria: 'Compras', valor: 30 },
    ];
    expect(agregarGastosPorCategoria(txs)).toEqual({ Compras: 70 });
    expect(somarDespesasOrcaveis(txs)).toBe(70);
  });

  it('colapsa assinaturas.* em "Assinaturas Online"', () => {
    expect(agregarGastosPorCategoria(transacoes)['Assinaturas Online']).toBe(60);
  });

  it('ignora receitas', () => {
    expect(agregarGastosPorCategoria(transacoes)).not.toHaveProperty('Salário');
  });

  it('devolve objeto vazio para entrada inválida', () => {
    expect(agregarGastosPorCategoria(undefined)).toEqual({});
  });
});

describe('somarDespesasOrcaveis — total que o orçamento compara', () => {
  const transacoes = [
    { tipo: 'despesa', categoria: 'Alimentação', valor: 500 },
    { tipo: 'despesa', categoria: 'gastos_fixos.aluguel', valor: 1500 },
    { tipo: 'despesa', categoria: 'Investimentos', valor: 1000 },
    { tipo: 'receita', categoria: 'Salário', valor: 5000 },
  ];

  it('transferência nunca entra no orçamento, seja qual for a categoria', () => {
    const fatura = [{ tipo: 'transferencia', direcao: 'saida', categoria: 'gastos_fixos.cartaoCredito', valor: 900 }];
    expect(somarDespesasOrcaveis(fatura)).toBe(0);
    expect(agregarGastosPorCategoria(fatura)).toEqual({});
  });

  it('exclui o aporte do total comparado ao orçamento', () => {
    // 500 + 1500 = 2000; o aporte de 1000 não estoura o orçamento de quem investe mais.
    expect(somarDespesasOrcaveis(transacoes)).toBe(2000);
  });

  it('mantém gastos fixos no total', () => {
    expect(somarDespesasOrcaveis([{ tipo: 'despesa', categoria: 'gastos_fixos.aluguel', valor: 1500 }])).toBe(1500);
  });

  it('devolve zero quando só há aportes no mês', () => {
    expect(somarDespesasOrcaveis([{ tipo: 'despesa', categoria: 'Investimentos', valor: 800 }])).toBe(0);
  });

  it('devolve zero para entrada inválida', () => {
    expect(somarDespesasOrcaveis(undefined)).toBe(0);
  });
});

// ── parseDate ─────────────────────────────────────────────────────────────────

describe('parseDate', () => {
  it('data sem hora gravada como meia-noite UTC não volta um dia no fuso do Brasil', () => {
    const data = parseDate('2026-05-01T00:00:00.000Z');
    expect([data.getFullYear(), data.getMonth(), data.getDate()]).toEqual([2026, 4, 1]);
  });
});

// ── resolveCatDisplay ─────────────────────────────────────────────────────────

describe('resolveCatDisplay', () => {
  it('resolve assinaturas.netflix → label "Assinaturas Online" e ícone 📱', () => {
    const r = resolveCatDisplay('assinaturas.netflix');
    expect(r.label).toBe('Assinaturas Online');
    expect(r.icon).toBe('📱');
  });

  it('resolve assinaturas.spotify → "Assinaturas Online"', () => {
    const r = resolveCatDisplay('assinaturas.spotify');
    expect(r.label).toBe('Assinaturas Online');
    expect(r.icon).toBe('📱');
  });

  it('resolve qualquer assinaturas.* → "Assinaturas Online"', () => {
    ['assinaturas.disneyplus', 'assinaturas.max', 'assinaturas.outros'].forEach(cat => {
      const r = resolveCatDisplay(cat);
      expect(r.label).toBe('Assinaturas Online');
      expect(r.icon).toBe('📱');
    });
  });

  it('resolve gastos_fixos.aluguel → label e ícone corretos', () => {
    const r = resolveCatDisplay('gastos_fixos.aluguel');
    expect(r.label).toBe('Aluguel / Financiamento');
    expect(r.icon).toBe('🏠');
  });

  it('resolve gastos_fixos.energia corretamente', () => {
    const r = resolveCatDisplay('gastos_fixos.energia');
    expect(r.label).toBe('Energia elétrica');
    expect(r.icon).toBe('💡');
  });

  it('resolve categorias regulares corretamente', () => {
    expect(resolveCatDisplay('Alimentação').label).toBe('Alimentação');
    expect(resolveCatDisplay('Alimentação').icon).toBe('🍔');
    expect(resolveCatDisplay('Transporte').icon).toBe('🚗');
    expect(resolveCatDisplay('Lazer').icon).toBe('🎉');
  });

  it('usa ícone fallback 📦 para categoria desconhecida', () => {
    const r = resolveCatDisplay('CategoriaEstranha');
    expect(r.label).toBe('CategoriaEstranha');
    expect(r.icon).toBe('📦');
  });
});

describe('quebra por categoria', () => {
  it('fecha com o total de despesas, com ocultas, desconhecidas e sem linha própria somadas em uma', () => {
    const txs = [
      ['Alimentação', 100], ['Lazer', 40], ['Viagem', 30], ['gastos_fixos.aluguel', 900],
      ['gastos_fixos.energia', 80], ['gastos_fixos.antigo', 5], ['Salário', 7], ['Receita', 3],
    ].map(([categoria, valor]) => ({ tipo: 'despesa', categoria, valor }));
    const gastos = agregarGastosPorCategoria(txs);
    const { comLinha, semLinha } = montarQuebra({
      gastos, limites: {}, ocultas: ['Lazer'], fixas: ['gastos_fixos.aluguel'], personalizadas: ['Viagem'],
    });
    expect(comLinha).toEqual(['Alimentação']);
    expect(semLinha.gasto).toBe(135);
    const linhas = [...comLinha, 'Viagem', 'gastos_fixos.aluguel'].reduce((s, c) => s + gastos[c], 0);
    expect(linhas + semLinha.gasto).toBe(somarDespesasOrcaveis(txs));
  });

  it('meta de categoria oculta entra na linha; sem gasto nem meta, não há linha', () => {
    expect(montarQuebra({ gastos: {}, limites: { Lazer: 50 }, ocultas: ['Lazer'] }).semLinha)
      .toEqual({ gasto: 0, meta: 50, categorias: ['Lazer'] });
    expect(montarQuebra({ gastos: { Lazer: 0 }, limites: {}, ocultas: ['Lazer'] }).semLinha.categorias).toEqual([]);
  });

  it('limites seguem a forma dos gastos: sem Investimentos e com assinaturas somadas', () => {
    expect(limitesOrcaveis({ Investimentos: 9, 'assinaturas.a': 10, 'assinaturas.b': 5, Pet: 1 }))
      .toEqual({ 'Assinaturas Online': 15, Pet: 1 });
    expect(limitesOrcaveis(null)).toEqual({});
  });
});

describe('data sugerida ao lançar', () => {
  afterEach(() => vi.useRealTimers());

  it('é hoje no mês atual e o mesmo dia, sem estourar o mês, em um mês passado', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 2, 31, 22));
    expect(diaHoje()).toBe('2026-03-31');
    expect(dataSugerida('2026-03')).toBe('2026-03-31');
    expect(dataSugerida('2026-02')).toBe('2026-02-28');
    expect(dataSugerida('2026-05')).toBe('2026-03-31');
  });
});
