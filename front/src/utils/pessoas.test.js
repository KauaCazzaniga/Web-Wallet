import { describe, it, expect } from 'vitest';
import { corDe, marcaDe, montarPessoas } from './pessoas';

const membro = (id, nome, cor, formato = 'linhas') => ({ id, nome, email: `${id}@teste.com`, voce: id === 'a', cor, formato });

describe('pessoas — cor e nome de cada uma', () => {
  it('cada pessoa tem a cor que escolheu', () => {
    const [ana, bia] = montarPessoas([membro('a', 'Ana Souza', 'rosa'), membro('b', 'Bia', 'azul', 'blocos')]);
    expect([ana.tom, ana.curto, ana.inicial]).toEqual(['rosa', 'Ana', 'A']);
    expect([bia.tom, bia.formato]).toEqual(['azul', 'blocos']);
    expect(corDe(ana, 'forte')).toBe('var(--p-rosa-forte)');
    expect(marcaDe(ana)).toMatchObject({ background: 'var(--p-rosa-vivo)' });
    expect(marcaDe(null)).toMatchObject({ background: 'var(--casa)' });
  });

  it('se as duas escolhem a mesma cor, continuam distinguíveis e com a cor escolhida', () => {
    const tons = (cor) => montarPessoas([membro('a', 'Ana', cor), membro('b', 'Bia', cor)]).map((p) => [p.cor, p.tom]);
    expect(tons('azul')).toEqual([['azul', 'azul'], ['azul', 'azul2']]);
    expect(tons('rosa')).toEqual([['rosa', 'rosa'], ['rosa', 'rosa2']]);
  });

  it('nomes que começam igual, ou são iguais, não viram a mesma inicial', () => {
    const iniciais = (...nomes) => montarPessoas(nomes.map((n, i) => membro(String(i), n, i ? 'rosa' : 'azul'))).map((p) => p.inicial);
    expect(iniciais('Ana', 'Alice')).toEqual(['An', 'Al']);
    expect(iniciais('Ana', 'Ana')).toEqual(['A1', 'A2']);
    expect(montarPessoas([membro('a', 'Ana Souza', 'azul'), membro('b', 'Ana Lima', 'rosa')]).map((p) => p.curto)).toEqual(['Ana Souza', 'Ana Lima']);
  });

  it('sem nome, usa o começo do e-mail; sem lista, devolve vazio', () => {
    expect(montarPessoas([membro('a', '', 'azul')])[0].curto).toBe('a');
    expect(montarPessoas(undefined)).toEqual([]);
  });
});
