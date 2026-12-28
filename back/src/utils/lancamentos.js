// Util: lancamentos
// Responsabilidade: regras puras do ledger: dia civil e competência, coerência entre tipo e
//   direção, totais do mês e contribuição para o saldo de um cofrinho.
// Depende de: utils/validators

'use strict';

const { sanitizarValor } = require('./validators');

const FUSO = 'America/Sao_Paulo';
const CATEGORIA_INVESTIMENTOS = 'Investimentos';
const CATEGORIA_TRANSFERENCIA = 'Transferência';

const formatadorDia = new Intl.DateTimeFormat('en-CA', {
    timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit',
});

/**
 * Dia civil "YYYY-MM-DD" em São Paulo.
 *
 * Data sem hora ("2026-05-25", ou meia-noite UTC exata, que é como ela chega depois de passar
 * por Date) já É o dia civil. Convertê-la de fuso jogaria o dia 1º para o mês anterior.
 *
 * @param {string|Date} valor
 * @returns {string|null}
 */
const diaCivil = (valor) => {
    if (valor == null || valor === '') return null;
    if (typeof valor === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(valor)) {
        const data = new Date(`${valor}T00:00:00.000Z`);
        return Number.isNaN(data.getTime()) || data.toISOString().slice(0, 10) !== valor ? null : valor;
    }
    const data = new Date(valor);
    if (Number.isNaN(data.getTime())) return null;
    if (data.getTime() % 86400000 === 0) return data.toISOString().slice(0, 10);
    return formatadorDia.format(data);
};

/** "YYYY-MM-DD" → Date na meia-noite UTC. */
const dataDoDia = (dia) => new Date(`${dia}T00:00:00.000Z`);

/** Competência "YYYY-MM" de uma data, em São Paulo. */
const competenciaDe = (valor) => {
    const dia = diaCivil(valor);
    return dia ? dia.slice(0, 7) : null;
};

/**
 * Soma meses a um dia civil sem estourar o fim do mês: 31/jan + 1 = 28/fev.
 * @param {string} dia "YYYY-MM-DD"
 * @param {number} meses
 * @returns {string} "YYYY-MM-DD"
 */
const somarMeses = (dia, meses) => {
    const [ano, mes, d] = dia.split('-').map(Number);
    const ultimoDia = new Date(Date.UTC(ano, mes - 1 + meses + 1, 0)).getUTCDate();
    return new Date(Date.UTC(ano, mes - 1 + meses, Math.min(d, ultimoDia))).toISOString().slice(0, 10);
};

/**
 * Dia de um lançamento criado sem data: hoje, ou o mesmo dia dentro da competência pedida.
 * @returns {string}
 */
const diaNaCompetencia = (competencia, agora = new Date()) => {
    const hoje = diaCivil(agora);
    const [anoA, mesA] = hoje.split('-').map(Number);
    const [anoB, mesB] = competencia.split('-').map(Number);
    return somarMeses(hoje, (anoB - anoA) * 12 + (mesB - mesA));
};

const tipoDaDirecao = (direcao) => (direcao === 'entrada' ? 'receita' : 'despesa');
const direcaoDoTipo = (tipo) => (tipo === 'receita' ? 'entrada' : 'saida');

/**
 * Tipo de um movimento do banco que não é transferência. No cartão, e no que o banco chama de devolução, não
 * existe receita: o que entra é uma despesa com direção de entrada (RP-20).
 */
const tipoDoBanco = (direcao, abateGasto) => (abateGasto ? 'despesa' : tipoDaDirecao(direcao));

/**
 * RP-20: quanto um lançamento pesa nas despesas, com sinal. Estorno e devolução abatem. Toda soma de
 * gasto passa por aqui; a regra gêmea do frontend é `utils/movimentos.valorComoDespesa`.
 */
const valorComoDespesa = ({ tipo, direcao, valor }) => {
    if (tipo !== 'despesa') return 0;
    return direcao === 'entrada' ? -Number(valor) : Number(valor);
};

/** Categorias que por definição são movimentação de patrimônio, não consumo (RP-10). */
const ehCategoriaDeTransferencia = (categoria) =>
    categoria === CATEGORIA_INVESTIMENTOS || categoria === CATEGORIA_TRANSFERENCIA;

/**
 * RP-10: entrada manual com categoria de transferência é gravada como transferência, com a
 * direção derivada do tipo informado. Despesa que entra é a devolução de um gasto (RP-20).
 */
