// Testes: utils/assinaturas
// Domínio: Subscription: o que conta no total e de quem é.

import { describe, expect, it } from 'vitest';
import { categoriaPeloNome, resumirAssinaturas, tipoDoServico } from './assinaturas';

const assinatura = (extra) => ({ usuario_id: 'ana', valor: 30, billing_cycle: 'mensal', status: 'ativo', ...extra });

describe('Resumo das assinaturas', () => {
  it('a anual pesa um doze avos por mês e inteira no ano', () => {
    expect(resumirAssinaturas([assinatura(), assinatura({ usuario_id: 'bia', valor: 100, billing_cycle: 'anual' })])).toEqual({
      porMes: 38.33, porAno: 460, porPessoa: { ana: 30, bia: 8.33 },
    });
  });

  it('pausada e cancelada ficam fora', () => {
    expect(resumirAssinaturas([assinatura({ status: 'pausado' }), assinatura({ status: 'cancelado' })])).toEqual({ porMes: 0, porAno: 0, porPessoa: {} });
  });
});

describe('Serviço pelo nome', () => {
  it.each([
    ['Spotify Duo', 'assinaturas.spotify'], ['  NETFLIX ', 'assinaturas.netflix'], ['Disney+', 'assinaturas.disneyplus'],
    ['Max', 'assinaturas.max'], ['Maxima Academia', 'assinaturas.outros'], ['Academia', 'assinaturas.outros'],
  ])('%s é %s', (nome, categoria) => expect(categoriaPeloNome(nome)).toBe(categoria));

  it('serviço desconhecido usa o ícone comum', () => {
    expect(tipoDoServico('assinaturas.spotify')).toBe('musica');
    expect(tipoDoServico('assinaturas.outros')).toBe('outro');
    expect(tipoDoServico(undefined)).toBe('outro');
  });
});
