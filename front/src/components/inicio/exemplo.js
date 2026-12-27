// Módulo: exemplo da página inicial
// Responsabilidade: o casal e o mês fictícios da página, e as contas que ela mostra a partir deles. Não são dados
//   de ninguém: é o único lugar do app em que nomes de pessoas são escritos no código.
// Depende de: nada (constantes e funções puras)

export const ANA = { curto: 'Ana', inicial: 'A', tom: 'azul' };
export const BETO = { curto: 'Beto', inicial: 'B', tom: 'rosa' };

/** Março até o dia 18: categoria e quanto cada um pagou. `casa`: o que o app considera da casa (EC). */
export const MES = [
  { categoria: 'Contas fixas', ana: 1120, beto: 840, casa: true },
  { categoria: 'Alimentação', ana: 742.3, beto: 670.3 },
  { categoria: 'Casa', ana: 470, beto: 211.2, casa: true },
  { categoria: 'Transporte', ana: 232, beto: 166.2 },
  { categoria: 'Lazer', ana: 210, beto: 100 },
];
const somar = (itens, de) => Math.round(itens.reduce((t, i) => t + de(i), 0) * 100) / 100;
const [daCasa, deCadaUm] = [MES.filter((i) => i.casa), MES.filter((i) => !i.casa)];

export const PAGOU = { ana: somar(MES, (i) => i.ana), beto: somar(MES, (i) => i.beto) };
export const JUNTOS = somar(MES, (i) => i.ana + i.beto);
export const PARTES = {
  ana: somar(deCadaUm, (i) => i.ana), casa: somar(daCasa, (i) => i.ana + i.beto), beto: somar(deCadaUm, (i) => i.beto),
};

/** Algumas contas do mês. Aluguel, luz e internet somam as contas fixas. `de`: de quem é. */
export const CONTAS = [
  { nome: 'Aluguel', valor: 1663.7, de: 'casa', dia: 5 },
  { nome: 'Farmácia', valor: 64.9, de: 'ana', dia: 9 },
  { nome: 'Gasolina', valor: 166.2, de: 'beto', dia: 12 },
  { nome: 'Internet', valor: 109.9, de: 'casa', dia: 16 },
  { nome: 'Cinema', valor: 72, de: 'ana', dia: 14 },
  { nome: 'Padaria', valor: 23.8, de: 'beto', dia: 17 },
];
export const LUZ = 186.4;
export const MERCADO = 212.4;
export const PIX = 150;
const LIMITE_DE_LAZER = 450;
export const RESTA_EM_LAZER = LIMITE_DE_LAZER - somar(MES.filter((i) => i.categoria === 'Lazer'), (i) => i.ana + i.beto);

export const HOJE = 18;
export const ULTIMO_DIA = 31;
export const LIMITE = 7000;
/** Assinatura que ainda vai cair no mês. */
export const PREVISTO = 138;

/**
 * A mesma conta da tela Mês: o limite menos o que os dois gastaram e as assinaturas que ainda vão cair.
 * @param {number} gasto - gasto novo, somado ao que já saiu
 * @returns {{ resta: number, passou: number, porDia: number }} `porDia` conta hoje e vai até o fim do mês
 */
export const cabeNoMes = (gasto = 0) => {
  const livre = Math.round((LIMITE - JUNTOS - PREVISTO - gasto) * 100) / 100;
  return { resta: Math.max(0, livre), passou: Math.max(0, -livre), porDia: Math.max(0, livre) / (ULTIMO_DIA - HOJE + 1) };
};
