// Testes: rendimento — acúmulo por indexador (RR-2..RR-6)
// Motor 100% puro: nenhuma rede, nenhum banco. As séries são fabricadas com valores
// realistas para que as asserções sejam sobre a REGRA (de onde a parcela começa a render,
// o que entra na janela, sobre o que o percentual incide) e não sobre um número mágico.
// Rodar: vitest run (npm run test em back/src)

import { describe, it, expect } from 'vitest';
import {
    calcularRendimento,
    fatorAcumulado,
    fatorDiario,
    fatorMensal,
    fatorPoupanca,
    contarDiasUteis,
    parcelasDoAtivo,
    primeiroDiaDaCompetencia,
    adicionarMeses,
    DIAS_UTEIS_ANO,
} from './rendimento.js';
import { interpretarTaxa } from './taxaParser.js';

// ─────────────────────────────────────────────────────────────
// FÁBRICAS DE SÉRIE
// ─────────────────────────────────────────────────────────────

const dia = (iso) => new Date(`${iso}T00:00:00.000Z`);

/** Taxa diária real do CDI publicada em 18/08/2026 (série 12): 0,051660% a.d. */
const CDI_DIARIO = 0.051660;

/**
 * Série diária sintética: um ponto por dia de calendário a partir de `inicioIso`.
 * Como o motor trata "data publicada = dia útil", uma série sem buracos representa
 * `quantidade` dias úteis — o que torna a contagem previsível no teste.
 */
const serieDiaria = (inicioIso, quantidade, valor = CDI_DIARIO) => {
    const pontos = [];
    const base = dia(inicioIso);
    for (let i = 0; i < quantidade; i += 1) {
        pontos.push({
            data: new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + i)),
            valor,
        });
    }
    return pontos;
};

/** Série mensal do IPCA: `data` = primeiro dia do mês de referência. */
const serieMensal = (meses) => meses.map(([competencia, valor]) => ({
    data: primeiroDiaDaCompetencia(competencia),
    valor,
}));

// ─────────────────────────────────────────────────────────────
// RR-2 — cada parcela rende a partir da sua própria data
// ─────────────────────────────────────────────────────────────

describe('rendimento — acúmulo por parcela (RR-2)', () => {
    const cdi = serieDiaria('2026-01-01', 200, 0.05);
    const series = { cdi, calendario: cdi };
    const taxa = interpretarTaxa('CDI', 'CDB');
    const hoje = dia('2026-04-01');

    it('aporte rende a partir da própria data, não do início do ativo', () => {
        const antigo = calcularRendimento({
            parcelas: [{ data: dia('2026-01-01'), valor: 1000 }],
            interpretacao: taxa, tipo: 'CDB', series, hoje,
        });
        const recente = calcularRendimento({
            parcelas: [{ data: dia('2026-03-01'), valor: 1000 }],
            interpretacao: taxa, tipo: 'CDB', series, hoje,
        });

        // Mesmo valor, mesma taxa: quem entrou depois rendeu menos. Se o motor usasse a
        // data de abertura do ativo para todas as parcelas, os dois seriam iguais.
        expect(recente.bruto).toBeGreaterThan(0);
        expect(recente.bruto).toBeLessThan(antigo.bruto);
    });

    it('o saldoBase rende desde o dia 1 do mesInicio', () => {
        const parcelas = parcelasDoAtivo({ saldoBase: 5000, mesInicio: '2026-01' }, []);
        expect(parcelas).toHaveLength(1);
        expect(parcelas[0].data.toISOString()).toBe('2026-01-01T00:00:00.000Z');
        expect(parcelas[0].valor).toBe(5000);
    });

    it('ativo sem saldoBase e sem ledger não tem parcela nenhuma', () => {
        expect(parcelasDoAtivo({ saldoBase: 0, mesInicio: '2026-01' }, [])).toEqual([]);
    });

    it('ordena as parcelas cronologicamente, misturando saldoBase e ledger', () => {
        const parcelas = parcelasDoAtivo(
            { saldoBase: 1000, mesInicio: '2026-03' },
            [{ data: dia('2026-02-10'), valor: 500 }, { data: dia('2026-05-01'), valor: 200 }],
        );
        const datas = parcelas.map((p) => p.data.toISOString().slice(0, 10));
        expect(datas).toEqual(['2026-02-10', '2026-03-01', '2026-05-01']);
    });
});

