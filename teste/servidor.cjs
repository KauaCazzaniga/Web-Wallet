// Teste: servidor
// Responsabilidade: a API do Waltrix, a mesma que vai para a produção, ligada ao banco local, ao banco
//   simulado e a uma caixa de e-mail falsa. Também serve o painel em /api/teste.
// Depende de: ./ambiente, ./banco-falso, ./cenarios, back/src/server
//
// Quem inicia é o ligar.cjs, que entrega um ambiente sem nenhuma variável do computador.

'use strict';

const fs = require('fs');
const path = require('path');
const { ANA, BETO, ITENS, PORTAS, SENHA, bancoEhDeTeste, travarRede } = require('./ambiente.cjs');

const parar = (motivo) => { console.error(`Ambiente de teste não iniciado: ${motivo}`); process.exit(1); };
if (!bancoEhDeTeste(process.env.MONGODB_URI)) parar('o banco não é o de teste deste computador.');
if (fs.existsSync(path.join(process.cwd(), '.env'))) parar('há um arquivo .env na pasta teste. Ele não pode existir aqui.');

const barradas = travarRede();
const app = require('../back/src/server.js');
if (!bancoEhDeTeste(process.env.MONGODB_URI)) parar('o endereço do banco mudou ao carregar a API.');

const doBack = (nome) => require(require.resolve(nome, { paths: [path.join(__dirname, '../back/src')] }));
const express = doBack('express');
const jwt = doBack('jsonwebtoken');
const pluggyService = require('../back/src/services/pluggyService');
const User = require('../back/src/models/User');
const { criarPluggyFalsa } = require('./banco-falso.cjs');
const { estado, montarCenarios } = require('./cenarios.cjs');
const { bancoDeTeste, recomecar } = require('./semente.cjs');

pluggyService._deps.axios = criarPluggyFalsa(estado.ler);

const assinar = (id, prazo = '30d') => jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: prazo });
const cenarios = montarCenarios(assinar);
const pessoas = { ana: ANA, beto: BETO };

const responder = (acao) => async (req, res) => {
    try {
        res.json(await acao(req));
    } catch (erro) {
        if (!erro.publico) console.error(erro);
        res.status(erro.publico ? 409 : 500).json({ erro: erro.publico ? erro.message : `Falhou: ${erro.message}` });
    }
};

const painel = express.Router();
painel.use(express.json({ limit: '2mb' }));
painel.get('/', (req, res) => res.sendFile(path.join(__dirname, 'painel.html')));
painel.get('/situacao', responder(async () => {
    const db = await bancoDeTeste();
    const { extras, atraso, foraDoAr } = await estado.ler();
    return {
        contas: Object.values(pessoas).map(({ chave, name, email }) => ({ chave, name, email, senha: SENHA })),
        outroBanco: ITENS.betoNovo,
        extras: extras.length, atrasado: Object.keys(atraso).length > 0, foraDoAr, barradas,
        emails: await db.collection('teste_emails').find().sort({ em: -1 }).limit(20).toArray(),
    };
}));
painel.post('/entrar/:pessoa', responder(async (req) => {
    const user = await User.findOne({ email: pessoas[req.params.pessoa]?.email });
    return { user, token: assinar(user._id, req.query.vencida ? '-1s' : '30d') };
}));
painel.post('/cenario/:nome', responder(async (req) => ({ mensagem: await cenarios[req.params.nome](req.body) })));
// O endereço que a biblioteca de e-mail acha que é o Resend.
painel.post('/caixa/emails', responder(async (req) => {
    const { from, to, subject, html } = req.body;
    const db = await bancoDeTeste();
    const { insertedId } = await db.collection('teste_emails').insertOne({ from, to: [].concat(to), subject, html, em: new Date() });
    return { id: String(insertedId) };
}));

const fora = express();
fora.use('/api/teste', painel);
fora.use(app);

fora.listen(PORTAS.api, '127.0.0.1', async () => {
    try {
        const db = await bancoDeTeste();
        if (!await db.collection('users').countDocuments()) await recomecar(assinar);
        process.send?.('pronto');
    } catch (erro) {
        parar(erro.message);
    }
}).on('error', (erro) => parar(erro.message));
