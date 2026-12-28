// Testes: as contas da tela Calendário (CV-1, CV-3 e CV-4).
import { describe, expect, it } from 'vitest';
import { descreverAvisos, mudarMes, ocorrencias, quandoVence, recadosDoMes, resumirMural, semanasDoMes, tambemCaem } from './vencimentos';

const HOJE = '2026-03-10';
const luz = (extra) => ({ _id: 'v1', titulo: 'Luz', valor: 100.1, data: '2026-01-31', repeticao: 'mensal', avisos: [1, 0], pagos: [], ...extra });

describe('CV-3: em que dias o vencimento cai', () => {
  // Os mesmos casos de back/src/utils/vencimentos.test.js: tela, e-mail e iPhone têm de concordar.
  it('todo dia 31 cai no último dia dos meses curtos e volta ao 31', () => {
    expect(ocorrencias(luz(), '2026-01-01', '2026-05-31')).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31']);
  });
  it('o de todo ano em 29 de fevereiro cai no dia 28 fora do ano bissexto', () => {
    expect(ocorrencias(luz({ data: '2024-02-29', repeticao: 'anual' }), '2025-01-01', '2028-12-31'))
      .toEqual(['2025-02-28', '2026-02-28', '2027-02-28', '2028-02-29']);
  });
  it('o de uma vez só não se repete, e nada cai antes da primeira data', () => {
    expect(ocorrencias(luz({ data: '2026-03-10', repeticao: 'unica' }), '2026-03-01', '2027-12-31')).toEqual(['2026-03-10']);
    expect(ocorrencias(luz({ data: '2026-03-10' }), '2026-01-01', '2026-04-30')).toEqual(['2026-03-10', '2026-04-10']);
  });
  it('dezembro vira janeiro do ano seguinte', () => {
    expect(ocorrencias(luz({ data: '2026-11-30' }), '2026-12-01', '2027-02-28')).toEqual(['2026-12-30', '2027-01-30', '2027-02-28']);
    expect([mudarMes('2026-12', 1), mudarMes('2026-01', -1)]).toEqual(['2027-01', '2025-12']);
  });
});

describe('o mural do mês', () => {
  const dias = (recados) => recados.map((r) => r.dia);

  it('virar o mês não esconde a conta atrasada, mas esconde a paga', () => {
    expect(dias(recadosDoMes([luz()], '2026-03', HOJE))).toEqual(['2026-02-28', '2026-03-31']);
    expect(dias(recadosDoMes([luz({ pagos: [{ dia: '2026-02-28', por: 'ana' }] })], '2026-03', HOJE))).toEqual(['2026-03-31']);
  });
  it('nos outros meses aparece só o que é deles', () => {
    expect(dias(recadosDoMes([luz()], '2026-02', HOJE))).toEqual(['2026-02-28']);
    expect(dias(recadosDoMes([luz()], '2026-04', HOJE))).toEqual(['2026-04-30']);
  });
  it('o que falta pagar vem antes do que já foi pago', () => {
    const lista = [luz({ data: '2026-03-05', repeticao: 'unica', pagos: [{ dia: '2026-03-05' }] }), luz({ _id: 'v2', titulo: 'IPTU', data: '2026-03-20', repeticao: 'unica' })];
    expect(recadosDoMes(lista, '2026-03', HOJE).map((r) => r.vencimento.titulo)).toEqual(['IPTU', 'Luz']);
  });
  it('o total soma só o que falta e diz quantos não têm valor, sem contar como zero', () => {
    const lista = [luz({ data: '2026-03-12', repeticao: 'unica' }), luz({ _id: 'v2', data: '2026-03-13', repeticao: 'unica', valor: 0.2 }),
      luz({ _id: 'v3', data: '2026-03-14', repeticao: 'unica', valor: null }), luz({ _id: 'v4', data: '2026-03-15', repeticao: 'unica', pagos: [{ dia: '2026-03-15' }] })];
    expect(resumirMural(recadosDoMes(lista, '2026-03', HOJE))).toEqual({ abertos: 3, valor: 100.3, semValor: 1 });
  });
});

describe('o que mais cai no mês', () => {
  const assinatura = { _id: 's1', nome: 'Música', valor: 21.9, billing_cycle: 'mensal', next_charge_date: '2026-03-20T00:00:00.000Z', status: 'ativo', usuario_id: 'ana' };
  const cartao = { _id: 'c1', banco: 'Banco Azul', numeroFinal: '1234', usuario_id: 'ana', fatura: { vencimento: '2026-03-15', valor: 900 } };
  const cair = (extra) => tambemCaem({ assinaturas: [assinatura], contas: [cartao], mes: '2026-03', hoje: HOJE, ...extra }).map((c) => `${c.nome} ${c.dia}`);

  it('traz assinatura ativa e fatura, por dia, e a assinatura nos meses seguintes', () => {
    expect(cair()).toEqual(['Fatura Banco Azul 2026-03-15', 'Música 2026-03-20']);
    expect(cair({ mes: '2026-04' })).toEqual(['Música 2026-04-20']);
  });
  it('a assinatura conta da data informada: dia 31 não vira 28, e a que ainda não começou não aparece', () => {
    const fim = { ...assinatura, next_charge_date: '2026-03-31T00:00:00.000Z', cobra_desde: '2026-01-31T00:00:00.000Z' };
    expect(cair({ assinaturas: [fim], contas: [] })).toEqual(['Música 2026-03-31']);
    expect(cair({ assinaturas: [{ ...assinatura, cobra_desde: '2026-05-20', next_charge_date: '2026-05-20' }], contas: [], mes: '2026-04' })).toEqual([]);
  });
  it('não promete o que já passou, a pausada, nem fatura zerada', () => {
    expect(cair({ hoje: '2026-03-21' })).toEqual([]);
    expect(cair({ assinaturas: [{ ...assinatura, status: 'pausado' }], contas: [{ ...cartao, fatura: { ...cartao.fatura, valor: 0 } }] })).toEqual([]);
  });
  it('cartão conectado pelas duas pessoas é uma fatura só', () => {
    expect(cair({ assinaturas: [], contas: [{ ...cartao, repetida: true }, { ...cartao, _id: 'c2', usuario_id: 'bia', repetida: true }] })).toHaveLength(1);
  });
});

describe('como a tela fala', () => {
  it.each([
    ['2026-03-10', 'Vence hoje'], ['2026-03-11', 'Vence amanhã, quarta'], ['2026-03-13', 'Vence em 3 dias, sexta'],
    ['2026-03-25', 'Vence em 25 de março, quarta'], ['2026-03-09', 'Venceu ontem'], ['2026-03-07', 'Venceu há 3 dias'], ['2025-12-10', 'Venceu em 10 de dezembro de 2025'],
  ])('%s: %s', (dia, texto) => expect(quandoVence(dia, HOJE)).toBe(texto));
  it('os avisos saem do mais cedo para o mais tarde', () => {
    expect(descreverAvisos([0, 7, 1])).toBe('avisa 7 dias antes, na véspera e no dia');
    expect(descreverAvisos([])).toBe('sem aviso');
  });
  it('as semanas começam no domingo e completam sete casas', () => {
    const semanas = semanasDoMes('2026-12');
    expect(semanas.every((s) => s.length === 7)).toBe(true);
    expect(semanas[0].indexOf('2026-12-01')).toBe(2);
    expect(semanas.flat().filter(Boolean)).toHaveLength(31);
  });
});
