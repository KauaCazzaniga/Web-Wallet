// Testes: tributacao — IR regressivo e IOF sobre o rendimento de renda fixa (RR-6)
// A regra que mais importa aqui é a ORDEM: IOF sobre o rendimento, IR sobre o que sobra.
// Inverter dá um número plausível e errado — é o tipo de defeito que só um teste pega.
// Rodar: vitest run (npm run test em back/src)

import { describe, it, expect } from 'vitest';
import { aliquotaIR, aliquotaIOF, tributosDoAporte, TIPOS_ISENTOS_IR } from './tributacao.js';

describe('tributacao — faixas de IR regressivo (Lei 11.033/2004)', () => {
    it('aplica 22,5% até 180 dias', () => {
        expect(aliquotaIR(1, 'CDB')).toBe(0.225);
        expect(aliquotaIR(180, 'CDB')).toBe(0.225);
    });

    it('aplica 20% de 181 a 360 dias', () => {
        expect(aliquotaIR(181, 'CDB')).toBe(0.20);
        expect(aliquotaIR(360, 'CDB')).toBe(0.20);
    });

    it('aplica 17,5% de 361 a 720 dias', () => {
        expect(aliquotaIR(361, 'CDB')).toBe(0.175);
        expect(aliquotaIR(720, 'CDB')).toBe(0.175);
    });

    it('aplica 15% acima de 720 dias', () => {
        expect(aliquotaIR(721, 'CDB')).toBe(0.15);
        expect(aliquotaIR(3650, 'CDB')).toBe(0.15);
    });

    it('a faixa é do prazo do aporte, não do ativo', () => {
        // Dois aportes no mesmo CDB caem em faixas diferentes — é por isso que o cálculo
        // é parcela a parcela e nunca sobre o total.
        expect(aliquotaIR(90, 'CDB')).toBe(0.225);
        expect(aliquotaIR(800, 'CDB')).toBe(0.15);
    });
});

describe('tributacao — isenções', () => {
    it.each(['LCI', 'LCA', 'Poupança'])('%s é isento de IR', (tipo) => {
        expect(aliquotaIR(30, tipo)).toBe(0);
        expect(aliquotaIR(1000, tipo)).toBe(0);
    });

    it.each(['LCI', 'LCA', 'Poupança'])('%s também não sofre IOF', (tipo) => {
        // LCI/LCA têm carência mínima de 90 dias e a poupança não rende antes do
        // aniversário: a faixa de IOF nunca é alcançada por esses papéis.
        expect(aliquotaIOF(5, tipo)).toBe(0);
    });

    it('a lista de isentos é a fonte única da regra', () => {
        expect(TIPOS_ISENTOS_IR).toEqual(['LCI', 'LCA', 'Poupança']);
    });

    it('rendimento de LCI chega inteiro ao bolso', () => {
        const { iof, ir, liquido } = tributosDoAporte(100, 10, 'LCI');
        expect(iof).toBe(0);
        expect(ir).toBe(0);
        expect(liquido).toBe(100);
    });
});

describe('tributacao — IOF regressivo (Decreto 6.306/2007)', () => {
    it('cobra 96% do rendimento no primeiro dia', () => {
        expect(aliquotaIOF(1, 'CDB')).toBeCloseTo(0.96, 10);
    });

    it('zera no trigésimo dia', () => {
        expect(aliquotaIOF(30, 'CDB')).toBe(0);
    });

    it('não volta a existir depois de 30 dias', () => {
        expect(aliquotaIOF(31, 'CDB')).toBe(0);
        expect(aliquotaIOF(900, 'CDB')).toBe(0);
    });

    it('decresce a cada dia dentro da faixa', () => {
        const serie = [1, 5, 10, 20, 29].map((dias) => aliquotaIOF(dias, 'CDB'));
        for (let i = 1; i < serie.length; i += 1) {
            expect(serie[i]).toBeLessThan(serie[i - 1]);
        }
    });
});

describe('tributacao — ordem dos tributos', () => {
    it('cobra o IOF sobre o rendimento e o IR sobre o que sobra', () => {
        // Trava a ordem: 1000 de rendimento em 10 dias → IOF 66%, IR 22,5% do resto.
        const { iof, ir, liquido } = tributosDoAporte(1000, 10, 'CDB');
        expect(iof).toBeCloseTo(660, 6);
        expect(ir).toBeCloseTo(340 * 0.225, 6);
        expect(liquido).toBeCloseTo(340 - 340 * 0.225, 6);
    });

    it('a base do IR é o rendimento pós-IOF, nunca o bruto', () => {
        // É aqui que o erro silencioso mora. O total dos dois tributos é o mesmo em
        // qualquer ordem (a composição é multiplicativa), mas o IR **reportado** só está
        // certo se a base já tiver sofrido o IOF: 225 seria o IR sobre o bruto.
        const { iof, ir } = tributosDoAporte(1000, 10, 'CDB');
        expect(ir).toBeCloseTo((1000 - iof) * 0.225, 6);
        expect(ir).toBeLessThan(1000 * 0.225);
    });

    it('sem IOF (prazo acima de 30 dias) o IR incide sobre o bruto inteiro', () => {
        const { iof, ir, liquido } = tributosDoAporte(1000, 100, 'CDB');
        expect(iof).toBe(0);
        expect(ir).toBeCloseTo(225, 6);
        expect(liquido).toBeCloseTo(775, 6);
    });
});

describe('tributacao — bordas', () => {
    it('rendimento zero não gera tributo nem NaN', () => {
        const r = tributosDoAporte(0, 10, 'CDB');
        expect(r).toEqual({ iof: 0, ir: 0, liquido: 0 });
    });

    it('rendimento negativo é tratado como zero, não como crédito de imposto', () => {
        const r = tributosDoAporte(-500, 10, 'CDB');
        expect(r).toEqual({ iof: 0, ir: 0, liquido: 0 });
    });

    it('entrada não numérica não produz NaN', () => {
        const r = tributosDoAporte('abc', 'xyz', 'CDB');
        expect(Number.isNaN(r.liquido)).toBe(false);
        expect(r.liquido).toBe(0);
    });

    it('o líquido nunca supera o bruto', () => {
        for (const dias of [1, 15, 30, 200, 800]) {
            expect(tributosDoAporte(1000, dias, 'CDB').liquido).toBeLessThanOrEqual(1000);
        }
    });
});
