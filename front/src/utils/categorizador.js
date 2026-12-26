import { labelCategoria } from '../constants/gastosFixos';

export const CATEGORIAS_IMPORTACAO = [
  'Alimentação',
  'Transporte',
  'Lazer',
  'Saúde',
  'Compras',
  'Vestuário',
  'Casa',
  'Educação',
  'Pet',
  'Serviços',
  'Seguros',
  'Impostos e Taxas',
  'Salário',
  'Investimentos',
  'Outros',
  // Gastos Fixos (subcategorias)
  'gastos_fixos.aluguel',
  'gastos_fixos.energia',
  'gastos_fixos.agua',
  'gastos_fixos.internet',
  'gastos_fixos.celular',
  'gastos_fixos.gas',
  'gastos_fixos.cartaoCredito',
  'gastos_fixos.planoSaude',
  // Assinaturas unificadas — exibição: "Assinaturas Online"
  'Assinaturas Online',
  'gastos_fixos.seguroCarro',
  'gastos_fixos.condominio',
];

/**
 * Resolve o nome de exibição de qualquer categoria.
 * Qualquer assinaturas.* → "Assinaturas Online"; gastos_fixos.* → label legível; demais → sem alteração.
 * Nunca escreve no banco — uso exclusivo de frontend (display e exportação).
 * @param {string} categoria
 * @returns {string}
 */
export const resolverCategoria = (categoria) => {
  if (!categoria) return '';
  if (categoria.startsWith('assinaturas.')) return 'Assinaturas Online';
  if (categoria.startsWith('gastos_fixos.')) return labelCategoria(categoria);
  return categoria;
};

const REGRAS = [
  // Gastos fixos (mais específicos primeiro para evitar conflito com Moradia/Lazer)
  { categoria: 'gastos_fixos.aluguel', termos: ['aluguel', 'financiamento imovel', 'financiamento imóvel', 'prestacao imovel', 'prestação imóvel', 'iptu'] },
  { categoria: 'gastos_fixos.energia', termos: ['energia eletrica', 'energia elétrica', 'conta de luz', 'cpfl', 'enel', 'cemig', 'celesc', 'copel', 'light'] },
  { categoria: 'gastos_fixos.agua', termos: ['agua e esgoto', 'água e esgoto', 'saneamento', 'sabesp', 'copasa', 'casan', 'embasa'] },
  { categoria: 'gastos_fixos.internet', termos: ['internet', 'fibra', 'banda larga', 'provedor'] },
  { categoria: 'gastos_fixos.celular', termos: ['celular', 'telefone', 'vivo', 'claro', 'tim', 'oi movel', 'oi móvel'] },
  { categoria: 'gastos_fixos.gas', termos: ['gas encanado', 'gás encanado', 'gas natural', 'gás natural', 'ultragaz', 'liquigas', 'supergasbras', 'botijao', 'botijão', 'comgas', 'comgás'] },
  { categoria: 'Assinaturas Online', termos: ['netflix'] },
  { categoria: 'Assinaturas Online', termos: ['spotify', 'deezer'] },
  { categoria: 'Assinaturas Online', termos: ['prime video', 'amazon prime'] },
  { categoria: 'Assinaturas Online', termos: ['disney+', 'disney plus'] },
  { categoria: 'Assinaturas Online', termos: ['hbo max', 'max streaming'] },
  { categoria: 'Assinaturas Online', termos: ['youtube premium', 'youtube music'] },
  { categoria: 'Assinaturas Online', termos: ['apple music', 'apple tv'] },
  { categoria: 'Assinaturas Online', termos: ['chatgpt', 'openai', 'claude', 'gemini advanced', 'copilot'] },
  { categoria: 'Assinaturas Online', termos: ['adobe', 'creative cloud'] },
  { categoria: 'Assinaturas Online', termos: ['google one', 'google storage'] },
  { categoria: 'Assinaturas Online', termos: ['globoplay', 'paramount', 'star+', 'crunchyroll'] },
  { categoria: 'gastos_fixos.planoSaude', termos: ['plano de saude', 'plano de saúde', 'unimed', 'amil', 'bradesco saude', 'bradesco saúde', 'sulamerica', 'sulamérica', 'hapvida', 'notre dame'] },
  { categoria: 'gastos_fixos.seguroCarro', termos: ['seguro auto', 'seguro carro', 'seguro veiculo', 'seguro veículo', 'porto seguro', 'tokio marine', 'azul seguros', 'hdi seguros'] },
  { categoria: 'gastos_fixos.condominio', termos: ['condominio', 'condomínio', 'taxa condominial'] },
  // Categorias gerais. Compras vem antes de Alimentação por causa de "Mercado Livre".
  { categoria: 'Impostos e Taxas', termos: ['secretaria da fazenda', 'receita federal', 'darf', 'ipva', 'licenciamento', 'detran'] },
  { categoria: 'Seguros', termos: ['seguro', 'seguradora', 'youse'] },
  { categoria: 'Educação', termos: ['faculdade', 'universidade', 'escola', 'cruzeiro do sul', 'udemy', 'alura'] },
  { categoria: 'Pet', termos: ['pet shop', 'petshop', 'petz', 'cobasi', 'petlove', 'veterinaria'] },
  { categoria: 'Casa', termos: ['leroy merlin', 'telhanorte', 'tok stok', 'madeiramadeira', 'mobly', 'camicado'] },
  { categoria: 'Vestuário', termos: ['renner', 'riachuelo', 'vans', 'nike', 'adidas', 'centauro', 'zara'] },
  { categoria: 'Compras', termos: ['mercado livre', 'mercadolivre', 'marketplace', 'amazon', 'shopee', 'shpp', 'magalu', 'magalupay', 'magazine luiza', 'aliexpress', 'shein', 'kabum', 'terabyteshop'] },
  { categoria: 'Transporte', termos: ['uber', 'ubertrip', '99', '99app', '99pop', 'combustivel', 'combustível', 'posto'] },
  { categoria: 'Alimentação', termos: ['restaurante', 'ifood', 'mercado', 'supermercado', 'padaria'] },
  { categoria: 'Lazer', termos: ['cinema', 'steam', 'steamgames', 'game'] },
  { categoria: 'Saúde', termos: ['farmacia', 'farmácia', 'hospital', 'medico', 'médico'] },
  { categoria: 'Salário', termos: ['salario', 'salário', 'holerite', 'pagamento empresa'] },
];

