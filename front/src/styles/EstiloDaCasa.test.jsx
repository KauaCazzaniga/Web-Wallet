// Testes: a cor da casa no app inteiro (EC-14): rotas, sessão e estilos reais, API simulada. Vale em todas as telas,
// de dentro e de fora, e antes de o servidor responder.

import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import api from '../services/api';
import { ANA, ESPACO, erroHttp, simularApi } from '../testes/renderizar';
import App from '../App';
import { JEITOS } from './tokens';
import { paletaDaCasa } from './paleta';

vi.mock('../services/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn(), defaults: { headers: {} } },
}));

// No Node o Vitest carrega a versão de servidor da biblioteca, que não tira o estilo global quando ele sai da tela.
// Aqui a saída é parte da regra (voltar à cor original), então vale a mesma versão que o navegador usa.
vi.mock('styled-components', () => import('styled-components/dist/styled-components.browser.esm.js'));

const VERDE = '#5fb283';
const CORAL = '#f07a70';
const CHAVE = '@WebWallet:corDaCasa';
const variavel = (nome) => getComputedStyle(document.documentElement).getPropertyValue(nome).trim();
const corDaBarra = () => document.querySelector('meta[name="theme-color"]')?.content;

const abrir = (endereco, rotas = {}) => {
  window.history.pushState({}, '', endereco);
  simularApi(api, {
    'GET /espaco': ESPACO, 'GET /categorias': { categorias: [] }, 'GET /contas': { contas: [] },
    'GET /pluggy/status': { disponivel: false }, 'GET /pluggy/credenciais': { origem: null, configurado: false, quantidadeDeConexoes: 0, podeCadastrar: true },
    ...rotas,
  });
  return render(<App />);
};
const comSessao = () => {
  localStorage.setItem('@WebWallet:token', 'jwt');
  localStorage.setItem('@WebWallet:user', JSON.stringify({ _id: ANA.id, name: ANA.nome, email: ANA.email }));
};
const naCasa = () => screen.findByRole('heading', { level: 1, name: 'Nossa casa' }, { timeout: 10000 });
/** O site original, com os valores deste repositório antes da cor da casa existir. */
const ehOriginal = () => {
  expect([variavel('--fundo'), variavel('--acao'), variavel('--superficie'), variavel('--titulo')]).toEqual(['#FBFCFE', '#28608F', '#FFFFFF', '#2A3450']);
  expect(variavel('--mistura').replaceAll(' ', '')).toBe('linear-gradient(105deg,#8CC4F26%,#F0EDF250%,#FBA6C394%)');
};

// Sem isto, o primeiro teste paga o carregamento das páginas e estoura o tempo.
beforeAll(() => Promise.all([import('../pages/Casa'), import('../pages/Login'), import('../pages/Lancamentos')]), 60000);
beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); sessionStorage.clear(); });

describe('sem cor escolhida', () => {
  it('o site é exatamente o original, sem nenhuma regra a mais', async () => {
    comSessao();
    abrir('/casa', { 'GET /espaco': { ...ESPACO, corDaCasa: null } });
    await naCasa();
    ehOriginal();
    expect(variavel('--clarao-inicio')).toBe('var(--p-azul-fundo)');
    expect(corDaBarra()).toBeUndefined();
    expect(document.head.textContent).not.toMatch(/:root:root:root:root\s*\{[^}]*--acao/);
  });
  it('servidor antigo, que não conhece a cor, deixa o site original e esquece a guardada', async () => {
    comSessao();
    localStorage.setItem(CHAVE, VERDE);
    abrir('/casa');
    await naCasa();
    await waitFor(ehOriginal);
    expect(localStorage.getItem(CHAVE)).toBeNull();
  });
});

