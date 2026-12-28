// Teste: semente
// Responsabilidade: apagar o banco de teste e recriar a casa de Ana e Beto. Tudo que a tela permite fazer é
//   feito pela própria API, para os dados nascerem pelo mesmo caminho dos reais.
// Depende de: ./ambiente, ./banco-falso, models do back

'use strict';

const { ANA, BETO, ITENS, NOME_DO_BANCO, PORTAS, SENHA, ehLocal } = require('./ambiente.cjs');
const { diaEm, hojeCivil, somarDias, somarMeses } = require('./banco-falso.cjs');

const conectar = require('../back/src/config/database');
const User = require('../back/src/models/User');
const Espaco = require('../back/src/models/Espaco');
const Investment = require('../back/src/models/Investment');
const Lancamento = require('../back/src/models/Lancamento');
const Orcamento = require('../back/src/models/Orcamento');

const API = `http://127.0.0.1:${PORTAS.api}/api`;

const chamar = async (caminho, { method = 'GET', token, corpo } = {}) => {
    const resposta = await fetch(`${API}${caminho}`, {
        method,
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: corpo ? JSON.stringify(corpo) : undefined,
    });
    const dados = await resposta.json().catch(() => null);
    if (!resposta.ok) throw new Error(`${method} ${caminho}: ${resposta.status} ${dados?.erro || dados?.error || ''}`);
    return dados;
};

/** Última conferência antes de apagar: o banco aberto é mesmo o deste computador? */
const bancoDeTeste = async () => {
    const { connection } = await conectar();
    if (!ehLocal(connection.host) || connection.name !== NOME_DO_BANCO) {
        throw new Error('Este não é o banco de teste. Nada foi apagado.');
    }
    return connection.db;
};

const sincronizar = async (token) => {
    const { conexoes } = await chamar('/pluggy/status', { token });
    for (const { id } of conexoes) await chamar(`/pluggy/conexoes/${id}/sincronizar`, { method: 'POST', token });
};

/** @param {(id: string) => string} assinar - gera a sessão da pessoa */
const recomecar = async (assinar) => {
    const db = await bancoDeTeste();
    for (const { name } of await db.listCollections().toArray()) await db.collection(name).deleteMany({});

    const hoje = hojeCivil();
    const mes = hoje.slice(0, 7);
    const [ana, beto] = await Promise.all([ANA, BETO].map((p) =>
        User.create({ name: p.name, email: p.email, password: SENHA, emailVerified: true })));
    await Espaco.create({ membros: [ana._id, beto._id] });
    const sessao = { ana: assinar(ana._id), beto: assinar(beto._id) };

    const [cdb] = await Investment.create([
        { usuario_id: ana._id, tipo: 'CDB', nome: 'CDB Exemplo', taxa: '110% CDI', valor: 3000, saldoBase: 2400, rendimento: 184.2, rendimentoLiquido: 151, mesInicio: somarMeses(mes, -5) },
        { usuario_id: beto._id, tipo: 'Tesouro', nome: 'Tesouro Exemplo', taxa: 'Selic', valor: 1500, saldoBase: 1500, rendimento: 61.4, rendimentoLiquido: 49, mesInicio: somarMeses(mes, -4) },
    ]);
    await Lancamento.create([-2, -1, 0].map((n) => {
        const dia = diaEm(somarMeses(mes, n), 6);
        return {
            usuario_id: ana._id, origem: 'manual', data_hora: new Date(`${dia > hoje ? hoje : dia}T00:00:00.000Z`), competencia: somarMeses(mes, n),
            tipo: 'transferencia', direcao: 'saida', valor: 200, categoria: 'Investimentos', descricao: 'Aporte CDB Exemplo',
            investimentoRef: { destinoTipo: 'ativo', destinoId: cdb._id },
        };
    }));
    await Orcamento.create([-1, 0].map((n) => ({
        usuario_id: ana._id, competencia: somarMeses(mes, n),
        limites: Object.entries({ __total__: 6500, Alimentação: 1100, Transporte: 400, Lazer: 300 }).map(([categoria, valor]) => ({ categoria, valor })),
    })));

    const criar = (token, caminho, itens) => Promise.all(itens.map((corpo) => chamar(caminho, { method: 'POST', token, corpo })));
    const mesQueVem = somarMeses(mes, 1);
    await criar(sessao.ana, '/categorias', [{ nome: 'Horta', icone: '🌱' }]);
    await criar(sessao.ana, '/subscriptions', [
        { nome: 'Netflix', categoria: 'Assinaturas Online', valor: 44.9, billing_cycle: 'mensal', next_charge_date: diaEm(mesQueVem, 14), payment_method: 'Cartão' },
        // Nome que é pedaço de "MAXI MERCADO": serve para conferir se o app confunde as duas coisas.
        { nome: 'Max', categoria: 'Assinaturas Online', valor: 29.9, billing_cycle: 'mensal', next_charge_date: diaEm(mes, 30), payment_method: 'Cartão' },
        // Só começa daqui a dois meses: não pode descontar deste mês.
        { nome: 'Curso de inglês', categoria: 'Educação', valor: 180, billing_cycle: 'mensal', next_charge_date: diaEm(somarMeses(mes, 2), 10), payment_method: 'Boleto' },
    ]);
    await criar(sessao.beto, '/subscriptions', [
        { nome: 'Spotify', categoria: 'Assinaturas Online', valor: 31.9, billing_cycle: 'mensal', next_charge_date: diaEm(mesQueVem, 13), payment_method: 'Cartão' },
        // Anual que cai no mesmo mês, mas do ano que vem.
        { nome: 'Domínio do site', categoria: 'Assinaturas Online', valor: 240, billing_cycle: 'anual', next_charge_date: diaEm(somarMeses(mes, 12), 27), payment_method: 'Cartão' },
    ]);
    await criar(sessao.ana, '/vencimentos', [
        { titulo: 'Aluguel', valor: 1850, data: diaEm(somarMeses(mes, -2), 5), repeticao: 'mensal', avisos: [3, 1, 0] },
        { titulo: 'Condomínio', valor: 430, data: somarDias(hoje, 1), repeticao: 'mensal', avisos: [1, 0] },
        { titulo: 'Conta de luz', valor: null, data: hoje, repeticao: 'mensal', avisos: [1, 0] },
    ]);
    await criar(sessao.beto, '/vencimentos', [
        { titulo: 'IPVA do carro', valor: 980, data: somarDias(hoje, -1), repeticao: 'unica', avisos: [1, 0] },
        { titulo: 'Dentista', valor: 220, data: somarDias(hoje, 7), repeticao: 'unica', avisos: [3, 1] },
    ]);
    const gasto = (dias, valor, categoria, descricao) => {
        const dia = somarDias(hoje, -dias);
        return { competencia: dia.slice(0, 7), data_hora: dia, tipo: 'despesa', valor, categoria, descricao };
    };
    await criar(sessao.ana, '/wallet/transacao', [gasto(2, 86.4, 'Alimentação', 'Feira da rua')]);
    await criar(sessao.beto, '/wallet/transacao', [gasto(3, 45, 'Lazer', 'Futebol com a turma')]);

    await chamar('/pluggy/credenciais', {
        method: 'PUT', token: sessao.beto, corpo: { clientId: BETO.clientId, clientSecret: BETO.clientSecret, itemIds: [ITENS.beto] },
    });
    // Em sequência: a trava do espaço só deixa uma pessoa sincronizar por vez (EC-9).
    await sincronizar(sessao.ana);
    await sincronizar(sessao.beto);
};

module.exports = { bancoDeTeste, chamar, recomecar, sincronizar };
