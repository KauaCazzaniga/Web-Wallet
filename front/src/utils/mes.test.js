import { describe, it, expect } from 'vitest';
import {
  assinaturasPrevistas, dividirGastos, limiteDaCasa, montarCategorias, montarEhDe, quantoDaParaGastar,
  fraseDoMes, nomeDoMes, opcoesDeMes, reservarMural,
} from './mes';

const HOJE = '2026-12-26';
const MES = '2026-12';
const gasto = (valor, o = {}) => ({ tipo: 'despesa', direcao: 'saida', valor, categoria: 'Compras', usuario_id: 'a', data_hora: '2026-12-10T00:00:00.000Z', descricao: 'Loja', ...o });
const assinatura = (nome, dia, o = {}) => ({ _id: nome, nome, valor: 30, status: 'ativo', billing_cycle: 'mensal', next_charge_date: `${dia}T00:00:00.000Z`, usuario_id: 'a', ...o });
const prever = (assinaturas, transacoes = []) => assinaturasPrevistas({ assinaturas, transacoes, mes: MES, hoje: HOJE });

describe('limite da casa', () => {
  it('é o valor único do mês; sem ele, a soma dos limites por categoria', () => {
    expect(limiteDaCasa({ __total__: 7300, Lazer: 250 })).toBe(7300);
    expect(limiteDaCasa({ Lazer: 250, Casa: 100, Investimentos: 900 })).toBe(350);
  });
  it('sem nada definido é null, nunca zero', () => {
    expect([limiteDaCasa({}), limiteDaCasa(null), limiteDaCasa({ __total__: 0 })]).toEqual([null, null, null]);
  });
});

