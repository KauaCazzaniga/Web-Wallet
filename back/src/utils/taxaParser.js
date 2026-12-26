// Módulo: taxaParser
// Responsabilidade: interpretar o campo livre `Investment.taxa` ("110% CDI", "IPCA+5,5%",
//   "12% a.a.") numa estrutura que o motor de rendimento consegue acumular. Função pura,
//   sem I/O — alvo primário de teste de domínio.
// Depende de: (nada)

'use strict';

/** Indexadores que o motor de rendimento sabe acumular. */
const INDEXADORES = Object.freeze({
    CDI: 'CDI',
    SELIC: 'SELIC',
    IPCA: 'IPCA',
    PRE: 'PRE',
    POUPANCA: 'POUPANCA',
});

/**
 * Tipos de ativo marcados a mercado: o retorno vem da cotação, não de indexador.
 * Para eles a taxa nunca é calculável, mesmo que o texto cite um índice.
 */
const TIPOS_MERCADO = Object.freeze(['Ações', 'FII', 'Cripto']);

/** Resultado de uma taxa que o motor não sabe acumular (rendimento segue manual). */
const NAO_CALCULAVEL = Object.freeze({
    indexador: null,
    percentual: 1,
    spread: 0,
    taxaAnual: 0,
    calculavel: false,
});

/** Limites de sanidade — fora deles a taxa é texto solto, não parâmetro de cálculo. */
const PERCENTUAL_MAX = 5;      // 500% do CDI
const SPREAD_MIN = -0.5;
const SPREAD_MAX = 1;          // +100% a.a. de spread
const TAXA_ANUAL_MAX = 2;      // 200% a.a. prefixado

/**
 * Marcas de acento do Unicode (combining diacritical marks, U+0300–U+036F), usadas para
 * limpar o resultado do NFD. Construída por code point em vez de classe literal: escrita
 * direto no fonte, a faixa vira um par de caracteres invisíveis.
 */
const ACENTOS = new RegExp('[' + String.fromCharCode(0x0300) + '-' + String.fromCharCode(0x036f) + ']', 'g');

/**
 * Minúsculas, sem acento e com espaçamento normalizado — o usuário digita
 * "Poupança", "IPCA + 5,5 % a.a." e "110%CDI" para a mesma coisa.
 * @param {*} texto
 * @returns {string}
 */
const normalizar = (texto) =>
    String(texto ?? '')
        .toLowerCase()
        .normalize('NFD')
        .replace(ACENTOS, '')
        .replace(/\s+/g, ' ')
        .trim();

/**
 * Converte número escrito em pt-BR ("5,5") para Number. Entrada inválida vira null.
 * @param {*} texto
 * @returns {number|null}
 */
const numeroBr = (texto) => {
    if (texto === undefined || texto === null) return null;
    const n = Number(String(texto).replace(',', '.'));
    return Number.isFinite(n) ? n : null;
};

/**
 * Converte taxa ao mês na taxa ao ano equivalente (juros compostos).
 * @param {number} taxaMensal - fração (0.01 = 1% a.m.)
 * @returns {number} fração anual
 */
const mensalParaAnual = (taxaMensal) => Math.pow(1 + taxaMensal, 12) - 1;

/**
 * Padrões por indexador. `deteccao` diz que o índice foi citado; `percentual` captura
 * "110% CDI"; `spread` captura "CDI + 2%". Regex literais (e não `new RegExp`) porque
 * são fixas e ficam legíveis no lugar de escapadas dentro de string.
 */
const PADROES_INDEXADOR = [
    {
        indexador: INDEXADORES.CDI,
        deteccao: /\bcdi\b|\bdi\b/,
        percentual: /(\d+(?:[.,]\d+)?)\s*%\s*(?:d[oea]s?\s*)?(?:cdi|di)\b/,
        spread: /(?:cdi|di)\b\s*\+\s*(\d+(?:[.,]\d+)?)/,
    },
    {
        indexador: INDEXADORES.SELIC,
        deteccao: /\bselic\b/,
        percentual: /(\d+(?:[.,]\d+)?)\s*%\s*(?:d[oea]s?\s*)?selic\b/,
        spread: /selic\b\s*\+\s*(\d+(?:[.,]\d+)?)/,
    },
    {
        indexador: INDEXADORES.IPCA,
        deteccao: /\bipca\b/,
        percentual: /(\d+(?:[.,]\d+)?)\s*%\s*(?:d[oea]s?\s*)?ipca\b/,
        spread: /ipca\b\s*\+\s*(\d+(?:[.,]\d+)?)/,
    },
];

/** Percentual solto usado como taxa prefixada: "12% a.a.", "13,5 ao ano". */
const PADRAO_PREFIXADO = /(\d+(?:[.,]\d+)?)\s*%?/;

