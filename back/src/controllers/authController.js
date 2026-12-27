const User = require('../models/User');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const connectDB = require('../config/database');
const emailService = require('../utils/emailService');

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

const generateToken = (id) => {
    if (!process.env.JWT_SECRET) {
        throw new Error('JWT_SECRET não configurado. Defina a variável de ambiente antes de iniciar o servidor.');
    }
    return jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '1d' });
};

exports.register = async (req, res) => {
    try {
        await connectDB();
        const { name, email, password } = req.body;
        const normalizedEmail = normalizeEmail(email);

        if (!name || !normalizedEmail || !password) {
            return res.status(400).json({ error: 'Nome, e-mail e senha sao obrigatorios.' });
        }

        const existente = await User.findOne({ email: normalizedEmail });
        if (existente) {
            // Conta já verificada → não dá para recadastrar; peça login.
            if (existente.emailVerified) {
                return res.status(400).json({ error: 'Usuario ja cadastrado.' });
            }
            // Conta existe mas nunca foi verificada → reenvia o código e leva à verificação,
            // em vez de um beco sem saída. (emailVerified não é select:false, leitura é direta.)
            const codigoReenvio = await renovarCodigoDeVerificacao(existente, {
                // O código prova de quem é o e-mail, então confirma os dados do cadastro que o gerou. Sem
                // isto valeria a senha de quem cadastrou o e-mail primeiro, que pode não ser a dona dele.
                name: String(name),
                password: await bcrypt.hash(String(password), 10),
            });
            if (!codigoReenvio) {
                // Segue para a tela do código: o último enviado ainda pode valer.
                return res.status(200).json({
                    needsVerification: true,
                    email: existente.email,
                    message: 'Esta conta já existe e já recebeu vários códigos hoje. Use o último que enviamos ou tente de novo amanhã.',
                });
            }

            try {
                await emailService.sendVerificationEmail({ to: existente.email, name: existente.name, code: codigoReenvio });
            } catch (emailErr) {
                console.error('Falha ao reenviar e-mail de verificação:', emailErr.message);
            }

            return res.status(200).json({
                needsVerification: true,
                email: existente.email,
                message: 'Esta conta já existe mas não foi verificada. Enviamos um novo código para o seu e-mail.',
            });
        }

        const codigo = gerarCodigoVerificacao();

        const user = await User.create({
            name,
            email: normalizedEmail,
            password,
            emailVerified: false,
            emailVerificationToken: hashCodigo(codigo),
            emailVerificationExpires: new Date(Date.now() + VERIFY_CODE_TTL_MS),
            emailVerificationAttempts: 0,
            emailVerificationEnvios: 1,
            emailVerificationJanelaEm: new Date(),
        });

        // O cadastro não falha se o e-mail não sair — o usuário pode usar "reenviar código"
        // na tela de verificação. Apenas registramos a falha.
        try {
            await emailService.sendVerificationEmail({ to: user.email, name: user.name, code: codigo });
        } catch (emailErr) {
            console.error('Falha ao enviar e-mail de verificação:', emailErr.message);
        }

        // Só o necessário: o documento criado traz o hash do código de 6 dígitos,
        // que qualquer um quebraria por tentativa.
        return res.status(201).json({
            user: { _id: user._id, name: user.name, email: user.email },
            message: 'Conta criada! Enviamos um código de verificação para o seu e-mail.',
        });
    } catch (err) {
        console.error('Erro no registro:', err);
        return res.status(400).json({ error: 'Falha no registro do usuario.' });
    }
};

exports.login = async (req, res) => {
    try {
        await connectDB();
        const { email, password } = req.body;
        const normalizedEmail = normalizeEmail(email);

        if (!normalizedEmail || !password) {
            return res.status(400).json({ error: 'E-mail e senha sao obrigatorios.' });
        }

        const user = await User.findOne({ email: normalizedEmail }).select('+password');

        if (!user) {
            return res.status(400).json({ error: 'Usuario nao encontrado.' });
        }

        if (!await bcrypt.compare(password, user.password)) {
            return res.status(400).json({ error: 'Senha invalida.' });
        }

        if (!user.emailVerified) {
            return res.status(403).json({ error: 'E-mail nao verificado. Confira sua caixa de entrada.' });
        }

        user.password = undefined;

        return res.json({
            user,
            token: generateToken(user._id),
        });
    } catch (err) {
        console.error('Erro no login:', err);
        return res.status(400).json({ error: 'Erro ao realizar login.' });
    }
};