// ─────────────────────────────────────────────────────────────
// RR-3 — janela semiaberta [aplicação, hoje)
// ─────────────────────────────────────────────────────────────

describe('rendimento — janela semiaberta (RR-3)', () => {
    const cdi = serieDiaria('2026-01-01', 10, 0.05);

    it('o dia da aplicação conta', () => {
        // Aplicou em 01/01 e "hoje" é 02/01: exatamente um ponto (o do dia 01) na janela.
        expect(contarDiasUteis(cdi, dia('2026-01-01'), dia('2026-01-02'))).toBe(1);
    });

    it('o dia corrente não conta', () => {
        // A janela para em 03/01 (exclusive): entram 01 e 02, nunca o próprio 03.
        expect(contarDiasUteis(cdi, dia('2026-01-01'), dia('2026-01-03'))).toBe(2);
    });

    it('parcela aplicada hoje ainda não rendeu', () => {
        const r = calcularRendimento({
            parcelas: [{ data: dia('2026-01-05'), valor: 1000 }],
            interpretacao: interpretarTaxa('CDI', 'CDB'),
            tipo: 'CDB',
            series: { cdi, calendario: cdi },
            hoje: dia('2026-01-05'),
        });
        expect(r.bruto).toBe(0);
    });

    it('feriado e fim de semana saem de graça — o calendário é a própria série', () => {
        // Série com um buraco de três dias: a janela cobre 5 dias corridos e conta 2 úteis.
        const comBuraco = [
            { data: dia('2026-01-01'), valor: 0.05 },
            { data: dia('2026-01-05'), valor: 0.05 },
        ];
        expect(contarDiasUteis(comBuraco, dia('2026-01-01'), dia('2026-01-06'))).toBe(2);
    });
});

// ─────────────────────────────────────────────────────────────
// RR-4 — o percentual incide sobre a taxa diária
// ─────────────────────────────────────────────────────────────

