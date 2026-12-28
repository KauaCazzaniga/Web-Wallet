const { verificationEmail, passwordResetEmail } = require('./emailTemplates');
const { assuntoDosVencimentos, emailDeVencimentos } = require('./emailAvisos');

/** Só o endereço faria a caixa de entrada mostrar "noreply": o nome do app vai junto, a menos que já tenha um. */
const comNome = (endereco) => (endereco.includes('<') ? endereco : `Waltrix <${endereco.trim()}>`);
const FROM = comNome(process.env.FROM_EMAIL || 'noreply@waltrix.com.br');

// Construção lazy do cliente Resend. O `require('resend')` também é lazy de propósito:
// se o pacote não estiver instalado no ambiente, apenas o ENVIO de e-mail falha
// (e é tratado), em vez de derrubar todo o backend no carregamento do módulo.
let resendClient;
function getResend() {
    if (!resendClient) {
        const { Resend } = require('resend');
        resendClient = new Resend(process.env.RESEND_API_KEY);
    }
    return resendClient;
}

/**
 * Envia e-mail de verificação de conta com código de verificação.
 * @param {object} params
 * @param {string} params.to    — E-mail do destinatário
 * @param {string} params.name  — Nome do usuário
 * @param {string} params.code  — Código de verificação (6 dígitos)
 */
async function sendVerificationEmail({ to, name, code }) {
    const { error } = await getResend().emails.send({
        from: FROM,
        to,
        subject: 'Confirme o seu e-mail no Waltrix',
        html: verificationEmail({ name, code }),
    });

    if (error) {
        throw new Error(`Resend error (verification): ${error.message}`);
    }
}

/**
 * Envia e-mail de redefinição de senha com código de verificação.
 * @param {object} params
 * @param {string} params.to    — E-mail do destinatário
 * @param {string} params.name  — Nome do usuário
 * @param {string} params.code  — Código de verificação (6 dígitos)
 */
async function sendPasswordResetEmail({ to, name, code }) {
    const { error } = await getResend().emails.send({
        from: FROM,
        to,
        subject: 'O seu código para trocar a senha do Waltrix',
        html: passwordResetEmail({ name, code }),
    });

    if (error) {
        throw new Error(`Resend error (reset): ${error.message}`);
    }
}

/**
 * Aviso dos vencimentos do mural (CV-5).
 * @param {{ to: string, name: string, cor?: string|null, itens: Array<{ titulo: string, valor: number|null, dia: string, faltam: number }> }} params
 *   cor: a da casa (EC-14)
 */
async function sendAvisoDeVencimentos({ to, name, itens, cor }) {
    const { error } = await getResend().emails.send({
        from: FROM, to, subject: assuntoDosVencimentos(itens), html: emailDeVencimentos({ name, itens, cor }),
    });

    if (error) {
        throw new Error(`Resend error (vencimentos): ${error.message}`);
    }
}

module.exports = { comNome, sendVerificationEmail, sendPasswordResetEmail, sendAvisoDeVencimentos };
