// Testes: classificação dos lançamentos da Pluggy (RP-4, RP-5, RP-6, RP-19, RP-20)

import { describe, it, expect } from 'vitest';
import { classificar } from './classificacao';

const CONTAS = new Map([
  ['cc', { tipo: 'corrente', conexaoId: 'A' }],
  ['cc2', { tipo: 'corrente', conexaoId: 'B' }],
  ['cc3', { tipo: 'corrente', conexaoId: 'B' }],
  ['cartao', { tipo: 'cartao', conexaoId: 'A' }],
]);

let seq = 0;
const l = (contaId, direcao, valor, descricao, o = {}) => ({
  idExterno: `l${seq += 1}`,
  contaId,
  bruto: { dia: '2026-05-10', valor, direcao, descricao, categoriaId: null, operacao: null, mesmoTitular: false, ...o },
});
const tipos = (lancamentos, contas = CONTAS, ignorar) => {
  const r = classificar(lancamentos, contas, ignorar);
  return lancamentos.map((x) => r.get(x.idExterno).tipo);
};
const um = (...args) => { const x = l(...args); return classificar([x], CONTAS).get(x.idExterno); };

describe('RP-4 — pagamento de fatura, lado do cartão', () => {
  it('crédito com categoria de pagamento de cartão é transferência', () => {
    expect(um('cartao', 'entrada', 900, 'CREDITO', { categoriaId: '05100000' })).toMatchObject({ tipo: 'transferencia', categoria: 'Transferência' });
  });

  it('sem categoria, a descrição de pagamento decide', () => {
    expect(um('cartao', 'entrada', 900, 'Pagamento recebido').tipo).toBe('transferencia');
  });

  it('RP-20: crédito que não é pagamento é estorno: despesa que entra, na categoria da compra', () => {
    expect(um('cartao', 'entrada', 80, 'Pagamento Loja X', { categoriaId: '08000000' }))
      .toEqual({ tipo: 'despesa', direcao: 'entrada', categoria: 'Compras' });
    expect(um('cartao', 'entrada', 80, 'Estorno de pagamento')).toMatchObject({ tipo: 'despesa', direcao: 'entrada' });
  });

  it('compra no cartão é despesa', () => {
    expect(um('cartao', 'saida', 80, 'Pagamento online').tipo).toBe('despesa');
  });
});

describe('RP-4 — pagamento de fatura, lado da conta', () => {
  it('fatura com cartão conectado na mesma conexão é transferência', () => {
    expect(um('cc', 'saida', 900, 'Pagamento de fatura').tipo).toBe('transferencia');
    expect(um('cc', 'saida', 900, 'DEB AUT', { categoriaId: '05100000' }).tipo).toBe('transferencia');
  });

  it('fatura de cartão dita com todas as letras vence a categoria errada do banco', () => {
    const servicos = { categoriaId: '07000000', operacao: 'OPERACAO_CREDITO' };
    expect(um('cc', 'saida', 164.79, 'Pagamento de fatura Cartão de crédito', servicos))
      .toMatchObject({ tipo: 'transferencia', categoria: 'Transferência' });
    expect(um('cc2', 'saida', 164.79, 'Pagamento de fatura Cartão de crédito', servicos).tipo).toBe('despesa');
    expect(um('cc', 'saida', 90, 'Pagamento de fatura Claro', servicos).tipo).toBe('despesa');
  });

  it('fatura de cartão não conectado continua despesa', () => {
    expect(um('cc2', 'saida', 900, 'Pagamento cartao', { categoriaId: '05100000' }).tipo).toBe('despesa');
  });

  it('cartão não conectado, pago pelo banco que tem outro cartão, continua despesa', () => {
    const paga = (dia) => [
      l('cc', 'saida', 900, 'Pagamento fatura cartao', { dia }), l('cartao', 'entrada', 900, 'Pagamento recebido', { dia }),
    ];
    const loja = l('cc', 'saida', 230, 'Pagamento fatura cartao Loja', { dia: '2026-05-08' });
    expect(tipos([loja, ...paga('2026-05-10')])).toEqual(['despesa', 'transferencia', 'transferencia']);
    // Pagamento recebido sem débito conhecido pode ser este, com outro valor: na dúvida, não conta em dobro.
    expect(tipos([loja, l('cartao', 'entrada', 229, 'Pagamento recebido', { dia: '2026-05-08' })])[0]).toBe('transferencia');
    // Longe do ciclo, o pagamento do cartão conectado não prova nada.
    expect(tipos([loja, ...paga('2026-04-10')])[0]).toBe('transferencia');
  });

  it('fatura paga por outro banco casa com o cartão por valor em até 5 dias', () => {
    const pagamento = l('cartao', 'entrada', 900, 'Pagamento recebido', { dia: '2026-05-15' });
    expect(tipos([l('cc2', 'saida', 900, 'Fatura cartao'), pagamento])).toEqual(['transferencia', 'transferencia']);
    expect(tipos([l('cc2', 'saida', 900, 'Fatura cartao', { dia: '2026-05-09' }), pagamento])[0]).toBe('despesa');
  });

  it('um pagamento recebido explica um só débito', () => {
    const debitos = [l('cc2', 'saida', 900, 'Fatura cartao'), l('cc2', 'saida', 900, 'Fatura cartao')];
    expect(tipos([...debitos, l('cartao', 'entrada', 900, 'Pagamento recebido')]).filter((t) => t === 'despesa')).toHaveLength(1);
  });

  it('boleto genérico só casa se for o único candidato', () => {
    const pagamento = l('cartao', 'entrada', 900, 'Pagamento recebido');
    expect(tipos([l('cc2', 'saida', 900, 'Boleto NU'), pagamento])[0]).toBe('transferencia');
    expect(tipos([l('cc2', 'saida', 900, 'Boleto NU'), l('cc3', 'saida', 900, 'Boleto XP'), pagamento]).slice(0, 2)).toEqual(['despesa', 'despesa']);
  });

  it('conta de consumo e compra no débito não são fatura de cartão', () => {
    expect(um('cc', 'saida', 90, 'Pagamento fatura Claro').tipo).toBe('despesa');
    expect(um('cc', 'saida', 90, 'Compra cartao de debito Padaria').tipo).toBe('despesa');
  });
});