describe('rendimento — fator por indexador (RR-4)', () => {
    it('o percentual incide sobre a taxa diária, não sobre o fator', () => {
        const cdi = serieDiaria('2026-01-01', DIAS_UTEIS_ANO, CDI_DIARIO);
        const inicio = dia('2026-01-01');
        const fim = new Date(Date.UTC(2026, 0, 1 + DIAS_UTEIS_ANO));

        const obtido = fatorDiario(cdi, inicio, fim, 1.1);
        const convencaoCorreta = Math.pow(1 + (CDI_DIARIO / 100) * 1.1, DIAS_UTEIS_ANO);
        const convencaoErrada = Math.pow(Math.pow(1 + CDI_DIARIO / 100, DIAS_UTEIS_ANO), 1.1);

        expect(obtido).toBeCloseTo(convencaoCorreta, 12);
        // As duas convenções não são a mesma conta. Com o CDI de hoje a distância é
        // pequena (≈ R$ 0,43 em R$ 100.000 por um ano) e cresce com o prazo — o motivo de
        // travar a convenção é acertar o contrato, não o tamanho do desvio.
        expect(obtido).not.toBeCloseTo(convencaoErrada, 6);
        expect(obtido).toBeLessThan(convencaoErrada);
    });

    it('a distância entre as duas convenções cresce com o prazo', () => {
        const desvio = (anos) => {
            const n = DIAS_UTEIS_ANO * anos;
            const cdi = serieDiaria('2026-01-01', n, CDI_DIARIO);
            const fim = new Date(Date.UTC(2026, 0, 1 + n));
            const correta = fatorDiario(cdi, dia('2026-01-01'), fim, 1.1);
            const errada = Math.pow(Math.pow(1 + CDI_DIARIO / 100, n), 1.1);
            return Math.abs(correta - errada);
        };
        expect(desvio(10)).toBeGreaterThan(desvio(1));
    });

    it('100% do CDI reproduz a série crua', () => {
        const cdi = serieDiaria('2026-01-01', 20, 0.05);
        expect(fatorDiario(cdi, dia('2026-01-01'), dia('2026-01-21'), 1))
            .toBeCloseTo(Math.pow(1.0005, 20), 12);
    });

    it('o spread anual entra pro-rata em dias úteis, por cima do indexador', () => {
        const cdi = serieDiaria('2026-01-01', DIAS_UTEIS_ANO, 0);
        const inicio = dia('2026-01-01');
        const fim = new Date(Date.UTC(2026, 0, 1 + DIAS_UTEIS_ANO));
        const taxa = { indexador: 'CDI', percentual: 1, spread: 0.02, taxaAnual: 0 };

        // CDI zerado na janela isola o spread: 252 dias úteis = um ano cheio = +2%.
        expect(fatorAcumulado(taxa, inicio, fim, { cdi, calendario: cdi })).toBeCloseTo(1.02, 10);
    });

    it('prefixado capitaliza a taxa anual em dias úteis', () => {
        const calendario = serieDiaria('2026-01-01', DIAS_UTEIS_ANO, 0);
        const inicio = dia('2026-01-01');
        const fim = new Date(Date.UTC(2026, 0, 1 + DIAS_UTEIS_ANO));
        const taxa = interpretarTaxa('12% a.a.', 'CDB');

        expect(fatorAcumulado(taxa, inicio, fim, { calendario })).toBeCloseTo(1.12, 10);
    });

    it('âncora com dado real: 0,051660% a.d. por 252 dias úteis dá os 13,90% a.a. da série 4389', () => {
        // Se a convenção de 252 (ou a composição diária) quebrar, este teste acusa.
        const cdi = serieDiaria('2026-01-01', DIAS_UTEIS_ANO, CDI_DIARIO);
        const fator = fatorDiario(cdi, dia('2026-01-01'), new Date(Date.UTC(2026, 0, 1 + DIAS_UTEIS_ANO)), 1);
        expect((fator - 1) * 100).toBeCloseTo(13.90, 2);
    });
});

// ─────────────────────────────────────────────────────────────
// IPCA — meses de referência completos
// ─────────────────────────────────────────────────────────────

describe('rendimento — IPCA por mês de referência', () => {
    const ipca = serieMensal([
        ['2026-01', 0.5], ['2026-02', 0.4], ['2026-03', 0.3], ['2026-04', 0.2],
    ]);

    it('acumula os meses inteiramente contidos na janela', () => {
        // Aplicou em 01/02 e hoje é 01/04: fevereiro e março fecharam dentro da janela.
        const fator = fatorMensal(ipca, dia('2026-02-01'), dia('2026-04-01'), 1);
        expect(fator).toBeCloseTo(1.004 * 1.003, 12);
    });

    it('ignora o mês de referência incompleto no começo da janela', () => {
        // Quem aplicou dia 10/02 não pega o IPCA de fevereiro inteiro.
        const fator = fatorMensal(ipca, dia('2026-02-10'), dia('2026-04-01'), 1);
        expect(fator).toBeCloseTo(1.003, 12);
    });

    it('ignora o mês corrente, que ainda não fechou', () => {
        // Hoje 15/04: abril não terminou, seu índice não entra.
        const fator = fatorMensal(ipca, dia('2026-01-01'), dia('2026-04-15'), 1);
        expect(fator).toBeCloseTo(1.005 * 1.004 * 1.003, 12);
    });

    it('IPCA + spread soma o spread pro-rata em dias úteis', () => {
        const calendario = serieDiaria('2026-01-01', DIAS_UTEIS_ANO, 0);
        const taxa = interpretarTaxa('IPCA + 5,5%', 'Tesouro');
        const fim = new Date(Date.UTC(2026, 0, 1 + DIAS_UTEIS_ANO));
        const fator = fatorAcumulado(taxa, dia('2026-01-01'), fim, { ipca, calendario });

        // 252 dias úteis = um ano de spread; os quatro meses de IPCA entram por dentro.
        expect(fator).toBeCloseTo(1.005 * 1.004 * 1.003 * 1.002 * 1.055, 10);
    });
});