const removerAcentos = (texto = '') =>
  texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export const normalizarDescricao = (descricao = '') =>
  removerAcentos(String(descricao || ''))
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

/** Termo com até este tamanho só casa como palavra inteira; o maior pode ser começo de palavra. */
const TAMANHO_PALAVRA_INTEIRA = 6;

/**
 * O termo precisa estar no começo de uma palavra: procurar em qualquer posição achava "game" em
 * "pagamento" e "tim" em "último".
 */
const compilarTermo = (termo) => {
  const texto = normalizarDescricao(termo);
  const escapado = texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (/^\d+$/.test(texto)) return new RegExp(`(?<![a-z0-9])${escapado}(?![a-z0-9])`);
  const fim = texto.length <= TAMANHO_PALAVRA_INTEIRA && /[a-z]$/.test(texto) ? 's?(?![a-z])' : '';
  return new RegExp(`(?<![a-z])${escapado}${fim}`);
};

const REGRAS_COMPILADAS = REGRAS.map(({ categoria, termos }) => ({ categoria, padroes: termos.map(compilarTermo) }));

/** Meio de pagamento, não loja: sem isto, "Mercado Pago" casaria com "mercado" e viraria comida. */
const RE_INTERMEDIADOR = /(?<![a-z])mercado ?pago(?![a-z])/g;

export const sugerirCategoria = (descricao = '') => {
  const texto = normalizarDescricao(descricao).replace(RE_INTERMEDIADOR, ' ');

  const match = REGRAS_COMPILADAS.find((regra) => regra.padroes.some((padrao) => padrao.test(texto)));

  return match?.categoria || 'Outros';
};

export const gerarChaveTransacao = ({ data, valor, descricao }) => {
  const dataNormalizada = String(data || '').slice(0, 10);
  const valorNormalizado = Number(Math.abs(Number(valor || 0))).toFixed(2);
  const descricaoNormalizada = normalizarDescricao(descricao);

  return `${dataNormalizada}::${valorNormalizado}::${descricaoNormalizada}`;
};

export const prepararTransacoesImportadas = (transacoes = []) =>
  transacoes
    .filter((transacao) => transacao?.data && transacao?.descricao && Number.isFinite(Number(transacao?.valor)))
    .map((transacao, index) => ({
      idLocal: `parsed-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 8)}`,
      data: String(transacao.data).slice(0, 10),
      descricao: String(transacao.descricao || '').trim(),
      valor: Math.abs(Number(transacao.valor || 0)),
      tipo: transacao.tipo === 'receita' ? 'receita' : 'despesa',
      valor_original: String(transacao.valor_original || '').trim(),
      categoria: sugerirCategoria(transacao.descricao),
      incluir: true,
      duplicada: false,
      avisoDuplicata: null,
    }));
