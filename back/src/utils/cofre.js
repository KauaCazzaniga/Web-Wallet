// Util: cofre
// Responsabilidade: cifrar segredos guardados no banco com AES-256-GCM.
// Depende de: crypto, process.env.PLUGGY_CRIPTO_CHAVE
//
// `contexto` (o ID do dono) entra como dado autenticado: um texto cifrado copiado para o registro
// de outra pessoa não abre.

'use strict';

const crypto = require('crypto');

const VERSAO = 'v1';

/** 32 bytes em base64 ou 64 caracteres hexadecimais. Fora disso, null: chave fraca não vale. */
const obterChave = () => {
    const texto = String(process.env.PLUGGY_CRIPTO_CHAVE || '').trim();
    if (/^[0-9a-f]{64}$/i.test(texto)) return Buffer.from(texto, 'hex');
    if (!/^[A-Za-z0-9+/]{43}=$/.test(texto)) return null;
    return Buffer.from(texto, 'base64');
};

const estaPronto = () => obterChave() !== null;

const exigirChave = () => {
    const chave = obterChave();
    if (!chave) throw new Error('PLUGGY_CRIPTO_CHAVE ausente ou inválida.');
    return chave;
};

/** @returns {string} "v1.<iv>.<tag>.<cifrado>" em base64url */
const cifrar = (texto, contexto) => {
    const iv = crypto.randomBytes(12);
    const cifra = crypto.createCipheriv('aes-256-gcm', exigirChave(), iv);
    cifra.setAAD(Buffer.from(String(contexto)));
    const corpo = Buffer.concat([cifra.update(texto, 'utf8'), cifra.final()]);
    return [VERSAO, ...[iv, cifra.getAuthTag(), corpo].map((b) => b.toString('base64url'))].join('.');
};

/** @throws quando a chave, o contexto ou o conteúdo não batem */
const decifrar = (cifrado, contexto) => {
    const [versao, iv, tag, corpo] = String(cifrado).split('.');
    if (versao !== VERSAO || !iv || !tag || !corpo) throw new Error('Formato cifrado inválido.');
    const cifra = crypto.createDecipheriv('aes-256-gcm', exigirChave(), Buffer.from(iv, 'base64url'), { authTagLength: 16 });
    cifra.setAAD(Buffer.from(String(contexto)));
    cifra.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([cifra.update(Buffer.from(corpo, 'base64url')), cifra.final()]).toString('utf8');
};

module.exports = { estaPronto, cifrar, decifrar };
