// Util: contas
// Responsabilidade: textos e agrupamentos das contas bancárias e da sincronização.
// Depende de: nada (funções puras)

/** "Nubank Conta ••1234". Nunca exibe mais do que o final da conta. */
export function rotuloConta(conta) {
  if (!conta) return '';
  const nome = String(conta.nome || conta.banco || 'Conta').trim();
  return conta.numeroFinal ? `${nome} ••${conta.numeroFinal}` : nome;
}

/** Separa dinheiro disponível de dívida: os dois nunca são somados na mesma lista. */
export function separarContas(contas) {
  const lista = Array.isArray(contas) ? contas : [];
  return {
    bancarias: lista.filter((conta) => conta.tipo !== 'cartao'),
    cartoes: lista.filter((conta) => conta.tipo === 'cartao'),
  };
}

/**
 * Contas de quem está no filtro, com os totais. Conta que as duas pessoas conectaram conta uma vez só: o
 * dinheiro é o mesmo.
 * @param {object[]} contas
 * @param {(conta: object) => boolean} ehDe - de `montarEhDe` (utils/mes)
 * @returns {{ bancarias: object[], cartoes: object[], disponivel: number, faturas: number, temRepetida: boolean }}
 *   `disponivel` e `faturas` nunca são somados. `faturas` só tem cartão com fatura conhecida
 */
export function resumirContas(contas, ehDe = () => true) {
  const vistas = new Set();
  const unicas = (Array.isArray(contas) ? contas : []).filter(ehDe).filter((c) => {
    if (!c.repetida) return true;
    const chave = [c.banco, c.tipo, c.numeroFinal].join('|');
    return !vistas.has(chave) && vistas.add(chave);
  });
  const { bancarias, cartoes } = separarContas(unicas);
  const somar = (lista, valor) => Math.round(lista.reduce((t, c) => t + (Number(valor(c)) || 0), 0) * 100) / 100;
  return {
    bancarias, cartoes,
    disponivel: somar(bancarias, (c) => c.saldo),
    faturas: somar(cartoes, (c) => c.fatura?.valor),
    temRepetida: vistas.size > 0,
  };
}

/**
 * "hoje às 14:32", "ontem às 09:10" ou "24/12 às 18:05".
 *
 * @param {string|null} iso
 * @param {Date} [agora]
 * @returns {string|null} null se nunca sincronizou ou a data é inválida
 */
export function formatarMomento(iso, agora = new Date()) {
  if (!iso) return null;
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return null;

  const hora = data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const ontem = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() - 1);
  if (data.toDateString() === agora.toDateString()) return `hoje às ${hora}`;
  if (data.toDateString() === ontem.toDateString()) return `ontem às ${hora}`;

  const mesmoAno = data.getFullYear() === agora.getFullYear();
  const dia = data.toLocaleDateString('pt-BR', {
    day: '2-digit', month: '2-digit', ...(mesmoAno ? {} : { year: 'numeric' }),
  });
  return `${dia} às ${hora}`;
}

/**
 * De quando são os dados de cada banco: a hora em que a Pluggy leu o banco, não a em que o app leu a Pluggy.
 * @param {Array<{ nome: string, dadosDe?: string|null }>} conexoes
 * @returns {string|null} "Santander hoje às 12:28, BTG Pactual ontem às 15:11"
 */
export function resumirIdadeDosDados(conexoes, agora = new Date()) {
  const partes = (conexoes || []).map(({ nome, dadosDe }) => [nome, formatarMomento(dadosDe, agora)]).filter(([, momento]) => momento);
  return partes.length ? partes.map((p) => p.join(' ')).join(', ') : null;
}

/** O Meu Pluggy busca uma vez por dia: dois dias sem novidade já é sinal de que pode faltar gasto. */
const DIAS_PARADO = 2;

/** @returns {Array<object & { dias: number }>} conexões com dados velhos. Sem a idade conhecida, não afirma nada */
export const bancosParados = (conexoes, agora = new Date()) => (conexoes || [])
  .map((c) => ({ ...c, dias: Math.floor((agora - Date.parse(c.dadosDe || '')) / 86400000) }))
  .filter((c) => c.dias >= DIAS_PARADO);

/**
 * Resumo de uma rodada de sincronização. Com coleta `solicitada` o banco ainda vai
 * responder, então o texto não promete que tudo já chegou.
 *
 * @param {Array<{ situacao: 'ok'|'ocupada'|'demorada'|'erro', novos?: number, coleta?: string }>} resultados
 * @returns {string}
 */
export function resumirSincronizacao(resultados) {
  const lista = Array.isArray(resultados) ? resultados : [];
  const concluidas = lista.filter((r) => r.situacao === 'ok');
  const partes = [];

  if (concluidas.length > 0) {
    const novos = concluidas.reduce((total, r) => total + (Number(r.novos) || 0), 0);
    if (novos === 0) partes.push('Nenhuma transação nova por enquanto.');
    else partes.push(novos === 1 ? '1 transação nova.' : `${novos} transações novas.`);
  }
  if (concluidas.some((r) => r.coleta === 'solicitada')) {
    partes.push('Pedimos dados novos ao banco, e eles podem levar alguns minutos. Sincronize de novo daqui a pouco para vê-los.');
  }
  if (concluidas.some((r) => r.coleta === 'automatica')) {
    partes.push('O Meu Pluggy busca nos bancos sozinho, uma vez por dia. Com pressa? Atualize o banco no Meu Pluggy e volte aqui para atualizar de novo.');
  }
  if (concluidas.some((r) => r.coleta === 'indisponivel')) {
    partes.push('Não foi possível pedir dados novos ao banco agora. Mostramos os últimos já recebidos.');
  }
  if (lista.some((r) => r.situacao === 'ocupada' || r.situacao === 'demorada')) {
    partes.push('Uma sincronização ainda está em andamento. Volte em alguns minutos para ver os dados novos.');
  }
  if (lista.some((r) => r.situacao === 'erro')) {
    partes.push(lista.length === 1
      ? 'Não foi possível sincronizar. Seus dados anteriores continuam aqui.'
      : 'Uma ou mais conexões não sincronizaram. Seus dados anteriores continuam aqui.');
  }
  return partes.join(' ');
}
