// Util: convite
// Responsabilidade: o token do convite entre o link e o aceite. Ele vem no fragmento (#), que o navegador
//   nunca envia ao servidor, sai do endereço assim que é lido e fica só nesta aba, até ser usado.
// Depende de: sessionStorage

const CHAVE = '@WebWallet:convite';
const FORMATO = /^[\w-]{20,200}$/;

/** Link que a pessoa convidada abre. */
export const linkDoConvite = (token, origem = window.location.origin) => `${origem}/convite#${token}`;

/** Lê o token do fragmento e o guarda nesta aba. @returns {string|null} o que veio ou o já guardado */
export const receberConvite = (fragmento) => {
  const token = String(fragmento || '').replace(/^#/, '');
  try {
    if (FORMATO.test(token)) sessionStorage.setItem(CHAVE, token);
    return sessionStorage.getItem(CHAVE);
  } catch {
    return FORMATO.test(token) ? token : null;
  }
};

export const esquecerConvite = () => { try { sessionStorage.removeItem(CHAVE); } catch { /* sem armazenamento */ } };

/**
 * Para onde ir depois de entrar: o convite em aberto vem primeiro, depois a tela pedida.
 * @param {{ de?: string }|null} estado - `location.state` do login
 */
export const destinoAposEntrar = (estado) => {
  if (receberConvite('')) return '/convite';
  const de = String(estado?.de || '');
  // Só endereço interno: "//site" é outro servidor.
  return /^\/(?!\/)/.test(de) ? de : '/mes';
};
