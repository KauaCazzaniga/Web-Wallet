// Util: categoriasPluggy
// Responsabilidade: traduzir `categoryId` da Pluggy (8 dígitos, hierárquico por prefixo) para as
//   categorias do app e nomear os grupos que a classificação de transferências usa.
// Depende de: utils/categorizador
//
// A tabela completa só sai de GET /categories, autenticado. Aqui estão os códigos observados em
// dados reais; o que não está mapeado cai no categorizador por descrição, sem palpite.

'use strict';

const { sugerirCategoria } = require('./categorizador');

/** Do prefixo mais específico para o mais geral: o primeiro que casar vence. */
const MAPA = [
    ['0101', 'Salário'],
    ['0702', 'Educação'],
    ['0703', 'Saúde'],                  // academia e bem-estar
    ['0704', 'Lazer'],                  // eventos e ingressos
    ['0803', 'Pet'],
    ['0804', 'Vestuário'],
    ['08', 'Compras'],
    ['09', 'Assinaturas Online'],       // serviços digitais
    ['10', 'Alimentação'],              // mercado
    ['11', 'Alimentação'],              // restaurante e delivery
    ['12', 'Lazer'],                    // viagem
    ['15', 'Impostos e Taxas'],
    ['1703', 'Casa'],
    ['18', 'Saúde'],
    ['19', 'Transporte'],
    ['20', 'Seguros'],
    ['21', 'Lazer'],
];

const comPrefixo = (id, ...prefixos) => prefixos.some((p) => String(id || '').startsWith(p));

const ehMesmaTitularidade = (id) => comPrefixo(id, '04');
const ehPagamentoDeCartao = (id) => comPrefixo(id, '0510');
/** 0306 são proventos (juros e dividendos): renda, não resgate. */
const ehProvento = (id) => comPrefixo(id, '0306');
const ehInvestimento = (id) => comPrefixo(id, '03') && !ehProvento(id);
/** Nula ou genérica: a categoria não diz o que é, então a descrição pode decidir. */
const ehGenerica = (id) => !id || comPrefixo(id, '02', '04', '05');

/**
 * Categoria do app para um lançamento de receita ou despesa.
 * @param {string|null} categoriaId
 * @param {string} descricao
 * @returns {string}
 */
const categoriaDoApp = (categoriaId, descricao) => {
    const regra = categoriaId && MAPA.find(([prefixo]) => comPrefixo(categoriaId, prefixo));
    if (regra) return regra[1];
    const sugerida = sugerirCategoria(descricao);
    // Serviço genérico: é o que a Pluggy manda para Pix a empresas e intermediadores.
    if (sugerida === 'Outros' && categoriaId === '07000000') return 'Serviços';
    // Telecom sem operadora reconhecível na descrição.
    if (sugerida === 'Outros' && comPrefixo(categoriaId, '0701')) return 'gastos_fixos.internet';
    return sugerida;
};

module.exports = {
    categoriaDoApp,
    ehMesmaTitularidade,
    ehPagamentoDeCartao,
    ehProvento,
    ehInvestimento,
    ehGenerica,
};
