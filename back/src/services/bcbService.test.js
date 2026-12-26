// Testes: bcbService — a fronteira com o SGS do Banco Central (RR-7/RR-8)
// Dependências injetadas via `_deps`: `vi.mock` **não** intercepta `require()` CJS neste
// projeto (ver a nota no CLAUDE.md raiz). Nenhum teste toca a rede real.
// A regra que cada teste protege é: o painel não pode ficar refém de um terceiro.
// Rodar: vitest run (npm run test em back/src)

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import bcbService from './bcbService.js';

const {
    _deps, parseDataBr, formatarDataBr, normalizarPonto, mesclarPontos,
    blocosDeJanela, precisaSincronizar, obterSerie, obterSeriesParaCalculo,
    ultimoPontoRelevante, obterIndicadores,
} = bcbService;

const dia = (iso) => new Date(`${iso}T00:00:00.000Z`);

// ── Dublês ────────────────────────────────────────────────────────────────

const originais = { axios: _deps.axios, RateSeries: _deps.RateSeries, agora: _deps.agora };

/** Documento RateSeries falso, com `save()` que registra o que foi persistido. */
const makeDoc = (o = {}) => ({
    codigo: 12,
    nome: 'CDI',
    periodicidade: 'diaria',
    pontos: [],
    sincronizadoEm: null,
    save: vi.fn(async function () { return this; }),
    ...o,
});

let docsNoBanco;
let axiosGet;

beforeEach(() => {
    docsNoBanco = new Map();
    axiosGet = vi.fn(async () => ({ data: [] }));

    _deps.axios = { get: axiosGet };
    _deps.agora = () => dia('2026-08-19');
    _deps.RateSeries = function RateSeriesMock(dados) { Object.assign(this, makeDoc(dados)); };
    _deps.RateSeries.findOne = vi.fn(async ({ codigo }) => docsNoBanco.get(codigo) || null);
});

// Restaura os módulos reais para não vazar entre arquivos de teste.
afterEach(() => { Object.assign(_deps, originais); });

// ─────────────────────────────────────────────────────────────
// FRONTEIRA — o formato do BCB morre aqui
// ─────────────────────────────────────────────────────────────

describe('bcbService — normalização do formato do BCB', () => {
    it('converte "dd/MM/yyyy" e decimal-string no par Date/Number do domínio', () => {
        const ponto = normalizarPonto({ data: '18/08/2026', valor: '0.051660' });
        expect(ponto.data.toISOString()).toBe('2026-08-18T00:00:00.000Z');
        expect(ponto.valor).toBe(0.05166);
        expect(typeof ponto.valor).toBe('number');
    });

    it('aceita vírgula decimal', () => {
        expect(normalizarPonto({ data: '01/07/2026', valor: '0,07' }).valor).toBeCloseTo(0.07, 10);
    });

    it('descarta o campo dataFim, que só existe na série da poupança', () => {
        const ponto = normalizarPonto({ data: '18/08/2026', dataFim: '18/09/2026', valor: '0.6717' });
        expect(Object.keys(ponto).sort()).toEqual(['data', 'valor']);
    });

    it('descarta ponto com data ou valor ilegível em vez de propagar NaN', () => {
        expect(normalizarPonto({ data: '2026-08-18', valor: '1' })).toBe(null);
        expect(normalizarPonto({ data: '18/08/2026', valor: 'n/d' })).toBe(null);
        expect(normalizarPonto(null)).toBe(null);
    });

    it('formata a data de volta como o SGS exige no parâmetro de consulta', () => {
        expect(formatarDataBr(dia('2026-08-05'))).toBe('05/08/2026');
    });

    it('parseDataBr trabalha em UTC, o mesmo espaço do motor de rendimento', () => {
        expect(parseDataBr('18/08/2026').toISOString()).toBe('2026-08-18T00:00:00.000Z');
    });
});