describe('RP-5 — entre contas próprias', () => {
  it('categoria de mesma titularidade é transferência mesmo sem par conectado', () => {
    expect(um('cc', 'entrada', 100, 'Joao', { categoriaId: '04000000' }).tipo).toBe('transferencia');
    expect(um('cc', 'saida', 100, 'Joao', { mesmoTitular: true }).tipo).toBe('transferencia');
  });

  it('Pix para terceiro continua despesa e de terceiro continua receita', () => {
    expect(um('cc', 'saida', 100, 'Pix enviado', { categoriaId: '05070000' }).tipo).toBe('despesa');
    expect(um('cc', 'entrada', 100, 'Pix recebido', { categoriaId: '05090002' }).tipo).toBe('receita');
  });

  it('par único de mesmo valor em contas diferentes vira transferência', () => {
    expect(tipos([l('cc', 'saida', 500, 'Pix enviado'), l('cc2', 'entrada', 500, 'TED recebida', { dia: '2026-05-12' })]))
      .toEqual(['transferencia', 'transferencia']);
  });

  it('mais de um candidato não classifica nenhum', () => {
    expect(tipos([l('cc', 'saida', 500, 'Pix enviado'), l('cc2', 'entrada', 500, 'Pix'), l('cc3', 'entrada', 500, 'Pix')]))
      .toEqual(['despesa', 'receita', 'receita']);
  });

  it.each([
    ['3 dias de distância', l('cc2', 'entrada', 500, 'Pix', { dia: '2026-05-13' })],
    ['mesma conta', l('cc', 'entrada', 500, 'Pix')],
    ['descrição que não indica transferência', l('cc2', 'entrada', 500, 'Venda')],
    ['valor diferente', l('cc2', 'entrada', 500.01, 'Pix')],
  ])('não casa com %s', (_, entrada) => {
    expect(tipos([l('cc', 'saida', 500, 'Pix enviado'), entrada])).toEqual(['despesa', 'receita']);
  });

  it('o que o usuário já classificou à mão não serve de par', () => {
    const [s, e] = [l('cc', 'saida', 500, 'Pix'), l('cc2', 'entrada', 500, 'Pix')];
    expect(tipos([s, e], CONTAS, new Set([e.idExterno]))[0]).toBe('despesa');
  });
});

describe('RP-6 — aplicação e resgate', () => {
  it('renda fixa na conta é transferência em Investimentos, nos dois sentidos', () => {
    expect(um('cc', 'saida', 1000, 'CDB', { categoriaId: '03020000' })).toEqual({ tipo: 'transferencia', direcao: 'saida', categoria: 'Investimentos' });
    expect(um('cc', 'entrada', 1000, 'x', { categoriaId: '03020000' })).toEqual({ tipo: 'transferencia', direcao: 'entrada', categoria: 'Investimentos' });
  });

  it('proventos e rendimentos são receita', () => {
    expect(um('cc', 'entrada', 12, 'Dividendos resgate', { categoriaId: '03060000' }).tipo).toBe('receita');
    expect(um('cc', 'entrada', 12, 'Rendimento aplicacao').tipo).toBe('receita');
  });

  it('sem categoria, a descrição decide; compra categorizada não é aplicação', () => {
    expect(um('cc', 'saida', 1000, 'Aplicação RDB').categoria).toBe('Investimentos');
    expect(um('cc', 'saida', 30, 'Bar Cofrinho', { categoriaId: '11000000' }).tipo).toBe('despesa');
  });
});

