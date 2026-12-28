// Util: mes
// Responsabilidade: as contas da tela Mês. Quanto ainda dá para gastar, o que ainda vai cair, o que é
//   da casa e o que é de cada pessoa, e o gasto por categoria.
// Depende de: dashboard/dashboardUtils (regras do orçamento), utils/movimentos, utils/transaction,
//   utils/vencimentos, constants/gastosFixos

import {
  LIMITE_DO_MES, ehCategoriaDeGasto, limitesOrcaveis, resolveCatDisplay, somarDespesasOrcaveis,
} from '../components/dashboard/dashboardUtils';
import { GASTOS_FIXOS_PREFIX } from '../constants/gastosFixos';
import { ehDespesa, valorComoDespesa } from './movimentos';
import { dataCivil } from './transaction';
import { cobrancasEntre, diasEntre, limitesDoMes, recadosDoMes, resumirMural } from './vencimentos';

const centavos = (v) => Math.round((Number(v) || 0) * 100) / 100;
const soma = (lista) => centavos(lista.reduce((total, v) => total + v, 0));
const ultimoDiaDoMes = (mes) => { const [a, m] = mes.split('-').map(Number); return new Date(a, m, 0).getDate(); };

/** Banco e loja demoram a lançar: por este tempo a cobrança vencida ainda é esperada. */
export const DIAS_DE_TOLERANCIA = 5;

const ehGasto = (t) => ehDespesa(t) && ehCategoriaDeGasto(t.categoria);

// ── Limite ──────────────────────────────────────────────────────────────────

/**
 * O limite do mês é um valor único da casa. Sem ele, vale a soma dos limites por categoria.
 * @returns {number|null} null quando a casa não definiu nenhum
 */
export const limiteDaCasa = (limites) => {
  const unico = Number(limites?.[LIMITE_DO_MES]) || 0;
  return unico || soma(Object.values(limitesOrcaveis(limites))) || null;
};

// ── O que ainda vai cair ────────────────────────────────────────────────────

const palavras = (texto) => String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[a-z0-9]+/g) || [];

/** Até este tamanho, o nome só vale como palavra inteira: "Max" não pode achar "Maxi Mercado". */
const NOME_CURTO = 6;

/** O nome aparece no texto, a partir do começo de uma palavra? O banco às vezes junta tudo: "PG *MUSICABOA". */
const temNome = (texto, nome) => {
  const procurado = palavras(nome).join('');
  if (procurado.length < 3) return false;
  const doTexto = palavras(texto);
  return doTexto.some((_, i) => {
    const resto = doTexto.slice(i);
    if (procurado.length > NOME_CURTO) return resto.join('').startsWith(procurado);
    return resto.some((__, j) => resto.slice(0, j + 1).join('') === procurado);
  });
};

/** Reajuste e câmbio mudam o valor, mas não o dobram: outra compra na mesma loja não é a assinatura. */
const valorProximo = (t, assinatura) => Math.abs(Number(t.valor) - Number(assinatura.valor)) <= Number(assinatura.valor) / 2;

/** O lançamento é a cobrança desta assinatura? Pelo nome ou, se o banco usa outro, por valor e data. */
const ehCobrancaDe = (assinatura, dia) => {
  return (t) => {
    if (temNome(t.descricao, assinatura.nome) && valorProximo(t, assinatura)) return true;
    const data = dataCivil(t.data_hora);
    return centavos(t.valor) === centavos(assinatura.valor) && Boolean(data)
      && Math.abs(diasEntre(dia, data)) <= DIAS_DE_TOLERANCIA;
  };
};

/**
 * Assinaturas ativas que ainda vão cair neste mês. A que já caiu está nos gastos e não entra de novo.
 * @param {object} p
 * @param {object[]} p.assinaturas
 * @param {object[]} p.transacoes - do mês
 * @param {string} p.mes  - "YYYY-MM"
 * @param {string} p.hoje - "YYYY-MM-DD"
 * @returns {Array<{ id, nome, valor, dia, usuario_id }>} por dia
 */
