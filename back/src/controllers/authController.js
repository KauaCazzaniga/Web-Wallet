const User = require('../models/User');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const connectDB = require('../config/database');
const emailService = require('../utils/emailService');
const espacoService = require('../services/espacoService');

const normalizeEmail = (email) => String(email || '').trim().toLowerCase();

// Máximo de tentativas de código (reset de senha e verificação de e-mail) antes de exigir novo envio
const MAX_CODE_ATTEMPTS = 5;

// Máximo de códigos de verificação por conta em 24 h, somando cadastro repetido e reenvio. Cada código
// novo zera as tentativas, então sem este teto o limite acima não limitaria nada.
const MAX_ENVIOS_VERIFICACAO = 5;
const JANELA_ENVIOS_MS = 24 * 60 * 60 * 1000;

// O mesmo para os códigos de redefinição de senha. Mais folgado: quem atinge o teto fica sem recuperar
// a conta até a janela virar.
const MAX_ENVIOS_SENHA = 10;

const MIN_SENHA = 6;
const CUSTO_SENHA = 10;
/** Comparado quando o e-mail não tem conta. Sorteado a cada início: nenhuma senha o conhece. */
const HASH_DE_NINGUEM = bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), CUSTO_SENHA);

// Validade dos códigos
const RESET_CODE_TTL_MS = 15 * 60 * 1000;       // 15 min — reset de senha
const VERIFY_CODE_TTL_MS = 24 * 60 * 60 * 1000; // 24 h — verificação de e-mail no cadastro

// Gera um código numérico de 6 dígitos (000000–999999) para verificação/reset
const gerarCodigoVerificacao = () => String(crypto.randomInt(0, 1000000)).padStart(6, '0');

const hashCodigo = (codigo) => crypto.createHash('sha256').update(String(codigo)).digest('hex');

/**
 * Grava um código novo, se a conta ainda tiver envios na janela. Cada tentativa é uma operação
 * atômica com o limite no filtro: pedidos simultâneos não passam do teto.
 * @param {object} filtro - a conta
 * @param {object} campos - o que gravar junto do código
 * @param {'emailVerification'|'resetPassword'} prefixo - dos campos `<prefixo>Envios` e `<prefixo>JanelaEm`
 * @param {number} maximo
 * @returns {Promise<boolean>} false quando o teto foi atingido
 */
const gravarCodigoNoTeto = async (filtro, campos, prefixo, maximo) => {
    const agora = new Date();
    const envios = `${prefixo}Envios`;
    const janela = `${prefixo}JanelaEm`;
    const primeiroDaJanela = await User.findOneAndUpdate(
        { ...filtro, $or: [{ [janela]: null }, { [janela]: { $lte: new Date(agora.getTime() - JANELA_ENVIOS_MS) } }] },
        { $set: { ...campos, [envios]: 1, [janela]: agora } },
    );
    if (primeiroDaJanela) return true;
    const dentroDoTeto = await User.findOneAndUpdate(
        { ...filtro, [envios]: { $lt: maximo } },
        { $set: campos, $inc: { [envios]: 1 } },
    );
    return Boolean(dentroDoTeto);
};

/**
 * @param {object} user
 * @param {object} [cadastro] - nome e senha (já em hash) do cadastro repetido, gravados junto
 * @returns {Promise<string|null>} o código, ou null quando o teto foi atingido
 */
const renovarCodigoDeVerificacao = async (user, cadastro = {}) => {
    const codigo = gerarCodigoVerificacao();
    const gravado = await gravarCodigoNoTeto({ _id: user._id, emailVerified: { $ne: true } }, {
        ...cadastro,
        emailVerificationToken: hashCodigo(codigo),
        emailVerificationExpires: new Date(Date.now() + VERIFY_CODE_TTL_MS),
        emailVerificationAttempts: 0,
    }, 'emailVerification', MAX_ENVIOS_VERIFICACAO);
    return gravado ? codigo : null;
};

/** @returns {Promise<string|null>} o código, ou null quando o teto foi atingido */
const renovarCodigoDeSenha = async (user) => {
    const codigo = gerarCodigoVerificacao();
    const gravado = await gravarCodigoNoTeto({ _id: user._id }, {
        resetPasswordToken: hashCodigo(codigo),
        resetPasswordExpires: new Date(Date.now() + RESET_CODE_TTL_MS),
        resetPasswordAttempts: 0,
    }, 'resetPassword', MAX_ENVIOS_SENHA);
    return gravado ? codigo : null;
};

