// Testes: tela Assinaturas
// Domínio: Subscription: de quem é, quanto custa por mês, pausar, excluir com confirmação e só a dona muda.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import api from '../services/api';
import { ANA, BIA, ESPACO, SOZINHA, erroHttp, renderizar, simularApi } from '../testes/renderizar';
import Assinaturas from './Assinaturas';

vi.mock('../services/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn(), defaults: { headers: {} } },
}));

const assinatura = (extra) => ({
  _id: 's1', usuario_id: ANA.id, nome: 'Netflix', categoria: 'assinaturas.netflix', valor: 40, billing_cycle: 'mensal',
  next_charge_date: '2027-01-01T00:00:00.000Z', status: 'ativo', payment_method: '', ...extra,
});
const DUAS = [assinatura(), assinatura({ _id: 's2', usuario_id: BIA.id, nome: 'Academia', categoria: 'assinaturas.outros', valor: 120, billing_cycle: 'anual' })];
const montar = (rotas = {}) => {
  const servidor = simularApi(api, { 'GET /espaco': ESPACO, 'GET /categorias': { categorias: [] }, 'GET /subscriptions': DUAS, ...rotas });
  renderizar(<Assinaturas />);
  return { ...servidor, user: userEvent.setup() };
};
const de = (chamadas, metodo) => chamadas.filter((c) => c.rota.startsWith(metodo));
const linha = async (nome) => within((await screen.findByText(nome)).closest('li'));

beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); });

describe('Assinaturas da casa', () => {
  it('mostra o total por mês, o peso de cada um e de quem é cada assinatura', async () => {
    montar();
    expect(await screen.findByText('R$ 50,00')).toBeInTheDocument();
    const resumo = within(screen.getByRole('region', { name: 'Quanto custam' }));
    expect(resumo.getByText('São R$ 600,00 por ano.')).toBeInTheDocument();
    expect(resumo.getAllByRole('listitem').map((li) => li.textContent.replace(/\s/g, ' '))).toEqual(['AAnaR$ 40,00', 'BBiaR$ 10,00']);
    expect((await linha('Academia')).getByRole('img', { name: 'Bia' })).toBeInTheDocument();
  });

  it('o dia da cobrança não recua pelo fuso', async () => {
    montar();
    expect((await linha('Netflix')).getByText(/Próxima em 1 de janeiro/)).toBeInTheDocument();
  });

  it('a da outra pessoa é só leitura', async () => {
    montar();
    expect((await linha('Netflix')).getAllByRole('button')).toHaveLength(3);
    expect((await linha('Academia')).queryByRole('button')).not.toBeInTheDocument();
  });

  it('o filtro refaz a lista e o total', async () => {
    const { user } = montar();
    await user.click(await screen.findByRole('button', { name: 'Bia' }));
    expect(screen.queryByText('Netflix')).not.toBeInTheDocument();
    expect(screen.getByText('R$ 10,00')).toBeInTheDocument();
    expect(screen.getByText('São R$ 120,00 por ano.')).toBeInTheDocument();
  });

  it('nenhum endereço de fora é usado: o ícone é local', async () => {
    montar();
    await linha('Netflix');
    expect(document.querySelector('img')).toBeNull();
    expect(document.body.innerHTML).not.toMatch(/https?:\/\/(?!www\.w3\.org)/);
  });

  it('quem usa sozinho não vê filtro nem dona', async () => {
    montar({ 'GET /espaco': SOZINHA, 'GET /subscriptions': [DUAS[0]] });
    expect((await linha('Netflix')).queryByRole('img')).not.toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'De quem' })).not.toBeInTheDocument();
  });
});

describe('Mudar uma assinatura', () => {
  it('pausar tira do total e pode ser desfeito', async () => {
    let atual = DUAS[0];
    const { chamadas, user } = montar({ 'PUT /subscriptions/s1': (corpo) => { atual = { ...atual, ...corpo }; return atual; } });
    await user.click(await screen.findByRole('button', { name: 'Pausar Netflix' }));
    const paradas = within(await screen.findByRole('region', { name: 'Paradas' }));
    expect(paradas.getByText('Pausada')).toBeInTheDocument();
    expect(screen.getByText('São R$ 120,00 por ano.')).toBeInTheDocument();
    await user.click(paradas.getByRole('button', { name: 'Retomar Netflix' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Paradas' })).not.toBeInTheDocument());
    expect(de(chamadas, 'PUT').map((c) => c.corpo)).toEqual([{ status: 'pausado' }, { status: 'ativo' }]);
  });

  it('só exclui depois da confirmação', async () => {
    const { chamadas, user } = montar({ 'DELETE /subscriptions/s1': {} });
    await user.click(await screen.findByRole('button', { name: 'Excluir Netflix' }));
    const janela = within(screen.getByRole('dialog', { name: 'Excluir Netflix?' }));
    expect(janela.getByText(/não cancela o serviço/)).toBeInTheDocument();
    expect(de(chamadas, 'DELETE')).toHaveLength(0);
    await user.click(janela.getByRole('button', { name: 'Excluir' }));
    await waitFor(() => expect(screen.queryByText('Netflix')).not.toBeInTheDocument());
  });

  it('se o servidor recusar, a assinatura continua na lista e a pessoa é avisada', async () => {
    const { user } = montar({ 'DELETE /subscriptions/s1': erroHttp(500), 'PUT /subscriptions/s1': erroHttp(500) });
    await user.click(await screen.findByRole('button', { name: 'Pausar Netflix' }));
    expect(await screen.findByText(/Não foi possível pausar Netflix/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Excluir Netflix' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Excluir' }));
    expect(await screen.findByText(/Não foi possível excluir Netflix/)).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Ativas' })).toHaveTextContent('Netflix');
  });

  it('cria com o serviço reconhecido pelo nome, e diz o que falta', async () => {
    const { chamadas, user } = montar({ 'POST /subscriptions': (corpo) => ({ ...corpo, _id: 's9', usuario_id: ANA.id, status: 'ativo' }) });
    await user.click(await screen.findByRole('button', { name: 'Nova assinatura' }));
    const janela = within(screen.getByRole('dialog'));
    await user.click(janela.getByRole('button', { name: 'Salvar' }));
    expect(janela.getByText('Diga qual é a assinatura.')).toBeInTheDocument();
    expect(de(chamadas, 'POST')).toHaveLength(0);
    await user.type(janela.getByLabelText('Nome'), 'Spotify Duo');
    await user.type(janela.getByLabelText('Valor (R$)'), '27.9');
    fireEvent.change(janela.getByLabelText('Próxima cobrança'), { target: { value: '2027-01-15' } });
    await user.click(janela.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Spotify Duo')).toBeInTheDocument();
    expect(de(chamadas, 'POST')[0].corpo).toMatchObject({ nome: 'Spotify Duo', categoria: 'assinaturas.spotify', valor: 27.9, billing_cycle: 'mensal', next_charge_date: '2027-01-15' });
  });

  it('falha ao carregar não parece lista vazia, e dá para tentar de novo', async () => {
    let fora = true;
    const { user } = montar({ 'GET /subscriptions': () => (fora ? erroHttp(500) : DUAS) });
    await screen.findByText('Não foi possível carregar as assinaturas.');
    expect(screen.queryByText(/Nenhuma assinatura/)).not.toBeInTheDocument();
    fora = false;
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText('Netflix')).toBeInTheDocument();
  });
});
