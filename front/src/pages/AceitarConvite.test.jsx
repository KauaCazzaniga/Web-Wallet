// Testes: aceitar o convite
// Domínio: Espaco: quem convidou aparece antes de confirmar, e o token não fica no endereço.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import api from '../services/api';
import { ESPACO, SOZINHA, erroHttp, renderizar, simularApi } from '../testes/renderizar';
import AceitarConvite from './AceitarConvite';

vi.mock('../services/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn(), defaults: { headers: {} } },
}));

const TOKEN = 'tok3n-'.repeat(6);
const CONVITE = { convidadoPor: { nome: 'Bia Lima', email: 'bia@exemplo.com' }, expiraEm: '2027-01-02T00:00:00.000Z' };
const guardado = () => sessionStorage.getItem('@WebWallet:convite');

const abrir = (rotas = {}, { rota = `/convite#${TOKEN}`, auth } = {}) => {
  const servidor = simularApi(api, {
    'GET /espaco': SOZINHA, 'GET /categorias': { categorias: [] },
    'POST /espaco/convites/consultar': CONVITE, 'POST /espaco/convites/aceitar': ESPACO, ...rotas,
  });
  renderizar(<AceitarConvite />, { rota, auth });
  return { ...servidor, user: userEvent.setup() };
};
const de = (chamadas, parte) => chamadas.filter((c) => c.rota.includes(parte));

beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); sessionStorage.clear(); });

describe('Aceitar o convite', () => {
  it('limpa o endereço, mostra quem convidou e só aceita depois do toque', async () => {
    const { chamadas, user } = abrir();
    expect(await screen.findByRole('heading', { name: 'Bia Lima convidou você para a mesma casa' })).toBeInTheDocument();
    expect(screen.getByText('bia@exemplo.com')).toBeInTheDocument();
    expect(screen.getByTestId('endereco')).toHaveTextContent(/^\/convite$/);
    expect(de(chamadas, 'aceitar')).toHaveLength(0);
    // O token vai no corpo, nunca no caminho, que aparece em log.
    expect(chamadas.map((c) => c.rota).join()).not.toContain(TOKEN);

    await user.click(screen.getByRole('button', { name: 'Aceitar e formar a casa' }));
    await waitFor(() => expect(screen.getByTestId('endereco')).toHaveTextContent('/casa'));
    expect(de(chamadas, 'aceitar')[0].corpo).toEqual({ token: TOKEN });
    expect(guardado()).toBeNull();
  });

  it('"Agora não" não aceita e esquece o convite', async () => {
    const { chamadas, user } = abrir();
    await user.click(await screen.findByRole('button', { name: 'Agora não' }));
    expect(de(chamadas, 'aceitar')).toHaveLength(0);
    expect(guardado()).toBeNull();
    expect(screen.getByTestId('endereco')).toHaveTextContent('/mes');
  });

  it('quem não entrou é levado a entrar, e o convite espera', async () => {
    const { chamadas } = abrir({}, { auth: { user: null, authenticated: false } });
    expect(await screen.findByRole('link', { name: 'Entrar' })).toHaveAttribute('href', '/login');
    expect(de(chamadas, 'convites')).toHaveLength(0);
    expect(guardado()).toBe(TOKEN);
    expect(screen.getByTestId('endereco')).toHaveTextContent(/^\/convite$/);
  });

  it('entrou com outro e-mail: diz qual e deixa trocar, sem perder o convite', async () => {
    const logout = vi.fn();
    const { user } = abrir({ 'POST /espaco/convites/consultar': erroHttp(403, 'Este convite é para outro e-mail.') }, { auth: { logout } });
    expect(await screen.findByText('Este convite é para outro e-mail.')).toBeInTheDocument();
    expect(screen.getByText(/ana@exemplo.com/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Entrar com outra conta' }));
    expect(logout).toHaveBeenCalled();
    expect(guardado()).toBe(TOKEN);
  });

  it.each([[410, 'O convite venceu.'], [404, 'Este convite não existe mais.']])('convite encerrado (%i) é esquecido', async (status, motivo) => {
    abrir({ 'POST /espaco/convites/consultar': erroHttp(status, motivo) });
    expect(await screen.findByText(motivo)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Aceitar/ })).not.toBeInTheDocument();
    expect(guardado()).toBeNull();
  });

  it('quem já tem uma casa vê o motivo', async () => {
    const { user } = abrir({ 'POST /espaco/convites/aceitar': erroHttp(409, 'Você já faz parte de uma casa.') });
    await user.click(await screen.findByRole('button', { name: 'Aceitar e formar a casa' }));
    expect(await screen.findByText('Você já faz parte de uma casa.')).toBeInTheDocument();
  });

  it('sem internet dá para tentar de novo', async () => {
    let fora = true;
    const { user } = abrir({ 'POST /espaco/convites/consultar': () => (fora ? new Error('rede') : CONVITE) });
    const tentar = await screen.findByRole('button', { name: 'Tentar de novo' });
    fora = false;
    await user.click(tentar);
    expect(await screen.findByRole('button', { name: 'Aceitar e formar a casa' })).toBeInTheDocument();
  });

  it('link cortado explica o que fazer', async () => {
    abrir({}, { rota: '/convite#abc' });
    expect(await screen.findByRole('heading', { name: 'Este link não funciona' })).toBeInTheDocument();
  });
});
