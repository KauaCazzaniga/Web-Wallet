import { describe, it, expect } from 'vitest';
import { mensagemErroImportacao } from './erroImportacao';

const PADRAO = 'Erro ao importar extrato';

describe('mensagemErroImportacao', () => {
  it('mostra o motivo do backend em vez da mensagem genérica do axios', () => {
    const err = {
      message: 'Request failed with status code 400',
      response: { status: 400, data: { erro: 'Máximo de 200 transações por importação.' } },
    };
    expect(mensagemErroImportacao(err, PADRAO)).toBe('Máximo de 200 transações por importação.');
  });

  it('avisa que o servidor está inacessível quando não há conexão', () => {
    const err = { message: 'Network Error', code: 'ERR_NETWORK' };
    expect(mensagemErroImportacao(err, PADRAO)).toMatch(/conectar ao servidor/);
  });

  it('usa a mensagem padrão quando o backend responde sem motivo', () => {
    const err = { message: 'Request failed with status code 500', response: { status: 500, data: '' } };
    expect(mensagemErroImportacao(err, PADRAO)).toBe(PADRAO);
  });

  it('preserva a mensagem dos erros de leitura do extrato', () => {
    expect(mensagemErroImportacao(new Error('Nenhuma transação identificada neste extrato'), PADRAO))
      .toBe('Nenhuma transação identificada neste extrato');
    expect(mensagemErroImportacao(undefined, PADRAO)).toBe(PADRAO);
  });
});
