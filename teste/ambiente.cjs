// Teste: ambiente
// Responsabilidade: endereços, variáveis e a trava que impede o ambiente de teste de tocar em produção.
//   Nenhum valor daqui é segredo de verdade: todos são inventados e só valem neste computador.
// Depende de: net

'use strict';

const net = require('net');

const PORTAS = { banco: 27018, api: 3100, site: 5180, siteMontado: 5181 };
const NOME_DO_BANCO = 'waltrix_teste';
const SENHA = 'teste1234';

const ANA = {
    chave: 'ana', name: 'Ana Teste', email: 'ana@teste.local', cpf: '11111111111',
    clientId: '00000000-0000-4000-8000-0000000000a0', clientSecret: 'segredo-inventado-da-ana',
};
const BETO = {
    chave: 'beto', name: 'Beto Teste', email: 'beto@teste.local', cpf: '22222222222',
    clientId: '00000000-0000-4000-8000-0000000000b0', clientSecret: 'segredo-inventado-do-beto',
};

const ITENS = {
    anaPrincipal: '00000000-0000-4000-8000-0000000000a1',
    anaDigital: '00000000-0000-4000-8000-0000000000a2',
    beto: '00000000-0000-4000-8000-0000000000b1',
    /** Sem dono no começo: serve para testar "Conectar outro banco" com a conta do Beto. */
    betoNovo: '00000000-0000-4000-8000-0000000000b2',
};

const LOCAIS = new Set(['localhost', '127.0.0.1', '::1']);
const ehLocal = (host) => LOCAIS.has(String(host || '').toLowerCase().replace(/^\[|\]$/g, ''));

/** O banco só vale se for deste computador e tiver o nome do ambiente de teste. */
const bancoEhDeTeste = (uri) => {
    const casa = /^mongodb:\/\/([^/?]+)\/([^?]+)/.exec(String(uri || ''));
    if (!casa || casa[1].includes('@')) return false;
    return casa[2] === NOME_DO_BANCO
        && casa[1].split(',').every((servidor) => ehLocal(servidor.replace(/:\d+$/, '')));
};

/** Variáveis que a API de teste recebe. Só estas e as do Windows: nada do computador vaza para dentro. */
const variaveisDaApi = () => ({
    NODE_ENV: 'development',
    MONGODB_URI: `mongodb://127.0.0.1:${PORTAS.banco}/${NOME_DO_BANCO}`,
    JWT_SECRET: 'segredo-inventado-so-do-ambiente-de-teste',
    RESEND_API_KEY: 're_teste',
    RESEND_BASE_URL: `http://127.0.0.1:${PORTAS.api}/api/teste/caixa`,
    FROM_EMAIL: 'avisos@teste.local',
    CRON_SECRET: 'tarefa-inventada-do-teste',
    PLUGGY_CLIENT_ID: ANA.clientId,
    PLUGGY_CLIENT_SECRET: ANA.clientSecret,
    PLUGGY_ITEM_IDS: `${ITENS.anaPrincipal},${ITENS.anaDigital}`,
    PLUGGY_USER_EMAIL: ANA.email,
    PLUGGY_CRIPTO_CHAVE: Buffer.alloc(32, 7).toString('base64'),
    ALLOWED_ORIGINS: `http://localhost:${PORTAS.site},http://localhost:${PORTAS.siteMontado}`,
});

/** O mínimo para o Node funcionar no Windows, Mac ou Linux. */
const DO_SISTEMA = ['PATH', 'Path', 'SystemRoot', 'windir', 'TEMP', 'TMP', 'HOME', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA'];
const variaveisDoSistema = (origem = process.env) =>
    Object.fromEntries(DO_SISTEMA.filter((nome) => origem[nome]).map((nome) => [nome, origem[nome]]));

/**
 * Bloqueia toda conexão deste processo que não seja com o próprio computador. Vale para axios, fetch,
 * Resend e Mongo: todos passam por `net.Socket.connect`.
 * @returns {Array<{ destino: string, em: string }>} o que tentou sair, para o painel mostrar
 */
const travarRede = () => {
    const barradas = [];
    const original = net.Socket.prototype.connect;
    net.Socket.prototype.connect = function conectar(...args) {
        const alvo = Array.isArray(args[0]) ? args[0][0] : args[0];
        const opcoes = alvo && typeof alvo === 'object' ? alvo : { port: alvo, host: typeof args[1] === 'string' ? args[1] : undefined };
        const host = opcoes.host || 'localhost';
        if (opcoes.path || ehLocal(host)) return original.apply(this, args);
        barradas.push({ destino: `${host}:${opcoes.port ?? ''}`, em: new Date().toISOString() });
        process.nextTick(() => this.destroy(Object.assign(new Error(`Ambiente de teste: saída para ${host} bloqueada.`), { code: 'EBLOQUEADO' })));
        return this;
    };
    return barradas;
};

module.exports = {
    PORTAS, NOME_DO_BANCO, SENHA, ANA, BETO, ITENS, ehLocal, bancoEhDeTeste, variaveisDaApi, variaveisDoSistema, travarRede,
};
