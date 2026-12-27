// Testes: utils/aportes — regra de aporte derivada do ledger
// Domínio: Investment/Goal (aporte é sempre uma transação 'Investimentos').
// Cobre a regra que estava quebrada na aba Investimentos: aporte do mês e histórico
// vinham de `mesInicio`/`valor` do ativo em vez das transações do fluxo de caixa.
// Rodar: vitest run (npm run test em front/)

import { describe, it, expect } from 'vitest';
import {
  contribuicaoAporte,
  somarAportes,
  competenciasRecentes,
  rotularCompetencia,
  derivarEvolucaoAportes,
  variacaoPercentual,
  variacaoUltimoMes,
  sequenciaDeAportes,
} from './aportes';

const tx = (o = {}) => ({
  categoria: 'Investimentos',
  tipo: 'despesa',
  valor: 100,
  ...o,
});

describe('contribuicaoAporte — sinal do movimento (§3.1)', () => {
  it('conta despesa como entrada positiva no destino', () => {
    expect(contribuicaoAporte(tx({ tipo: 'despesa', valor: 500 }))).toBe(500);
  });

  it('conta receita como saque, subtraindo do destino', () => {
    expect(contribuicaoAporte(tx({ tipo: 'receita', valor: 200 }))).toBe(-200);
  });

  it('transferência de saída soma como aporte', () => {
    expect(contribuicaoAporte(tx({ tipo: 'transferencia', direcao: 'saida', valor: 500 }))).toBe(500);
  });

  it('transferência de entrada subtrai como resgate', () => {
    expect(contribuicaoAporte(tx({ tipo: 'transferencia', direcao: 'entrada', valor: 200 }))).toBe(-200);
  });

  it('transferência sem direção não é presumida como saque', () => {
    expect(contribuicaoAporte(tx({ tipo: 'transferencia', valor: 200 }))).toBe(0);
  });

  it('ignora transação de outra categoria', () => {
    expect(contribuicaoAporte(tx({ categoria: 'Alimentação', valor: 500 }))).toBe(0);
  });

  it('ignora transação soft-deletada', () => {
    expect(contribuicaoAporte(tx({ valor: 500, deletadoEm: new Date() }))).toBe(0);
  });
});

describe('somarAportes — aporte líquido de uma competência', () => {
  it('soma depósitos e desconta saques', () => {
    // 500 + 300 − 200 (resgate) = 600.
    expect(somarAportes([
      tx({ valor: 500 }),
      tx({ valor: 300 }),
      tx({ tipo: 'receita', valor: 200 }),
    ])).toBe(600);
  });

  it('conta aporte em ativo criado em mês anterior', () => {
    // A regra quebrada usava `mesInicio` do ativo, então aporte em ativo antigo sumia.
    // No ledger a competência é a da transação, não a do ativo.
    expect(somarAportes([tx({ valor: 750, descricao: 'Aporte em CDB de 2024' })])).toBe(750);
  });

  // Cofrinhos saíram da interface, mas lançamentos antigos vinculados continuam no banco.
  it('continua contando lançamento antigo vinculado a cofrinho', () => {
    const antigo = tx({ valor: 400, investimentoRef: { destinoTipo: 'cofrinho', destinoId: 'c1' } });
    expect(somarAportes([antigo])).toBe(400);
  });

  it('devolve zero quando o mês não tem transação de investimento', () => {
    expect(somarAportes([tx({ categoria: 'Transporte', valor: 90 })])).toBe(0);
  });

  it('devolve zero para entrada ausente ou inválida', () => {
    expect(somarAportes(undefined)).toBe(0);
    expect(somarAportes([])).toBe(0);
  });

  it('arredonda o total para 2 casas', () => {
    expect(somarAportes([tx({ valor: 0.1 }), tx({ valor: 0.2 })])).toBe(0.3);
  });
});

describe('competenciasRecentes — janela do histórico', () => {
  it('devolve a janela em ordem cronológica terminando no mês informado', () => {
    expect(competenciasRecentes('2026-03', 3)).toEqual(['2026-01', '2026-02', '2026-03']);
  });

  it('atravessa a virada de ano', () => {
    expect(competenciasRecentes('2026-02', 4)).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
  });

  it('rejeita competência fora do formato YYYY-MM', () => {
    expect(competenciasRecentes('03/2026', 3)).toEqual([]);
    expect(competenciasRecentes('', 3)).toEqual([]);
  });
});

describe('rotularCompetencia', () => {
  it('formata a competência como mês curto + ano de 2 dígitos', () => {
    expect(rotularCompetencia('2026-08')).toBe('ago 26');
  });

  it('devolve a entrada quando não é competência válida', () => {
    expect(rotularCompetencia('xx')).toBe('xx');
  });
});