// ─────────────────────────────────────────────────────────────
// Poupança — só rende no aniversário
// ─────────────────────────────────────────────────────────────

describe('rendimento — poupança por aniversário mensal', () => {
    const poupanca = serieDiaria('2026-01-01', 400, 0.6717);

    it('29 dias de aplicação rendem exatamente zero', () => {
        // A poupança não paga pro-rata: sem aniversário completo, não há rendimento.
        expect(fatorPoupanca(poupanca, dia('2026-01-05'), dia('2026-02-03'))).toBe(1);
    });

    it('um aniversário completo paga um período', () => {
        expect(fatorPoupanca(poupanca, dia('2026-01-05'), dia('2026-02-05')))
            .toBeCloseTo(1.006717, 12);
    });

    it('três aniversários pagam três períodos compostos', () => {
        expect(fatorPoupanca(poupanca, dia('2026-01-05'), dia('2026-04-05')))
            .toBeCloseTo(Math.pow(1.006717, 3), 12);
    });

    it('o aniversário não transborda de mês: 31/01 vence em 28/02', () => {
        expect(adicionarMeses(dia('2026-01-31'), 1).toISOString().slice(0, 10)).toBe('2026-02-28');
    });

    it('a poupança é reconhecida pelo tipo do ativo mesmo sem taxa digitada', () => {
        const r = calcularRendimento({
            parcelas: [{ data: dia('2026-01-05'), valor: 1000 }],
            interpretacao: interpretarTaxa('', 'Poupança'),
            tipo: 'Poupança',
            series: { poupanca },
            hoje: dia('2026-02-05'),
        });
        expect(r.bruto).toBeCloseTo(6.72, 2);
        expect(r.liquido).toBe(r.bruto); // isenta de IR e IOF
    });
});

// ─────────────────────────────────────────────────────────────
// RR-5 / RR-6 — saques, piso e tributação por parcela
// ─────────────────────────────────────────────────────────────

describe('rendimento — saque, piso e tributação (RR-5/RR-6)', () => {
    const cdi = serieDiaria('2026-01-01', 400, 0.05);
    const series = { cdi, calendario: cdi };
    const taxa = interpretarTaxa('CDI', 'CDB');

    it('saque entra como parcela negativa e reduz a base que rende', () => {
        const semSaque = calcularRendimento({
            parcelas: [{ data: dia('2026-01-01'), valor: 1000 }],
            interpretacao: taxa, tipo: 'CDB', series, hoje: dia('2026-06-01'),
        });
        const comSaque = calcularRendimento({
            parcelas: [
                { data: dia('2026-01-01'), valor: 1000 },
                { data: dia('2026-03-01'), valor: -400 },
            ],
            interpretacao: taxa, tipo: 'CDB', series, hoje: dia('2026-06-01'),
        });

        expect(comSaque.bruto).toBeLessThan(semSaque.bruto);
        expect(comSaque.bruto).toBeGreaterThan(0);
    });

    it('o rendimento tem piso em 0 mesmo quando o saque supera o aporte', () => {
        const r = calcularRendimento({
            parcelas: [
                { data: dia('2026-01-01'), valor: 100 },
                { data: dia('2026-01-02'), valor: -5000 },
            ],
            interpretacao: taxa, tipo: 'CDB', series, hoje: dia('2026-06-01'),
        });
        expect(r.bruto).toBe(0);
        expect(r.liquido).toBe(0);
    });

    it('o líquido nunca supera o bruto', () => {
        const r = calcularRendimento({
            parcelas: [{ data: dia('2026-01-01'), valor: 10000 }],
            interpretacao: taxa, tipo: 'CDB', series, hoje: dia('2026-06-01'),
        });
        expect(r.liquido).toBeLessThanOrEqual(r.bruto);
        expect(r.liquido).toBeGreaterThan(0);
    });

    it('cada parcela é tributada pelo seu próprio prazo', () => {
        // Uma parcela antiga (faixa de 15%) e uma nova (faixa de 22,5%) no mesmo ativo:
        // tributar o total por uma faixa só daria um número diferente do somatório.
        const antiga = { data: dia('2026-01-01'), valor: 1000 };  // 761 dias → 15%
        const nova = { data: dia('2027-11-01'), valor: 1000 };    //  92 dias → 22,5%
        const hoje = dia('2028-02-01');
        const longa = serieDiaria('2026-01-01', 800, 0.05);
        const s = { cdi: longa, calendario: longa };

        const juntas = calcularRendimento({ parcelas: [antiga, nova], interpretacao: taxa, tipo: 'CDB', series: s, hoje });
        const soAntiga = calcularRendimento({ parcelas: [antiga], interpretacao: taxa, tipo: 'CDB', series: s, hoje });
        const soNova = calcularRendimento({ parcelas: [nova], interpretacao: taxa, tipo: 'CDB', series: s, hoje });

        expect(juntas.ir).toBeCloseTo(soAntiga.ir + soNova.ir, 2);
        // E as duas faixas realmente diferem — senão o teste não provaria nada.
        expect(soAntiga.ir / soAntiga.bruto).toBeCloseTo(0.15, 3);
        expect(soNova.ir / soNova.bruto).toBeCloseTo(0.225, 3);
    });

    it('LCI acumula bruto igual ao líquido (isenta)', () => {
        const r = calcularRendimento({
            parcelas: [{ data: dia('2026-01-01'), valor: 1000 }],
            interpretacao: interpretarTaxa('95% CDI', 'LCI'),
            tipo: 'LCI', series, hoje: dia('2026-06-01'),
        });
        expect(r.bruto).toBeGreaterThan(0);
        expect(r.liquido).toBe(r.bruto);
    });
});