describe('ainda vai cair', () => {
  it('conta a assinatura ativa que cobra até o fim do mês', () => {
    expect(prever([assinatura('Filmes', '2026-12-29')])).toEqual([{ id: 'Filmes', nome: 'Filmes', valor: 30, dia: '2026-12-29', usuario_id: 'a' }]);
  });

  it('não conta duas vezes a que já caiu, pelo nome no lançamento', () => {
    const lista = [assinatura('Música Boa', '2026-12-28')];
    expect(prever(lista, [gasto(35, { descricao: 'PG *MUSICABOA SP' })])).toEqual([]);
  });

  it('reconhece a cobrança com outro nome pelo valor igual em data próxima, mas não em data distante', () => {
    const lista = [assinatura('Academia', '2026-12-27', { valor: 99.9 })];
    expect(prever(lista, [gasto(99.9, { descricao: 'REDE FIT', data_hora: '2026-12-25T00:00:00.000Z' })])).toEqual([]);
    expect(prever(lista, [gasto(99.9, { descricao: 'REDE FIT', data_hora: '2026-12-05T00:00:00.000Z' })])).toHaveLength(1);
  });

  it('um lançamento paga uma assinatura só', () => {
    const lista = [assinatura('Um', '2026-12-27'), assinatura('Dois', '2026-12-27')];
    expect(prever(lista, [gasto(30, { data_hora: '2026-12-26T00:00:00.000Z' })])).toHaveLength(1);
  });

  // A API avança a próxima cobrança: em 26/12, quem cobra no dia 24 aparece como 24/01, e `cobra_desde` guarda a informada.
  it('vencida há poucos dias ainda é esperada; há mais tempo, não', () => {
    expect(prever([assinatura('Recente', '2027-01-24', { cobra_desde: '2026-10-24' })])).toMatchObject([{ dia: '2026-12-24' }]);
    expect(prever([assinatura('Antiga', '2027-01-10', { cobra_desde: '2026-10-10' })])).toHaveLength(0);
  });

  it('a que só começa a cobrar em outro mês não desconta neste', () => {
    expect(prever([assinatura('Mês que vem', '2027-01-28'), assinatura('Daqui a dois meses', '2027-02-28', { cobra_desde: '2027-02-28' })])).toEqual([]);
  });

  it('a anual cobra no mês dela, e não no mesmo mês de um ano antes', () => {
    expect(prever([assinatura('Domínio', '2027-12-28', { billing_cycle: 'anual' })])).toEqual([]);
    expect(prever([assinatura('Domínio', '2026-12-28', { billing_cycle: 'anual', cobra_desde: '2024-12-28' })])).toHaveLength(1);
  });

  it('todo dia 31 continua sendo 31 depois de um mês curto', () => {
    const previstas = assinaturasPrevistas({
      assinaturas: [assinatura('Fim do mês', '2027-03-31', { cobra_desde: '2027-01-31' })], transacoes: [], mes: '2027-03', hoje: '2027-03-02',
    });
    expect(previstas).toMatchObject([{ dia: '2027-03-31' }]);
  });

  it('nome curto só vale como palavra inteira, e outra compra na mesma loja não é a assinatura', () => {
    const max = [assinatura('Max', '2026-12-28', { valor: 39.9 })];
    expect(prever(max, [gasto(41, { descricao: 'MAXI MERCADO' })])).toHaveLength(1);
    expect(prever(max, [gasto(44.9, { descricao: 'PG *MAX 0800' })])).toEqual([]);
    expect(prever([assinatura('Loja Boa', '2026-12-28')], [gasto(480, { descricao: 'LOJA BOA' })])).toHaveLength(1);
  });

  it('estorno com o nome da assinatura não é a cobrança dela', () => {
    expect(prever([assinatura('Música', '2026-12-28')], [gasto(30, { descricao: 'MUSICA', direcao: 'entrada' })])).toHaveLength(1);
  });

  it('anual só no mês dela; pausada e cancelada nunca', () => {
    expect(prever([
      assinatura('Anual de março', '2027-03-28', { billing_cycle: 'anual' }),
      assinatura('Pausada', '2026-12-28', { status: 'pausado' }),
      assinatura('Cancelada', '2026-12-28', { status: 'cancelado' }),
    ])).toEqual([]);
    expect(prever([assinatura('Anual de dezembro', '2026-12-28', { billing_cycle: 'anual' })])).toHaveLength(1);
  });

  it('mês passado ou futuro não tem previsão', () => {
    expect(assinaturasPrevistas({ assinaturas: [assinatura('X', '2026-12-29')], transacoes: [], mes: '2026-11', hoje: HOJE })).toEqual([]);
  });
});

describe('quanto ainda dá para gastar', () => {
  const calcular = (o) => quantoDaParaGastar({ transacoes: [], limites: { __total__: 1000 }, mes: MES, hoje: HOJE, ...o });

  it('é o limite menos o gasto menos o previsto, dividido pelos dias que faltam, contando hoje', () => {
    const r = calcular({ transacoes: [gasto(600)], previstas: [{ valor: 40 }] });
    expect(r).toMatchObject({ limite: 1000, gasto: 600, previsto: 40, resta: 360, diasRestantes: 6, porDia: 60, ultimoDia: '2026-12-31' });
  });

  it('estorno no cartão abate; transferência e aporte não contam', () => {
    expect(calcular({ transacoes: [
      gasto(100), gasto(40, { direcao: 'entrada' }), gasto(500, { tipo: 'transferencia' }), gasto(300, { categoria: 'Investimentos' }),
    ] }).gasto).toBe(60);
  });

  it('o valor por dia é arredondado para baixo: gastar isso todo dia não estoura', () => {
    expect(calcular({ limites: { __total__: 100 } }).porDia).toBe(16.66);
  });

  it('limite estourado fica negativo e sem valor por dia', () => {
    expect(calcular({ transacoes: [gasto(1200)] })).toMatchObject({ resta: -200, porDia: null });
  });

  it('sem limite não inventa saldo', () => {
    expect(calcular({ limites: {}, transacoes: [gasto(50)] })).toMatchObject({ limite: null, resta: null, porDia: null, gasto: 50 });
  });

  it('mês passado não tem valor por dia', () => {
    expect(calcular({ mes: '2026-11' })).toMatchObject({ porDia: null, diasRestantes: 0, ultimoDia: '2026-11-30' });
  });
});

