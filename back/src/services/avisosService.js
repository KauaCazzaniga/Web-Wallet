// Serviço: avisosService
// Responsabilidade: o e-mail da manhã com o que está para vencer (CV-5). Um por pessoa, para as pessoas da
//   casa, e cada aviso uma vez só, mesmo que a tarefa rode de novo.
// Depende de: models AvisoEnviado/User/Vencimento, services/espacoService, utils/emailService, utils/vencimentos

'use strict';

const AvisoEnviado = require('../models/AvisoEnviado');
const User = require('../models/User');
const Vencimento = require('../models/Vencimento');
const espacoService = require('./espacoService');
const emailService = require('../utils/emailService');
const logger = require('../config/logger');
const { diaCivil } = require('../utils/lancamentos');
const { avisosPendentes, diasEntre } = require('../utils/vencimentos');

/** Avisos em aberto, agrupados pelas pessoas da casa de cada vencimento. */
const agruparPorCasa = async (hoje) => {
    const casas = new Map();
    const casaDe = new Map();
    for (const vencimento of await Vencimento.find({ ativo: true }).lean()) {
        const pendentes = avisosPendentes(vencimento, hoje);
        if (!pendentes.length) continue;
        const dono = String(vencimento.usuario_id);
        if (!casaDe.has(dono)) casaDe.set(dono, (await espacoService.resolver(dono)).membros);
        const membros = casaDe.get(dono);
        const chave = membros.join();
        if (!casas.has(chave)) casas.set(chave, { membros, avisos: [] });
        casas.get(chave).avisos.push(...pendentes.map((p) => ({ ...p, vencimento })));
    }
    return [...casas.values()];
};

/** Reserva antes de enviar: o banco recusa a marca repetida. @returns {Promise<string|null>} */
const reservar = async (pessoaId, { vencimento, dia, dias }) => {
    const _id = `${pessoaId}:${vencimento._id}:${dia}:${dias}`;
    try {
        await AvisoEnviado.create({ _id });
        return _id;
    } catch (erro) {
        if (erro?.code === 11000) return null;
        throw erro;
    }
};

/** Dois avisos do mesmo vencimento no mesmo e-mail viram uma linha. */
const linhasDoEmail = (avisos, hoje) => {
    const porVez = new Map(avisos.map((a) => [`${a.vencimento._id}:${a.dia}`, a]));
    return [...porVez.values()]
        .map(({ vencimento, dia }) => ({ titulo: vencimento.titulo, valor: vencimento.valor ?? null, dia, faltam: diasEntre(hoje, dia) }))
        .sort((a, b) => a.dia.localeCompare(b.dia) || a.titulo.localeCompare(b.titulo, 'pt-BR'));
};

const avisarPessoa = async (pessoa, avisos, { hoje, cor }) => {
    const novos = [];
    const marcas = [];
    for (const aviso of avisos) {
        const marca = await reservar(pessoa._id, aviso);
        if (marca) { marcas.push(marca); novos.push(aviso); }
    }
    if (!novos.length) return false;
    try {
        await emailService.sendAvisoDeVencimentos({ to: pessoa.email, name: pessoa.name, itens: linhasDoEmail(novos, hoje), cor });
        return true;
    } catch (erro) {
        // Sem envio, a marca sai: a próxima execução tenta de novo.
        await AvisoEnviado.deleteMany({ _id: { $in: marcas } });
        throw erro;
    }
};

/** @returns {Promise<{ enviados: number, falhas: number }>} só contagens: a resposta vai para o log da tarefa */
const enviarAvisosDoDia = async (agora = new Date()) => {
    const hoje = diaCivil(agora);
    const resultado = { enviados: 0, falhas: 0 };
    for (const { membros, avisos } of await agruparPorCasa(hoje)) {
        const cor = await espacoService.corDaCasaDe(membros);
        const pessoas = await User.find({ _id: { $in: membros }, emailVerified: true, avisosPorEmail: { $ne: false } })
            .select('name email').lean();
        for (const pessoa of pessoas) {
            try {
                if (await avisarPessoa(pessoa, avisos, { hoje, cor })) resultado.enviados += 1;
            } catch (erro) {
                resultado.falhas += 1;
                logger.error(`[AVISOS] E-mail de vencimento não enviado: ${erro.message}`);
            }
        }
    }
    return resultado;
};

module.exports = { enviarAvisosDoDia };
