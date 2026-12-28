// Testes: entrar no Waltrix, com o app inteiro (rotas e sessão reais, API simulada)
// Domínio: Auth: cadastro só com convite (EC-12), código por e-mail, troca de senha; e quem já entrou não volta às telas de fora.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import api from '../services/api';
import { ANA, BIA, ESPACO, SOZINHA, simularApi } from '../testes/renderizar';
import { sessaoRecusada } from '../utils/sessao';
import App from '../App';

vi.mock('../services/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn(), defaults: { headers: {} } },
}));

const TOKEN = 'tok3n-'.repeat(6);
const NOVA = 'nova@exemplo.com';
const recusa = (status, corpo) => Object.assign(new Error(String(status)), { response: { status, data: corpo } });
const abrir = (endereco, rotas = {}) => {
  window.history.pushState({}, '', endereco);
  const servidor = simularApi(api, { 'GET /espaco': SOZINHA, 'GET /categorias': { categorias: [] }, ...rotas });
  render(<App />);
  return { ...servidor, user: userEvent.setup() };
};
const entrarComo = (pessoa) => {
  localStorage.setItem('@WebWallet:token', 'jwt');
  localStorage.setItem('@WebWallet:user', JSON.stringify({ _id: pessoa.id, name: pessoa.nome, email: pessoa.email }));
};
const titulo = (name) => screen.findByRole('heading', { level: 1, name }, { timeout: 10000 });
const escrever = async (user, rotulo, valor) => {
  await user.clear(screen.getByLabelText(rotulo));
  await user.paste(valor); // digitar letra por letra estoura o tempo na suíte cheia
};

beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); sessionStorage.clear(); });

describe('Convidada, do link até a casa', () => {
  it('cria a conta, confirma o e-mail, entra, vê quem convidou e aceita, sem o token sair do corpo', async () => {
    const espia = ['log', 'warn', 'error'].map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    let confirmada = false;
    const { chamadas, user } = abrir(`/convite#${TOKEN}`, {
      'POST /auth/register': { email: NOVA, message: 'ok' },
      'POST /auth/verify-email': ({ code }) => (code === '123456' ? (confirmada = true, {}) : recusa(400, { error: 'Código inválido ou vencido.' })),
      'POST /auth/login': () => (confirmada ? { token: 'jwt', user: { _id: 'nova', name: 'Nova', email: NOVA } } : recusa(403, { error: 'Falta confirmar o seu e-mail.', needsVerification: true })),
      'POST /espaco/convites/consultar': { convidadoPor: { nome: BIA.nome, email: BIA.email }, expiraEm: '2027-01-02T00:00:00.000Z' },
      'POST /espaco/convites/aceitar': ESPACO,
    });
    await titulo('Você recebeu um convite');
    await user.click(screen.getByRole('link', { name: 'Criar conta' }));
    await titulo('Criar conta');
    await escrever(user, 'Nome', 'Nova');
    await escrever(user, 'E-mail', NOVA);
    await escrever(user, 'Senha', 'segredo123');
    await user.click(screen.getByRole('button', { name: 'Criar conta' }));

    await titulo('Confirmar o e-mail');
    await escrever(user, 'Código de 6 dígitos', '000000');
    await user.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(await screen.findByText('Código inválido ou vencido.')).toHaveAttribute('role', 'alert');
    await escrever(user, 'Código de 6 dígitos', '123456');
    await user.click(screen.getByRole('button', { name: 'Confirmar' }));

    await titulo('Entrar');
    expect(screen.getByText(/E-mail confirmado/)).toHaveAttribute('role', 'status');
    expect(screen.getByLabelText('E-mail')).toHaveValue(NOVA);
    await escrever(user, 'Senha', 'segredo123');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));

    await titulo('Bia Lima convidou você para a mesma casa');
    expect(chamadas.some((c) => c.rota.includes('aceitar'))).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Aceitar e formar a casa' }));
    await titulo('Nossa casa');

    expect(chamadas.find((c) => c.rota === 'POST /auth/register').corpo).toEqual({ name: 'Nova', email: NOVA, password: 'segredo123', convite: TOKEN });
    expect(chamadas.map((c) => c.rota).join()).not.toContain(TOKEN);
    expect(window.location.href).not.toContain(TOKEN);
    expect(JSON.stringify({ ...localStorage })).not.toContain(TOKEN);
    expect(JSON.stringify(espia.map((e) => e.mock.calls))).not.toContain(TOKEN);
    expect(sessionStorage.getItem('@WebWallet:convite')).toBeNull();
    espia.forEach((e) => e.mockRestore());
  }, 60000);

  it('quem já tem conta entra pelo link e chega ao convite', async () => {
    const { user } = abrir(`/convite#${TOKEN}`, {
      'POST /auth/login': { token: 'jwt', user: { _id: ANA.id, name: ANA.nome, email: ANA.email } },
      'POST /espaco/convites/consultar': { convidadoPor: { nome: BIA.nome, email: BIA.email }, expiraEm: '2027-01-02T00:00:00.000Z' },
    });
    await titulo('Você recebeu um convite');
    await user.click(screen.getByRole('link', { name: 'Entrar' }));
    await titulo('Entrar');
    expect(screen.getByText(/e-mail em que você recebeu o convite/)).toBeInTheDocument();
    await escrever(user, 'E-mail', ANA.email);
    await escrever(user, 'Senha', 'segredo123');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    await titulo('Bia Lima convidou você para a mesma casa');
  });

  it('convite recusado no cadastro explica, e o que foi digitado continua', async () => {
    sessionStorage.setItem('@WebWallet:convite', TOKEN);
    const { user } = abrir('/register', { 'POST /auth/register': recusa(403, { error: 'Este convite não vale para este e-mail.' }) });
    await titulo('Criar conta');
    await escrever(user, 'Nome', 'Nova');
    await escrever(user, 'E-mail', NOVA);
    await escrever(user, 'Senha', 'segredo123');
    await user.click(screen.getByRole('button', { name: 'Criar conta' }));
    expect(await screen.findByText('Este convite não vale para este e-mail.')).toHaveAttribute('role', 'alert');
    expect(screen.getByLabelText('E-mail')).toHaveValue(NOVA);
  });
});

