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
    const form = { ...formularioDe(doBanco), valor: '1.090,50', data: '2026-05-12' };
    expect(montarAlteracoes(doBanco, form)).toEqual({ valor: 1090.5, data_hora: '2026-05-12' });
  });
});

describe('tiposPermitidos — a direção do dinheiro é fato', () => {
  it('saída do banco pode ser despesa ou transferência, nunca receita', () => {
    expect(tiposPermitidos(doBanco)).toEqual(['despesa', 'transferencia']);
  });

  it('o que entrou pode ser receita, devolução de um gasto ou transferência', () => {
    expect(tiposPermitidos({ tipo: 'transferencia', direcao: 'entrada' })).toEqual(['receita', 'devolucao', 'transferencia']);
    expect(tiposPermitidos({ ...doBanco, tipo: 'receita', direcao: 'entrada' })).toEqual(['receita', 'devolucao', 'transferencia']);
  });

  it('no cartão, o que entrou nunca é receita (RP-20)', () => {
    expect(tiposPermitidos({ ...doBanco, direcao: 'entrada' }, { doCartao: true })).toEqual(['devolucao', 'transferencia']);
  });

  it('lançamento manual aceita todos os tipos', () => {
    expect(tiposPermitidos({ tipo: 'despesa', origem: 'manual' })).toHaveLength(4);
  });
});

describe('devolução de um gasto (RP-20)', () => {
  const pix = { ...doBanco, tipo: 'receita', direcao: 'entrada', categoria: 'Salário' };
  const devolvido = { ...pix, tipo: 'despesa', categoria: 'Casa' };

  it('é enviada como despesa que entra, e Salário não fica como categoria dela', () => {
    expect(montarAlteracoes(pix, aplicarTipo(formularioDe(pix), 'devolucao'))).toEqual({ tipo: 'despesa', direcao: 'entrada', categoria: 'Outros' });
  });

  it('abre já marcada, e trocar só a categoria não mexe no tipo', () => {
    expect(formularioDe(devolvido).tipo).toBe('devolucao');
    expect(montarAlteracoes(devolvido, { ...formularioDe(devolvido), categoria: 'Lazer' })).toEqual({ categoria: 'Lazer' });
  });

  it('a lançada à mão pode voltar a ser gasto comum', () => {
    const aMao = { ...devolvido, origem: 'manual' };
    expect(montarAlteracoes(aMao, aplicarTipo(formularioDe(aMao), 'despesa'))).toEqual({ tipo: 'despesa', direcao: 'saida' });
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
