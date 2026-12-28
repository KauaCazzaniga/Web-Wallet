// Util: destinatario
// Responsabilidade: quem está do outro lado de um lançamento, a partir da descrição do banco. É a
//   chave das categorias aprendidas (EC-10). Puro.
// Depende de: utils/categorizador
//
// Número nenhum entra na chave nem no nome: CPF, CNPJ, telefone e conta podem vir na descrição.

'use strict';

const { normalizarDescricao } = require('./categorizador');

const MIN_LETRAS = 3;
const MAX_NOME = 60;

/** Descrevem a operação ou ligam nomes: não dizem quem é a outra ponta. */
const PALAVRAS_DE_OPERACAO = new Set(`pix ted doc tef transferencia transf enviado enviada recebido recebida
    pagamento pagto pgto pag boleto compra compras debito credito cartao no na em via qr code qrcode
    devolvido devolvida devolucao estorno reembolso
    lancamento realizado realizada efetuado efetuada visa mastercard elo electron parcela
    cpf cnpj agencia conta banco`.split(/\s+/));
const LIGACOES = new Set(['de', 'do', 'da', 'dos', 'das', 'e', 'para', 'com', 'a', 'o']);

const semNumeroLongo = (palavra) => palavra.replace(/\d{4,}/g, '');
const capitalizar = (palavra) => palavra.charAt(0).toUpperCase() + palavra.slice(1).toLowerCase();

/**
 * @param {string} descricao
 * @returns {{ chave: string, nome: string }|null} null quando não dá para reconhecer ninguém
 */
const destinatarioDe = (descricao) => {
    const palavras = String(descricao || '')
        .split(/[^\p{L}\p{N}]+/u)
        .map(semNumeroLongo)
        .filter((p) => /\p{L}/u.test(p))
        .map((original) => ({ original, texto: normalizarDescricao(original) }));

    const uteis = palavras.filter(({ texto }) => !PALAVRAS_DE_OPERACAO.has(texto) && !LIGACOES.has(texto));
    const chave = uteis.map(({ texto }) => texto).join(' ');
    if (chave.replace(/[^a-z]/g, '').length < MIN_LETRAS) return null;

    // O nome guarda as ligações do meio ("Maria da Silva"), mas não as das pontas.
    const dentro = palavras.slice(palavras.indexOf(uteis[0]), palavras.indexOf(uteis[uteis.length - 1]) + 1)
        .filter(({ texto }) => !PALAVRAS_DE_OPERACAO.has(texto));
    const gritado = !dentro.some(({ original }) => /\p{Ll}/u.test(original));
    const nome = dentro
        .map(({ original, texto }) => (LIGACOES.has(texto) ? texto : gritado ? capitalizar(original) : original))
        .join(' ').slice(0, MAX_NOME).trim();
    return { chave: chave.slice(0, 200), nome };
};

module.exports = { destinatarioDe };