/**
 * Conta a tentativa antes da comparação e com o limite no filtro: palpites simultâneos não passam
 * do teto, e um código renovado no meio não herda a contagem.
 * @returns {Promise<boolean>} false quando o código já esgotou as tentativas
 */
const contarTentativa = async (user, prefixo) => {
    const token = `${prefixo}Token`;
    const tentativas = `${prefixo}Attempts`;
    return Boolean(await User.findOneAndUpdate(
        { _id: user._id, [token]: user[token], $or: [{ [tentativas]: null }, { [tentativas]: { $lt: MAX_CODE_ATTEMPTS } }] },
        { $inc: { [tentativas]: 1 } },
    ));
};

/** Entrada vale 30 dias neste aparelho; depois, o site avisa e pede para entrar de novo. */
const generateToken = (id) => {
    if (!process.env.JWT_SECRET) {
        throw new Error('JWT_SECRET não configurado. Defina a variável de ambiente antes de iniciar o servidor.');
    }
    return jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '30d' });
};

/** @returns {Promise<string>} o código a enviar */
const criarConta = async (name, email, password) => {
    const codigo = gerarCodigoVerificacao();
    await User.create({
        name,
        email,
        password,
        emailVerified: false,
        emailVerificationToken: hashCodigo(codigo),
        emailVerificationExpires: new Date(Date.now() + VERIFY_CODE_TTL_MS),
        emailVerificationAttempts: 0,
        emailVerificationEnvios: 1,
        emailVerificationJanelaEm: new Date(),
    });
    return codigo;
};

/**
 * Cadastro repetido. O código prova de quem é o e-mail, então confirma os dados do cadastro que o gerou:
 * sem isto valeria a senha de quem cadastrou o e-mail primeiro, que pode não ser a dona dele.
 * @returns {Promise<string|null>} null quando a conta já está confirmada ou atingiu o teto de envios
 */
const repetirCadastro = async (existente, name, password) => {
    // Calculado também para a conta confirmada: sem o cálculo ela responderia bem mais rápido.
    const senha = await bcrypt.hash(password, CUSTO_SENHA);
    return existente.emailVerified ? null : renovarCodigoDeVerificacao(existente, { name, password: senha });
};

/** A mesma resposta para toda recusa: não diz se o convite existe, venceu ou é de outro e-mail. */
const CADASTRO_SEM_CONVITE = 'Este convite não vale para este e-mail. Use o e-mail em que você foi convidado ou peça um link novo.';

/**
 * Cadastro só com convite em aberto para o mesmo e-mail (EC-12). O convite não é gasto aqui, e sim no
 * aceite.
 *
 * Quem convida escolhe o e-mail e recebe o token, então poderia usar esta rota para descobrir quem tem
 * conta. Por isso a resposta é uma só: conta nova, conta à espera do código, teto de envios atingido e
 * conta já confirmada (que não é alterada nem recebe código).
 */
exports.register = async (req, res) => {
    try {
        await connectDB();
        const { name, email, password, convite } = req.body || {};
        const nome = typeof name === 'string' ? name.trim() : '';
        const normalizedEmail = typeof email === 'string' ? normalizeEmail(email) : '';

        if (!nome || !normalizedEmail || typeof password !== 'string' || !password) {
            return res.status(400).json({ error: 'Preencha nome, e-mail e senha.' });
        }
        if (password.length < MIN_SENHA) {
            return res.status(400).json({ error: `A senha precisa ter pelo menos ${MIN_SENHA} caracteres.` });
        }
        if (!await espacoService.podeCadastrar(convite, normalizedEmail)) {
            return res.status(403).json({ error: CADASTRO_SEM_CONVITE });
        }

        const existente = await User.findOne({ email: normalizedEmail });
        const codigo = existente
            ? await repetirCadastro(existente, nome, password)
            : await criarConta(nome, normalizedEmail, password);
        if (codigo) {
            // O cadastro não falha se o e-mail não sair: a tela do código tem "reenviar".
            try {
                await emailService.sendVerificationEmail({ to: normalizedEmail, name: nome, code: codigo });
            } catch (emailErr) {
                console.error('Falha ao enviar e-mail de verificação:', emailErr.message);
            }
        }

        return res.status(200).json({
            email: normalizedEmail,
            message: 'Se este e-mail ainda não tem uma conta confirmada, enviamos um código de 6 dígitos para ele.',
        });
    } catch (err) {
        console.error('Erro no registro:', err.name);
        return res.status(500).json({ error: 'Não foi possível criar a conta. Tente de novo.' });
    }
};

