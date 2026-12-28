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
    expect(calcularFatura(conta, lista, HOJE)).toEqual({ vencimento: '2027-01-10', valor: 104.14, total: 104.14, pago: 0, futuras: 100 });
  });
  const pago = (dia, valor, o = {}) => l('2027-01', valor, { dia, direcao: 'entrada', categoriaId: '05100000', ...o });
  const faturas = [l('2026-12', 900), l('2027-01', 300)];
  const situacao = (...pagamentos) => {
    const { valor, pago: jaPago } = calcularFatura(conta, [...faturas, ...pagamentos], HOJE);
    return { falta: valor, jaPago };
  };

  it('pagamento da fatura anterior, até o vencimento dela, não abate a atual', () => {
    expect(situacao(pago('2026-12-10', 900))).toEqual({ falta: 300, jaPago: 0 });
  });
  it('fatura paga antes do vencimento não continua a pagar', () => {
    expect(situacao(pago('2026-12-10', 900), pago('2026-12-22', 300))).toEqual({ falta: 0, jaPago: 300 });
    // Pago logo depois do vencimento anterior, com a anterior já quitada: também é da atual.
    expect(situacao(pago('2026-12-10', 900), pago('2026-12-12', 300))).toEqual({ falta: 0, jaPago: 300 });
  });
  it('pagamento de parte deixa só o que falta, e pagar a mais não vira valor negativo', () => {
    expect(situacao(pago('2026-12-10', 900), pago('2026-12-20', 100))).toEqual({ falta: 200, jaPago: 100 });
    expect(situacao(pago('2026-12-10', 900), pago('2026-12-20', 350)).falta).toBe(0);
  });
  it('a anterior paga com atraso não quita a atual', () => {
    expect(situacao(pago('2026-12-14', 900))).toEqual({ falta: 300, jaPago: 0 });
    expect(situacao(pago('2026-12-14', 900), pago('2026-12-20', 300)).falta).toBe(0);
  });
  it('a previsão do banco que não bate no centavo não faz a anterior parecer em aberto', () => {
    expect(situacao(pago('2026-12-10', 895), pago('2026-12-15', 300)).falta).toBe(0);
  });
  it('sem conhecer a fatura anterior, pagamento perto do vencimento dela fica com ela', () => {
    const so = [l('2027-01', 300), pago('2026-12-12', 700)];
    expect(calcularFatura(conta, so, HOJE).valor).toBe(300);
    expect(calcularFatura(conta, [...so, pago('2026-12-26', 300)], HOJE).valor).toBe(0);
  });
  it('pagamento sem a categoria do banco é reconhecido pelo texto, e não vira estorno', () => {
    const texto = { categoriaId: null, descricao: 'Pagamento recebido' };
    expect(situacao(pago('2026-12-10', 900, texto))).toEqual({ falta: 300, jaPago: 0 });
  });
  it('estorno abate a fatura', () => {
    expect(calcularFatura(conta, [l('2027-01', 100), l('2027-01', 30, { direcao: 'entrada' })], HOJE).valor).toBe(70);
  });
  it('sem previsão de fatura ou dia de vencimento, não inventa valor', () => {
    expect(calcularFatura(conta, [l(null, 100)], HOJE)).toBeNull();
    expect(calcularFatura({ diaVencimento: null }, [l('2027-01', 100)], HOJE)).toBeNull();
  });
});
