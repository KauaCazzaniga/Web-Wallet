// Testes: fronteira com a Pluggy (RP-2, RP-3) e recasamento após reconexão (RP-17)

import { describe, it, expect } from 'vitest';
import { mapearContas, mapearTransacao, nomeDaConexao } from './pluggyMapper';
import { recasarContas, recasarLancamentos } from './recasamento';

const tx = (o = {}) => ({
  id: 't1', type: 'DEBIT', amount: -50, date: '2026-05-10T15:00:00.000Z', description: 'Padaria', status: 'POSTED', ...o,
});

describe('contas da Pluggy', () => {
  const corrente = { id: 'a1', type: 'BANK', subtype: 'CHECKING_ACCOUNT', name: 'BTG Banking', number: '1234567-8', balance: 10.555, bankData: { transferNumber: '208/0050/1234567-8', automaticallyInvestedBalance: 900 }, taxNumber: '111.222.333-44', owner: 'Fulano' };
  const cartao = { id: 'a2', type: 'CREDIT', subtype: 'CREDIT_CARD', name: 'Black', number: '9911', balance: 320, bankData: null, creditData: { creditLimit: 5000 } };

  it('o banco vem do código da conta e o cartão herda o da conexão', () => {
    const contas = mapearContas([corrente, cartao], { segredo: 's' });
    expect(contas.map((c) => c.banco)).toEqual(['BTG Pactual', 'BTG Pactual']);
    expect(nomeDaConexao(contas)).toBe('BTG Pactual');
    expect(contas.map((c) => c.tipo)).toEqual(['corrente', 'cartao']);
  });

  it('reconhece Santander e usa o nome da conta quando o código é desconhecido', () => {
    const [a, b] = mapearContas([
      { ...corrente, bankData: { transferNumber: '033/1/2' } },
      { ...corrente, id: 'x', bankData: { transferNumber: '999/1/2' } },
    ]);
    expect(a.banco).toBe('Santander');
    expect(b.banco).toBe('Santander'); // herda o único banco reconhecido da conexão
    expect(mapearContas([{ ...corrente, bankData: { transferNumber: '999/1/2' } }])[0].banco).toBe('BTG Banking');
  });

  it('o saldo é o balance, sem somar o valor aplicado automaticamente', () => {
    expect(mapearContas([corrente])[0].saldo).toBe(10.56);
  });

  it('titular, documento e número completo não passam da fronteira', () => {
    const texto = JSON.stringify(mapearContas([corrente, cartao], { segredo: 's' }));
    for (const proibido of ['1234567', '111.222', 'Fulano']) expect(texto).not.toContain(proibido);
    expect(mapearContas([corrente])[0].numeroFinal).toBe('5678');
  });
});

describe('RP-2 — sinais', () => {
  const direcao = (t, conta) => mapearTransacao(tx(t), conta).bruto.direcao;

  it('DEBIT é saída e CREDIT é entrada, na conta e no cartão, qualquer que seja o sinal', () => {
    expect(direcao({ type: 'DEBIT', amount: -50 }, 'corrente')).toBe('saida');
    expect(direcao({ type: 'CREDIT', amount: 50 }, 'corrente')).toBe('entrada');
    expect(direcao({ type: 'DEBIT', amount: 50 }, 'cartao')).toBe('saida');
    expect(direcao({ type: 'CREDIT', amount: -50 }, 'cartao')).toBe('entrada');
  });

  it('o valor é sempre positivo', () => {
    expect(mapearTransacao(tx({ amount: -50.456 }), 'corrente').bruto.valor).toBe(50.46);
  });

  it('compra em moeda estrangeira usa o valor na moeda da conta', () => {
    expect(mapearTransacao(tx({ amount: 10, amountInAccountCurrency: 57.3 }), 'cartao').bruto.valor).toBe(57.3);
    expect(mapearTransacao(tx({ amount: 10, amountInAccountCurrency: null }), 'cartao').bruto.valor).toBe(10);
  });

  it('transação sem valor ou sem data é descartada', () => {
    expect(mapearTransacao(tx({ amount: 0 }), 'corrente')).toBeNull();
    expect(mapearTransacao(tx({ date: null }), 'corrente')).toBeNull();
  });
});

