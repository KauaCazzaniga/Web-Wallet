require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const logger = require('./config/logger');

const app = express();

// Na Vercel, só o último IP de X-Forwarded-For é confiável: quem o escreve é a borda dela. Sem isto
// todos os visitantes caem no mesmo balde dos limites por IP. Fora de lá não confia em nada, senão
// qualquer um forjaria o cabeçalho para fugir do limite.
if (process.env.VERCEL) app.set('trust proxy', 1);

// --- 2. MIDDLEWARES GLOBAIS ---
app.use(helmet({
    crossOriginResourcePolicy: { policy: 'same-site' },
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],
            scriptSrc:  ["'self'"],
            styleSrc:   ["'self'"],
            imgSrc:     ["'self'", 'data:'],
            connectSrc: ["'self'"],
            frameSrc:   ["'none'"],
            objectSrc:  ["'none'"],
        },
    },
}));

const defaultAllowedOrigins = [
    'http://localhost:5173',
    'http://localhost:3000',
    'https://www.waltrix.com.br',
    'https://waltrix.com.br',
    'https://web-wallet-orcin.vercel.app',
];

const envAllowedOrigins = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

const allowedOrigins = [...new Set([...defaultAllowedOrigins, ...envAllowedOrigins])];

const corsOptions = {
    origin: (origin, callback) => {
        // Permite requisições sem origin (ex: curl, Postman, mobile)
        if (!origin || allowedOrigins.includes(origin)) {
            return callback(null, true);
        }
        callback(new Error(`Origem bloqueada pelo CORS: ${origin}`));
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
    optionsSuccessStatus: 204,
};

app.use(cors(corsOptions));
app.use(express.json());

// --- 3. ROTA DE TESTE (Health Check) ---
app.get('/', (req, res) => {
    res.json({
        status: 'Online',
        mensagem: 'API da Web-Wallet rodando com sucesso!',
        timestamp: new Date().toISOString() // Bom para monitoramento de uptime
    });
});

// --- 4. DEFINIÇÃO DAS ROTAS (API) ---
app.use('/api/auth',          require('./routes/authRoutes'));
app.use('/api/wallet',        require('./routes/walletRoutes'));
app.use('/api/ai',            require('./routes/aiRoutes'));
app.use('/api/investments',   require('./routes/investmentRoutes'));
app.use('/api/subscriptions', require('./routes/subscriptionRoutes'));
app.use('/api/pluggy',        require('./routes/pluggyRoutes'));
app.use('/api/contas',        require('./routes/contaRoutes'));
app.use('/api/espaco',        require('./routes/espacoRoutes'));
app.use('/api/categorias',    require('./routes/categoriaRoutes'));
app.use('/api/regras-categoria', require('./routes/regraCategoriaRoutes'));
app.use('/api/vencimentos',   require('./routes/vencimentoRoutes'));
app.use('/api/calendario',    require('./routes/calendarioRoutes'));
app.use('/api/avisos',        require('./routes/avisoRoutes'));

// --- 5. MIDDLEWARE DE TRATAMENTO DE ERRO (O "Pulo do Gato" de Infra) ---
// Se alguma rota der erro interno, este middleware captura e responde em JSON
// Evitando que o servidor mande aquele HTML de erro padrão do Express
app.use((err, req, res, next) => {
    // A mensagem do parser cita um trecho do corpo, que pode ser senha ou segredo: não logar nem devolver.
    if (err.type === 'entity.parse.failed') return res.status(400).json({ erro: 'Corpo da requisição inválido.' });

    logger.error(`[SERVER ERROR] ${req.method} ${req.path} — ${err.message}`, { stack: err.stack });

    res.status(500).json({
        error: 'Erro interno no servidor',
        mensagem: err.message
    });
});

// --- 6. ROTA 404 (Endpoint não encontrado) ---
app.use((req, res) => {
    res.status(404).json({ error: 'Endpoint não encontrado. Verifique a URL e o método (GET/POST).' });
});

// --- 7. MIGRAÇÃO DE CATEGORIAS (idempotente) ---
async function runMigrations() {
    try {
        const connectDB = require('./config/database');
        const Wallet = require('./models/Wallet');
        const Goal = require('./models/Goal');
        const Investment = require('./models/Investment');
        await connectDB();

        const [r1, r2] = await Promise.all([
            Wallet.updateMany(
                { 'transacoes.categoria': 'gastos_fixos.streaming' },
                { $set: { 'transacoes.$[elem].categoria': 'assinaturas.outros' } },
                { arrayFilters: [{ 'elem.categoria': 'gastos_fixos.streaming' }] },
            ),
            Wallet.updateMany(
                { 'transacoes.categoria': 'gastos_fixos.assinaturasIA' },
                { $set: { 'transacoes.$[elem].categoria': 'assinaturas.chatgptplus' } },
                { arrayFilters: [{ 'elem.categoria': 'gastos_fixos.assinaturasIA' }] },
            ),
        ]);

        const total = r1.modifiedCount + r2.modifiedCount;
        if (total > 0) {
            logger.info(`Migration: ${r1.modifiedCount} streaming + ${r2.modifiedCount} assinaturasIA remapeadas.`);
        }

        // --- Migração saldoBase (idempotente) ---
        // Congela o saldo que cada cofrinho/ativo já tinha antes da feature de
        // roteamento de aportes. Guarda { saldoBase: { $exists: false } } garante
        // que rodar repetidas vezes é seguro (só escreve quando o campo está ausente).
        // Transações legadas 'Investimentos' sem investimentoRef NÃO são tocadas
        // (preservadas como histórico genérico; ainda contam em totalInvestido).
        const [g, i] = await Promise.all([
            Goal.updateMany(
                { saldoBase: { $exists: false } },
                [{ $set: { saldoBase: '$valorAtual' } }],
            ),
            Investment.updateMany(
                { saldoBase: { $exists: false } },
                [{ $set: { saldoBase: '$valor' } }],
            ),
        ]);

        const totalSaldoBase = g.modifiedCount + i.modifiedCount;
        if (totalSaldoBase > 0) {
            logger.info(`Migration: saldoBase definido em ${g.modifiedCount} cofrinhos + ${i.modifiedCount} ativos.`);
        }

        // --- Reparo saldoBase de ativos criados via POST /investments (idempotente) ---
        // Ativos criados pelo formulário nasciam com `valor` preenchido e `saldoBase` no
        // default 0, quebrando a projeção `valor = saldoBase + Σ aportes`: o primeiro
        // recalcularSaldoDestino zerava o valor inicial. Reconstrói o saldo pré-existente
        // como `valor − Σ contribuições vinculadas`.
        //
        // Guarda de idempotência dupla: só considera `{ saldoBase: 0, valor > 0 }` e só
        // escreve quando a diferença é positiva. Ativos criados na hora pelo roteamento de
        // aportes (saldoBase 0 legítimo, valor === Σ) resultam em diferença 0 e são ignorados;
        // depois do reparo o saldoBase deixa de ser 0 e o documento sai do filtro.
        // Consulta barata primeiro: sem candidatos, nada de varrer as carteiras. Depois do
        // reparo o filtro fica vazio, então o custo em regime permanente é uma query só.
        const candidatos = await Investment.find({ saldoBase: 0, valor: { $gt: 0 } })
            .select('_id valor')
            .lean();

        if (candidatos.length === 0) return;

        const idsCandidatos = candidatos.map((a) => a._id);

        const contribuicoesPorAtivo = await Wallet.aggregate([
            { $unwind: '$transacoes' },
            {
                $match: {
                    'transacoes.deletadoEm': { $in: [null, undefined] },
                    'transacoes.investimentoRef.destinoTipo': 'ativo',
                    'transacoes.investimentoRef.destinoId': { $in: idsCandidatos },
                },
            },
            {
                $group: {
                    _id: '$transacoes.investimentoRef.destinoId',
                    // Sinal §3.1: despesa entra no destino (+), receita é saque (−).
                    soma: {
                        $sum: {
                            $cond: [
                                { $eq: ['$transacoes.tipo', 'despesa'] },
                                '$transacoes.valor',
                                { $multiply: ['$transacoes.valor', -1] },
                            ],
                        },
                    },
                },
            },
        ]);

        const somaPorAtivo = new Map(
            contribuicoesPorAtivo.map((c) => [String(c._id), Number(c.soma) || 0]),
        );

        const { saldoBaseReparado } = require('./utils/validators');

        const reparos = [];
        for (const ativo of candidatos) {
            const soma = somaPorAtivo.get(String(ativo._id)) || 0;
            const base = saldoBaseReparado(ativo.valor, soma);
            if (base > 0) {
                reparos.push({ updateOne: { filter: { _id: ativo._id }, update: { $set: { saldoBase: base } } } });
            }
        }

        if (reparos.length > 0) {
            const r = await Investment.bulkWrite(reparos);
            logger.info(`Migration: saldoBase reparado em ${r.modifiedCount} ativos criados via formulário.`);
        }
    } catch (err) {
        logger.error(`Migration falhou: ${err.message}`);
    }
}

// --- 8. INICIALIZAÇÃO DO SERVIDOR ---
if (require.main === module) {
    const PORT = process.env.PORT || 3000;
    app.listen(PORT, () => {
        logger.info(`Servidor iniciado na porta ${PORT}`);
        logger.info(`Infraestrutura: CORS, JSON e ErrorHandler ativos.`);
        runMigrations();
    });
} else if (process.env.NODE_ENV !== 'test') {
    // Em produção (Vercel) o app é IMPORTADO como handler serverless, não executado como
    // main — o `require.main === module` acima é falso e as migrações nunca rodariam.
    // Dispara uma vez por cold start, sem await: `runMigrations` já é idempotente, engole
    // os próprios erros e sai cedo quando não há nada a fazer, então não atrasa nem
    // derruba a primeira requisição da instância.
    runMigrations();
}

module.exports = app;
