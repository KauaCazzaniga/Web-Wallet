/* eslint-disable react-refresh/only-export-components */
// Apoio de teste: renderizar
// Responsabilidade: montar uma tela nova com os contextos do app e duas pessoas fictícias. A API é
//   sempre simulada pelo teste (`vi.mock('../services/api', ...)`).

import React from 'react';
import { vi } from 'vitest';
import { render } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { AuthContext } from '../contexts/AuthContext';
import { ThemeProvider } from '../contexts/ThemeContext';
import { EspacoProvider } from '../contexts/EspacoContext';
import { AvisoProvider } from '../contexts/AvisoContext';
import { FinanceProvider } from '../context/FinanceContext';

export const ANA = { id: 'ana', nome: 'Ana Souza', email: 'ana@exemplo.com', voce: true, cor: 'azul', formato: 'linhas' };
export const BIA = { id: 'bia', nome: 'Bia Lima', email: 'bia@exemplo.com', voce: false, cor: 'rosa', formato: 'blocos' };
export const ESPACO = { espacoId: 'e1', membros: [ANA, BIA], convite: null, podeConvidar: false };
export const SOZINHA = { espacoId: null, membros: [ANA], convite: null, podeConvidar: true };

/** Mostra a rota atual, para conferir navegação. */
function Endereco() {
  const { pathname, search, hash } = useLocation();
  return <span data-testid="endereco">{pathname + search + hash}</span>;
}

/**
 * @param {React.ReactNode} tela
 * @param {{ rota?: string|object, auth?: object }} [opcoes]
 */
export const renderizar = (tela, { rota = '/', auth = {} } = {}) => render(
  <MemoryRouter initialEntries={[rota]}>
    <ThemeProvider>
      <AuthContext.Provider value={{ user: { _id: ANA.id, name: ANA.nome, email: ANA.email }, authenticated: true, loading: false, logout: vi.fn(), ...auth }}>
        <FinanceProvider userKey="ana">
          <EspacoProvider>
            <AvisoProvider>{tela}<Endereco /></AvisoProvider>
          </EspacoProvider>
        </FinanceProvider>
      </AuthContext.Provider>
    </ThemeProvider>
  </MemoryRouter>,
);

/**
 * API simulada por rota: `rotas` recebe "GET /espaco" → corpo, ou função (corpo, caminho) → corpo. Rota sem
 * resposta falha, para o teste não passar por acaso.
 * @returns {{ chamadas: Array<{ rota: string, corpo: any }> }}
 */
export const simularApi = (api, rotas) => {
  const chamadas = [];
  const responder = (metodo) => async (caminho, ...resto) => {
    const corpo = ['GET', 'DELETE'].includes(metodo) ? undefined : resto[0];
    const semBusca = caminho.split('?')[0];
    chamadas.push({ rota: `${metodo} ${caminho}`, corpo });
    const chave = [`${metodo} ${caminho}`, `${metodo} ${semBusca}`].find((c) => c in rotas)
      ?? Object.keys(rotas).find((c) => c.includes('*') && `${metodo} ${semBusca}`.startsWith(c.replace('*', '')));
    if (!chave) throw Object.assign(new Error(`Sem resposta para ${metodo} ${caminho}`), { response: { status: 500 } });
    const resposta = rotas[chave];
    const data = typeof resposta === 'function' ? await resposta(corpo, caminho) : resposta;
    if (data instanceof Error) throw data;
    return { data };
  };
  ['get', 'post', 'patch', 'put', 'delete'].forEach((m) => api[m].mockImplementation(responder(m.toUpperCase())));
  return { chamadas };
};

/** Erro no formato do axios. */
export const erroHttp = (status, erro) => Object.assign(new Error(String(status)), { response: { status, data: { erro } } });
