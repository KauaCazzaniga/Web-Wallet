import { describe, it, expect } from 'vitest';
import { destinatarioDe } from './destinatario';

describe('EC-10 — destinatário de um lançamento', () => {
  it.each([
    ['Pix enviado João da Silva', 'joao silva', 'João da Silva'],
    ['PIX ENVIADO - PADARIA DO BAIRRO LTDA', 'padaria bairro ltda', 'Padaria do Bairro Ltda'],
    ['Transferência enviada para Maria Souza', 'maria souza', 'Maria Souza'],
    ['COMPRA CARTAO DEBITO MP*LOJADAESQUINA', 'mp lojadaesquina', 'Mp Lojadaesquina'],
  ])('"%s" é %s', (descricao, chave, nome) => {
    expect(destinatarioDe(descricao)).toEqual({ chave, nome });
  });

  it('data, parcela e número de loja não separam o mesmo destinatário', () => {
    const chaves = ['Mercado Azul 042', 'MERCADO AZUL 12/12', 'mercado azul 3/10'].map((d) => destinatarioDe(d).chave);
    expect(new Set(chaves)).toEqual(new Set(['mercado azul']));
  });

  it.each(['Pix 123.456.789-09 Carlos Lima', 'Pix ***.456.789-** Carlos Lima', '12.345.678/0001-90 CARLOS LIMA',
    'CARLOS LIMA12345678909'])('nunca guarda documento: "%s"', (descricao) => {
    const d = destinatarioDe(descricao);
    expect(JSON.stringify(d)).not.toMatch(/\d/);
    expect(d.chave).toBe('carlos lima');
  });

  it('a devolução é do mesmo destinatário do pagamento', () => {
    expect(['PIX DEVOLVIDO LOJA EXEMPLO', 'Reembolso de pagamento com Pix Loja Exemplo'].map((d) => destinatarioDe(d).chave))
      .toEqual(['loja exemplo', 'loja exemplo']);
  });

  it.each(['Pix enviado', 'Pagamento 123456', '', null, 'TED 99', 'ESTORNO LANCAMENTO VISA ELECTRON 24/11'])('sem ninguém reconhecível devolve null: %s', (descricao) => {
    expect(destinatarioDe(descricao)).toBeNull();
  });
});