export const assinaturasPrevistas = ({ assinaturas, transacoes, mes, hoje }) => {
  if (mes !== hoje.slice(0, 7)) return [];
  const { de, ate } = limitesDoMes(mes);
  // Estorno devolve dinheiro: não é cobrança.
  const livres = (transacoes || []).filter((t) => ehGasto(t) && t.direcao !== 'entrada');
  const previstas = [];
  const candidatas = (assinaturas || []).filter((a) => a.status === 'ativo')
    .flatMap((a) => cobrancasEntre(a, de, ate).map((dia) => ({ a, dia })));

  for (const { a, dia } of candidatas) {
    // Cada lançamento paga uma assinatura só: duas do mesmo valor não somem com uma cobrança.
    const cobranca = livres.findIndex(ehCobrancaDe(a, dia));
    if (cobranca >= 0) { livres.splice(cobranca, 1); continue; }
    if (diasEntre(dia, hoje) <= DIAS_DE_TOLERANCIA) previstas.push({ id: a._id, nome: a.nome, valor: centavos(a.valor), dia, usuario_id: a.usuario_id });
  }
  return previstas.sort((x, y) => x.dia.localeCompare(y.dia));
};

/**
 * Quanto ainda dá para gastar: limite da casa, menos o que já saiu, menos o que ainda vai cair.
 * @returns {{ limite: number|null, gasto: number, previsto: number, resta: number|null,
 *   diasRestantes: number, porDia: number|null, ultimoDia: string }} `resta` negativo é estouro;
 *   `porDia` só no mês atual e com algo sobrando
 */
export const quantoDaParaGastar = ({ transacoes, limites, previstas = [], mes, hoje }) => {
  const limite = limiteDaCasa(limites);
  const gasto = centavos(somarDespesasOrcaveis(transacoes));
  const previsto = soma(previstas.map((p) => p.valor));
  const resta = limite === null ? null : centavos(limite - gasto - previsto);
  const ultimoDia = `${mes}-${ultimoDiaDoMes(mes)}`;
  const diasRestantes = mes === hoje.slice(0, 7) ? diasEntre(hoje, ultimoDia) + 1 : 0;
  return {
    limite, gasto, previsto, resta, ultimoDia, diasRestantes,
    // Para baixo: gastar isso todo dia nunca pode passar do que resta.
    porDia: resta > 0 && diasRestantes ? Math.floor((resta / diasRestantes) * 100) / 100 : null,
  };
};

/**
 * Quanto sobra se as contas do mural que ainda não foram marcadas como pagas forem reservadas. É uma leitura à
 * parte: vencimento é lembrete (CV-1), então não muda o quanto dá para gastar.
 * @param {{ resta: number|null, vencimentos: object[]|null, mes: string, hoje: string }} p
 * @returns {{ reservado: number, sobra: number, semValor: number }|null} null sem limite, fora do mês atual ou
 *   sem conta com valor em aberto
 */
export const reservarMural = ({ resta, vencimentos, mes, hoje }) => {
  if (resta === null || !vencimentos || mes !== hoje.slice(0, 7)) return null;
  const { valor, semValor } = resumirMural(recadosDoMes(vencimentos, mes, hoje));
  return valor > 0 ? { reservado: valor, sobra: centavos(resta - valor), semValor } : null;
};

// ── De quem é ───────────────────────────────────────────────────────────────

const contasConjuntas = (contas) => new Set((contas || []).filter((c) => c.conjunta).map((c) => String(c._id)));

/**
 * O que é da casa: gasto fixo, categoria Casa e tudo que sai de conta conjunta. O resto é de quem pagou.
 * @returns {(transacao: object) => boolean}
 */
export const montarEhDaCasa = (contas) => {
  const conjuntas = contasConjuntas(contas);
  return (t) => String(t.categoria || '').startsWith(GASTOS_FIXOS_PREFIX) || t.categoria === 'Casa'
    || conjuntas.has(String(t.contaId));
};

