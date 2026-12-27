// Testes: página Relatórios
// Domínio: Lancamento — mês que não carregou é avisado e fica fora das contas; nunca vira zero.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../contexts/AuthContext';
import { ThemeContext } from '../contexts/ThemeContext';
import api from '../services/api';
import { esquecerExtratos, obterExtrato, limparExtratos } from '../services/extratos';
import { getCurrentMonthKey, listarNomesDeMeses, shiftMonthKey } from '../utils/relatorioCalc';
import Relatorios from './Relatorios';

vi.mock('../components/base/Navegacao', () => ({ default: () => null }));
vi.mock('../services/api', () => ({ default: { get: vi.fn() } }));

const atual = getCurrentMonthKey();
const passado = shiftMonthKey(atual, -2);
const nome = (mes) => listarNomesDeMeses([mes]);
let foraDoAr;

const montar = () => render(
  <MemoryRouter initialEntries={['/relatorios']}>
    <AuthContext.Provider value={{ logout: vi.fn() }}>
      <ThemeContext.Provider value={{ isDark: true, toggleTheme: vi.fn() }}>
        <Relatorios />
      </ThemeContext.Provider>
    </AuthContext.Provider>
  </MemoryRouter>,
);

beforeEach(() => {
  vi.clearAllMocks();
  esquecerExtratos();
  foraDoAr = new Set();
  api.get.mockImplementation(async (url) => {
    const mes = url.split('/').pop();
    if (foraDoAr.has(mes)) throw new Error('rede');
    return { data: { transacoes: [
      { _id: mes, descricao: 'Mercado', categoria: 'Alimentação', tipo: 'despesa', direcao: 'saida', valor: 100, data: `${mes}-05` },
    ] } };
  });
});

describe('Relatórios quando a API falha', () => {
  it('diz qual mês faltou, tira ele da média e bloqueia a exportação incompleta', async () => {
    foraDoAr.add(passado);
    montar();
    expect(await screen.findByRole('alert')).toHaveTextContent(nome(passado));
    // Cinco meses de R$ 100,00: a média continua R$ 100,00.
    expect(screen.getByText(/500,00 em gastos no período/)).toBeInTheDocument();
    expect(screen.getAllByText(/^R\$\s100,00$/).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /Exportar/ })).toBeDisabled();
  });

  it('sem nenhum mês, mostra o erro no lugar de zeros e de "nenhuma transação"', async () => {
    api.get.mockRejectedValue(new Error('rede'));
    montar();
    expect(await screen.findByText('Não foi possível carregar os dados do período.')).toBeInTheDocument();
    expect(screen.queryByText(/R\$\s0,00/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Nenhuma transação/)).not.toBeInTheDocument();
  });

  it('tentar de novo busca só o que faltou e tira o aviso', async () => {
    foraDoAr.add(passado);
    montar();
    await screen.findByRole('alert');
    foraDoAr.clear();
    api.get.mockClear();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    expect(api.get).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/600,00 em gastos no período/)).toBeInTheDocument();
  });

  it('mantém o último dado do mês que não atualizou', async () => {
    await obterExtrato(passado);
    limparExtratos();
    foraDoAr.add(passado);
    montar();
    expect(await screen.findByRole('alert')).toHaveTextContent('últimos dados carregados');
    expect(screen.getByText(/600,00 em gastos no período/)).toBeInTheDocument();
  });
});

describe('Relatórios — período', () => {
  it('não passa do mês atual: mês futuro só tem parcela a vencer', async () => {
    montar();
    await screen.findByText(/em gastos no período/);
    fireEvent.change(screen.getByLabelText('Até:'), { target: { value: shiftMonthKey(atual, 3) } });
    expect(screen.getByLabelText('Até:')).toHaveValue(atual);
  });
});
