// Serviço: categorias
// Responsabilidade: categorias personalizadas, guardadas no servidor. Renomear e remover alteram
//   também lançamentos e metas, por isso limpam o cache de extratos.
// Depende de: api.js, services/extratos

import api from './api';
import { limparExtratos } from './extratos';

const CHAVE_LOCAL = (userKey) => `webwallet_custom_cats:${userKey}`;

/** Forma usada nas telas. `dona`: quem criou, a única pessoa que renomeia e remove. */
const paraTela = ({ _id, usuario_id, nome, icone }) => ({
  key: String(_id), label: nome, icon: icone, isDefault: false, dona: usuario_id ? String(usuario_id) : null,
});

export const listarCategorias = async () => {
  const { data } = await api.get('/categorias');
  return (data?.categorias || []).map(paraTela);
};

export const criarCategoria = async (nome, icone) => {
  const { data } = await api.post('/categorias', { nome, icone });
  return paraTela(data.categoria);
};

export const renomearCategoria = async (id, nome) => {
  try {
    const { data } = await api.patch(`/categorias/${id}`, { nome });
    return paraTela(data.categoria);
  } finally {
    // Também em falha: o servidor pode ter movido parte dos lançamentos antes dela.
    limparExtratos();
  }
};

export const removerCategoria = async (id) => {
  try {
    await api.delete(`/categorias/${id}`);
  } finally {
    limparExtratos();
  }
};

/**
 * Categorias que versões antigas guardavam só no navegador: são criadas no servidor uma vez.
 * @param {string} userKey
 * @returns {Promise<{ pendentes: object[], recusadas: string[] }>} `pendentes`: não enviadas por falha,
 *          que continuam guardadas aqui; `recusadas`: nomes que já existem no app ou no servidor
 */
export const enviarCategoriasLocais = async (userKey) => {
  let locais;
  try { locais = JSON.parse(localStorage.getItem(CHAVE_LOCAL(userKey))) || []; } catch { locais = []; }
  const pendentes = [];
  const recusadas = [];
  for (const categoria of Array.isArray(locais) ? locais : []) {
    try {
      await criarCategoria(categoria.label, categoria.icon);
    } catch (erro) {
      const status = erro?.response?.status;
      // 409: já existe, no app ou no servidor. 400: nome que nunca pôde ser usado em lançamento.
      if (status === 409) recusadas.push(categoria.label);
      else if (status !== 400) pendentes.push(categoria);
    }
  }
  if (pendentes.length) localStorage.setItem(CHAVE_LOCAL(userKey), JSON.stringify(pendentes));
  else localStorage.removeItem(CHAVE_LOCAL(userKey));
  return { pendentes, recusadas };
};