exports.login = async (req, res) => {
    try {
        await connectDB();
        const { email, password } = req.body;
        const normalizedEmail = normalizeEmail(email);

        if (!normalizedEmail || !password) {
            return res.status(400).json({ error: 'Preencha o e-mail e a senha.' });
        }

        const user = await User.findOne({ email: normalizedEmail }).select('+password');

        // A mesma resposta, com o mesmo trabalho, exista ou não a conta: distinguir revelaria quem tem cadastro.
        const confere = await bcrypt.compare(String(password), user?.password || HASH_DE_NINGUEM);
        if (!user || !confere) {
            return res.status(400).json({ error: 'E-mail ou senha incorretos.' });
        }

        if (!user.emailVerified) {
            return res.status(403).json({ error: 'Falta confirmar o seu e-mail.', needsVerification: true });
        }

        user.password = undefined;

        return res.json({
            user,
            token: generateToken(user._id),
        });
    } catch (err) {
        console.error('Erro no login:', err);
        return res.status(400).json({ error: 'Não foi possível entrar. Tente de novo.' });
    }
};

exports.verifyEmail = async (req, res) => {
    try {
        await connectDB();
        const { email, code } = req.body;

        if (!email || !code) {
            return res.status(400).json({ error: 'Preencha o e-mail e o código.' });
        }

        const normalizedEmail = normalizeEmail(email);
        const user = await User.findOne({ email: normalizedEmail })
            .select('+emailVerificationToken +emailVerificationExpires +emailVerificationAttempts');

        // Conta inexistente, já confirmada e sem código respondem igual: um sucesso para a já confirmada
        // diria a qualquer um quais e-mails têm conta.
        if (!user || user.emailVerified || !user.emailVerificationToken || !user.emailVerificationExpires) {
            return res.status(400).json({ error: 'Código inválido ou vencido.' });
        }

        // Expirado → limpa o código e pede um novo
        if (user.emailVerificationExpires.getTime() < Date.now()) {
            user.emailVerificationToken = undefined;
            user.emailVerificationExpires = undefined;
            user.emailVerificationAttempts = undefined;
            await user.save({ validateBeforeSave: false });
            return res.status(400).json({ error: 'Código inválido ou vencido.' });
        }

        if (!await contarTentativa(user, 'emailVerification')) {
            return res.status(429).json({ error: 'Muitas tentativas. Peça um código novo.' });
        }

        // Comparação em tempo constante (hashes de tamanho fixo)
        const fornecido = Buffer.from(hashCodigo(code), 'hex');
        const armazenado = Buffer.from(user.emailVerificationToken, 'hex');
        const confere = fornecido.length === armazenado.length
            && crypto.timingSafeEqual(fornecido, armazenado);

        if (!confere) {
            return res.status(400).json({ error: 'Código inválido ou vencido.' });
        }

        user.emailVerified = true;
        user.emailVerificationToken = undefined;
        user.emailVerificationExpires = undefined;
        user.emailVerificationAttempts = undefined;
        await user.save({ validateBeforeSave: false });

        return res.json({ message: 'E-mail confirmado. Agora é só entrar.' });
    } catch (err) {
        console.error('Erro no verifyEmail:', err);
        return res.status(500).json({ error: 'Não foi possível confirmar o e-mail. Tente de novo.' });
    }
};