describe('bcbService — merge de pontos', () => {
    it('não duplica ponto de data repetida', () => {
        const merged = mesclarPontos(
            [{ data: dia('2026-08-17'), valor: 0.05 }, { data: dia('2026-08-18'), valor: 0.05 }],
            [{ data: dia('2026-08-18'), valor: 0.05 }, { data: dia('2026-08-19'), valor: 0.05 }],
        );
        expect(merged).toHaveLength(3);
    });

    it('o ponto novo vence o antigo — o BCB revisa valor publicado', () => {
        const merged = mesclarPontos(
            [{ data: dia('2026-08-18'), valor: 0.05 }],
            [{ data: dia('2026-08-18'), valor: 0.06 }],
        );
        expect(merged).toEqual([{ data: dia('2026-08-18'), valor: 0.06 }]);
    });

    it('devolve a série em ordem cronológica mesmo recebendo fora de ordem', () => {
        const merged = mesclarPontos(
            [{ data: dia('2026-08-19'), valor: 1 }],
            [{ data: dia('2026-08-17'), valor: 2 }, { data: dia('2026-08-18'), valor: 3 }],
        );
        expect(merged.map((p) => p.data.toISOString().slice(0, 10)))
            .toEqual(['2026-08-17', '2026-08-18', '2026-08-19']);
    });
});

describe('bcbService — janela de 10 anos do SGS', () => {
    it('quebra janela maior que o limite em blocos', () => {
        // Acima de 10 anos em série diária o SGS responde 406.
        const blocos = blocosDeJanela(dia('2000-01-01'), dia('2026-08-19'));
        expect(blocos.length).toBeGreaterThan(2);
        for (const bloco of blocos) {
            const anos = (bloco.fim - bloco.inicio) / (365.25 * 86400000);
            expect(anos).toBeLessThan(10);
        }
    });

    it('cobre a janela inteira, sem buraco entre blocos', () => {
        const blocos = blocosDeJanela(dia('2000-01-01'), dia('2026-08-19'));
        expect(blocos[0].inicio.toISOString()).toBe('2000-01-01T00:00:00.000Z');
        expect(blocos[blocos.length - 1].fim.toISOString()).toBe('2026-08-19T00:00:00.000Z');
        for (let i = 1; i < blocos.length; i += 1) {
            const gap = blocos[i].inicio - blocos[i - 1].fim;
            expect(gap).toBe(86400000); // o dia seguinte, exatamente
        }
    });

    it('janela curta cabe num bloco só', () => {
        expect(blocosDeJanela(dia('2026-08-01'), dia('2026-08-19'))).toHaveLength(1);
    });

    it('janela invertida não gera bloco nenhum', () => {
        expect(blocosDeJanela(dia('2026-08-20'), dia('2026-08-19'))).toEqual([]);
    });
});

// ─────────────────────────────────────────────────────────────
// RR-7 — frescor: uma ida à rede por série por dia
// ─────────────────────────────────────────────────────────────

