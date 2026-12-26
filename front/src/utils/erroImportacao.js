// Componente: erroImportacao (utils)
// Responsabilidade: traduz a falha da importação de extrato em mensagem para o usuário
// Depende de: nada (função pura)

/**
 * Prioriza o motivo enviado pelo backend (`{ erro }`): a `message` do axios
 * ("Request failed with status code 400") não diz o que corrigir.
 * @param {unknown} err
 * @param {string} padrao - usada quando não há motivo conhecido
 * @returns {string}
 */
export const mensagemErroImportacao = (err, padrao) => {
  const motivo = err?.response?.data?.erro;
  if (motivo) return motivo;
  if (err?.code === 'ERR_NETWORK') {
    return 'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.';
  }
  if (err?.response) return padrao;
  return err?.message || padrao;
};
