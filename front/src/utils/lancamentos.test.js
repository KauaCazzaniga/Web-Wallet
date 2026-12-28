import { describe, it, expect } from 'vitest';
import { agruparPorDia, filtrarLancamentos, notaDoTipo, tituloDoDia, valorComSinal } from './lancamentos';

const HOJE = '2026-12-26';
const l = (o) => ({ _id: 'x', tipo: 'despesa', direcao: 'saida', valor: 10, descricao: 'Padaria São João', categoria: 'Alimentação', usuario_id: 'a', contaId: null, data_hora: '2026-12-24T00:00:00.000Z', ...o });

describe('lista por dia', () => {
  it('agrupa pelo dia do calendário, do mais recente para o mais antigo', () => {
    const grupos = agruparPorDia([l({ _id: '1' }), l({ _id: '2', data_hora: '2026-12-26T00:00:00.000Z' }), l({ _id: '3' })]);
    expect(grupos.map((g) => [g.dia, g.itens.map((i) => i._id)])).toEqual([['2026-12-26', ['2']], ['2026-12-24', ['1', '3']]]);
  });

  it('diz hoje, ontem ou a data, com o ano só quando é outro', () => {
    expect(['2026-12-26', '2026-12-25', '2026-12-24', '2025-12-24'].map((d) => tituloDoDia(d, HOJE)))
      .toEqual(['Hoje, sábado', 'Ontem, sexta', '24 de dezembro, quinta', '24 de dezembro de 2025, quarta']);
  });
});

describe('busca e filtros', () => {
  const contas = [{ _id: 'c1', usuario_id: 'a', conjunta: true }];
  const lista = [
    l({ _id: 'pao' }), l({ _id: 'luz', descricao: 'Conta', categoria: 'gastos_fixos.energia', usuario_id: 'b' }),
    l({ _id: 'junto', descricao: 'Feira', contaId: 'c1' }), l({ _id: 'pix', tipo: 'transferencia', categoria: 'Transferência', descricao: 'Pix' }),
    l({ _id: 'renda', tipo: 'receita', direcao: 'entrada', categoria: 'Salário', descricao: 'Empresa' }),
  ];
  const ids = (filtros, contexto = { contas }) => filtrarLancamentos(lista, filtros, contexto).map((x) => x._id);

  it('a busca ignora acento e maiúscula e acha pelo nome da categoria', () => {
    expect(ids({ busca: 'sao joao' })).toEqual(['pao']);
    expect(ids({ busca: 'ENERGIA' })).toEqual(['luz']);
  });

  it('por pessoa, a conta conjunta aparece para as duas', () => {
    expect(ids({ pessoa: 'b' })).toEqual(['luz', 'junto']);
  });

  it('por categoria aceita o grupo da tela Mês, e o grupo traz só despesas', () => {
    expect(ids({ categoria: 'gastos_fixos' })).toEqual(['luz']);
    expect(ids({ categoria: 'gastos_fixos.energia' })).toEqual(['luz']);
    expect(ids({ categoria: 'outras' }, { ocultas: ['Alimentação'] })).toEqual(['pao', 'junto']);
    expect(ids({ categoria: 'Salário' })).toEqual(['renda']);
  });

  it('por natureza: saída é gasto, com a devolução que o abate; entrada é receita; transferência não é nenhum', () => {
    const devolucao = l({ _id: 'volta', direcao: 'entrada', descricao: 'Pix devolvido' });
    const com = (natureza) => filtrarLancamentos([...lista, devolucao], { natureza }, { contas }).map((x) => x._id);
    expect(com('saida')).toEqual(['pao', 'luz', 'junto', 'volta']);
    expect(com('entrada')).toEqual(['renda']);
    expect(com('')).toHaveLength(6);
  });

  it('por conta, "sem" traz o que foi digitado ou veio de PDF', () => {
    expect(ids({ conta: 'c1' })).toEqual(['junto']);
    expect(ids({ conta: 'sem' })).toHaveLength(4);
  });
});

describe('valor e nota', () => {
  it('entrada soma, saída subtrai, transferência não tem sinal', () => {
    const sinais = [l({}), l({ direcao: 'entrada' }), l({ tipo: 'receita', direcao: 'entrada' }), l({ tipo: 'transferencia' })].map((x) => valorComSinal(x)[0]);
    expect(sinais).toEqual(['−', '+', '+', 'R']);
  });
  it('explica o que não é gasto', () => {
    expect([l({}), l({ direcao: 'entrada' }), l({ tipo: 'receita' }), l({ tipo: 'transferencia' })].map(notaDoTipo))
      .toEqual(['', '', 'Receita', 'Transferência enviada, não conta']);
  });
});