// ─────────────────────────────────────────────────────────────
// Degradação — série ausente nunca vira NaN
// ─────────────────────────────────────────────────────────────

describe('rendimento — ausência de dado nunca vira NaN', () => {
    const taxa = interpretarTaxa('110% CDI', 'CDB');

    it('série vazia dá fator 1 e rendimento 0', () => {
        expect(fatorAcumulado(taxa, dia('2026-01-01'), dia('2026-06-01'), { cdi: [], calendario: [] })).toBe(1);
    });

    it('série ausente por completo não quebra o cálculo', () => {
        const r = calcularRendimento({
            parcelas: [{ data: dia('2026-01-01'), valor: 1000 }],
            interpretacao: taxa, tipo: 'CDB', series: {}, hoje: dia('2026-06-01'),
        });
        expect(r).toEqual({ bruto: 0, iof: 0, ir: 0, liquido: 0 });
    });

    it('série sem pontos dentro da janela dá fator 1', () => {
        const cdi = serieDiaria('2020-01-01', 10, 0.05);
        expect(fatorAcumulado(taxa, dia('2026-01-01'), dia('2026-06-01'), { cdi, calendario: cdi })).toBe(1);
    });

    it('taxa não interpretável não calcula nada', () => {
        const r = calcularRendimento({
            parcelas: [{ data: dia('2026-01-01'), valor: 1000 }],
            interpretacao: interpretarTaxa('Variável', 'Outro'),
            tipo: 'Outro',
            series: { cdi: serieDiaria('2026-01-01', 200, 0.05) },
            hoje: dia('2026-06-01'),
        });
        expect(r).toEqual({ bruto: 0, iof: 0, ir: 0, liquido: 0 });
    });

    it('ponto com valor não numérico é descartado em vez de contaminar o fator', () => {
        const suja = [
            { data: dia('2026-01-01'), valor: 0.05 },
            { data: dia('2026-01-02'), valor: 'n/d' },
            { data: dia('2026-01-03'), valor: 0.05 },
        ];
        expect(fatorDiario(suja, dia('2026-01-01'), dia('2026-01-04'), 1))
            .toBeCloseTo(Math.pow(1.0005, 2), 12);
    });

    it('parcela com data inválida é ignorada', () => {
        const cdi = serieDiaria('2026-01-01', 200, 0.05);
        const r = calcularRendimento({
            parcelas: [{ data: 'quinta-feira', valor: 1000 }],
            interpretacao: taxa, tipo: 'CDB', series: { cdi, calendario: cdi }, hoje: dia('2026-06-01'),
        });
        expect(r.bruto).toBe(0);
    });
});
