// Testes: NovoLancamento
// Domínio: lançamento à mão — valor positivo, data até hoje, mês da data e aporte com destino (RW-1).

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import api from '../../services/api';
import { ESPACO, erroHttp, renderizar, simularApi } from '../../testes/renderizar';
import NovoLancamento from './NovoLancamento';

vi.mock('../../services/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn(), defaults: { headers: {} } },
}));

let chamadas; let aoFechar;
const montar = (rotas = {}) => {
  ({ chamadas } = simularApi(api, { 'GET /espaco': ESPACO, 'GET /categorias': [], 'POST /wallet/transacao': {}, ...rotas }));
  aoFechar = vi.fn();
  renderizar(<NovoLancamento aoFechar={aoFechar} dataInicial="2026-03-02" />);
  return userEvent.setup();
};
const enviados = () => chamadas.filter((c) => c.rota === 'POST /wallet/transacao').map((c) => c.corpo);
const lancar = (user) => user.click(screen.getByRole('button', { name: 'Lançar' }));

beforeEach(() => localStorage.clear());

describe('NovoLancamento', () => {
  it('lança no mês da data escolhida e diz em qual', async () => {
    const user = montar();
    await user.type(screen.getByLabelText('Valor (R$)'), '9');
    await user.type(screen.getByLabelText('O que foi'), ' Ração ');
    await user.selectOptions(screen.getByLabelText('Categoria'), 'Pet');
    await lancar(user);
    await waitFor(() => expect(aoFechar).toHaveBeenCalled());
    expect(enviados()).toEqual([{ tipo: 'despesa', categoria: 'Pet', descricao: 'Ração', valor: 9, competencia: '2026-03', data_hora: '2026-03-02' }]);
    expect(screen.getByText(/lançado em março de 2026/)).toBeInTheDocument();
  });

  it('sem valor, sem descrição ou com data futura não lança e aponta cada campo', async () => {
    const user = montar();
    fireEvent.change(screen.getByLabelText('Data'), { target: { value: '2999-01-01' } });
    await lancar(user);
    expect(screen.getByLabelText('Valor (R$)')).toBeInvalid();
    expect(screen.getByLabelText('O que foi')).toBeInvalid();
    expect(screen.getByLabelText('Data')).toHaveAccessibleDescription('Escolha uma data até hoje.');
    expect(enviados()).toEqual([]);
  });

  it('aporte exige destino', async () => {
    const user = montar();
    await user.type(screen.getByLabelText('Valor (R$)'), '100');
    await user.type(screen.getByLabelText('O que foi'), 'Aporte');
    await user.selectOptions(screen.getByLabelText('Categoria'), 'Investimentos');
    await lancar(user);
    expect(screen.getByText('Escolha onde o dinheiro foi investido.')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Destino do investimento'), 'CDB');
    await user.type(screen.getByLabelText('Nome do ativo'), 'Reserva');
    await lancar(user);
    await waitFor(() => expect(enviados()).toHaveLength(1));
    expect(enviados()[0].novoDestino).toMatchObject({ nome: 'Reserva', tipo: 'CDB' });
  });

  it('devolução entra como despesa que volta, e não vale para investimento', async () => {
    const user = montar();
    await user.click(screen.getByRole('button', { name: 'Devolução' }));
    await user.type(screen.getByLabelText('Valor (R$)'), '150');
    await user.type(screen.getByLabelText('O que foi'), 'Parte do jantar');
    await user.selectOptions(screen.getByLabelText('Categoria'), 'Investimentos');
    await lancar(user);
    expect(screen.getByLabelText('Categoria')).toHaveAccessibleDescription(/Investimento não é gasto/);
    await user.selectOptions(screen.getByLabelText('Categoria'), 'Lazer');
    await lancar(user);
    await waitFor(() => expect(enviados()).toHaveLength(1));
    expect(enviados()[0]).toMatchObject({ tipo: 'despesa', direcao: 'entrada', categoria: 'Lazer', valor: 150 });
  });

  it('receita sugere Salário, sem desfazer uma categoria já escolhida', async () => {
    const user = montar();
    await user.click(screen.getByRole('button', { name: 'Entrou' }));
    expect(screen.getByLabelText('Categoria')).toHaveValue('Salário');
    await user.selectOptions(screen.getByLabelText('Categoria'), 'Outros');
    await user.click(screen.getByRole('button', { name: 'Saiu' }));
    expect(screen.getByLabelText('Categoria')).toHaveValue('Outros');
  });

  it('se o servidor recusar, o motivo aparece e nada do que foi digitado se perde', async () => {
    const user = montar({ 'POST /wallet/transacao': erroHttp(400, 'Valor inválido.') });
    await user.type(screen.getByLabelText('Valor (R$)'), '9');
    await user.type(screen.getByLabelText('O que foi'), 'Ração');
    await lancar(user);
    expect(await screen.findByText('Valor inválido.')).toBeInTheDocument();
    expect(screen.getByLabelText('O que foi')).toHaveValue('Ração');
    expect(aoFechar).not.toHaveBeenCalled();
  });
});