describe('reservando as contas do mural', () => {
  const conta = (titulo, data, valor, o = {}) => ({ _id: titulo, titulo, data, valor, repeticao: 'unica', pagos: [], ...o });
  const reservar = (vencimentos, o = {}) => reservarMural({ resta: 1000, vencimentos, mes: MES, hoje: HOJE, ...o });

  it('desconta à parte o que falta pagar no mês, com o que ficou atrasado; o que foi pago não', () => {
    expect(reservar([
      conta('Luz', '2026-12-29', 200), conta('Atrasada', '2026-12-20', 50.5), conta('Condomínio', '2026-12-28', 300, { pagos: [{ dia: '2026-12-28' }] }),
      conta('Janeiro', '2027-01-05', 900), conta('Sem valor', '2026-12-30', null),
    ])).toEqual({ reservado: 250.5, sobra: 749.5, semValor: 1 });
    expect(reservar([conta('IPTU', '2026-12-29', 1200)]).sobra).toBe(-200);
  });

  it('sem limite, sem conta em aberto ou em outro mês não diz nada', () => {
    const luz = [conta('Luz', '2026-12-29', 200)];
    expect([reservar(luz, { resta: null }), reservar([]), reservar(luz, { mes: '2026-11' }), reservar([conta('X', '2026-12-29', null)])])
      .toEqual([null, null, null, null]);
  });
});

describe('de quem é cada gasto', () => {
  const pessoas = [{ id: 'a' }, { id: 'b' }];
  const contas = [{ _id: 'c1', usuario_id: 'a', conjunta: true }, { _id: 'c2', usuario_id: 'b' }];

  it('da casa: gasto fixo, categoria Casa e conta conjunta; o resto é de quem pagou', () => {
    const r = dividirGastos({ contas, pessoas, transacoes: [
      gasto(1000, { categoria: 'gastos_fixos.aluguel' }), gasto(200, { categoria: 'Casa', usuario_id: 'b' }),
      gasto(50, { contaId: 'c1' }), gasto(30), gasto(70, { usuario_id: 'b', contaId: 'c2' }),
    ] });
    expect(r).toEqual({ total: 1350, casa: 1250, so: { a: 30, b: 70 }, pago: { a: 1080, b: 270 } });
    expect(r.casa + r.so.a + r.so.b).toBe(r.total);
  });

  it('sozinha, a pessoa também tem as contas da casa separadas', () => {
    expect(dividirGastos({ contas: [], pessoas: [{ id: 'a' }], transacoes: [gasto(10), gasto(90, { categoria: 'Casa' })] }))
      .toMatchObject({ casa: 90, so: { a: 10 } });
  });

  it('filtro por pessoa inclui a conta conjunta para as duas', () => {
    const itens = [gasto(1, { contaId: 'c1' }), gasto(2, { usuario_id: 'b', contaId: 'c2' })];
    const valores = (id) => itens.filter(montarEhDe(id, contas)).map((t) => t.valor);
    expect([valores('a'), valores('b'), valores('')]).toEqual([[1], [1, 2], [1, 2]]);
    expect(contas.filter(montarEhDe('b', contas))).toHaveLength(2);
  });
});