exports.resendVerification = async (req, res) => {
    try {
        await connectDB();
        const { email } = req.body;
        const normalizedEmail = normalizeEmail(email);
        const user = await User.findOne({ email: normalizedEmail });

        // Resposta genérica (anti-enumeration): não revela se o e-mail existe nem se já foi verificado
        const respostaGenerica = { message: 'Se este e-mail ainda não foi confirmado, enviamos um código novo.' };

        if (!user || user.emailVerified) {
            return res.json(respostaGenerica);
        }

        // Teto atingido → a mesma resposta, sem envio: revelar o limite revelaria a conta.
        const codigo = await renovarCodigoDeVerificacao(user);
        if (!codigo) return res.json(respostaGenerica);

        await emailService.sendVerificationEmail({ to: user.email, name: user.name, code: codigo });

        return res.json(respostaGenerica);
    } catch (err) {
        console.error('Erro no resendVerification:', err);
        return res.status(500).json({ error: 'Não foi possível reenviar o código. Tente de novo.' });
    }
};

exports.forgotPassword = async (req, res) => {
    try {
        await connectDB();
        const { email } = req.body;
        const normalizedEmail = normalizeEmail(email);
        const user = await User.findOne({ email: normalizedEmail });

        // Resposta genérica (anti-enumeration): não revelar se o e-mail existe
        const respostaGenerica = { message: 'Se este e-mail tem uma conta, enviamos um código.' };

        if (!user) {
            return res.json(respostaGenerica);
        }

        // Teto atingido → a mesma resposta, sem envio: revelar o limite revelaria a conta.
        const codigo = await renovarCodigoDeSenha(user);
        if (!codigo) return res.json(respostaGenerica);

        await emailService.sendPasswordResetEmail({ to: user.email, name: user.name, code: codigo });

        return res.json(respostaGenerica);
    } catch (err) {
        console.error('Erro no forgotPassword:', err);
        return res.status(500).json({ error: 'Não foi possível enviar o código. Tente de novo.' });
    }
};

exports.resetPassword = async (req, res) => {
    try {
        await connectDB();
        const { email, code, newPassword } = req.body;

        if (!email || !code || !newPassword) {
            return res.status(400).json({ error: 'Preencha o e-mail, o código e a senha nova.' });
        }
        if (typeof newPassword !== 'string' || newPassword.length < MIN_SENHA) {
            return res.status(400).json({ error: `A senha precisa ter pelo menos ${MIN_SENHA} caracteres.` });
        }

        const normalizedEmail = normalizeEmail(email);
        const user = await User.findOne({ email: normalizedEmail })
            .select('+resetPasswordToken +resetPasswordExpires +resetPasswordAttempts');

        // Código inexistente ou já consumido → mensagem genérica de inválido/expirado
        if (!user || !user.resetPasswordToken || !user.resetPasswordExpires) {
            return res.status(400).json({ error: 'Código inválido ou vencido.' });
        }

        // Expirado → limpa o código e pede um novo
        if (user.resetPasswordExpires.getTime() < Date.now()) {
            user.resetPasswordToken = undefined;
            user.resetPasswordExpires = undefined;
            user.resetPasswordAttempts = undefined;
            await user.save({ validateBeforeSave: false });
            return res.status(400).json({ error: 'Código inválido ou vencido.' });
        }

        if (!await contarTentativa(user, 'resetPassword')) {
            return res.status(429).json({ error: 'Muitas tentativas. Peça um código novo.' });
        }

        // Comparação em tempo constante (hashes de tamanho fixo)
        const fornecido = Buffer.from(hashCodigo(code), 'hex');
        const armazenado = Buffer.from(user.resetPasswordToken, 'hex');
        const confere = fornecido.length === armazenado.length
            && crypto.timingSafeEqual(fornecido, armazenado);

        if (!confere) {
            return res.status(400).json({ error: 'Código inválido ou vencido.' });
        }

        user.password = newPassword;
        user.resetPasswordToken = undefined;
        user.resetPasswordExpires = undefined;
        user.resetPasswordAttempts = undefined;
        await user.save();

        return res.json({ message: 'Senha trocada.' });
    } catch (err) {
        console.error('Erro no resetPassword:', err);
        return res.status(500).json({ error: 'Não foi possível trocar a senha. Tente de novo.' });
    }
};

exports.me = async (req, res) => {
    try {
        await connectDB();
        const user = await User.findById(req.usuarioId);

        if (!user) {
            return res.status(404).json({ error: 'Conta não encontrada.' });
        }

        return res.json({ user });
    } catch (err) {
        console.error('Erro no Me:', err);
        return res.status(500).json({ error: 'Erro ao buscar dados do usuario.' });
    }
};
