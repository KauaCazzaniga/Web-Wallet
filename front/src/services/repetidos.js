// Serviço: repetidos
// Responsabilidade: gastos que podem ter entrado duas vezes, um lançado pela pessoa e outro trazido pelo banco (RP-21).
// Depende de: api.js, services/extratos

import api from './api';
import { limparExtratos } from './extratos';

/** @returns {Promise<Array<{ nosso: object, doBanco: object }>>} */
export const listarRepetidos = async () => (await api.get('/wallet/repetidos')).data?.repetidos || [];

const decidir = (acao) => async ({ nosso, doBanco }) => {
  await api.post(`/wallet/repetidos/${acao}`, { nossoId: nosso._id, doBancoId: doBanco._id });
  limparExtratos();
};

/** É o mesmo gasto: fica só o do banco, com a categoria e o nome que a pessoa deu. */
export const juntarRepetido = decidir('juntar');
/** São dois gastos de verdade: os dois continuam contando. */
export const separarRepetido = decidir('separar');
