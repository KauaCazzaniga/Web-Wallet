// Testa SeletorDestinoInvestimento: listagem de cofrinhos + tipos de ativo,
// criação de cofrinho inline e contrato do onChange (só emite destino válido).

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SeletorDestinoInvestimento from './SeletorDestinoInvestimento';

// Mock do serviço — controla os cofrinhos e os tipos de ativo expostos ao seletor.
vi.mock('../services/investments', () => ({
  listarCofrinhos: vi.fn(),
  TIPOS_INVESTIMENTO: ['CDB', 'LCI', 'LCA', 'Tesouro', 'Poupança', 'Ações', 'FII', 'Cripto', 'Outro'],
}));

import { listarCofrinhos } from '../services/investments';

const COFRINHOS = [
  { id: 'c1', nome: 'Viagem Japão', icone: '✈️', cor: '#7F77DD', meta: 5000, atual: 1200 },
  { id: 'c2', nome: 'Reserva de Emergência', icone: '🐷', cor: '#16a34a', meta: 10000, atual: 8000 },
];

beforeEach(() => {
  listarCofrinhos.mockResolvedValue({ cofrinhos: COFRINHOS, resumo: {} });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('SeletorDestinoInvestimento', () => {
  it('lista cofrinhos pelo nome e os tipos de ativo', async () => {
    render(<SeletorDestinoInvestimento value={null} onChange={vi.fn()} />);

    // Espera a carga assíncrona dos cofrinhos
    await waitFor(() =>
      expect(screen.getByRole('option', { name: /Viagem Japão/ })).toBeInTheDocument()
    );

    // Cofrinhos pelo nome
    expect(screen.getByRole('option', { name: /Viagem Japão/ })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Reserva de Emergência/ })).toBeInTheDocument();

    // Tipos de ativo genéricos
    expect(screen.getByRole('option', { name: 'CDB' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Tesouro' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Cripto' })).toBeInTheDocument();
  });

  it('permite criar um cofrinho novo inline', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<SeletorDestinoInvestimento value={null} onChange={onChange} />);

    await waitFor(() =>
      expect(screen.getByRole('option', { name: /Novo cofrinho/ })).toBeInTheDocument()
    );

    const select = screen.getByLabelText('Destino do investimento');
    await user.selectOptions(select, '__novo_cofrinho__');

    // Mini-form inline aparece
    const nome = screen.getByLabelText('Nome do cofrinho');
    const meta = screen.getByLabelText('Meta do cofrinho');
    await user.type(nome, 'Carro novo');
    await user.type(meta, '30000');

    // O último onChange deve ser um novoDestino de cofrinho válido
    const ultimo = onChange.mock.calls.at(-1)[0];
    expect(ultimo).toEqual({
      novoDestino: expect.objectContaining({
        destinoTipo: 'cofrinho',
        nome: 'Carro novo',
        valorMeta: 30000,
      }),
    });
  });

  it('exige um destino antes de confirmar', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<SeletorDestinoInvestimento value={null} onChange={onChange} />);

    await waitFor(() =>
      expect(screen.getByRole('option', { name: /Viagem Japão/ })).toBeInTheDocument()
    );

    // Sem seleção, nenhum destino válido foi emitido.
    expect(
      onChange.mock.calls.some(([d]) => d && (d.investimentoRef || d.novoDestino))
    ).toBe(false);

    // Selecionar "Novo cofrinho" sem preencher os campos NÃO emite destino válido.
    const select = screen.getByLabelText('Destino do investimento');
    await user.selectOptions(select, '__novo_cofrinho__');
    expect(
      onChange.mock.calls.some(([d]) => d && (d.investimentoRef || d.novoDestino))
    ).toBe(false);

    // Selecionar um cofrinho existente SIM emite um investimentoRef válido.
    await user.selectOptions(select, 'c1');
    const ultimo = onChange.mock.calls.at(-1)[0];
    expect(ultimo).toEqual({
      investimentoRef: { destinoTipo: 'cofrinho', destinoId: 'c1' },
    });
  });
});