it('a ordem dos lançamentos não muda a classificação', () => {
  const lote = [
    l('cc2', 'saida', 900, 'Fatura cartao'), l('cartao', 'entrada', 900, 'Pagamento recebido'),
    l('cc', 'saida', 500, 'Pix'), l('cc3', 'entrada', 500, 'Pix'), l('cc', 'saida', 10, 'Padaria'),
  ];
  const direto = classificar(lote, CONTAS);
  const inverso = classificar([...lote].reverse(), CONTAS);
  for (const { idExterno } of lote) expect(inverso.get(idExterno)).toEqual(direto.get(idExterno));
});

describe('RP-19 — pagamento reembolsado por inteiro', () => {
  const pago = (o) => l('cc', 'saida', 1709.1, 'Pagamento com Pix LOJA EXEMPLO E SERVICOS S.A', { categoriaId: '17030000', ...o });
  const volta = (o) => l('cc', 'entrada', 1709.1, 'Reembolso de pagamento com Pix LOJA EXEMPLO E SERVICO', { categoriaId: '07000000', ...o });

  it('pagamento e reembolso se anulam: nenhum conta como despesa ou receita', () => {
    expect(tipos([pago(), volta()])).toEqual(['transferencia', 'transferencia']);
    expect(tipos([pago(), pago(), volta(), volta()])).toEqual(Array(4).fill('transferencia'));
  });

  it('um reembolso anula um só pagamento', () => {
    expect(tipos([pago(), pago(), volta()]).filter((t) => t === 'despesa')).toHaveLength(1);
  });

  it('reembolso não vira par do pagamento feito por outro banco, que continua despesa', () => {
    const outroBanco = l('cc2', 'saida', 1709.1, 'PIX ENVIADO LOJA EXEMPLO E SER', { operacao: 'PIX' });
    expect(tipos([outroBanco, pago(), volta()])).toEqual(['despesa', 'transferencia', 'transferencia']);
    expect(tipos([outroBanco, volta()])).toEqual(['despesa', 'despesa']);
  });

  it.each([
    ['valor parcial', { valor: 1000 }],
    ['data anterior ao pagamento', { dia: '2026-05-09' }],
    ['mais de 90 dias depois', { dia: '2026-08-09' }],
    ['outra contraparte', { descricao: 'Reembolso de pagamento com Pix PADARIA CENTRAL' }],
    ['descrição sem nome', { descricao: 'Estorno lancamento Visa Electron 04/10' }],
  ])('não anula com %s: só abate o gasto (RP-20)', (_, o) => {
    expect(tipos([pago(), volta(o)])).toEqual(['despesa', 'despesa']);
  });

  it('Pix recebido da mesma loja, sem o banco dizer que é devolução, continua receita', () => {
    expect(tipos([pago(), volta({ descricao: 'Pix recebido LOJA EXEMPLO E SERVICOS' })])).toEqual(['despesa', 'receita']);
  });

  it('não mexe no que o usuário já classificou à mão', () => {
    const [p, v] = [pago(), volta()];
    expect(tipos([p, v], CONTAS, new Set([p.idExterno]))[1]).toBe('despesa');
  });
});

