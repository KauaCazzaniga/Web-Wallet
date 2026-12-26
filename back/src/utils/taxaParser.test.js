// Testes: taxaParser — interpretação do campo livre `Investment.taxa` (RR-1)
// Nomeados pela regra de negócio, não pelo retorno. A pergunta que cada teste faz é
// "o motor sabe acumular isso?", porque é essa resposta que decide se o rendimento
// vira projeção derivada ou continua sendo digitação manual.
// Rodar: vitest run (npm run test em back/src)

import { describe, it, expect } from 'vitest';
import { interpretarTaxa, INDEXADORES, mensalParaAnual } from './taxaParser.js';

describe('taxaParser — percentual do indexador', () => {
    it('reconhece "110% CDI" como 110% do CDI', () => {
        const taxa = interpretarTaxa('110% CDI', 'CDB');
        expect(taxa.calculavel).toBe(true);
        expect(taxa.indexador).toBe(INDEXADORES.CDI);
        expect(taxa.percentual).toBeCloseTo(1.1, 10);
        expect(taxa.spread).toBe(0);
    });

    it('lê "CDI" sozinho como 100% do indexador', () => {
        // Ausência de percentual não é ausência de taxa: quem escreve "CDI" contratou 100%.
        const taxa = interpretarTaxa('CDI', 'CDB');
        expect(taxa.calculavel).toBe(true);
        expect(taxa.percentual).toBe(1);
    });

    it('aceita "110% do CDI" e "110%CDI" como a mesma taxa', () => {
        expect(interpretarTaxa('110% do CDI', 'CDB').percentual).toBeCloseTo(1.1, 10);
        expect(interpretarTaxa('110%CDI', 'CDB').percentual).toBeCloseTo(1.1, 10);
    });

    it('reconhece Selic como indexador próprio, não como CDI', () => {
        const taxa = interpretarTaxa('100% Selic', 'Tesouro');
        expect(taxa.indexador).toBe(INDEXADORES.SELIC);
    });

    it('ignora acento e caixa ao normalizar o texto', () => {
        expect(interpretarTaxa('110% cdi', 'CDB').indexador).toBe(INDEXADORES.CDI);
        expect(interpretarTaxa('SELIC', 'Tesouro').indexador).toBe(INDEXADORES.SELIC);
    });
});

describe('taxaParser — spread anual somado ao indexador', () => {
    it('lê o spread anual em "IPCA + 5,5%"', () => {
        const taxa = interpretarTaxa('IPCA + 5,5%', 'Tesouro');
        expect(taxa.calculavel).toBe(true);
        expect(taxa.indexador).toBe(INDEXADORES.IPCA);
        expect(taxa.spread).toBeCloseTo(0.055, 10);
        expect(taxa.percentual).toBe(1);
    });

    it('lê percentual e spread juntos em "110% CDI + 1%"', () => {
        const taxa = interpretarTaxa('110% CDI + 1%', 'CDB');
        expect(taxa.percentual).toBeCloseTo(1.1, 10);
        expect(taxa.spread).toBeCloseTo(0.01, 10);
    });

    it('trata vírgula decimal do pt-BR como separador de casas', () => {
        expect(interpretarTaxa('IPCA + 5,5%', 'Tesouro').spread).toBeCloseTo(0.055, 10);
        expect(interpretarTaxa('IPCA + 5.5%', 'Tesouro').spread).toBeCloseTo(0.055, 10);
    });
});

describe('taxaParser — taxa prefixada', () => {
    it('lê percentual solto como taxa ao ano', () => {
        const taxa = interpretarTaxa('12% a.a.', 'CDB');
        expect(taxa.indexador).toBe(INDEXADORES.PRE);
        expect(taxa.taxaAnual).toBeCloseTo(0.12, 10);
    });

    it('converte "1% a.m." no equivalente anual composto', () => {
        const taxa = interpretarTaxa('1% a.m.', 'CDB');
        expect(taxa.indexador).toBe(INDEXADORES.PRE);
        // 1% ao mês composto não é 12% ao ano — é 12,68%.
        expect(taxa.taxaAnual).toBeCloseTo(mensalParaAnual(0.01), 10);
        expect(taxa.taxaAnual).toBeCloseTo(0.126825, 5);
    });

    it('reconhece "mensal" por extenso como periodicidade ao mês', () => {
        expect(interpretarTaxa('1% mensal', 'CDB').taxaAnual).toBeCloseTo(mensalParaAnual(0.01), 10);
    });
});

describe('taxaParser — poupança', () => {
    it('reconhece poupança pelo tipo do ativo mesmo com taxa vazia', () => {
        // O rendimento da poupança é regra publicada pelo BC, não taxa contratada:
        // o usuário não tem o que digitar.
        const taxa = interpretarTaxa('', 'Poupança');
        expect(taxa.calculavel).toBe(true);
        expect(taxa.indexador).toBe(INDEXADORES.POUPANCA);
    });

    it('reconhece poupança pelo texto mesmo com outro tipo declarado', () => {
        expect(interpretarTaxa('Poupança', 'Outro').indexador).toBe(INDEXADORES.POUPANCA);
    });

    it('ignora percentual e spread escritos na taxa da poupança', () => {
        const taxa = interpretarTaxa('Poupança 110%', 'Poupança');
        expect(taxa.percentual).toBe(1);
        expect(taxa.spread).toBe(0);
    });
});

describe('taxaParser — o que o motor não sabe acumular fica manual', () => {
    it.each(['Ações', 'FII', 'Cripto'])('%s nunca é calculável, mesmo citando CDI no texto', (tipo) => {
        // Ativo marcado a mercado rende por cotação, que este motor não consulta.
        const taxa = interpretarTaxa('110% CDI', tipo);
        expect(taxa.calculavel).toBe(false);
        expect(taxa.indexador).toBe(null);
    });

    it('trata "Variável" como retorno de mercado, não como taxa', () => {
        expect(interpretarTaxa('Variável', 'Outro').calculavel).toBe(false);
    });

    it('texto vazio deixa o rendimento manual', () => {
        expect(interpretarTaxa('', 'CDB').calculavel).toBe(false);
        expect(interpretarTaxa(null, 'CDB').calculavel).toBe(false);
        expect(interpretarTaxa(undefined, 'CDB').calculavel).toBe(false);
    });

    it('"999% CDI" estoura o limite de sanidade e vira manual', () => {
        // 999% do CDI não é contrato, é erro de digitação — melhor manual que absurdo.
        expect(interpretarTaxa('999% CDI', 'CDB').calculavel).toBe(false);
    });

    it('taxa prefixada acima de 200% a.a. estoura o limite de sanidade', () => {
        expect(interpretarTaxa('900% a.a.', 'CDB').calculavel).toBe(false);
    });

    it('spread absurdo derruba a interpretação em vez de projetar juros irreais', () => {
        // "Tesouro IPCA+ 2035" cita um ano, não um spread: 2035% a.a. é inaceitável.
        expect(interpretarTaxa('Tesouro IPCA+ 2035', 'Tesouro').calculavel).toBe(false);
    });

    it('texto sem número e sem indexador fica manual', () => {
        expect(interpretarTaxa('a combinar', 'CDB').calculavel).toBe(false);
    });
});
