// Serviço: pluggyService
// Responsabilidade: falar com a API da Pluggy: autenticação, item, contas, lançamentos e pedido de
//   coleta. Devolve o formato dela; quem traduz é utils/pluggyMapper.
// Depende de: axios, config/pluggy
//
// Todo erro sai como ErroPluggy com mensagem escrita aqui. O erro do axios carrega headers e
// corpo (chave, segredo, dados bancários) e por isso nunca é propagado nem logado.

'use strict';

const axios = require('axios');
const { obterConfig } = require('../config/pluggy');

/** Injetáveis no teste: `vi.mock` não intercepta `require()` CJS neste projeto. */
const _deps = { axios, agora: () => Date.now() };

const BASE_URL = 'https://api.pluggy.ai';
const CAMINHO_TRANSACOES = '/v2/transactions';
const TIMEOUT_MS = 15000;
/** A chave vale 2 h; renova antes para não expirar no meio de uma leitura. */
const VALIDADE_CHAVE_MS = 110 * 60 * 1000;
/** 500 por página: 60 páginas são 30 mil lançamentos em 12 meses. */
const MAX_PAGINAS = 60;

class ErroPluggy extends Error {
    constructor(mensagem, statusOrigem = null, codigo = null) {
        super(mensagem);
        this.name = 'ErroPluggy';
        /** 502 sempre: um 401 daqui derrubaria a sessão do usuário no frontend. */
        this.status = 502;
        this.statusOrigem = statusOrigem;
        /** `codeDescription` da Pluggy, como MEU_PLUGGY_ITEM_UPDATE_NOT_ALLOWED. */
        this.codigo = codigo;
    }
}

const traduzirErro = (erro) => {
    if (erro instanceof ErroPluggy) return erro;
    const status = erro?.response?.status ?? null;
    if (status === 401 || status === 403) return new ErroPluggy('A Pluggy recusou as credenciais de acesso.', status);
    if (status === 404) return new ErroPluggy('A Pluggy não encontrou esta conexão. Refaça a conexão do banco.', status);
    if (status === 429) return new ErroPluggy('A Pluggy limitou as consultas. Tente de novo em um minuto.', status);
    const codigo = erro?.response?.data?.codeDescription;
    return new ErroPluggy('A Pluggy não respondeu como esperado. Tente de novo em instantes.', status, typeof codigo === 'string' ? codigo : null);
};

/** `maxRedirects: 0`: um redirecionamento levaria o X-API-KEY para outro host. */
const requisitar = async (config) => {
    try {
        const { data } = await _deps.axios.request({ timeout: TIMEOUT_MS, maxRedirects: 0, ...config });
        return data;
    } catch (erro) {
        throw traduzirErro(erro);
    }
};

const listaDe = (data) => {
    if (!Array.isArray(data?.results)) throw new ErroPluggy('A Pluggy devolveu uma resposta em formato inesperado.');
    return data.results;
};

/**
 * Resolve o `next` da paginação. Vem como query relativa ("?accountId=...&after=..."), mas uma
 * URL absoluta só é seguida se apontar para o mesmo endpoint, para não vazar a chave.
 * @param {string} next
 * @returns {string}
 */
const resolverProxima = (next) => {
    let url;
    try {
        url = new URL(next, `${BASE_URL}${CAMINHO_TRANSACOES}`);
    } catch {
        throw new ErroPluggy('A Pluggy devolveu uma paginação inválida.');
    }
    if (url.origin !== BASE_URL || url.pathname !== CAMINHO_TRANSACOES || url.username) {
        throw new ErroPluggy('A Pluggy devolveu uma paginação para um endereço não permitido.');
    }
    return url.href;
};

/**
 * Cliente para uma credencial. A chave temporária fica presa ao cliente, e não ao módulo: a de uma
 * pessoa nunca pode servir uma chamada da outra (EC-7).
 * @param {() => { clientId: string, clientSecret: string }} obterCredencial
 */
const montarCliente = (obterCredencial) => {
    let chaveEmCache = null;
    const limparChave = () => { chaveEmCache = null; };

    const obterChave = async () => {
        if (chaveEmCache && chaveEmCache.expiraEm > _deps.agora()) return chaveEmCache.valor;
        const { clientId, clientSecret } = obterCredencial();
        const data = await requisitar({ method: 'POST', url: `${BASE_URL}/auth`, data: { clientId, clientSecret } });
        if (!data?.apiKey) throw new ErroPluggy('A Pluggy não devolveu uma chave de acesso.');
        chaveEmCache = { valor: data.apiKey, expiraEm: _deps.agora() + VALIDADE_CHAVE_MS };
        return chaveEmCache.valor;
    };

    /** Chamada autenticada. Chave recusada é renovada uma única vez. */
    const chamar = async (config) => {
        const enviar = async () => requisitar({ ...config, headers: { 'X-API-KEY': await obterChave() } });
        try {
            return await enviar();
        } catch (erro) {
            if (erro.statusOrigem !== 401 && erro.statusOrigem !== 403) throw erro;
            limparChave();
            return enviar();
        }
    };

    const obterItem = (itemId) => chamar({ method: 'GET', url: `${BASE_URL}/items/${encodeURIComponent(itemId)}` });

    const listarContas = async (itemId) =>
        listaDe(await chamar({ method: 'GET', url: `${BASE_URL}/accounts?${new URLSearchParams({ itemId })}` }));

    /**
     * Todos os lançamentos de uma conta desde `desde`. Ou devolve tudo, ou lança: leitura pela
     * metade não pode ser confundida com completa (RP-8).
     * @param {string} accountId
     * @param {string} desde "YYYY-MM-DD"
     * @returns {Promise<Array<object>>}
     */
    const listarTransacoes = async (accountId, desde) => {
        const transacoes = [];
        const visitadas = new Set();
        let url = `${BASE_URL}${CAMINHO_TRANSACOES}?${new URLSearchParams({ accountId, dateFrom: desde })}`;

        while (url) {
            if (visitadas.has(url) || visitadas.size >= MAX_PAGINAS) {
                throw new ErroPluggy('A paginação da Pluggy não terminou.');
            }
            visitadas.add(url);
            const data = await chamar({ method: 'GET', url });
            for (const transacao of listaDe(data)) transacoes.push(transacao);
            url = data.next ? resolverProxima(data.next) : null;
        }
        return transacoes;
    };

    /** Pede nova coleta no banco, com as credenciais já guardadas na Pluggy. */
    const solicitarColeta = (itemId) =>
        chamar({ method: 'PATCH', url: `${BASE_URL}/items/${encodeURIComponent(itemId)}`, data: {} });

    return { limparChave, obterItem, listarContas, listarTransacoes, solicitarColeta };
};

const criarCliente = ({ clientId, clientSecret }) => montarCliente(() => ({ clientId, clientSecret }));

module.exports = {
    _deps,
    ErroPluggy,
    criarCliente,
    /** Cliente da credencial do ambiente. */
    ...montarCliente(obterConfig),
};