describe('gasto por categoria', () => {
  it('a soma das linhas é o total das despesas, com contas fixas e assinaturas juntas e ocultas em "Outras categorias"', () => {
    const transacoes = [
      gasto(100), gasto(50, { categoria: 'gastos_fixos.agua' }), gasto(70, { categoria: 'gastos_fixos.gas', usuario_id: 'b' }),
      gasto(20, { categoria: 'Pet' }), gasto(5, { categoria: 'Salário' }), gasto(9, { categoria: 'assinaturas.filmes' }),
      gasto(3, { categoria: 'assinaturas.musica' }), gasto(900, { tipo: 'receita', direcao: 'entrada', categoria: 'Salário' }),
    ];
    const linhas = montarCategorias({ transacoes, ocultas: ['Pet'] });
    expect(linhas.map((l) => [l.nome, l.gasto])).toEqual([['Contas fixas', 120], ['Compras', 100], ['Outras categorias', 25], ['Assinaturas', 12]]);
    expect(linhas[0].porPessoa).toEqual({ a: 50, b: 70 });
    expect(linhas.reduce((s, l) => s + l.gasto, 0)).toBe(257);
  });

  it('compara com o limite e mostra a categoria com limite ainda sem gasto', () => {
    const linhas = montarCategorias({ transacoes: [gasto(120)], limites: { Compras: 100, Lazer: 80, __total__: 500 } });
    expect(linhas.map((l) => [l.nome, l.limite, l.resta])).toEqual([['Compras', 100, -20], ['Lazer', 80, 80]]);
  });

  it('sem limite, resta é null', () => {
    expect(montarCategorias({ transacoes: [gasto(10)] })[0]).toMatchObject({ limite: null, resta: null });
  });
});

describe('meses oferecidos', () => {
  const hoje = '2026-12-26';
  it('o futuro só aparece quando já tem parcela, e a seta pula mês vazio', () => {
    const p = opcoesDeMes({ mes: '2026-12', meses: ['2026-11', '2027-02', '2026-12'], hoje });
    expect(p).toEqual({ passados: ['2026-12', '2026-11'], futuros: ['2027-02'], anterior: '2026-11', proximo: '2027-02' });
    expect(opcoesDeMes({ mes: '2027-02', meses: ['2027-02'], hoje }).proximo).toBeNull();
  });
  it('para trás é livre e a volta passa mês a mês', () => {
    expect(opcoesDeMes({ mes: '2026-01', meses: [], hoje })).toMatchObject({ anterior: '2025-12', proximo: '2026-02' });
  });
  it('diz o ano só quando é outro', () => {
    expect([nomeDoMes('2026-03', hoje), nomeDoMes('2027-01', hoje)]).toEqual(['março', 'janeiro de 2027']);
  });
});

describe('a frase da tela', () => {
  const hoje = '2026-12-26';
  const frase = (conta, mes = '2026-12', dois = true) => {
    const f = fraseDoMes({ conta: { limite: 100, gasto: 0, previsto: 0, resta: 100, ...conta }, mes, hoje, dois });
    return `${f.frase} ${f.valor} ${f.tom}`;
  };
  it('muda com a situação do limite', () => {
    expect(frase({ gasto: 40, resta: 60 })).toBe('Em dezembro, vocês ainda podem gastar 60 normal');
    expect(frase({ gasto: 130, resta: -30 })).toBe('Em dezembro, vocês passaram do limite em 30 alerta');
    expect(frase({ gasto: 90, previsto: 30, resta: -20 })).toBe('Em dezembro, com o que ainda vai cair, vocês passam do limite em 20 alerta');
    expect(frase({ limite: null, gasto: 70, resta: null })).toBe('Em dezembro, vocês já gastaram 70 normal');
  });
  it('mês passado é conta fechada e futuro é só parcela a vencer', () => {
    expect(frase({ gasto: 40, resta: 60 }, '2026-11')).toBe('Em novembro, sobrou do limite 60 normal');
    expect(frase({ limite: null, gasto: 40, resta: null }, '2026-11')).toBe('Em novembro, vocês gastaram 40 normal');
    expect(frase({ gasto: 40, resta: 60 }, '2027-01')).toBe('Parcelas a vencer em janeiro de 2027 40 normal');
  });
  it('fala no singular com quem usa sozinho', () => {
    expect(frase({}, '2026-12', false)).toBe('Em dezembro, você ainda pode gastar 100 normal');
  });
});
