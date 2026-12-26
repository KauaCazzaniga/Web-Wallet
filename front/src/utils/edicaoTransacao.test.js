// Testes: utils/edicaoTransacao
// Domínio: edição de transação; o que o usuário edita vence a sincronização (RP-7).

import { describe, it, expect } from 'vitest';
import {
  aplicarCategoria, aplicarTipo, formularioDe, montarAlteracoes, tiposPermitidos,
} from './edicaoTransacao';

const doBanco = {
  _id: 't1', tipo: 'despesa', direcao: 'saida', origem: 'pluggy',
  categoria: 'Outros', valor: 80, data_hora: '2026-05-10T15:00:00.000Z',
};

describe('montarAlteracoes — só o que mudou vira edição (RP-7)', () => {
  it('trocar a categoria não congela valor nem data', () => {
    const form = { ...formularioDe(doBanco), categoria: 'Lazer' };
    expect(montarAlteracoes(doBanco, form)).toEqual({ categoria: 'Lazer' });
  });

  it('nada mudou, nada é enviado', () => {
    expect(montarAlteracoes(doBanco, formularioDe(doBanco))).toEqual({});
  });

  it('envia valor e data quando o usuário os altera', () => {
    const form = { ...formularioDe(doBanco), valor: '90.5', data: '2026-05-12' };
    expect(montarAlteracoes(doBanco, form)).toEqual({ valor: 90.5, data_hora: '2026-05-12' });
  });
});

describe('tiposPermitidos — a direção do dinheiro é fato', () => {
  it('saída do banco pode ser despesa ou transferência, nunca receita', () => {
    expect(tiposPermitidos(doBanco)).toEqual(['despesa', 'transferencia']);
  });

  it('desmarcar transferência recebida volta para receita', () => {
    expect(tiposPermitidos({ tipo: 'transferencia', direcao: 'entrada' })).toEqual(['receita', 'transferencia']);
  });

  it('estorno de cartão não pode virar receita (RP-20)', () => {
    expect(tiposPermitidos({ ...doBanco, direcao: 'entrada' })).toEqual(['despesa', 'transferencia']);
  });

  it('lançamento manual aceita os três tipos', () => {
    expect(tiposPermitidos({ tipo: 'despesa', origem: 'manual' })).toHaveLength(3);
  });
});

describe('tipo e categoria andam juntos', () => {
  const form = formularioDe(doBanco);

  it('marcar transferência troca a categoria de gasto por Transferência', () => {
    expect(aplicarTipo(form, 'transferencia')).toMatchObject({ tipo: 'transferencia', categoria: 'Transferência' });
  });

  it('desmarcar transferência não deixa categoria de transferência numa despesa', () => {
    expect(aplicarTipo({ ...form, tipo: 'transferencia', categoria: 'Investimentos' }, 'despesa').categoria).toBe('Outros');
  });

  it('escolher Investimentos torna o movimento uma transferência (RP-10)', () => {
    expect(aplicarCategoria(form, 'Investimentos').tipo).toBe('transferencia');
  });
});
