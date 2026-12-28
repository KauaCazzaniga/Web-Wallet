// Util: vencimentos
// Responsabilidade: as contas da tela Calendário: em que dias cada vencimento cai (CV-3), o que falta pagar,
//   o que mais cai no mês e o desenho das semanas. A regra gêmea do servidor é `back/src/utils/vencimentos.js`.
// Depende de: utils/lancamentos, utils/transaction

import { diaDaSemana, diaPorExtenso } from './lancamentos';
import { dataCivil } from './transaction';

export const REPETICOES = [
  { valor: 'unica', nome: 'Só uma vez', curto: 'uma vez' },
  { valor: 'mensal', nome: 'Todo mês', curto: 'todo mês' },
  { valor: 'anual', nome: 'Todo ano', curto: 'todo ano' },
];
/** Dias antes do vencimento, do mais cedo para o mais tarde. */
export const AVISOS = [
  { dias: 7, nome: '7 dias antes' }, { dias: 3, nome: '3 dias antes' }, { dias: 1, nome: 'Na véspera' }, { dias: 0, nome: 'No dia' },
];
export const AVISOS_PADRAO = [1, 0];

const PASSO = { mensal: 1, anual: 12 };
const dois = (n) => String(n).padStart(2, '0');
const partes = (dia) => dia.split('-').map(Number);
const diasNoMes = (ano, mes) => new Date(ano, mes, 0).getDate();
const centavos = (v) => Math.round((Number(v) || 0) * 100) / 100;