describe('Sem convite', () => {
  it('a tela de cadastro não tem formulário, e entrar explica como conseguir um', async () => {
    const { chamadas, user } = abrir('/register');
    await titulo('A conta é por convite');
    expect(screen.queryByLabelText('Senha')).not.toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Já tenho conta' }));
    await titulo('Entrar');
    expect(screen.getByText(/peça um convite/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Criar conta/ })).not.toBeInTheDocument();
    expect(chamadas.some((c) => c.rota.includes('register'))).toBe(false);
  });
});

describe('Endereços de fora do app', () => {
  it('sem sessão, um endereço que não existe leva a Entrar', async () => {
    abrir('/endereco-que-nao-existe');
    await titulo('Entrar');
    expect(window.location.pathname).toBe('/login');
  });

  it.each(['/', '/login', '/register', '/endereco-que-nao-existe'])('com sessão, %s leva ao Mês', async (endereco) => {
    entrarComo(ANA);
    abrir(endereco);
    await waitFor(() => expect(window.location.pathname).toBe('/mes'));
  });
});

describe('A entrada termina', () => {
  const tokenAte = (quando) => `x.${btoa(JSON.stringify({ id: ANA.id, exp: Math.floor(quando / 1000) }))}.x`;
  const comToken = (token) => { entrarComo(ANA); localStorage.setItem('@WebWallet:token', token); };
  const explica = () => screen.findByText(/Sua entrada neste aparelho terminou/);

  it.each(['/lancamentos', '/'])('venceu com o app fechado: abrir %s leva a Entrar e explica, sem pedir nada ao servidor', async (endereco) => {
    comToken(tokenAte(Date.now() - 1000));
    const { chamadas } = abrir(endereco);
    await titulo('Entrar');
    expect(await explica()).toHaveAttribute('role', 'status');
    expect(chamadas).toEqual([]);
    await waitFor(() => expect(localStorage.getItem('@WebWallet:token')).toBeNull());
  });

  it('venceu com o app aberto: a recusa do servidor leva a Entrar, e entrar de novo volta à mesma tela', async () => {
    comToken(tokenAte(Date.now() + 60000));
    const { user } = abrir('/assinaturas', {
      'GET /subscriptions': [], 'POST /auth/login': { token: tokenAte(Date.now() + 9e6), user: { _id: ANA.id, name: ANA.nome, email: ANA.email } },
    });
    await waitFor(() => expect(window.location.pathname).toBe('/assinaturas'));
    act(() => sessaoRecusada(localStorage.getItem('@WebWallet:token')));
    await titulo('Entrar');
    await explica();
    await escrever(user, 'E-mail', ANA.email);
    await escrever(user, 'Senha', 'segredo123');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    await waitFor(() => expect(window.location.pathname).toBe('/assinaturas'));
  });

  it('quem saiu por conta própria não lê que a entrada terminou', async () => {
    abrir('/login');
    await titulo('Entrar');
    expect(screen.queryByText(/Sua entrada neste aparelho terminou/)).not.toBeInTheDocument();
  });
});