describe('RP-3 — parcelas', () => {
  const parcela = (meta, o = {}) => mapearTransacao(tx({ creditCardMetadata: meta, ...o }), 'cartao');

  it('a parcela 3 conta dois meses depois da compra, ignorando a data informada', () => {
    const l = parcela({ installmentNumber: 3, totalInstallments: 10, purchaseDate: '2026-01-31T12:00:00.000Z' }, { date: '2026-05-10T12:00:00Z' });
    expect(l.bruto.dia).toBe('2026-03-31');
    expect(l.parcela).toMatchObject({ numero: 3, total: 10 });
  });

  it('não estoura o fim do mês', () => {
    expect(parcela({ installmentNumber: 2, totalInstallments: 2, purchaseDate: '2026-01-31' }).bruto.dia).toBe('2026-02-28');
  });

  it('sem data da compra vale a data da transação', () => {
    const l = parcela({ installmentNumber: 2, totalInstallments: 3 });
    expect(l.bruto.dia).toBe('2026-05-10');
    expect(l.parcela).toEqual({ numero: 2, total: 3, dataCompra: null });
  });

  it('compra à vista não ganha selo de parcela', () => {
    expect(parcela({ installmentNumber: 1, totalInstallments: 1, purchaseDate: '2026-05-10' }).parcela).toBeNull();
  });

  it('parcela futura chega como pendente', () => {
    expect(parcela({ installmentNumber: 5, totalInstallments: 5, purchaseDate: '2026-12-01' }, { status: 'PENDING' }))
      .toMatchObject({ situacao: 'pendente', bruto: { dia: '2027-04-01' } });
  });
});

describe('mesma titularidade', () => {
  const pagamento = (a, b) => mapearTransacao(tx({ paymentData: { payer: { documentNumber: a }, receiver: { documentNumber: b } } }), 'corrente');

  it('documentos iguais e presentes indicam conta própria; o documento não é guardado', () => {
    const l = pagamento({ type: 'CPF', value: '111.222.333-44' }, { type: 'CPF', value: '11122233344' });
    expect(l.bruto.mesmoTitular).toBe(true);
    expect(JSON.stringify(l)).not.toContain('11122233344');
  });

  it('documento ausente, mascarado ou diferente não indica', () => {
    expect(pagamento(null, null).bruto.mesmoTitular).toBe(false);
    expect(pagamento('***.222.333-**', '***.222.333-**').bruto.mesmoTitular).toBe(false);
    expect(pagamento('11122233344', '99988877766').bruto.mesmoTitular).toBe(false);
  });
});

describe('RP-17 — contas após reconexão', () => {
  const conta = (o) => ({ banco: 'BTG Pactual', tipo: 'corrente', nome: 'BTG Banking', numeroFinal: '5678', chaveNumero: 'k1', ...o });

  it('casa pelo banco, tipo e número quando só o ID mudou', () => {
    const antiga = conta({ _id: 1, idExterno: 'velho' });
    expect(recasarContas([conta({ idExterno: 'novo' })], [antiga]).get('novo')).toBe(antiga);
  });

  it('duas contas no mesmo banco e número são distinguidas pelo nome', () => {
    const invest = conta({ _id: 1, idExterno: 'v1', nome: 'BTG Investimentos' });
    const banking = conta({ _id: 2, idExterno: 'v2' });
    const pares = recasarContas([conta({ idExterno: 'n1' }), conta({ idExterno: 'n2', nome: 'BTG Investimentos' })], [invest, banking]);
    expect(pares.get('n1')).toBe(banking);
    expect(pares.get('n2')).toBe(invest);
  });

  it('mesmos 4 finais com números diferentes não são a mesma conta', () => {
    expect(recasarContas([conta({ idExterno: 'n', chaveNumero: 'k2' })], [conta({ idExterno: 'v' })]).size).toBe(0);
  });

  it('na dúvida entre duas contas não casa nenhuma', () => {
    const orfas = [conta({ idExterno: 'v1', nome: 'A' }), conta({ idExterno: 'v2', nome: 'B' })];
    expect(recasarContas([conta({ idExterno: 'n', nome: 'C' })], orfas).size).toBe(0);
  });
});

describe('RP-17 — lançamentos após reconexão', () => {
  const l = (idExterno, o = {}) => ({ ...mapearTransacao(tx({ id: idExterno, ...o }), 'corrente') });

  it('casa por data, direção, valor e descrição quando não há ID do provedor', () => {
    const antigo = l('v');
    expect(recasarLancamentos([l('n')], [antigo]).get('n')).toBe(antigo);
  });

  it('compras idênticas no mesmo dia continuam distintas, 1 para 1', () => {
    const pares = recasarLancamentos([l('n1'), l('n2'), l('n3')], [l('v1'), l('v2')]);
    expect(pares.size).toBe(2);
    expect(new Set(pares.values()).size).toBe(2);
  });

  it('parcela diferente da mesma compra não casa', () => {
    const meta = (n) => ({ creditCardMetadata: { installmentNumber: n, totalInstallments: 3 } });
    expect(recasarLancamentos([l('n', meta(2))], [l('v', meta(1))]).size).toBe(0);
  });

  it('ID do provedor casa mesmo se a descrição mudou, mas repetido não identifica', () => {
    const antigo = l('v', { providerId: 'p1', description: 'Antiga' });
    expect(recasarLancamentos([l('n', { providerId: 'p1' })], [antigo]).get('n')).toBe(antigo);
    const repetidos = [l('n1', { providerId: 'p', amount: -1 }), l('n2', { providerId: 'p', amount: -2 })];
    expect(recasarLancamentos(repetidos, [antigo]).size).toBe(0);
  });
});
