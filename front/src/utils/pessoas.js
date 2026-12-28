// Util: pessoas
// Responsabilidade: como cada pessoa do espaço aparece no app: nome curto, inicial e cor. A cor é a
//   que ela escolheu; se as duas escolherem a mesma, a segunda usa um tom mais escuro dela. Com uma cor da casa,
//   a mesma escolha diz qual dos dois tons é de quem.
// Depende de: nada (funções puras)

const primeiroNome = (nome) => String(nome || '').trim().split(/\s+/)[0] || '';

/** Cor em CSS de uma pessoa. `tom`: vivo (círculo, barra), suave (área grande), fundo, forte (marca fina), texto, linha. */
export const corDe = (pessoa, tom = 'suave') => `var(--p-${pessoa?.tom || 'azul'}-${tom})`;

/** Com uma cor da casa (EC-14), qual dos dois tons dela é de quem. Se as duas escolheram o mesmo, a segunda fica com o outro. */
export const TOM_NA_CASA = { azul: 'claro', rosa: 'escuro', azul2: 'escuro', rosa2: 'claro' };

/** Estilo de barra e de amostra. O filete dá os 3:1 que o tom vivo não tem no claro. Sem pessoa: a casa. */
export const marcaDe = (pessoa) => (pessoa
  ? { background: corDe(pessoa, 'vivo'), boxShadow: `inset 0 0 0 1px ${corDe(pessoa, 'forte')}` }
  : { background: 'var(--casa)', boxShadow: 'inset 0 0 0 1px var(--contorno)' });

/**
 * @param {Array<{ id, nome, email, voce, cor, formato }>} membros - na ordem do espaço, que é a mesma
 *   para as duas pessoas: por isso a cor de cada uma é igual nas duas telas
 * @returns {Array<object>} membros com `curto`, `inicial` e `tom` ('azul'|'rosa'|'azul2'|'rosa2')
 */
export const montarPessoas = (membros) => {
  const lista = Array.isArray(membros) ? membros : [];
  const curtos = lista.map((m) => primeiroNome(m.nome) || String(m.email || '').split('@')[0] || 'Você');
  const nomeRepetido = new Set(curtos.map((n) => n.toLowerCase())).size < curtos.length;
  const nomes = nomeRepetido ? lista.map((m, i) => String(m.nome || '').trim() || curtos[i]) : curtos;
  const iniciais = nomes.map((n) => n.charAt(0).toUpperCase());
  const inicialRepetida = new Set(iniciais).size < iniciais.length;

  return lista.map((m, i) => {
    const cor = m.cor === 'rosa' ? 'rosa' : 'azul';
    const repetida = i > 0 && lista[0].cor === m.cor;
    return {
      ...m,
      cor,
      formato: m.formato === 'blocos' ? 'blocos' : 'linhas',
      curto: nomes[i],
      // "An" e "Al" quando os dois nomes começam igual; nomes idênticos levam a ordem.
      inicial: inicialRepetida
        ? (nomes[0].slice(0, 2) === nomes[1]?.slice(0, 2) ? `${iniciais[i]}${i + 1}` : nomes[i].slice(0, 2))
        : iniciais[i],
      tom: repetida ? `${cor}2` : cor,
    };
  });
};
