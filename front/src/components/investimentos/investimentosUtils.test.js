// Testes: investimentosUtils
// Domínio: Investment (carteira) e Goal (cofrinho) — regras puras de exibição.
// Rodar: vitest run (npm run test em front/)

import { describe, it, expect } from 'vitest';
import { TIPOS_INVESTIMENTO as TIPOS_VALIDOS } from '../../services/investments';
import {
  TIPOS_ATIVO, tipoInfo, participacao, progressoCofrinho, mesesRestantes, prazoLabel,
  fmt, fmtPct, caminhoSparkline,
} from './investimentosUtils';

describe('TIPOS_ATIVO — catálogo espelha o enum do domínio', () => {
  it('cobre todos os tipos válidos do backend', () => {
    expect(TIPOS_ATIVO.map(t => t.key)).toEqual([...TIPOS_VALIDOS]);
  });

  it('dá rótulo, ícone e cor a todo tipo válido', () => {
    TIPOS_ATIVO.forEach(tipo => {
      expect(tipo.label).toBeTruthy();
      expect(tipo.icone).toBeTruthy();
      expect(tipo.cor).toMatch(/^#[0-9a-f]{6}$/i);
    });
  });
});

describe('tipoInfo — metadados de exibição', () => {
  it('devolve os metadados do tipo pedido', () => {
    expect(tipoInfo('CDB').label).toBe('CDB');
  });

  it('cai em "Outro" para tipo desconhecido (dado legado não quebra a lista)', () => {
    expect(tipoInfo('Debênture').key).toBe('Outro');
    expect(tipoInfo(undefined).key).toBe('Outro');
  });
});

describe('participacao — fatia do ativo na carteira', () => {
  it('calcula a fração do total', () => {
    expect(participacao(250, 1000)).toBeCloseTo(0.25);
  });

  it('devolve zero com carteira zerada (sem divisão por zero)', () => {
    expect(participacao(250, 0)).toBe(0);
  });

  it('nunca ultrapassa 1 nem fica negativa', () => {
    expect(participacao(2000, 1000)).toBe(1);
    expect(participacao(-500, 1000)).toBe(0);
  });
});

describe('progressoCofrinho — barra de progresso da meta', () => {
  it('calcula o percentual atingido', () => {
    expect(progressoCofrinho(500, 2000)).toBeCloseTo(25);
  });

  it('nunca fica negativo — saldo de cofrinho não é exibido negativo', () => {
    expect(progressoCofrinho(-100, 2000)).toBe(0);
  });

  it('devolve zero quando a meta é zero', () => {
    expect(progressoCofrinho(100, 0)).toBe(0);
  });

  it('reporta acima de 100 quando a meta foi superada (a UI é que satura a barra)', () => {
    expect(progressoCofrinho(3000, 2000)).toBeCloseTo(150);
  });
});

describe('mesesRestantes — prazo do cofrinho', () => {
  const hoje = new Date(2026, 7, 17); // agosto/2026

  it('conta os meses até o prazo', () => {
    expect(mesesRestantes('2026-11', hoje)).toBe(3);
  });

  it('nunca devolve negativo para prazo vencido', () => {
    expect(mesesRestantes('2026-05', hoje)).toBe(0);
  });

  it('devolve null sem prazo definido', () => {
    expect(mesesRestantes(null, hoje)).toBeNull();
    expect(mesesRestantes('agosto', hoje)).toBeNull();
  });
});

describe('prazoLabel', () => {
  it('formata o prazo em mês e ano', () => {
    expect(prazoLabel('2026-11')).toMatch(/nov/);
  });

  it('devolve null sem prazo', () => {
    expect(prazoLabel(null)).toBeNull();
  });
});

describe('formatação monetária', () => {
  it('arredonda antes de formatar — nunca renderiza float cru', () => {
    expect(fmt(1234.567)).toBe(fmt(1234.57));
  });

  it('trata valor ausente como zero', () => {
    expect(fmt(undefined)).toBe(fmt(0));
  });

  it('formata percentual com uma casa e vírgula decimal', () => {
    expect(fmtPct(33.333)).toBe('33,3%');
    expect(fmtPct(100)).toBe('100%');
  });
});

describe('caminhoSparkline — silhueta do patrimônio', () => {
  it('desenha um ponto por valor da série', () => {
    const { linha } = caminhoSparkline([1, 2, 3], { largura: 100, altura: 10 });
    expect(linha.split(' L ')).toHaveLength(3);
  });

  it('mapeia o maior valor no topo e o menor na base', () => {
    const { linha } = caminhoSparkline([0, 100], { largura: 100, altura: 10, margem: 0 });
    expect(linha).toBe('M 0.00,10.00 L 100.00,0.00');
  });

  it('desenha série constante no meio da faixa em vez de dividir por zero', () => {
    const { linha } = caminhoSparkline([50, 50], { largura: 100, altura: 10, margem: 0 });
    expect(linha).toBe('M 0.00,5.00 L 100.00,5.00');
  });

  it('fecha a área até a base do desenho', () => {
    const { area } = caminhoSparkline([1, 2], { largura: 100, altura: 10 });
    expect(area.endsWith('L 100.00,10 L 0,10 Z')).toBe(true);
  });

  it('não desenha nada com menos de dois pontos — é ornamento, não informação', () => {
    expect(caminhoSparkline([100])).toBeNull();
    expect(caminhoSparkline([])).toBeNull();
    expect(caminhoSparkline(undefined)).toBeNull();
  });

  it('ignora valores não numéricos da série', () => {
    expect(caminhoSparkline([10, null, 20])).not.toBeNull();
    expect(caminhoSparkline([10, null])).toBeNull();
  });
});