/** Marcadores de periodicidade mensal numa taxa prefixada. */
const PADRAO_AO_MES = /a\.?\s?m\.?|ao mes|mensal/;

/** Texto que declara explicitamente retorno de mercado — nunca calculável por indexador. */
const PADRAO_VARIAVEL = /variavel|mercado|cotacao/;

/**
 * Percentual do indexador: "110% CDI", "110% do CDI", "110%cdi" → 1.10.
 * Ausente → 1 (100% do indexador), que é a leitura correta de "CDI + 2%".
 * @param {string} texto - já normalizado
 * @param {{ percentual: RegExp }} padrao
 * @returns {number}
 */
const extrairPercentual = (texto, padrao) => {
    const casa = texto.match(padrao.percentual);
    const bruto = casa ? numeroBr(casa[1]) : null;
    if (bruto === null || bruto <= 0) return 1;
    return bruto / 100;
};

/**
 * Spread somado ao indexador: "IPCA + 5,5%" → 0.055. Sempre lido como taxa **anual**,
 * que é como o mercado cota renda fixa indexada.
 * @param {string} texto - já normalizado
 * @param {{ spread: RegExp }} padrao
 * @returns {number}
 */
const extrairSpread = (texto, padrao) => {
    const casa = texto.match(padrao.spread);
    const bruto = casa ? numeroBr(casa[1]) : null;
    if (bruto === null) return 0;
    return bruto / 100;
};

/**
 * Taxa prefixada. Um percentual solto ("12%") é lido como anual — é a cotação padrão
 * de renda fixa; "1% a.m." é convertido para o equivalente anual composto.
 * @param {string} texto - já normalizado
 * @returns {number|null} fração anual, ou null se não houver percentual no texto
 */
const extrairPrefixado = (texto) => {
    const casa = texto.match(PADRAO_PREFIXADO);
    const bruto = casa ? numeroBr(casa[1]) : null;
    if (bruto === null || bruto <= 0) return null;

    const fracao = bruto / 100;
    return PADRAO_AO_MES.test(texto) ? mensalParaAnual(fracao) : fracao;
};

/**
 * Interpreta o campo livre `taxa` de um ativo.
 *
 * Regras de negócio:
 * - Ativo marcado a mercado (Ações/FII/Cripto) nunca é calculável por indexador — o
 *   retorno depende de cotação, que este motor não consulta.
 * - Poupança é reconhecida pelo tipo do ativo **ou** pelo texto, e ignora percentual e
 *   spread: o rendimento é a regra oficial publicada pelo BC, não uma taxa contratada.
 * - Com indexador: percentual default 100% e spread default 0 — "CDI" sozinho é 100% do CDI.
 * - Sem indexador, com percentual: prefixado ao ano.
 * - Fora disso (texto vazio, "Variável"): não calculável — o rendimento continua sendo o
 *   valor informado à mão, como era antes desta feature.
 *
 * @param {*} taxa - texto livre digitado pelo usuário
 * @param {*} [tipo] - tipo do ativo (`Investment.tipo`), usado para Poupança e mercado
 * @returns {{ indexador: string|null, percentual: number, spread: number, taxaAnual: number, calculavel: boolean }}
 */
const interpretarTaxa = (taxa, tipo) => {
    const texto = normalizar(taxa);

    if (TIPOS_MERCADO.includes(tipo)) return { ...NAO_CALCULAVEL };

    if (tipo === 'Poupança' || /poupanc/.test(texto)) {
        return { indexador: INDEXADORES.POUPANCA, percentual: 1, spread: 0, taxaAnual: 0, calculavel: true };
    }

    if (!texto) return { ...NAO_CALCULAVEL };
    if (PADRAO_VARIAVEL.test(texto)) return { ...NAO_CALCULAVEL };

    const padrao = PADROES_INDEXADOR.find(({ deteccao }) => deteccao.test(texto));

    if (padrao) {
        const percentual = extrairPercentual(texto, padrao);
        const spread = extrairSpread(texto, padrao);
        if (percentual <= 0 || percentual > PERCENTUAL_MAX) return { ...NAO_CALCULAVEL };
        if (spread < SPREAD_MIN || spread > SPREAD_MAX) return { ...NAO_CALCULAVEL };
        return { indexador: padrao.indexador, percentual, spread, taxaAnual: 0, calculavel: true };
    }

    const taxaAnual = extrairPrefixado(texto);
    if (taxaAnual === null || taxaAnual <= 0 || taxaAnual > TAXA_ANUAL_MAX) return { ...NAO_CALCULAVEL };

    return { indexador: INDEXADORES.PRE, percentual: 1, spread: 0, taxaAnual, calculavel: true };
};

module.exports = {
    INDEXADORES,
    TIPOS_MERCADO,
    interpretarTaxa,
    normalizar,
    numeroBr,
    mensalParaAnual,
};