describe('RP-20 — o que o banco chama de devolução abate o gasto', () => {
  const pago = (valor, o) => l('cc', 'saida', valor, 'PIX ENVIADO   LOJA EXEMPLO DE PAGA', { categoriaId: '17030000', ...o });
  const volta = (valor, o) => l('cc', 'entrada', valor, 'PIX DEVOLVIDO   LOJA EXEMPLO DE PAGA', { categoriaId: '05090004', dia: '2026-05-18', ...o });
  const classes = (...lista) => { const r = classificar(lista, CONTAS); return lista.map((x) => r.get(x.idExterno)); };

  it('devolução parcial é despesa que entra, na categoria do pagamento', () => {
    expect(classes(pago(400), volta(150))[1]).toEqual({ tipo: 'despesa', direcao: 'entrada', categoria: 'Casa' });
  });

  it.each(['PIX DEVOLVIDO LOJA NOVA', 'ESTORNO LANCAMENTO VISA ELECTRON 24/11', 'Reembolso de pagamento com Pix LOJA NOVA'])(
    'sem achar o pagamento, "%s" ainda abate', (descricao) => {
      expect(um('cc', 'entrada', 30, descricao)).toMatchObject({ tipo: 'despesa', direcao: 'entrada' });
    });

  it.each(['Pix recebido Reembolso Viagem', 'PIX RECEBIDO ANA DEVOLUCAO'])('"%s" é alguém pagando: continua receita', (descricao) => {
    expect(um('cc', 'entrada', 30, descricao).tipo).toBe('receita');
  });

  it('o que sai com essa palavra não muda', () => {
    expect(um('cc', 'saida', 30, 'PIX DEVOLVIDO LOJA NOVA')).toMatchObject({ tipo: 'despesa', direcao: 'saida' });
  });

  it('devolve mais do que o pagamento: a categoria dele não vale', () => {
    expect(classes(pago(100), volta(150))[1].categoria).toBe('Outros');
  });

  it('acompanha a categoria que a pessoa deu ao pagamento', () => {
    expect(classes({ ...pago(400), categoriaEscolhida: 'Lazer' }, volta(150))[1].categoria).toBe('Lazer');
    expect(classes({ ...pago(400), categoriaEscolhida: 'Transferência' }, volta(150))[1].tipo).toBe('transferencia');
  });

  it('devolução de uma transferência é transferência, não abate gasto', () => {
    expect(classes(pago(400, { mesmoTitular: true }), volta(150))[1]).toMatchObject({ tipo: 'transferencia', categoria: 'Transferência' });
  });

  it('estorno de débito sem nome usa o pagamento de mesmo valor em até 10 dias, um para um', () => {
    const debito = (dia) => l('cc', 'saida', 27.94, 'DEBITO VISA ELECTRON LOJA', { categoriaId: '19000000', dia });
    const estorno = () => l('cc', 'entrada', 27.94, 'ESTORNO LANCAMENTO VISA ELECTRON 10/05', { categoriaId: '05000000' });
    expect(classes(debito('2026-05-08'), estorno())[1].categoria).toBe('Transporte');
    expect(classes(debito('2026-04-08'), estorno())[1].categoria).toBe('Outros');
    expect(classes(debito('2026-05-08'), estorno(), estorno()).map((c) => c.categoria).sort()).toEqual(['Outros', 'Transporte', 'Transporte']);
  });
});

describe('EC-8 — entre as duas pessoas do espaço', () => {
  const CASAL = new Map([
    ['ana', { tipo: 'corrente', conexaoId: 'A', usuario_id: 'ana' }],
    ['ana2', { tipo: 'corrente', conexaoId: 'A2', usuario_id: 'ana' }],
    ['bia', { tipo: 'corrente', conexaoId: 'B', usuario_id: 'bia' }],
    ['cartaoBia', { tipo: 'cartao', conexaoId: 'B', usuario_id: 'bia' }],
  ]);
  const M = { contraparteMembro: true };

  it('valor e data iguais entre as duas não bastam', () => {
    expect(tipos([l('ana', 'saida', 80, 'Pix enviado'), l('bia', 'entrada', 80, 'Pix recebido')], CASAL)).toEqual(['despesa', 'receita']);
  });

  it('entre contas da mesma pessoa a RP-5 continua valendo', () => {
    expect(tipos([l('ana', 'saida', 80, 'Pix enviado'), l('ana2', 'entrada', 80, 'Pix recebido')], CASAL)).toEqual(['transferencia', 'transferencia']);
  });

  it('uma ponta comprovada resolve a outra, se houver uma só candidata', () => {
    expect(tipos([l('ana', 'saida', 80, 'Pix enviado', M), l('bia', 'entrada', 80, 'Pix recebido')], CASAL)).toEqual(['transferencia', 'transferencia']);
    expect(tipos([l('ana', 'saida', 80, 'Pix enviado', M), l('bia', 'entrada', 80, 'Pix recebido'), l('bia', 'entrada', 80, 'Pix recebido')], CASAL))
      .toEqual(['transferencia', 'receita', 'receita']);
  });

  it('com as duas pontas comprovadas, um terceiro Pix igual continua receita', () => {
    expect(tipos([l('ana', 'saida', 80, 'Pix', M), l('bia', 'entrada', 80, 'Pix', M), l('bia', 'entrada', 80, 'Pix de cliente')], CASAL))
      .toEqual(['transferencia', 'transferencia', 'receita']);
  });

  it('uma paga a fatura da outra: só o débito que se diz fatura casa', () => {
    const pagamento = () => l('cartaoBia', 'entrada', 900, 'Pagamento recebido');
    expect(tipos([pagamento(), l('ana', 'saida', 900, 'Pagamento de fatura')], CASAL)).toEqual(['transferencia', 'transferencia']);
    expect(tipos([pagamento(), l('ana', 'saida', 900, 'Pix enviado')], CASAL)).toEqual(['transferencia', 'despesa']);
  });
});
