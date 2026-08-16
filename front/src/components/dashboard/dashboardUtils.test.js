import { describe, it, expect } from 'vitest';
import {
  resolveCatDisplay, CAT_ICONS, CATS,
  ehCategoriaDeGasto, agregarGastosPorCategoria, somarDespesasOrcaveis,
} from './dashboardUtils';

// ── CAT_ICONS ─────────────────────────────────────────────────────────────────

describe('CAT_ICONS', () => {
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
