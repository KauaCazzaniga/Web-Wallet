// Util: investimentos
// Responsabilidade: as contas da tela Investimentos: quanto cada pessoa tem, o rendimento e a parte de cada
//   ativo.
// Depende de: nada (funções puras)

const centavos = (v) => Math.round((Number(v) || 0) * 100) / 100;

const NOMES = { Tesouro: 'Tesouro Direto', FII: 'Fundo imobiliário', Cripto: 'Criptomoeda' };
export const nomeDoTipo = (tipo) => NOMES[tipo] || tipo || 'Outro';

/** O que o ativo vale: o que foi aportado mais o rendimento bruto, que é o número do extrato do banco. */
export const totalDoAtivo = (ativo) => centavos((Number(ativo.valor) || 0) + (Number(ativo.rendimento) || 0));

/**
 * Patrimônio é a soma dos ativos com rendimento.
 * @param {object[]} ativos
 * @returns {{ total: number, rendimento: number, porPessoa: Record<string, number> }}
 */
export const resumirCarteira = (ativos) => {
  const porPessoa = {};
  ativos.forEach((a) => { porPessoa[a.usuario_id] = centavos((porPessoa[a.usuario_id] || 0) + totalDoAtivo(a)); });
  return {
    total: centavos(ativos.reduce((s, a) => s + totalDoAtivo(a), 0)),
    rendimento: centavos(ativos.reduce((s, a) => s + (Number(a.rendimento) || 0), 0)),
    porPessoa,
  };
};

/** Parte do ativo na carteira, em % inteiro; null com a carteira zerada. */
export const parteNaCarteira = (ativo, total) => (total > 0 ? Math.round((totalDoAtivo(ativo) / total) * 100) : null);

/** Líquido de IR e IOF, só quando é calculado e difere do bruto: em LCI, LCA e poupança repetiria o número. */
export const rendimentoLiquido = (ativo) => {
  const liquido = Number(ativo.rendimentoLiquido) || 0;
  return ativo.rendimentoCalculado && liquido > 0 && liquido !== Number(ativo.rendimento) ? liquido : null;
};

/** Quanto investir no mês: renda vezes percentual inteiro (RM-1). */
export const metaDoMes = (renda, percentual) => centavos((Math.max(0, Number(renda) || 0) * percentual) / 100);