/** Soma meses sem estourar o fim do mês: 31/jan + 1 = 28/fev. */
const somarMeses = (dia, meses) => {
  const [ano, mes, d] = partes(dia);
  const total = ano * 12 + mes - 1 + meses;
  const [a, m] = [Math.floor(total / 12), (total % 12) + 1];
  return `${a}-${dois(m)}-${dois(Math.min(d, diasNoMes(a, m)))}`;
};
/** "2026-12" + 1 = "2027-01". */
export const mudarMes = (mes, n) => somarMeses(`${mes}-01`, n).slice(0, 7);
export const somarDias = (dia, n) => new Date(Date.parse(`${dia}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
export const diasEntre = (de, ate) => Math.round((Date.parse(ate) - Date.parse(de)) / 86400000);
export const limitesDoMes = (mes) => { const [a, m] = partes(mes); return { de: `${mes}-01`, ate: `${mes}-${dois(diasNoMes(a, m))}` }; };

/**
 * CV-3: dias em que o vencimento cai entre duas datas, inclusive. Cada salto parte da primeira data: dia 31
 * vira 28 em fevereiro e volta a ser 31 em março.
 * @param {{ data: string, repeticao: string }} vencimento
 * @returns {string[]}
 */
export const ocorrencias = ({ data, repeticao }, de, ate) => {
  const passo = PASSO[repeticao];
  if (!passo) return data >= de && data <= ate ? [data] : [];
  const [[anoD, mesD], [anoO, mesO]] = [partes(de), partes(data)];
  const dias = [];
  for (let salto = Math.max(0, Math.floor(((anoD - anoO) * 12 + mesD - mesO) / passo)); ; salto += 1) {
    const dia = somarMeses(data, salto * passo);
    if (dia > ate) return dias;
    if (dia >= de) dias.push(dia);
  }
};

/**
 * Dias em que uma assinatura cobra entre duas datas. Conta da data que a pessoa informou, e não da próxima, que a
 * API já devolve avançada: a que só começa no mês que vem não cobra neste.
 */
export const cobrancasEntre = (assinatura, de, ate) => {
  const data = dataCivil(assinatura.cobra_desde || assinatura.next_charge_date);
  return data ? ocorrencias({ data, repeticao: assinatura.billing_cycle }, de, ate) : [];
};

/** Quanto tempo o que ficou sem pagar continua aparecendo no mês atual. */
const DIAS_EM_ATRASO = 31;

/**
 * Os recados do mural de um mês, cada um com o seu dia. O mês atual traz também o que ficou em aberto há até
 * 31 dias: virar o mês não pode esconder uma conta atrasada.
 * @returns {Array<{ chave, dia, pago: object|null, vencimento }>} em aberto primeiro, por dia
 */
export const recadosDoMes = (vencimentos, mes, hoje) => {
  const { de, ate } = limitesDoMes(mes);
  const inicio = mes === hoje.slice(0, 7) ? somarDias(hoje, -DIAS_EM_ATRASO) : de;
  return (vencimentos || []).flatMap((vencimento) => ocorrencias(vencimento, inicio < de ? inicio : de, ate).map((dia) => ({
    chave: `${vencimento._id}-${dia}`, dia, vencimento, pago: (vencimento.pagos || []).find((p) => p.dia === dia) || null,
  }))).filter((r) => r.dia >= de || !r.pago)
    .sort((a, b) => Boolean(a.pago) - Boolean(b.pago) || a.dia.localeCompare(b.dia) || a.vencimento.titulo.localeCompare(b.vencimento.titulo, 'pt-BR'));
};

/** O que falta pagar. `semValor`: quantos não entram na conta porque o valor não foi informado. */
export const resumirMural = (recados) => {
  const abertos = recados.filter((r) => !r.pago);
  return {
    abertos: abertos.length,
    valor: centavos(abertos.reduce((soma, r) => soma + (r.vencimento.valor || 0), 0)),
    semValor: abertos.filter((r) => !r.vencimento.valor).length,
  };
};

/**
 * O que mais cai no mês, de hoje em diante, e já está no app: assinaturas ativas e a fatura atual de cada cartão.
 * @returns {Array<{ chave, tipo: 'assinatura'|'fatura', nome, dia, valor, usuario_id }>} por dia
 */
export const tambemCaem = ({ assinaturas, contas, mes, hoje }) => {
  const { de, ate } = limitesDoMes(mes);
  const inicio = de > hoje ? de : hoje;
  const dasAssinaturas = (assinaturas || []).filter((a) => a.status === 'ativo')
    .flatMap((a) => cobrancasEntre(a, inicio, ate).map((dia) => ({
      chave: `a-${a._id}-${dia}`, tipo: 'assinatura', nome: a.nome, dia, valor: Number(a.valor), usuario_id: a.usuario_id,
    })));
  const vistos = new Set();
  const dasFaturas = (contas || []).filter((c) => c.fatura?.valor > 0 && c.fatura.vencimento >= inicio && c.fatura.vencimento <= ate)
    // Cartão que as duas pessoas conectaram é uma fatura só.
    .filter((c) => { const k = `${c.banco}|${c.numeroFinal}`; return !c.repetida || (!vistos.has(k) && vistos.add(k)); })
    .map((c) => ({ chave: `f-${c._id}`, tipo: 'fatura', nome: `Fatura ${c.banco || c.nome}`, dia: c.fatura.vencimento, valor: c.fatura.valor, usuario_id: c.usuario_id }));
  return [...dasAssinaturas, ...dasFaturas].sort((a, b) => a.dia.localeCompare(b.dia) || a.nome.localeCompare(b.nome, 'pt-BR'));
};

/** Semanas de domingo a sábado; `null` nas casas de fora do mês. */
export const semanasDoMes = (mes) => {
  const [ano, m] = partes(mes);
  const casas = [
    ...Array(new Date(ano, m - 1, 1).getDay()).fill(null),
    ...Array.from({ length: diasNoMes(ano, m) }, (_, i) => `${mes}-${dois(i + 1)}`),
  ];
  while (casas.length % 7) casas.push(null);
  return Array.from({ length: casas.length / 7 }, (_, i) => casas.slice(i * 7, i * 7 + 7));
};

/** "Vence hoje", "Vence amanhã, sexta", "Vence em 3 dias, domingo", "Venceu ontem" ou "Vence em 10 de março, terça". */
export const quandoVence = (dia, hoje) => {
  const faltam = diasEntre(hoje, dia);
  if (faltam === 0) return 'Vence hoje';
  if (faltam === -1) return 'Venceu ontem';
  if (faltam < 0) return faltam >= -DIAS_EM_ATRASO ? `Venceu há ${-faltam} dias` : `Venceu em ${diaPorExtenso(dia, hoje)}`;
  if (faltam === 1) return `Vence amanhã, ${diaDaSemana(dia)}`;
  return faltam <= 7 ? `Vence em ${faltam} dias, ${diaDaSemana(dia)}` : `Vence em ${diaPorExtenso(dia, hoje)}, ${diaDaSemana(dia)}`;
};

/** "avisa na véspera e no dia" ou "sem aviso". */
export const descreverAvisos = (avisos) => {
  const nomes = AVISOS.filter((a) => (avisos || []).includes(a.dias)).map((a) => a.nome.charAt(0).toLowerCase() + a.nome.slice(1));
  if (!nomes.length) return 'sem aviso';
  return `avisa ${nomes.length === 1 ? nomes[0] : `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}`}`;
};