describe('com a cor da casa', () => {
  it('molda as telas de dentro nos dois temas, com a barra do navegador e os tons das duas pessoas', async () => {
    comSessao();
    abrir('/casa', { 'GET /espaco': { ...ESPACO, corDaCasa: VERDE } });
    await naCasa();
    const { claro, escuro } = paletaDaCasa(VERDE);
    await waitFor(() => expect(variavel('--acao')).toBe(claro.acao));
    expect([variavel('--fundo'), variavel('--titulo'), corDaBarra()]).toEqual([claro.fundo, claro.titulo, claro.fundo]);
    expect([variavel('--p-azul-vivo'), variavel('--p-rosa-vivo')]).toEqual([claro.pessoas.claro.vivo, claro.pessoas.escuro.vivo]);
    expect(variavel('--raio')).toBe(JEITOS.azul.raio);

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Sua conta' }));
    await user.click(screen.getByRole('button', { name: 'Usar tema escuro' }));
    expect([variavel('--fundo'), variavel('--acao'), corDaBarra()]).toEqual([escuro.fundo, escuro.acao, escuro.fundo]);
    expect([variavel('--p-azul-vivo'), variavel('--p-rosa-vivo')]).toEqual([escuro.pessoas.claro.vivo, escuro.pessoas.escuro.vivo]);
  });

  it('o ícone da aba acompanha, e volta ao azul e rosa quando a cor sai', async () => {
    comSessao();
    const link = Object.assign(document.createElement('link'), { rel: 'icon', href: '/favicon.svg' });
    document.head.append(link);
    const { unmount } = abrir('/casa', { 'GET /espaco': { ...ESPACO, corDaCasa: VERDE } });
    await naCasa();
    await waitFor(() => expect(decodeURIComponent(link.href)).toContain(paletaDaCasa(VERDE).claro.pessoas.claro.forte));
    unmount();
    expect(link).toHaveAttribute('href', '/favicon.svg');
    link.remove();
  });

  it('vale antes de o servidor responder, com a última vista neste aparelho, e se ele falhar', async () => {
    comSessao();
    localStorage.setItem(CHAVE, VERDE);
    let responder;
    abrir('/casa', { 'GET /espaco': () => new Promise((ok) => { responder = ok; }) });
    await naCasa();
    expect(variavel('--acao')).toBe(paletaDaCasa(VERDE).claro.acao);
    responder({ ...ESPACO, corDaCasa: CORAL });
    await waitFor(() => expect(variavel('--acao')).toBe(paletaDaCasa(CORAL).claro.acao));
    expect(localStorage.getItem(CHAVE)).toBe(CORAL);
  });
  it('sem o servidor, a última cor vista continua', async () => {
    comSessao();
    localStorage.setItem(CHAVE, VERDE);
    abrir('/casa', { 'GET /espaco': erroHttp(500) });
    expect(await screen.findByText('Não foi possível carregar quem está na casa.', {}, { timeout: 10000 })).toBeInTheDocument();
    expect(variavel('--acao')).toBe(paletaDaCasa(VERDE).claro.acao);
  });

  it.each(['red', '#5fb283;} body{display:none} :root{--x:1', 'url(https://exemplo.com/x)', '{"cor":"#5fb283"}', '#fff'])(
    'valor adulterado no aparelho (%s) não entra no CSS', async (valor) => {
      comSessao();
      localStorage.setItem(CHAVE, valor);
      abrir('/casa', { 'GET /espaco': erroHttp(500) });
      await naCasa();
      ehOriginal();
      expect(document.head.textContent).not.toMatch(/body\s*\{\s*display|exemplo\.com/);
    });
  it('cor inválida vinda do servidor também não entra', async () => {
    comSessao();
    abrir('/casa', { 'GET /espaco': { ...ESPACO, corDaCasa: '#5fb283;}*{color:red}' } });
    await naCasa();
    expect(await screen.findByRole('region', { name: 'Contas de Bia' })).toBeInTheDocument();
    ehOriginal();
    expect(localStorage.getItem(CHAVE)).toBeNull();
  });
});

describe('a cor em teste acompanha a pessoa', () => {
  const testarFolha = async (rotas) => {
    comSessao();
    abrir('/casa', { 'GET /espaco': { ...ESPACO, corDaCasa: null }, 'GET /subscriptions': [], ...rotas });
    await naCasa();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('radio', { name: 'Folha' }));
    await user.click(screen.getAllByRole('link', { name: 'Lançamentos' })[0]);
    await screen.findByRole('heading', { level: 1, name: 'Lançamentos' }, { timeout: 10000 });
    return user;
  };
  const acaoVerde = paletaDaCasa(VERDE).claro.acao;

  it('vale nas outras telas, com a barra para decidir, e cancelar de lá volta à de antes', async () => {
    const user = await testarFolha();
    expect(variavel('--acao')).toBe(acaoVerde);
    expect(localStorage.getItem(CHAVE)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    ehOriginal();
    expect(screen.queryByRole('region', { name: 'Cor em teste' })).not.toBeInTheDocument();
  });
  it('dá para salvar de outra tela', async () => {
    const pedidos = [];
    const user = await testarFolha({ 'PUT /espaco/cor': ({ cor }) => { pedidos.push(cor); return { ...ESPACO, corDaCasa: cor }; } });
    await user.click(screen.getByRole('button', { name: 'Salvar para nós dois' }));
    await waitFor(() => expect(localStorage.getItem(CHAVE)).toBe(VERDE));
    expect(pedidos).toEqual([VERDE]);
    expect(variavel('--acao')).toBe(acaoVerde);
  });
  it('sair da conta descarta a que não foi salva', async () => {
    const user = await testarFolha();
    await user.click(screen.getByRole('button', { name: 'Sua conta' }));
    await user.click(screen.getByRole('button', { name: 'Sair' }));
    await screen.findByRole('button', { name: 'Entrar' }, { timeout: 10000 });
    ehOriginal();
  });
});

describe('telas de fora (a página inicial está em pages/Inicio.test.jsx)', () => {
  it.each(['/login', '/forgot-password', '/convite'])('%s usa a última cor vista neste aparelho', async (endereco) => {
    localStorage.setItem(CHAVE, VERDE);
    abrir(endereco);
    await screen.findByRole('heading', { level: 1 }, { timeout: 10000 });
    const { claro } = paletaDaCasa(VERDE);
    expect([variavel('--fundo'), variavel('--acao'), corDaBarra()]).toEqual([claro.fundo, claro.acao, claro.fundo]);
  });
  it('aparelho que nunca viu uma cor da casa mostra o Entrar original', async () => {
    abrir('/login');
    await screen.findByRole('button', { name: 'Entrar' }, { timeout: 10000 });
    ehOriginal();
    expect(corDaBarra()).toBeUndefined();
  });
  it('sair da conta não apaga a cor deste aparelho', async () => {
    localStorage.setItem(CHAVE, VERDE);
    comSessao();
    abrir('/casa', { 'GET /espaco': { ...ESPACO, corDaCasa: VERDE } });
    await naCasa();
    await waitFor(() => expect(variavel('--fundo')).toBe(paletaDaCasa(VERDE).claro.fundo));
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Sua conta' }));
    await user.click(screen.getByRole('button', { name: 'Sair' }));
    await screen.findByRole('button', { name: 'Entrar' }, { timeout: 10000 });
    expect(variavel('--superficie')).toBe(paletaDaCasa(VERDE).claro.superficie);
    expect(localStorage.getItem(CHAVE)).toBe(VERDE);
  });
});