const normalizarMovimento = ({ tipo, categoria, direcao }) => {
    if (ehCategoriaDeTransferencia(categoria)) return { tipo: 'transferencia', direcao: direcaoDoTipo(tipo) };
    return { tipo, direcao: tipo === 'despesa' && direcao === 'entrada' ? 'entrada' : direcaoDoTipo(tipo) };
};

/**
 * Tipo, direção e categoria resultantes de uma edição do usuário.
 *
 * - `transferencia` mantém a direção atual, a menos que outra seja pedida.
 * - Sair de transferência deriva o tipo da direção: o dinheiro entrou ou saiu, e isso é fato.
 * - Sem trocar o tipo, a direção fica: editar a categoria de um estorno não o transforma em gasto.
 * - Despesa com direção pedida é a pessoa marcando, ou desmarcando, a devolução de um gasto (RP-20). No que veio
 *   do banco o sentido do dinheiro é fato: só vale se for o que já é.
 * - Categoria de transferência leva o tipo junto (RP-10), exceto quando o usuário pede só para
 *   deixar de ser transferência: aí é a categoria que muda, para a sugerida.
 * - Vinculado a um destino é sempre transferência; virar despesa contaria o aporte como gasto.
 *
 * @param {{ tipo, direcao, categoria, origem, categoriaEditada, investimentoRef, bruto }} atual
 * @param {{ tipo?: string, direcao?: string, categoria?: string }} pedido
 * @param {() => string} sugerir - categoria sugerida para quando a de transferência não serve mais
 * @returns {{ tipo: string, direcao: string, categoria: string }}
 */
const resolverEdicaoDeTipo = (atual, pedido, sugerir) => {
    const eraTransferencia = atual.tipo === 'transferencia';
    const categoriaMudou = pedido.categoria !== undefined && pedido.categoria !== atual.categoria;
    const pediuSair = eraTransferencia && (pedido.tipo === 'receita' || pedido.tipo === 'despesa');

    let tipo = pedido.tipo ?? atual.tipo;
    let { direcao } = atual;
    let categoria = pedido.categoria ?? atual.categoria;

    const direcaoValida = atual.origem !== 'pluggy' || pedido.direcao === atual.direcao;
    if (pedido.tipo === 'despesa' && pedido.direcao && direcaoValida) direcao = pedido.direcao;
    // `bruto.fatura` só existe em lançamento de cartão.
    else if (pediuSair) tipo = tipoDoBanco(direcao, Boolean(atual.bruto?.fatura));
    else if (tipo === 'transferencia') direcao = pedido.direcao ?? direcao;
    else if (atual.bruto?.fatura) tipo = 'despesa'; // no cartão não existe receita
    else if (tipo !== atual.tipo) direcao = direcaoDoTipo(tipo);

    if (atual.investimentoRef?.destinoId) {
        tipo = 'transferencia';
    } else if (ehCategoriaDeTransferencia(categoria)) {
        if (pediuSair && !categoriaMudou) categoria = sugerir();
        else tipo = 'transferencia';
    } else if (tipo === 'transferencia' && !eraTransferencia && !categoriaMudou
        && atual.origem === 'pluggy' && !atual.categoriaEditada) {
        categoria = CATEGORIA_TRANSFERENCIA;
    }
    return { tipo, direcao, categoria };
};

/** RP-9 e RP-20: totais do mês. Transferência não entra, estorno abate; não há saldo encadeado. */
const calcularResumo = (lancamentos) => {
    let receitas = 0;
    let despesas = 0;
    for (const lancamento of lancamentos) {
        if (lancamento.tipo === 'receita') receitas += Number(lancamento.valor);
        despesas += valorComoDespesa(lancamento);
    }
    const resultado = sanitizarValor(receitas - despesas);
    return {
        saldo_inicial: 0,
        total_receitas: sanitizarValor(receitas),
        total_despesas: sanitizarValor(despesas),
        resultado,
        saldo_atual: resultado,
    };
};

/** RP-11: saída do caixa entra no destino (+); entrada no caixa é saque (−). */
const contribuicao = ({ direcao, valor }) => (direcao === 'saida' ? Number(valor) : -Number(valor));

module.exports = {
    CATEGORIA_INVESTIMENTOS,
    CATEGORIA_TRANSFERENCIA,
    diaCivil,
    dataDoDia,
    competenciaDe,
    somarMeses,
    diaNaCompetencia,
    tipoDaDirecao,
    direcaoDoTipo,
    tipoDoBanco,
    valorComoDespesa,
    ehCategoriaDeTransferencia,
    normalizarMovimento,
    resolverEdicaoDeTipo,
    calcularResumo,
    contribuicao,
};