describe('derivarEvolucaoAportes — série do gráfico', () => {
  const serie = [
    { competencia: '2026-06', aporte: 100 },
    { competencia: '2026-07', aporte: 200 },
    { competencia: '2026-08', aporte: 300 },
  ];

  it('mantém um ponto por mês da janela, mesmo com aporte zero', () => {
    // A regra antiga só criava ponto no mês de criação de um ativo, então meses em que
    // se aportou num ativo já existente não apareciam no gráfico.
    const pontos = derivarEvolucaoAportes(
      [{ competencia: '2026-07', aporte: 0 }, { competencia: '2026-08', aporte: 50 }],
      50,
    );
    expect(pontos).toHaveLength(2);
    expect(pontos.map(p => p.aporte)).toEqual([0, 50]);
  });

  it('usa o aporte do ledger em cada mês', () => {
    expect(derivarEvolucaoAportes(serie, 600).map(p => p.aporte)).toEqual([100, 200, 300]);
  });

  it('ancora o último ponto no patrimônio atual', () => {
    const pontos = derivarEvolucaoAportes(serie, 600);
    expect(pontos[pontos.length - 1].patrimonio).toBe(600);
  });

  it('reconstrói o patrimônio dos meses anteriores descontando os aportes', () => {
    // 600 hoje; agosto aportou 300 → julho fechou em 300; julho aportou 200 → junho em 100.
    expect(derivarEvolucaoAportes(serie, 600).map(p => p.patrimonio)).toEqual([100, 300, 600]);
  });

  it('nunca exibe patrimônio negativo', () => {
    // Histórico anterior à janela pode não estar no ledger; o saldo não pode ficar negativo.
    const pontos = derivarEvolucaoAportes(serie, 100);
    expect(pontos.every(p => p.patrimonio >= 0)).toBe(true);
  });

  it('devolve série vazia sem dados', () => {
    expect(derivarEvolucaoAportes([], 500)).toEqual([]);
    expect(derivarEvolucaoAportes(undefined, 500)).toEqual([]);
  });
});

describe('variacaoPercentual — base de comparação do patrimônio', () => {
  it('calcula o crescimento contra o mês anterior', () => {
    expect(variacaoPercentual(1500, 1200)).toBeCloseTo(25);
  });

  it('devolve negativo quando o patrimônio encolheu', () => {
    expect(variacaoPercentual(900, 1000)).toBeCloseTo(-10);
  });

  it('devolve null sem base de comparação (evita "+∞%")', () => {
    expect(variacaoPercentual(500, 0)).toBeNull();
    expect(variacaoPercentual(500, -100)).toBeNull();
  });
});

describe('variacaoUltimoMes — variação exibida no hero e no gráfico', () => {
  const serieEvolucao = [
    { competencia: '2026-06', aporte: 100, patrimonio: 1000 },
    { competencia: '2026-07', aporte: 200, patrimonio: 1200 },
    { competencia: '2026-08', aporte: 300, patrimonio: 1500 },
  ];

  it('compara o mês mais recente com o anterior', () => {
    expect(variacaoUltimoMes(serieEvolucao)).toBeCloseTo(25);
  });

  it('devolve null com menos de dois meses de histórico', () => {
    expect(variacaoUltimoMes([serieEvolucao[0]])).toBeNull();
    expect(variacaoUltimoMes([])).toBeNull();
    expect(variacaoUltimoMes(undefined)).toBeNull();
  });
});

describe('sequenciaDeAportes — meses seguidos aportando', () => {
  const mes = (competencia, aporte) => ({ competencia, aporte });

  it('conta os meses seguidos com aporte a partir do mês corrente', () => {
    const resultado = sequenciaDeAportes([
      mes('2026-06', 0), mes('2026-07', 200), mes('2026-08', 300),
    ]);
    expect(resultado.meses).toBe(2);
  });

  it('interrompe a contagem no primeiro mês sem aporte', () => {
    const resultado = sequenciaDeAportes([
      mes('2026-05', 100), mes('2026-06', 0), mes('2026-07', 200), mes('2026-08', 300),
    ]);
    expect(resultado.meses).toBe(2);
  });

  it('preserva a sequência quando o mês corrente ainda não teve aporte', () => {
    // Zerar no dia 1º puniria quem está em dia — a sequência fica marcada como em risco.
    const resultado = sequenciaDeAportes([
      mes('2026-06', 100), mes('2026-07', 200), mes('2026-08', 0),
    ]);
    expect(resultado.meses).toBe(2);
    expect(resultado.emRisco).toBe(true);
  });

  it('não marca risco quando o mês corrente já aportou', () => {
    const resultado = sequenciaDeAportes([mes('2026-07', 200), mes('2026-08', 300)]);
    expect(resultado.emRisco).toBe(false);
  });

  it('satura quando a janela inteira tem aporte (limite do ledger de 6 meses)', () => {
    const resultado = sequenciaDeAportes([
      mes('2026-03', 10), mes('2026-04', 10), mes('2026-05', 10),
      mes('2026-06', 10), mes('2026-07', 10), mes('2026-08', 10),
    ]);
    expect(resultado.meses).toBe(6);
    expect(resultado.saturada).toBe(true);
  });

  it('mês ilegível interrompe a contagem sem virar mês sem aporte', () => {
    expect(sequenciaDeAportes([mes('2026-06', null), mes('2026-07', 100), mes('2026-08', 100)]))
      .toMatchObject({ meses: 2, incompleta: true, emRisco: false });
    // Mês corrente ilegível: não dá para dizer que a sequência está em risco.
    expect(sequenciaDeAportes([mes('2026-07', 100), mes('2026-08', null)]))
      .toMatchObject({ meses: 1, incompleta: true, emRisco: false });
  });

  it('devolve sequência zerada sem histórico de aporte', () => {
    expect(sequenciaDeAportes([mes('2026-08', 0)])).toEqual({ meses: 0, saturada: false, emRisco: false, incompleta: false });
    expect(sequenciaDeAportes([])).toEqual({ meses: 0, saturada: false, emRisco: false, incompleta: false });
    expect(sequenciaDeAportes(undefined)).toEqual({ meses: 0, saturada: false, emRisco: false, incompleta: false });
  });

  it('ignora saque líquido (aporte negativo) como mês sem aporte', () => {
    const resultado = sequenciaDeAportes([mes('2026-07', -50), mes('2026-08', 300)]);
    expect(resultado.meses).toBe(1);
  });
});
