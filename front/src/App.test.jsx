import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import api from './services/api';
import App from './App';

const espera = vi.hoisted(() => {
  let liberar;
  const pronta = new Promise((resolve) => { liberar = resolve; });
  return { pronta, liberar: () => liberar() };
});

vi.mock('./services/api', () => ({ default: { get: vi.fn(), post: vi.fn(), defaults: { headers: {} } } }));
vi.mock('./pages/Login', async () => {
  await espera.pronta;
  return { default: () => <h1>Tela de login</h1> };
});
vi.mock('./pages/Mes', () => ({ default: () => <h1>Tela do mês</h1> }));
vi.mock('./pages/AceitarConvite', () => ({ default: () => <h1>Convite</h1> }));

describe('App — carregamento por rota', () => {
  beforeEach(() => {
    localStorage.clear();
    api.get.mockResolvedValue({ data: {} });
  });

  it('anuncia a espera enquanto a tela é baixada e depois a mostra', async () => {
    window.history.pushState({}, '', '/login');
    render(<App />);
    expect(await screen.findByText(/Carregando/)).toBeInTheDocument();

    await act(async () => { espera.liberar(); });
    expect(await screen.findByRole('heading', { name: 'Tela de login' })).toBeInTheDocument();
    expect(screen.queryByText(/Carregando/)).not.toBeInTheDocument();
  });

  it('rota protegida sem sessão vai para o login', async () => {
    window.history.pushState({}, '', '/mes');
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Tela de login' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Tela do mês' })).not.toBeInTheDocument();
  });

  it('o endereço antigo, guardado em favoritos, abre a tela Mês', async () => {
    localStorage.setItem('@WebWallet:token', 't');
    localStorage.setItem('@WebWallet:user', JSON.stringify({ _id: 'u1', name: 'Teste' }));
    window.history.pushState({}, '', '/dashboard');
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Tela do mês' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/mes');
  });

  it('o convite abre para quem ainda não entrou', async () => {
    window.history.pushState({}, '', '/convite');
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Convite' })).toBeInTheDocument();
  });
});