/** Filtro por pessoa. Conta conjunta é das duas (EC-5). Sem pessoa, passa tudo. */
export const montarEhDe = (pessoaId, contas) => {
  const conjuntas = contasConjuntas(contas);
  return (item) => !pessoaId || String(item.usuario_id) === pessoaId
    || conjuntas.has(String(item.contaId ?? item._id));
};

/**
 * Divide os gastos entre a casa e cada pessoa. A soma das partes é sempre o total gasto.
 * @returns {{ total: number, casa: number, so: Record<string, number>, pago: Record<string, number> }}
 *   `so`: o que cada uma gastou fora da casa; `pago`: tudo que saiu das contas dela
 */
export const dividirGastos = ({ transacoes, contas, pessoas }) => {
  const ehDaCasa = montarEhDaCasa(contas);
  const zeros = () => Object.fromEntries(pessoas.map((p) => [p.id, 0]));
  const [so, pago] = [zeros(), zeros()];
  let casa = 0;
  let total = 0;
  (transacoes || []).filter(ehGasto).forEach((t) => {
    const valor = valorComoDespesa(t);
    // Sem dono conhecido, é da primeira pessoa: sumir com o valor quebraria o total.
    const dono = String(t.usuario_id) in pago ? String(t.usuario_id) : pessoas[0]?.id;
    total += valor;
    pago[dono] += valor;
    if (ehDaCasa(t)) casa += valor; else so[dono] += valor;
  });
  const arredondar = (mapa) => Object.fromEntries(Object.entries(mapa).map(([k, v]) => [k, centavos(v)]));
  return { total: centavos(total), casa: centavos(casa), so: arredondar(so), pago: arredondar(pago) };
};

// ── Categorias ──────────────────────────────────────────────────────────────

export const GRUPO_FIXAS = 'gastos_fixos';
export const GRUPO_OUTRAS = 'outras';
const RENDA = ['Salário', 'Receita'];

/**
 * Categoria → linha da tela. Contas fixas viram uma linha só; categoria oculta, ou de renda usada em um
 * gasto, vai para "Outras categorias", para a soma das linhas continuar sendo o total.
 */
export const grupoDaCategoria = (categoria, ocultas = []) => {
  const nome = String(categoria || 'Outros');
  if (nome.startsWith(GASTOS_FIXOS_PREFIX)) return GRUPO_FIXAS;
  if (nome.startsWith('assinaturas.')) return 'Assinaturas Online';
  return ocultas.includes(nome) || RENDA.includes(nome) ? GRUPO_OUTRAS : nome;
};

export const nomeDoGrupo = (chave) => ({
  [GRUPO_FIXAS]: 'Contas fixas', [GRUPO_OUTRAS]: 'Outras categorias', 'Assinaturas Online': 'Assinaturas',
}[chave] || resolveCatDisplay(chave).label);

/**
 * Gasto do mês por categoria, dividido por pessoa.
 * @param {object} p
 * @param {object[]} p.transacoes - já filtradas por pessoa, se for o caso
 * @param {Record<string, number>|null} [p.limites] - null para não comparar: o limite é da casa
 * @param {string[]} [p.ocultas]
 * @returns {Array<{ chave, nome, gasto, porPessoa: Record<string, number>, limite: number|null,
 *   resta: number|null }>} do maior gasto para o menor; sem gasto só aparece quem tem limite
 */
export const montarCategorias = ({ transacoes, limites = null, ocultas = [] }) => {
  const linhas = new Map();
  const linha = (categoria) => {
    const chave = grupoDaCategoria(categoria, ocultas);
    if (!linhas.has(chave)) linhas.set(chave, { chave, nome: nomeDoGrupo(chave), gasto: 0, porPessoa: {}, limite: 0 });
    return linhas.get(chave);
  };
  (transacoes || []).filter(ehGasto).forEach((t) => {
    const l = linha(t.categoria);
    const valor = valorComoDespesa(t);
    l.gasto += valor;
    l.porPessoa[t.usuario_id] = (l.porPessoa[t.usuario_id] || 0) + valor;
  });
  Object.entries(limitesOrcaveis(limites)).forEach(([categoria, valor]) => { linha(categoria).limite += valor; });

  return [...linhas.values()]
    .map((l) => {
      const gasto = centavos(l.gasto);
      const limite = centavos(l.limite) || null;
      return { ...l, gasto, limite, resta: limite === null ? null : centavos(limite - gasto) };
    })
    .filter((l) => l.gasto !== 0 || l.limite)
    .sort((x, y) => y.gasto - x.gasto || x.nome.localeCompare(y.nome, 'pt-BR'));
};

