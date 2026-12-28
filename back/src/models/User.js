const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
    },
    email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
    },
    password: {
        type: String,
        required: true,
        select: false,
    },
    resetPasswordToken: {
        type: String,
        select: false,
    },
    resetPasswordExpires: {
        type: Date,
        select: false,
    },
    resetPasswordAttempts: {
        type: Number,
        default: 0,
        select: false,
    },
    emailVerified: {
        type: Boolean,
        default: false,
    },
    emailVerificationToken: {
        type: String,
        select: false,
    },
    emailVerificationExpires: {
        type: Date,
        select: false,
    },
    emailVerificationAttempts: {
        type: Number,
        default: 0,
        select: false,
    },
    // Envios do código de verificação na janela atual (24 h). Opcionais: conta antiga não tem.
    emailVerificationEnvios: { type: Number, select: false },
    emailVerificationJanelaEm: { type: Date, select: false },
    // O mesmo, para os códigos de redefinição de senha.
    resetPasswordEnvios: { type: Number, select: false },
    resetPasswordJanelaEm: { type: Date, select: false },
    // O jeito de cada um no app. Sem escolha gravada, o padrão vem da ordem no espaço (espacoService).
    preferenciaCor: { type: String, enum: ['azul', 'rosa'] },
    preferenciaFormato: { type: String, enum: ['linhas', 'blocos'] },
    // E-mail de vencimentos do calendário (CV-5). Sem escolha gravada: recebe.
    avisosPorEmail: { type: Boolean },
    // A cor da casa (EC-14), em #rrggbb. Ausente ou null é a original. No espaço vale a de quem convidou.
    corDaCasa: { type: String, match: /^#[0-9a-f]{6}$/ },
    // Config de investimento de nível usuário (valor único, vale para todos os meses).
    // sugestaoMensal é derivado (não armazenado): rendaMensal × percentualSugestao.
    configInvestimento: {
        rendaMensal: { type: Number, default: 0, min: 0 },
        percentualSugestao: { type: Number, default: 0.10, min: 0.0001, max: 1 },
    },
}, {
    timestamps: true
});

// --- O PULO DO GATO (MODERNO E SEGURO) ---
// Note que removemos o 'next' dos parâmetros
userSchema.pre('save', async function () {
    // Se a senha não foi modificada, saímos da função
    if (!this.isModified('password')) return;

    // Gera o salt e encripta a senha
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);

    // Em funções async, o Mongoose entende que terminou quando a função chega ao fim.
    // Não precisa (e nem deve) chamar next().
});

// Evita OverwriteModelError em reloads (testes, hot-reload)
module.exports = mongoose.models.User || mongoose.model('User', userSchema);