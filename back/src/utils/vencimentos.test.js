// Testes: dias de um vencimento e avisos que já deviam ter saído (CV-3 e CV-5).
import { describe, it, expect } from 'vitest';
import { avisosPendentes, ocorrencias } from './vencimentos.js';

const conta = (extra) => ({ data: '2026-01-31', repeticao: 'mensal', avisos: [1, 0], pagos: [], ...extra });

describe('CV-3: em que dias o vencimento cai', () => {
  it('todo dia 31 cai no último dia dos meses curtos e volta ao 31 no mês seguinte', () => {
    expect(ocorrencias(conta(), '2026-01-01', '2026-05-31')).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31']);
  });
  it('não cai antes da primeira data', () => {
    expect(ocorrencias(conta({ data: '2026-03-10' }), '2026-01-01', '2026-04-30')).toEqual(['2026-03-10', '2026-04-10']);
  });
  it('o de uma vez só cai uma vez, inclusive na borda do intervalo', () => {
    const unica = conta({ data: '2026-03-10', repeticao: 'unica' });
    expect(ocorrencias(unica, '2026-03-10', '2026-03-10')).toEqual(['2026-03-10']);
    expect(ocorrencias(unica, '2026-03-11', '2027-03-11')).toEqual([]);
  });
  it('o de todo ano em 29 de fevereiro cai no dia 28 fora do ano bissexto', () => {
    expect(ocorrencias(conta({ data: '2024-02-29', repeticao: 'anual' }), '2025-01-01', '2028-12-31'))
      .toEqual(['2025-02-28', '2026-02-28', '2027-02-28', '2028-02-29']);
  });
  it('uma conta antiga ainda acha a vez deste mês, sem percorrer a história', () => {
    expect(ocorrencias(conta({ data: '2000-01-15' }), '2026-12-01', '2026-12-31')).toEqual(['2026-12-15']);
  });
});

describe('CV-5: avisos que já deviam ter saído', () => {
  const unica = (extra) => conta({ data: '2026-03-10', repeticao: 'unica', ...extra });

  it('avisa na véspera e no dia, cada um na sua data', () => {
    expect(avisosPendentes(unica(), '2026-03-08')).toEqual([]);
    expect(avisosPendentes(unica(), '2026-03-09')).toEqual([{ dia: '2026-03-10', dias: 1 }]);
    expect(avisosPendentes(unica(), '2026-03-10')).toEqual([{ dia: '2026-03-10', dias: 1 }, { dia: '2026-03-10', dias: 0 }]);
  });
  it('recupera o aviso do dia em que a tarefa não rodou', () => {
    expect(avisosPendentes(unica({ avisos: [7] }), '2026-03-05')).toEqual([{ dia: '2026-03-10', dias: 7 }]);
  });
  it('cobra uma vez, no dia seguinte, o que venceu sem ser marcado como pago', () => {
    for (const hoje of ['2026-03-11', '2026-03-13']) expect(avisosPendentes(unica(), hoje)).toEqual([{ dia: '2026-03-10', dias: -1 }]);
    expect(avisosPendentes(unica(), '2026-03-14')).toEqual([]);
    expect(avisosPendentes(unica({ pagos: [{ dia: '2026-03-10' }] }), '2026-03-11')).toEqual([]);
    expect(avisosPendentes(unica({ avisos: [] }), '2026-03-11')).toEqual([]);
  });
  it('não avisa do que já foi pago nem de quem pediu silêncio', () => {
    expect(avisosPendentes(unica({ pagos: [{ dia: '2026-03-10' }] }), '2026-03-10')).toEqual([]);
    expect(avisosPendentes(unica({ avisos: [] }), '2026-03-10')).toEqual([]);
  });
  it('pagar um mês não cala o aviso do mês seguinte', () => {
    const luz = conta({ data: '2026-01-10', pagos: [{ dia: '2026-02-10' }] });
    expect(avisosPendentes(luz, '2026-02-10')).toEqual([]);
    expect(avisosPendentes(luz, '2026-03-09')).toEqual([{ dia: '2026-03-10', dias: 1 }]);
  });
});