describe('bcbService — frescor do cache (RR-7)', () => {
    it('cache sincronizado hoje não chama a rede', async () => {
        docsNoBanco.set(12, makeDoc({ sincronizadoEm: dia('2026-08-19'), pontos: [{ data: dia('2026-08-18'), valor: 0.05 }] }));

        const serie = await obterSerie('CDI');

        expect(axiosGet).not.toHaveBeenCalled();
        expect(serie.pontos).toHaveLength(1);
    });

    it('cache de ontem sincroniza de novo', async () => {
        docsNoBanco.set(12, makeDoc({ sincronizadoEm: dia('2026-08-18'), pontos: [{ data: dia('2026-08-17'), valor: 0.05 }] }));

        await obterSerie('CDI');

        expect(axiosGet).toHaveBeenCalledTimes(1);
    });

    it('série que nunca foi sincronizada precisa ir à fonte', () => {
        expect(precisaSincronizar(null, dia('2026-08-19'))).toBe(true);
        expect(precisaSincronizar(makeDoc({ sincronizadoEm: null }), dia('2026-08-19'))).toBe(true);
    });

    it('busca só o delta a partir do último ponto conhecido', async () => {
        docsNoBanco.set(12, makeDoc({
            sincronizadoEm: dia('2026-08-10'),
            pontos: [{ data: dia('2026-08-14'), valor: 0.05 }],
        }));

        await obterSerie('CDI');

        // O delta começa no dia SEGUINTE ao último ponto — nunca refaz a série inteira.
        const url = axiosGet.mock.calls[0][0];
        expect(url).toContain('dataInicial=15/08/2026');
        expect(url).toContain('dataFinal=19/08/2026');
        expect(axiosGet).toHaveBeenCalledTimes(1);
    });

    it('primeira carga varre o histórico em blocos', async () => {
        await obterSerie('CDI');

        expect(axiosGet.mock.calls.length).toBeGreaterThan(2);
        expect(axiosGet.mock.calls[0][0]).toContain('dataInicial=01/01/2000');
    });

    it('persiste o delta mesclado e carimba a sincronização', async () => {
        const doc = makeDoc({ sincronizadoEm: dia('2026-08-18'), pontos: [{ data: dia('2026-08-17'), valor: 0.05 }] });
        docsNoBanco.set(12, doc);
        axiosGet.mockResolvedValue({ data: [{ data: '18/08/2026', valor: '0.051660' }] });

        const serie = await obterSerie('CDI');

        expect(doc.save).toHaveBeenCalledTimes(1);
        expect(serie.pontos).toHaveLength(2);
        expect(serie.pontos[1].valor).toBe(0.05166);
        expect(serie.sincronizadoEm).toEqual(dia('2026-08-19'));
    });

    it('monta o documento na primeira vez que a série é vista', async () => {
        axiosGet.mockResolvedValue({ data: [{ data: '18/08/2026', valor: '0.051660' }] });

        const serie = await obterSerie('IPCA');

        expect(serie.codigo).toBe(433);
        expect(serie.periodicidade).toBe('mensal');
        expect(serie.pontos).toHaveLength(1);
    });
});

// ─────────────────────────────────────────────────────────────
// RR-8 — degradação graciosa
// ─────────────────────────────────────────────────────────────

describe('bcbService — degradação (RR-8)', () => {
    it('BCB fora do ar devolve o cache em vez de lançar', async () => {
        docsNoBanco.set(12, makeDoc({
            sincronizadoEm: dia('2026-08-01'),
            pontos: [{ data: dia('2026-07-31'), valor: 0.05 }],
        }));
        axiosGet.mockRejectedValue(new Error('ECONNRESET'));

        const serie = await obterSerie('CDI');

        expect(serie.pontos).toHaveLength(1);
        // O carimbo NÃO avança: a série continua conhecidamente velha.
        expect(serie.sincronizadoEm).toEqual(dia('2026-08-01'));
    });

    it('406 do SGS (janela grande demais) não derruba a leitura', async () => {
        axiosGet.mockRejectedValue(Object.assign(new Error('Request failed'), { response: { status: 406 } }));

        const serie = await obterSerie('CDI');

        expect(serie.pontos).toEqual([]);
    });

    it('BCB fora do ar sem cache devolve série vazia, não exceção', async () => {
        axiosGet.mockRejectedValue(new Error('timeout'));

        const serie = await obterSerie('CDI');

        expect(serie.codigo).toBe(12);
        expect(serie.pontos).toEqual([]);
        expect(serie.sincronizadoEm).toBe(null);
    });

    it('banco indisponível devolve série vazia em vez de propagar o erro', async () => {
        _deps.RateSeries.findOne = vi.fn(async () => { throw new Error('no primary'); });

        const serie = await obterSerie('CDI');

        expect(serie.pontos).toEqual([]);
    });

    it('resposta em formato inesperado vira série vazia, nunca NaN', async () => {
        axiosGet.mockResolvedValue({ data: { erro: 'manutenção' } });

        const serie = await obterSerie('CDI');

        expect(serie.pontos).toEqual([]);
    });

    it('chave de série desconhecida não quebra o chamador', async () => {
        const serie = await obterSerie('IGPM');
        expect(serie.pontos).toEqual([]);
    });
});

