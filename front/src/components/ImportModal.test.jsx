// Testa a regra de negócio do roteamento de aportes no import de PDF (§7.4 / decisão #4):
// uma linha categorizada como 'Investimentos' precisa de destino antes da confirmação.

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FinanceContext } from '../context/FinanceContext';
import ImportModal from './ImportModal';

// SeletorDestinoInvestimento (filho) lê os tipos de ativo de services/investments.
vi.mock('../services/investments', () => ({
  TIPOS_INVESTIMENTO: ['CDB', 'LCI', 'LCA', 'Tesouro', 'Poupança', 'Ações', 'FII', 'Cripto', 'Outro'],
}));

const financeValue = {
  visibleGastosFix: [],
  customCats: [{ key: 'personalizada.pet', label: 'Pet', icon: '🐶' }],
};

const CATEGORIES = ['Alimentação', 'Transporte', 'Investimentos'];

function renderModal(props = {}) {
  const onConfirm = vi.fn();
  const onChangeDestino = vi.fn();
  const utils = render(
    <FinanceContext.Provider value={financeValue}>
      <ImportModal
        open
        parsedData={props.parsedData}
        categories={CATEGORIES}
        saving={false}
        onClose={vi.fn()}
        onConfirm={onConfirm}
        onChangeCategory={vi.fn()}
        onChangeType={vi.fn()}
        onToggleInclude={vi.fn()}
        temConexaoBancaria={props.temConexaoBancaria}
        destinos={props.destinos || {}}
        onChangeDestino={onChangeDestino}
      />
    </FinanceContext.Provider>,
  );
  return { user: userEvent.setup(), onConfirm, onChangeDestino, ...utils };
}

const linhaInvestimento = {
  idLocal: 'L1', data: '2026-06-01', descricao: 'Aporte CDB',
  valor: 500, tipo: 'despesa', categoria: 'Investimentos', incluir: true,
};

describe('ImportModal — roteamento de aporte no import', () => {
  it('bloqueia confirmação quando uma linha de investimento está sem destino', async () => {
    const { user, onConfirm } = renderModal({
      parsedData: { transacoes: [linhaInvestimento] },
      destinos: {},
    });

    // O seletor de destino da linha de investimento é exibido.
    expect(await screen.findByLabelText('Destino do investimento')).toBeInTheDocument();

    // Botão Confirmar fica desabilitado enquanto não há destino.
    const confirmar = screen.getByRole('button', { name: /confirmar/i });
    expect(confirmar).toBeDisabled();

    await user.click(confirmar);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('libera a confirmação quando a linha de investimento tem destino', async () => {
    const { onConfirm } = renderModal({
      parsedData: { transacoes: [linhaInvestimento] },
      destinos: { L1: { novoDestino: { destinoTipo: 'ativo', tipo: 'CDB', nome: 'CDB X', taxa: 0 } } },
    });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /confirmar/i })).toBeEnabled();
    });
    expect(onConfirm).not.toHaveBeenCalled();
  });
});

describe('ImportModal — categorias', () => {
  it('oferece as categorias personalizadas', () => {
    renderModal({ parsedData: { transacoes: [{ ...linhaInvestimento, categoria: 'Alimentação' }] } });
    expect(screen.getByRole('option', { name: /Pet/ })).toBeInTheDocument();
  });
});

describe('ImportModal — duplicação com banco conectado', () => {
  const parsedData = { transacoes: [{ ...linhaInvestimento, categoria: 'Alimentação' }] };

  it('avisa que o extrato pode duplicar quando há conexão bancária, sem impedir a importação', () => {
    renderModal({ parsedData, temConexaoBancaria: true });
    expect(screen.getByRole('note')).toHaveTextContent(/podem entrar\s+duas vezes/);
    expect(screen.getByRole('button', { name: /confirmar/i })).toBeEnabled();
  });

  it('não menciona banco conectado para quem não tem a integração', () => {
    renderModal({ parsedData });
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
  });
});
