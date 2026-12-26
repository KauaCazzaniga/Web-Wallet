// Config: pluggy
// Responsabilidade: ler a configuração da Pluggy do ambiente e decidir quem tem acesso (RP-15).
//   Nenhum valor daqui pode ir para log ou resposta.
// Depende de: process.env

'use strict';

/**
 * Lida a cada chamada, e não no carregamento, para o teste poder variar o ambiente.
 * @returns {{ clientId: string, clientSecret: string, itemIds: string[], emailAutorizado: string }}
 */
const obterConfig = () => ({
    clientId: String(process.env.PLUGGY_CLIENT_ID || '').trim(),
    clientSecret: String(process.env.PLUGGY_CLIENT_SECRET || '').trim(),
    itemIds: [...new Set(
        String(process.env.PLUGGY_ITEM_IDS || '').split(',').map((id) => id.trim()).filter(Boolean),
    )],
    emailAutorizado: String(process.env.PLUGGY_USER_EMAIL || '').trim().toLowerCase(),
});

/** @returns {boolean} há credenciais e ao menos um item */
const estaConfigurado = () => {
    const { clientId, clientSecret, itemIds } = obterConfig();
    return Boolean(clientId && clientSecret && itemIds.length);
};

/** RP-15: sem `PLUGGY_USER_EMAIL` ninguém tem acesso. */
const emailTemAcesso = (email) => {
    const { emailAutorizado } = obterConfig();
    return Boolean(emailAutorizado) && String(email || '').trim().toLowerCase() === emailAutorizado;
};

module.exports = { obterConfig, estaConfigurado, emailTemAcesso };
