// Testes: fatura do cartão (RP-18)
import { describe, it, expect } from 'vitest';
import { proximoVencimento, calcularFatura } from './faturas';

const l = (fatura, valor, o = {}) => ({ bruto: { fatura, valor, direcao: 'saida', categoriaId: '08000000', ...o } });
const HOJE = '2026-12-26';

describe('RP-18: vencimento da fatura atual', () => {
  it('passado o vencimento do mês, a atual é a do mês seguinte, inclusive na virada do ano', () => {
    expect(proximoVencimento(10, HOJE)).toBe('2027-01-10');
  });
  it('fatura fechada continua sendo a atual até o dia em que vence', () => {
    expect(proximoVencimento(10, '2027-01-05')).toBe('2027-01-10');
    expect(proximoVencimento(10, '2027-01-10')).toBe('2027-01-10');
    expect(proximoVencimento(10, '2027-01-11')).toBe('2027-02-10');
  });
  it('vencimento no dia 31 cai no último dia de um mês curto', () => {
    expect(proximoVencimento(31, '2027-02-03')).toBe('2027-02-28');
  });
});

describe('RP-18: valor da fatura', () => {
  const conta = { diaVencimento: 10 };
  it('separa a fatura atual das parcelas futuras e ignora faturas passadas', () => {
    const lista = [l('2026-12', 900), l('2027-01', 100.04), l('2027-01', 4.1), l('2027-02', 50), l('2027-03', 50)];
    expect(calcularFatura(conta, lista, HOJE)).toEqual({ vencimento: '2027-01-10', valor: 104.14, futuras: 100 });
  });
  it('pagamento da fatura anterior não abate a atual', () => {
    const pagamento = l('2027-01', 988.79, { direcao: 'entrada', categoriaId: '05100000' });
    expect(calcularFatura(conta, [l('2027-01', 100), pagamento], HOJE).valor).toBe(100);
  });
  it('estorno abate a fatura', () => {
    expect(calcularFatura(conta, [l('2027-01', 100), l('2027-01', 30, { direcao: 'entrada' })], HOJE).valor).toBe(70);
  });
  it('sem previsão de fatura ou dia de vencimento, não inventa valor', () => {
    expect(calcularFatura(conta, [l(null, 100)], HOJE)).toBeNull();
    expect(calcularFatura({ diaVencimento: null }, [l('2027-01', 100)], HOJE)).toBeNull();
  });
});
