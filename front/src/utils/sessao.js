// Util: sessao
// Responsabilidade: o que o aparelho guarda da pessoa que entrou, e perceber que essa entrada terminou. Sem
//   isso, a sessão vencida deixava a pessoa dentro do app vendo só falhas.
// Depende de: localStorage

const TOKEN = '@WebWallet:token';
const USUARIO = '@WebWallet:user';

/** O prazo está dentro do token. Token que não dá para ler segue adiante: quem decide é o servidor. */
export const tokenVencido = (token, agora = Date.now()) => {
  try {
    const { exp } = JSON.parse(atob(token.split('.')[1].replaceAll('-', '+').replaceAll('_', '/')));
    return Number.isFinite(exp) && exp * 1000 <= agora;
  } catch {
    return false;
  }
};

export const lerToken = () => { try { return localStorage.getItem(TOKEN); } catch { return null; } };

/** @returns {{ user: object|null, vencida: boolean }} `vencida`: havia uma entrada, e o prazo dela passou */
export const lerSessao = () => {
  try {
    const token = localStorage.getItem(TOKEN);
    const user = JSON.parse(localStorage.getItem(USUARIO));
    if (!token || !user) return { user: null, vencida: false };
    return tokenVencido(token) ? { user: null, vencida: true } : { user, vencida: false };
  } catch {
    return { user: null, vencida: false };
  }
};

export const guardarSessao = (token, user) => {
  localStorage.setItem(TOKEN, token);
  localStorage.setItem(USUARIO, JSON.stringify(user));
};

export const apagarSessao = () => { [TOKEN, USUARIO].forEach((chave) => localStorage.removeItem(chave)); };

const ouvintes = new Set();

/** Avisa quando o servidor recusa a entrada atual. @returns {() => void} para deixar de ouvir */
export const aoPerderSessao = (fn) => { ouvintes.add(fn); return () => ouvintes.delete(fn); };

/** @param {string|null} tokenRecusado - o que foi no pedido; se a pessoa já entrou de novo, a recusa é da entrada antiga */
export const sessaoRecusada = (tokenRecusado) => {
  if ((tokenRecusado || null) === (lerToken() || null)) ouvintes.forEach((fn) => fn());
};
