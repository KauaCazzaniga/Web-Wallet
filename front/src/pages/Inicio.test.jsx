// Testes: página inicial pública, com o app inteiro (rotas, sessão e tema reais, API simulada)
// Domínio: Auth: quem não entrou conhece o app sem que exista caminho para cadastro aberto (EC-12).

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import api from '../services/api';
import { ANA, SOZINHA, simularApi } from '../testes/renderizar';
import { MES } from '../components/inicio/exemplo';
import { paletaPublica } from '../styles/paleta';
import { PUBLICO } from '../styles/tokens';
import App from '../App';

vi.mock('../services/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn(), defaults: { headers: {} } },
}));

const PERGUNTA = /a gente já pagou a luz\?/;
const raiz = document.documentElement;
const corDoFundo = () => getComputedStyle(raiz).getPropertyValue('--fundo').trim().toUpperCase();
const abrir = (endereco = '/') => {
  window.history.pushState({}, '', endereco);
  const servidor = simularApi(api, { 'GET /espaco': SOZINHA, 'GET /categorias': { categorias: [] } });
  render(<App />);
  return { ...servidor, user: userEvent.setup() };
};
const pagina = () => screen.findByRole('heading', { level: 1, name: PERGUNTA }, { timeout: 10000 });
const telaEntrar = () => screen.findByRole('heading', { level: 1, name: 'Entrar' }, { timeout: 10000 });

// As páginas são baixadas ao entrar na rota: sem isto, o primeiro teste paga o carregamento e estoura o tempo.
beforeAll(() => Promise.all([import('./Inicio'), import('./Login'), import('./Mes')]), 60000);
beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); sessionStorage.clear(); });

describe('Quem vê a página', () => {
  it('quem não entrou a vê em "/", com um título só, sem chamar o servidor', async () => {
    const { chamadas } = abrir();
    await pagina();
    expect(window.location.pathname).toBe('/');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    await waitFor(() => expect(document.title).toBe('Waltrix: as contas da casa, na mesma mesa'));
    expect(document.querySelector('meta[name="description"]').content).toMatch(/quanto ainda cabe no mês/);
    ['banner', 'main', 'contentinfo'].forEach((papel) => expect(screen.getByRole(papel)).toBeInTheDocument());
    expect(chamadas).toEqual([]);
    // Procurar por papel na página inteira é lento no jsdom.
  }, 60000);

  it('quem já entrou vai ao Mês sem que ela apareça em momento algum', async () => {
    localStorage.setItem('@WebWallet:token', 'jwt');
    localStorage.setItem('@WebWallet:user', JSON.stringify({ _id: ANA.id, name: ANA.nome, email: ANA.email }));
    let apareceu = false;
    const vigia = new MutationObserver(() => { apareceu ||= PERGUNTA.test(document.body.textContent); });
    vigia.observe(document.body, { childList: true, subtree: true });
    abrir();
    await waitFor(() => expect(window.location.pathname).toBe('/mes'));
    vigia.disconnect();
    expect(apareceu).toBe(false);
  });
});

describe('Cadastro fechado (EC-12)', () => {
  it('todo link leva a Entrar ou a um ponto da própria página, nunca ao cadastro', async () => {
    abrir();
    await pagina();
    const destinos = new Set(screen.getAllByRole('link').map((l) => l.getAttribute('href')));
    expect([...destinos].sort()).toEqual(['#conteudo', '#convite', '/login']);
    expect(screen.queryByText(/criar conta|cadastre-se/i)).not.toBeInTheDocument();
  });

  it('"Recebi um convite" leva à explicação: abrir o link recebido ou pedir um convite', async () => {
    abrir();
    await pagina();
    screen.getAllByRole('link', { name: 'Recebi um convite' }).forEach((l) => expect(l).toHaveAttribute('href', '#convite'));
    const explicacao = document.getElementById('convite');
    expect(explicacao).toHaveTextContent('Abra o link que chegou para você');
    expect(explicacao).toHaveTextContent('Peça a quem já usa o Waltrix');
  });

  it('Entrar abre /login, que continua sem oferecer cadastro', async () => {
    const { user } = abrir();
    await pagina();
    await user.click(within(screen.getByRole('main')).getAllByRole('link', { name: 'Entrar' })[0]);
    await telaEntrar();
    expect(window.location.pathname).toBe('/login');
    expect(screen.queryByRole('link', { name: /criar conta/i })).not.toBeInTheDocument();
  });
});

