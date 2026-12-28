// Teste: ligar
// Responsabilidade: subir o ambiente inteiro com um comando: banco local, API e site.
// Depende de: mongodb-memory-server-core (só para baixar e ligar o MongoDB), Vite do front
//
//   npm start               o site como está no código, atualizando sozinho a cada mudança
//   npm run montado         o site montado, igual ao que vai para a produção (porta 5181)
//   npm run celular         também abre para o celular, na mesma rede Wi-Fi

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { fork } = require('child_process');
const { pathToFileURL } = require('url');
const { MongoMemoryServer } = require('mongodb-memory-server-core');
const { NOME_DO_BANCO, PORTAS, variaveisDaApi, variaveisDoSistema } = require('./ambiente.cjs');

const RAIZ = path.join(__dirname, '..');
const DADOS = path.join(__dirname, '.dados');
const montado = process.argv.includes('--montado');
const celular = process.argv.includes('--celular');

const ligarBanco = () => {
    const dbPath = path.join(DADOS, 'banco');
    fs.mkdirSync(dbPath, { recursive: true });
    return MongoMemoryServer.create({
        instance: { dbPath, port: PORTAS.banco, ip: '127.0.0.1', dbName: NOME_DO_BANCO, storageEngine: 'wiredTiger' },
        binary: { version: '7.0.24', downloadDir: path.join(__dirname, '.mongo') },
    });
};

let api = null;
const ligarApi = () => new Promise((resolver, falhar) => {
    api = fork(path.join(__dirname, 'servidor.cjs'), [], { cwd: __dirname, env: { ...variaveisDoSistema(), ...variaveisDaApi() } });
    api.once('message', resolver);
    api.once('exit', (codigo) => falhar(new Error(`A API de teste parou (código ${codigo}).`)));
});

const religarApi = () => {
    const subir = () => ligarApi().then(() => console.log('API de teste atualizada.'), (erro) => console.error(erro.message));
    api.removeAllListeners('exit');
    if (api.exitCode !== null) { subir(); return; }
    api.once('exit', subir);
    api.kill();
};

/** Mudou o código do back ou do próprio ambiente: sobe a API de novo. O banco continua o mesmo. */
const acompanharApi = () => {
    let espera = null;
    const aoMudar = (_, arquivo) => {
        if (!/\.c?js$/.test(arquivo || '') || /node_modules|\.test\.c?js$|ligar\.cjs$/.test(arquivo)) return;
        clearTimeout(espera);
        espera = setTimeout(religarApi, 400);
    };
    fs.watch(path.join(RAIZ, 'back', 'src'), { recursive: true }, aoMudar);
    fs.watch(__dirname, aoMudar);
};

/** A faixa só existe aqui: nada disto entra no código que vai para a produção. */
const faixaDeTeste = () => ({
    name: 'faixa-de-teste',
    transformIndexHtml: (html) => html
        .replace(/<title>.*<\/title>/, '<title>TESTE · Waltrix</title>')
        .replace('</body>', `${fs.readFileSync(path.join(__dirname, 'faixa.html'), 'utf8')}</body>`),
});

const ligarSite = async () => {
    const front = path.join(RAIZ, 'front');
    const vite = await import(pathToFileURL(require.resolve('vite', { paths: [front] })).href);
    // Vence o que estiver em front/.env: o site de teste só fala com a API de teste.
    process.env.VITE_API_URL = '/api';
    process.chdir(front);

    const port = montado ? PORTAS.siteMontado : PORTAS.site;
    const servidor = {
        port, strictPort: true, host: celular ? true : 'localhost', open: false,
        proxy: {
            '/api': {
                target: `http://127.0.0.1:${PORTAS.api}`, changeOrigin: true, secure: false,
                configure: (proxy) => proxy.on('proxyReq', (pedido) => pedido.setHeader('Origin', `http://localhost:${port}`)),
            },
        },
    };
    const comum = {
        root: front, configFile: path.join(front, 'vite.config.js'), cacheDir: path.join(DADOS, 'vite'), plugins: [faixaDeTeste()],
    };
    if (!montado) return (await vite.createServer({ ...comum, server: servidor })).listen();
    const build = { outDir: path.join(DADOS, 'site'), emptyOutDir: true };
    await vite.build({ ...comum, build, logLevel: 'warn' });
    return vite.preview({ ...comum, build, preview: servidor });
};

const enderecosDaRede = () => Object.values(os.networkInterfaces()).flat()
    .filter((i) => i.family === 'IPv4' && !i.internal).map((i) => i.address);

(async () => {
    console.log('Ligando o ambiente de teste...');
    const banco = await ligarBanco();
    const desligar = async () => { api?.removeAllListeners('exit'); api?.kill(); await banco.stop({ doCleanup: false }); process.exit(0); };
    process.once('SIGINT', desligar);
    process.once('SIGTERM', desligar);
    await ligarApi();
    acompanharApi();
    await ligarSite();

    const porta = montado ? PORTAS.siteMontado : PORTAS.site;
    console.log(`\nPronto. Dados inventados, nada sai deste computador.\n  Site    http://localhost:${porta}\n  Painel  http://localhost:${porta}/api/teste/`);
    if (celular) enderecosDaRede().forEach((ip) => console.log(`  Celular http://${ip}:${porta}`));
})().catch((erro) => { console.error(erro); api?.kill(); process.exit(1); });