// ── Meses ───────────────────────────────────────────────────────────────────

/** "YYYY-MM" deslocado em `n` meses. */
export const somarMeses = (mes, n) => {
  const [a, m] = mes.split('-').map(Number);
  const d = new Date(a, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

/** "dezembro", com o ano só quando não é o de hoje. */
export const nomeDoMes = (mes, hoje) => {
  const [a, m] = mes.split('-').map(Number);
  const nome = new Date(a, m - 1, 1).toLocaleDateString('pt-BR', { month: 'long' });
  return mes.slice(0, 4) === hoje.slice(0, 4) ? nome : `${nome} de ${a}`;
};

/**
 * Meses oferecidos no seletor. Mês à frente só aparece se já tem parcela a vencer.
 * @param {{ mes: string, meses: string[], hoje: string }} p - `meses`: os que têm lançamento
 * @returns {{ passados: string[], futuros: string[], anterior: string, proximo: string|null }}
 *   `passados` inclui o atual, do mais recente para o mais antigo; `futuros`, do mais próximo
 */
export const opcoesDeMes = ({ mes, meses, hoje }) => {
  const atual = hoje.slice(0, 7);
  const todos = [...new Set([atual, mes, ...meses])].sort();
  const futuros = todos.filter((m) => m > atual);
  const seguinte = somarMeses(mes, 1);
  return {
    passados: todos.filter((m) => m <= atual).reverse(),
    futuros,
    anterior: somarMeses(mes, -1),
    // Pula os meses à frente que estão vazios.
    proximo: seguinte <= atual ? seguinte : futuros.find((m) => m > mes) || null,
  };
};

/**
 * A frase principal da tela, com o valor que ela apresenta.
 * @param {{ conta: object, mes: string, hoje: string, dois: boolean }} p - `conta`: de `quantoDaParaGastar`
 * @returns {{ frase: string, valor: number, tom: 'normal'|'alerta' }}
 */
export const fraseDoMes = ({ conta, mes, hoje, dois }) => {
  const { limite, gasto, previsto, resta } = conta;
  const atual = hoje.slice(0, 7);
  const nome = nomeDoMes(mes, hoje);
  const voces = dois ? 'vocês' : 'você';
  if (mes > atual) return { frase: `Parcelas a vencer em ${nome}`, valor: gasto, tom: 'normal' };

  const passado = mes < atual;
  if (limite === null) {
    return { frase: `Em ${nome}, ${voces} ${passado ? '' : 'já '}${dois ? 'gastaram' : 'gastou'}`, valor: gasto, tom: 'normal' };
  }
  if (resta < 0) {
    // O que já saiu ainda cabe: quem estoura é o que falta cair.
    const aindaCabe = gasto <= limite && previsto > 0;
    const frase = aindaCabe
      ? `Em ${nome}, com o que ainda vai cair, ${voces} ${dois ? 'passam' : 'passa'} do limite em`
      : `Em ${nome}, ${voces} ${dois ? 'passaram' : 'passou'} do limite em`;
    return { frase, valor: Math.abs(resta), tom: 'alerta' };
  }
  return passado
    ? { frase: `Em ${nome}, sobrou do limite`, valor: resta, tom: 'normal' }
    : { frase: `Em ${nome}, ${voces} ainda ${dois ? 'podem' : 'pode'} gastar`, valor: resta, tom: 'normal' };
};