describe('Sempre clara', () => {
  it('com o app no escuro, a página é bege, e a preferência fica como estava, aqui e em Entrar', async () => {
    localStorage.setItem('@WebWallet:theme', 'dark');
    const { user } = abrir();
    await pagina();
    expect(corDoFundo()).toBe(PUBLICO.claro.fundo);
    expect(localStorage.getItem('@WebWallet:theme')).toBe('dark');
    expect(raiz.dataset.tema).toBe('escuro');

    await user.click(screen.getAllByRole('link', { name: 'Entrar' })[0]);
    await telaEntrar();
    expect(localStorage.getItem('@WebWallet:theme')).toBe('dark');
  });
  it('num aparelho que já viu a cor da casa, a página usa essa cor, ainda clara com o app no escuro (EC-14)', async () => {
    localStorage.setItem('@WebWallet:corDaCasa', '#5fb283');
    localStorage.setItem('@WebWallet:theme', 'dark');
    abrir();
    await pagina();
    const { fundo, acao } = paletaPublica('#5fb283');
    expect(corDoFundo()).toBe(fundo.toUpperCase());
    expect(getComputedStyle(raiz).getPropertyValue('--acao').trim()).toBe(acao);
    expect([...document.querySelectorAll('meta[name="theme-color"]')].map((m) => m.content)).toEqual([fundo]);
  });
});

describe('Mês de exemplo', () => {
  it('as categorias somam o que os dois pagaram', async () => {
    abrir();
    await pagina();
    const soma = (de) => MES.reduce((t, i) => t + de(i), 0);
    expect(soma((i) => i.ana + i.beto)).toBeCloseTo(4762, 2);
    const papel = screen.getByRole('region', { name: 'O mês inteiro cabe em um papel' });
    for (const texto of [/Juntos.*4\.762,00/, /Ana pagou.*2\.774,30/, /Beto pagou.*1\.987,70/]) expect(papel).toHaveTextContent(texto);
  });
});

describe('Movimento', () => {
  afterEach(() => { delete Element.prototype.animate; });
  const contados = () => [...document.querySelectorAll('[data-conta]')];

  it('sem animação, tudo está no lugar: valores finais à vista e nenhum bloco conduzido', async () => {
    abrir();
    await pagina();
    expect(screen.getByRole('heading', { level: 2, name: 'Março, na mesma mesa' })).toBeInTheDocument();
    for (const valor of contados()) expect(valor.textContent).toBe(valor.previousSibling.textContent);
  });

  it('com animação, o valor que conta é só visual: o leitor de tela tem o final desde o começo', async () => {
    Element.prototype.animate = vi.fn(() => ({ pause: vi.fn(), cancel: vi.fn(), currentTime: 0 }));
    // Fora da tela, abaixo da dobra: é onde a contagem está em zero.
    const medida = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ top: 5000, left: 0, width: 300, height: 400 });
    abrir();
    await pagina();
    expect(Element.prototype.animate).toHaveBeenCalled();
    await waitFor(() => expect(contados().every((v) => /0,00$/.test(v.textContent))).toBe(true));
    for (const valor of contados()) {
      expect(valor).toHaveAttribute('aria-hidden', 'true');
      expect(valor.previousSibling.textContent).not.toMatch(/R\$\s0,00/);
    }
    medida.mockRestore();
  });

  it('nada intercepta a roda nem o arrasto do dedo', async () => {
    Element.prototype.animate = vi.fn(() => ({ pause: vi.fn(), cancel: vi.fn(), currentTime: 0 }));
    const ouvintes = vi.spyOn(EventTarget.prototype, 'addEventListener');
    abrir();
    await pagina();
    // O React registra os seus na raiz; o que importa é ninguém registrar na janela, no documento ou na página.
    const daPagina = ouvintes.mock.contexts.map((alvo, i) => [alvo, ouvintes.mock.calls[i][0]])
      .filter(([alvo, nome]) => ['wheel', 'touchmove'].includes(nome) && (alvo === window || alvo.closest?.('main')));
    expect(daPagina).toEqual([]);
    ouvintes.mockRestore();
  });
});
