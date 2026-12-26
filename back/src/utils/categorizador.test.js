// Testes: categorizador — o porte precisa dar a mesma saída do frontend.

import { describe, it, expect } from 'vitest';
import { sugerirCategoria } from './categorizador';
import { categoriaDoApp } from './categoriasPluggy';
import { sugerirCategoria as doFrontend } from '../../../front/src/utils/categorizador';
import { CATEGORIAS_IMPORTACAO } from '../../../front/src/utils/categorizador';
import { schemas } from '../middlewares/validate';

const DESCRICOES = [
  'NETFLIX.COM', 'Uber *Trip', 'iFood', 'Conta de luz CPFL', 'Claro celular', 'Farmácia São João', 'Unimed',
  'Holerite março', 'Prestação imóvel', 'STEAMGAMES', 'Pix enviado', '', 'Comgás', 'Condomínio Ed. Sol', 'SABESP',
  'Pagamento com Pix', 'Último boleto', 'MERCADOLIVRE', 'Supermercado', 'Petz', 'VANS*123', 'Youse Auto', '99app', 'Disney+',
];

describe('categorizador portado', () => {
  it.each(DESCRICOES)('sugere para "%s" a mesma categoria do frontend', (descricao) => {
    expect(sugerirCategoria(descricao)).toBe(doFrontend(descricao));
  });
});

describe('categoria da Pluggy → categoria do app', () => {
  it.each([
    ['01010000', 'Salário'], ['07020002', 'Educação'], ['07030001', 'Saúde'], ['07040001', 'Lazer'],
    ['08000000', 'Compras'], ['08030000', 'Pet'], ['08040000', 'Vestuário'], ['09000000', 'Assinaturas Online'], ['10000000', 'Alimentação'],
    ['11020000', 'Alimentação'], ['12010000', 'Lazer'], ['15030000', 'Impostos e Taxas'], ['17030000', 'Casa'], ['20000000', 'Seguros'], ['07000000', 'Serviços'],
    ['18020000', 'Saúde'], ['19050000', 'Transporte'], ['21000000', 'Lazer'],
  ])('%s vira %s, que é aceita pela API', (id, esperada) => {
    expect(categoriaDoApp(id, 'qualquer')).toBe(esperada);
    expect(schemas.transacao.validate({
      competencia: '2026-05', tipo: 'despesa', valor: 1, descricao: 'x', categoria: esperada,
    }).error).toBeUndefined();
  });

  it('a categoria do banco vence a descrição: Mercado Livre é compra, não alimentação', () => {
    expect(categoriaDoApp('08000000', 'MERCADO LIVRE')).toBe('Compras');
  });

  it.each(['Mercado Pago', 'MERCADOPAGO *PAGAMENTO', 'Pix enviado Mercado Pago IP'])(
    '%s é meio de pagamento, não mercado: não vira Alimentação', (descricao) => {
      expect(categoriaDoApp(null, descricao)).toBe('Outros');
      expect(doFrontend(descricao)).toBe('Outros');
    });

  it('loja paga pelo Mercado Pago segue pela loja, e mercado continua mercado', () => {
    expect(categoriaDoApp(null, 'Mercado Pago Padaria Sol')).toBe('Alimentação');
    expect(categoriaDoApp(null, 'Mercado Bom Preco')).toBe('Alimentação');
    expect(categoriaDoApp(null, 'MERCADO LIVRE')).toBe('Compras');
  });

  it('serviço genérico usa a descrição quando ela diz o que é', () => {
    expect(categoriaDoApp('07000000', 'PIX ENVIADO SECRETARIA DA FAZENDA')).toBe('Impostos e Taxas');
    expect(categoriaDoApp('07000000', 'Pix Marketplace')).toBe('Compras');
  });

  it('a API aceita toda categoria que o frontend oferece na importação', () => {
    for (const categoria of CATEGORIAS_IMPORTACAO) {
      expect(schemas.transacao.validate({
        competencia: '2026-05', tipo: 'despesa', valor: 1, descricao: 'x', categoria,
      }).error, categoria).toBeUndefined();
    }
  });

  it('nula ou não mapeada cai no categorizador por descrição', () => {
    expect(categoriaDoApp(null, 'Uber')).toBe('Transporte');
    expect(categoriaDoApp('05070000', 'PIX PADARIA')).toBe('Alimentação');
  });

  it('telecom reconhece celular pela operadora e assume internet no resto', () => {
    expect(categoriaDoApp('07010000', 'Vivo')).toBe('gastos_fixos.celular');
    expect(categoriaDoApp('07010000', 'Desktop SA')).toBe('gastos_fixos.internet');
  });
});
