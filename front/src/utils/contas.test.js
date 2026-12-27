// Testes: utils/contas
// Domínio: contas bancárias e textos da sincronização.

import { describe, it, expect } from 'vitest';
import { formatarMomento, resumirIdadeDosDados, resumirSincronizacao, rotuloConta, separarContas, resumirContas } from './contas';

describe('separarContas', () => {
  it('nunca mistura dívida de cartão com dinheiro disponível', () => {
    const { bancarias, cartoes } = separarContas([{ tipo: 'corrente' }, { tipo: 'cartao' }, { tipo: 'poupanca' }]);
    expect(bancarias).toHaveLength(2);
    expect(cartoes).toHaveLength(1);
  });
});

describe('rotuloConta', () => {
  it('identifica a conta pelo nome e pelo final', () => {
    expect(rotuloConta({ nome: 'Conta', numeroFinal: '1234' })).toBe('Conta ••1234');
    expect(rotuloConta({ banco: 'Banco X' })).toBe('Banco X');
  });
});

describe('formatarMomento', () => {
  const agora = new Date(2026, 11, 26, 15, 0);
  const em = (...partes) => formatarMomento(new Date(...partes).toISOString(), agora);

  it('fala em hoje e ontem antes de recorrer à data', () => {
    expect(em(2026, 11, 26, 14, 32)).toBe('hoje às 14:32');
    expect(em(2026, 11, 25, 9, 10)).toBe('ontem às 09:10');
    expect(em(2026, 11, 20, 18, 5)).toBe('20/12 às 18:05');
    expect(em(2025, 11, 20, 18, 5)).toBe('20/12/2025 às 18:05');
  });

  it('nunca sincronizado não vira uma data inventada', () => {
    expect(formatarMomento(null, agora)).toBeNull();
    expect(formatarMomento('x', agora)).toBeNull();
  });
});

describe('resumirIdadeDosDados', () => {
  const agora = new Date(2026, 11, 27, 13, 0);
  it('diz de quando são os dados de cada banco e omite o que ainda não se sabe', () => {
    expect(resumirIdadeDosDados([
      { nome: 'Banco A', dadosDe: new Date(2026, 11, 27, 12, 28).toISOString() },
      { nome: 'Banco B', dadosDe: new Date(2026, 11, 26, 15, 11).toISOString() },
      { nome: 'Banco C', dadosDe: null, ultimaSincronizacao: agora.toISOString() },
    ], agora)).toBe('Banco A hoje às 12:28, Banco B ontem às 15:11');
    expect(resumirIdadeDosDados([], agora)).toBeNull();
  });
});

describe('resumirSincronizacao', () => {
  it('banco do Meu Pluggy: explica a busca diária, sem tratar como falha', () => {
    const texto = resumirSincronizacao([{ situacao: 'ok', novos: 0, coleta: 'automatica' }]);
    expect(texto).toMatch(/uma vez por dia/);
    expect(texto).not.toMatch(/Não foi possível/);
  });

  it('coleta solicitada avisa que os dados podem levar alguns minutos', () => {
    const texto = resumirSincronizacao([{ situacao: 'ok', novos: 0, coleta: 'solicitada' }]);
    expect(texto).toMatch(/podem levar alguns minutos/);
  });

  it('coleta recusada informa que os dados são os últimos recebidos', () => {
    expect(resumirSincronizacao([{ situacao: 'ok', novos: 1, coleta: 'indisponivel' }]))
      .toMatch(/^1 transação nova\. .*últimos já recebidos/);
  });

  it('soma as novas de todas as conexões e conta a falha parcial', () => {
    const texto = resumirSincronizacao([{ situacao: 'ok', novos: 2 }, { situacao: 'ok', novos: 3 }, { situacao: 'erro' }]);
    expect(texto).toMatch(/5 transações novas/);
    expect(texto).toMatch(/Uma ou mais conexões não sincronizaram/);
  });

  it('sincronização em andamento não é tratada como erro', () => {
    const texto = resumirSincronizacao([{ situacao: 'ocupada' }]);
    expect(texto).toMatch(/em andamento/);
    expect(texto).not.toMatch(/Não foi possível/);
  });
});

describe('resumirContas', () => {
  const conta = (o) => ({ banco: 'Exemplo', tipo: 'corrente', numeroFinal: '1234', saldo: 100, repetida: false, usuario_id: 'a', ...o });
  it('conta que as duas pessoas conectaram conta uma vez só', () => {
    const r = resumirContas([conta({ repetida: true }), conta({ repetida: true, usuario_id: 'b' }), conta({ numeroFinal: '9' })]);
    expect(r).toMatchObject({ disponivel: 200, temRepetida: true });
    expect(r.bancarias).toHaveLength(2);
  });
  it('fatura fica à parte do saldo, e o filtro vale para os dois', () => {
    const lista = [conta(), conta({ tipo: 'cartao', saldo: 900, fatura: { valor: 40 } }), conta({ usuario_id: 'b', saldo: 7 })];
    expect(resumirContas(lista)).toMatchObject({ disponivel: 107, faturas: 40, temRepetida: false });
    expect(resumirContas(lista, (c) => c.usuario_id === 'b')).toMatchObject({ disponivel: 7, faturas: 0 });
  });
});