describe('Entrar', () => {
  it('erro aparece como alerta, e a senha pode ser mostrada', async () => {
    const { user } = abrir('/login', { 'POST /auth/login': recusa(400, { error: 'E-mail ou senha incorretos.' }) });
    await titulo('Entrar');
    await escrever(user, 'E-mail', NOVA);
    await escrever(user, 'Senha', 'errada');
    await user.click(screen.getByRole('button', { name: 'Mostrar senha' }));
    expect(screen.getByLabelText('Senha')).toHaveAttribute('type', 'text');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('E-mail ou senha incorretos.')).toHaveAttribute('role', 'alert');
    expect(screen.queryByRole('link', { name: 'Confirmar o e-mail' })).not.toBeInTheDocument();
  });

  it('e-mail por confirmar leva ao código, que só é enviado quando a pessoa pede', async () => {
    const { chamadas, user } = abrir('/login', {
      'POST /auth/login': recusa(403, { error: 'Falta confirmar o seu e-mail.', needsVerification: true }),
      'POST /auth/resend-verification': {},
    });
    await titulo('Entrar');
    await escrever(user, 'E-mail', NOVA);
    await escrever(user, 'Senha', 'segredo123');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    await user.click(await screen.findByRole('link', { name: 'Confirmar o e-mail' }));
    await titulo('Confirmar o e-mail');
    expect(chamadas.some((c) => c.rota.includes('resend'))).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Enviar código' }));
    expect(await screen.findByLabelText('Código de 6 dígitos')).toBeInTheDocument();
    expect(chamadas.find((c) => c.rota.includes('resend')).corpo).toEqual({ email: NOVA });
  });
});

describe('Trocar a senha', () => {
  const trocar = async (user) => {
    await user.click(screen.getByRole('button', { name: 'Enviar código' }));
    await user.type(await screen.findByLabelText('Código de 6 dígitos'), '12a3456');
    await user.type(screen.getByLabelText('Senha nova'), 'senha-nova-1');
    await user.click(screen.getByRole('button', { name: 'Trocar a senha' }));
  };

  it('com o código, e volta a entrar com o e-mail preenchido', async () => {
    const { chamadas, user } = abrir('/forgot-password', { 'POST /auth/forgot-password': {}, 'POST /auth/reset-password': {} });
    await titulo('Trocar a senha');
    await escrever(user, 'E-mail', NOVA);
    await trocar(user);
    await titulo('Entrar');
    expect(chamadas.find((c) => c.rota.includes('reset')).corpo).toEqual({ email: NOVA, code: '123456', newPassword: 'senha-nova-1' });
    expect(screen.getByLabelText('E-mail')).toHaveValue(NOVA);
  });

  it('código errado mantém a pessoa na tela', async () => {
    const { user } = abrir('/forgot-password', { 'POST /auth/forgot-password': {}, 'POST /auth/reset-password': recusa(400, { error: 'Código inválido ou vencido.' }) });
    await titulo('Trocar a senha');
    await escrever(user, 'E-mail', NOVA);
    await trocar(user);
    expect(await screen.findByText('Código inválido ou vencido.')).toHaveAttribute('role', 'alert');
  });
});