exports.verifyEmail = async (req, res) => {
    try {
        await connectDB();
        const { email, code } = req.body;

        if (!email || !code) {
            return res.status(400).json({ error: 'E-mail e codigo sao obrigatorios.' });
        }

        const normalizedEmail = normalizeEmail(email);
        const user = await User.findOne({ email: normalizedEmail })
            .select('+emailVerificationToken +emailVerificationExpires +emailVerificationAttempts');

        if (!user) {
            return res.status(400).json({ error: 'Codigo invalido ou expirado.' });
        }

        // Já verificado → idempotente, responde sucesso sem erro
        if (user.emailVerified) {
            return res.json({ message: 'E-mail ja verificado. Voce ja pode fazer login.' });
        }

        if (!user.emailVerificationToken || !user.emailVerificationExpires) {
            return res.status(400).json({ error: 'Codigo invalido ou expirado.' });
        }

        // Expirado → limpa o código e pede um novo
        if (user.emailVerificationExpires.getTime() < Date.now()) {
            user.emailVerificationToken = undefined;
            user.emailVerificationExpires = undefined;
            user.emailVerificationAttempts = undefined;
            await user.save({ validateBeforeSave: false });
            return res.status(400).json({ error: 'Codigo invalido ou expirado.' });
        }

        if (!await contarTentativa(user, 'emailVerification')) {
            return res.status(429).json({ error: 'Muitas tentativas. Solicite um novo codigo.' });
        }

        // Comparação em tempo constante (hashes de tamanho fixo)
        const fornecido = Buffer.from(hashCodigo(code), 'hex');
        const armazenado = Buffer.from(user.emailVerificationToken, 'hex');
        const confere = fornecido.length === armazenado.length
            && crypto.timingSafeEqual(fornecido, armazenado);

        if (!confere) {
            return res.status(400).json({ error: 'Codigo invalido ou expirado.' });
        }

        user.emailVerified = true;
        user.emailVerificationToken = undefined;
        user.emailVerificationExpires = undefined;
        user.emailVerificationAttempts = undefined;
        await user.save({ validateBeforeSave: false });

        return res.json({ message: 'E-mail verificado com sucesso! Voce ja pode fazer login.' });
    } catch (err) {
        console.error('Erro no verifyEmail:', err);
        return res.status(500).json({ error: 'Erro ao verificar e-mail.' });
    }
};

exports.resendVerification = async (req, res) => {
    try {
        await connectDB();
        const { email } = req.body;
        const normalizedEmail = normalizeEmail(email);
        const user = await User.findOne({ email: normalizedEmail });

        // Resposta genérica (anti-enumeration): não revela se o e-mail existe nem se já foi verificado
        const respostaGenerica = { message: 'Se o e-mail existir e ainda nao tiver sido verificado, enviaremos um novo codigo.' };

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
        return res.status(500).json({ error: 'Erro ao reenviar codigo.' });
    }
};

exports.forgotPassword = async (req, res) => {
    try {
        await connectDB();
        const { email } = req.body;
        const normalizedEmail = normalizeEmail(email);
        const user = await User.findOne({ email: normalizedEmail });

        // Resposta genérica (anti-enumeration): não revelar se o e-mail existe
        const respostaGenerica = { message: 'Se o e-mail existir, voce recebera um codigo em breve.' };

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
        return res.status(500).json({ error: 'Erro ao processar solicitacao.' });
    }
};

exports.resetPassword = async (req, res) => {
    try {
        await connectDB();
        const { email, code, newPassword } = req.body;

        if (!email || !code || !newPassword) {
            return res.status(400).json({ error: 'E-mail, codigo e nova senha sao obrigatorios.' });
        }

        const normalizedEmail = normalizeEmail(email);
        const user = await User.findOne({ email: normalizedEmail })
            .select('+resetPasswordToken +resetPasswordExpires +resetPasswordAttempts');

        // Código inexistente ou já consumido → mensagem genérica de inválido/expirado
        if (!user || !user.resetPasswordToken || !user.resetPasswordExpires) {
            return res.status(400).json({ error: 'Codigo invalido ou expirado.' });
        }

        // Expirado → limpa o código e pede um novo
        if (user.resetPasswordExpires.getTime() < Date.now()) {
            user.resetPasswordToken = undefined;
            user.resetPasswordExpires = undefined;
            user.resetPasswordAttempts = undefined;
            await user.save({ validateBeforeSave: false });
            return res.status(400).json({ error: 'Codigo invalido ou expirado.' });
        }

        if (!await contarTentativa(user, 'resetPassword')) {
            return res.status(429).json({ error: 'Muitas tentativas. Solicite um novo codigo.' });
        }

        // Comparação em tempo constante (hashes de tamanho fixo)
        const fornecido = Buffer.from(hashCodigo(code), 'hex');
        const armazenado = Buffer.from(user.resetPasswordToken, 'hex');
        const confere = fornecido.length === armazenado.length
            && crypto.timingSafeEqual(fornecido, armazenado);

        if (!confere) {
            return res.status(400).json({ error: 'Codigo invalido ou expirado.' });
        }

        user.password = newPassword;
        user.resetPasswordToken = undefined;
        user.resetPasswordExpires = undefined;
        user.resetPasswordAttempts = undefined;
        await user.save();

        return res.json({ message: 'Senha redefinida com sucesso.' });
    } catch (err) {
        console.error('Erro no resetPassword:', err);
        return res.status(500).json({ error: 'Erro ao redefinir senha.' });
    }
};

exports.me = async (req, res) => {
    try {
        await connectDB();
        const user = await User.findById(req.usuarioId);

        if (!user) {
            return res.status(404).json({ error: 'Usuario nao encontrado.' });
        }

        return res.json({ user });
    } catch (err) {
        console.error('Erro no Me:', err);
        return res.status(500).json({ error: 'Erro ao buscar dados do usuario.' });
    }
};