// ─────────────────────────────────────────────────────────────
// Composição para o motor
// ─────────────────────────────────────────────────────────────

describe('bcbService — séries para o motor de rendimento', () => {
    it('busca sempre o CDI: é o calendário de dias úteis de todos os indexadores', async () => {
        await obterSeriesParaCalculo(['PRE']);

        const codigosBuscados = _deps.RateSeries.findOne.mock.calls.map((c) => c[0].codigo);
        expect(codigosBuscados).toEqual([12]);
    });

    it('busca só as séries dos indexadores em uso', async () => {
        await obterSeriesParaCalculo(['IPCA']);

        const codigosBuscados = _deps.RateSeries.findOne.mock.calls.map((c) => c[0].codigo).sort();
        expect(codigosBuscados).toEqual([12, 433]);
    });

    it('não busca a mesma série duas vezes quando dois ativos usam o mesmo indexador', async () => {
        await obterSeriesParaCalculo(['CDI', 'CDI', 'CDI']);

        expect(_deps.RateSeries.findOne).toHaveBeenCalledTimes(1);
    });

    it('o calendário é a própria série do CDI', async () => {
        docsNoBanco.set(12, makeDoc({ sincronizadoEm: dia('2026-08-19'), pontos: [{ data: dia('2026-08-18'), valor: 0.05 }] }));

        const series = await obterSeriesParaCalculo(['CDI']);

        expect(series.calendario).toBe(series.cdi);
        expect(series.calendario).toHaveLength(1);
    });

    it('o último ponto relevante é o que decide se vale recalcular (RR-7)', () => {
        const series = {
            calendario: [{ data: dia('2026-08-18'), valor: 0.05 }],
            ipca: [{ data: dia('2026-07-01'), valor: 0.07 }],
        };
        // Para IPCA o calendário ainda manda: ele avança todo dia útil.
        expect(ultimoPontoRelevante(series, 'IPCA')).toEqual(dia('2026-08-18'));
        expect(ultimoPontoRelevante({ calendario: [] }, 'CDI')).toBe(null);
    });
});

describe('bcbService — indicadores do dia', () => {
    it('anualiza a taxa diária do CDI na convenção de 252', async () => {
        docsNoBanco.set(12, makeDoc({ sincronizadoEm: dia('2026-08-19'), pontos: [{ data: dia('2026-08-18'), valor: 0.051660 }] }));
        docsNoBanco.set(432, makeDoc({ codigo: 432, sincronizadoEm: dia('2026-08-19'), pontos: [{ data: dia('2026-08-18'), valor: 14 }] }));
        docsNoBanco.set(433, makeDoc({ codigo: 433, sincronizadoEm: dia('2026-08-19'), pontos: [{ data: dia('2026-07-01'), valor: 0.07 }] }));
        docsNoBanco.set(195, makeDoc({ codigo: 195, sincronizadoEm: dia('2026-08-19'), pontos: [{ data: dia('2026-08-18'), valor: 0.6717 }] }));

        const indicadores = await obterIndicadores();

        // É o número que a série 4389 publica para essa mesma taxa diária.
        expect(indicadores.cdiAnual).toBeCloseTo(13.90, 2);
        expect(indicadores.selicMeta).toBe(14);
        expect(indicadores.ipcaMensal).toBe(0.07);
        expect(indicadores.poupancaMensal).toBe(0.6717);
    });

    it('série indisponível vira null, sem derrubar as outras', async () => {
        docsNoBanco.set(432, makeDoc({ codigo: 432, sincronizadoEm: dia('2026-08-19'), pontos: [{ data: dia('2026-08-18'), valor: 14 }] }));
        axiosGet.mockRejectedValue(new Error('timeout'));

        const indicadores = await obterIndicadores();

        expect(indicadores.selicMeta).toBe(14);
        expect(indicadores.cdiAnual).toBe(null);
        expect(indicadores.ipcaMensal).toBe(null);
    });
});
