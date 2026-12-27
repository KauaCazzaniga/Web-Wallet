// Testes: página Investimentos (integração dos blocos)
// Domínio: Investment — o fio que liga interação → API → estado → números na tela.
//
// As suítes de `components/investimentos/*` cobrem cada bloco isolado com callbacks
// dublados. Falta o que só existe na página: se o aporte realmente chama a API e se os
// números **recalculam** depois. Foi essa fiação que o redesenho reescreveu por inteiro.
// Rodar: vitest run (npm run test em front/)

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../contexts/AuthContext';
import { ThemeContext } from '../contexts/ThemeContext';
import Investimentos from './Investimentos';
import {
  listarInvestimentos, obterConfigInvestimento,
  obterAportesPorCompetencia, aportarAtivo, salvarConfigInvestimento,
  criarInvestimento, atualizarInvestimento, removerInvestimento,
} from '../services/investments';

vi.mock('../components/base/Navegacao', () => ({ default: () => null }));
vi.mock('../services/investments', () => ({
  listarInvestimentos: vi.fn(),
  obterConfigInvestimento: vi.fn(),
  obterAportesPorCompetencia: vi.fn(),
  aportarAtivo: vi.fn(),
  salvarConfigInvestimento: vi.fn(),
  criarInvestimento: vi.fn(),
  atualizarInvestimento: vi.fn(),
  removerInvestimento: vi.fn(),
  TIPOS_INVESTIMENTO: ['CDB', 'LCI', 'LCA', 'Tesouro', 'Poupança', 'Ações', 'FII', 'Cripto', 'Outro'],
}));

// RP-12: a pausa de aportes em ativo é um interruptor. O padrão dos testes é o de produção
// (pausado); a fiação do aporte segue coberta com ele desligado, para quando a etapa 2 chegar.
const pausa = vi.hoisted(() => ({ ativa: true }));
vi.mock('../constants/investimentos', () => ({
  get APORTE_ATIVO_PAUSADO() { return pausa.ativa; },
  MOTIVO_APORTE_PAUSADO: 'Aportes em ativos estão pausados.',
  MOTIVO_EVOLUCAO_OCULTA: 'A evolução volta depois.',
}));

// A competência corrente é do relógio do sistema — o mês do fixture acompanha, senão o
// "Aporte do Mês" nunca casaria com a série.
const mesCorrente = (() => {
  const hoje = new Date();
  return `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}`;
})();

// Espelha o contrato de `GET /investments` depois do motor de rendimento: com taxa
// reconhecida o backend marca `rendimentoCalculado` e devolve o indexador (RR-1).
const ATIVO = {
  id: 'a1', nome: 'CDB Inter', tipo: 'CDB', taxa: '110% CDI', valor: 1000,
  rendimento: 0, rendimentoLiquido: 0, rendimentoCalculado: true, indexador: 'CDI',
  mesInicio: mesCorrente,
};

// O patrimônio aparece de propósito em dois lugares (hero e leitura do gráfico) — as
// asserções escopam o bloco, senão o `getByText` acha os dois e falha por ambiguidade.
const hero = () => within(document.querySelector('[data-variacao]'));
const indicador = (rotulo) => within(screen.getByText(rotulo).parentElement);

function montar() {
  return render(
    <MemoryRouter initialEntries={['/investimentos']}>
      <AuthContext.Provider value={{ logout: vi.fn(), authenticated: true }}>
        <ThemeContext.Provider value={{ isDark: true, toggleTheme: vi.fn() }}>
          <Investimentos />
        </ThemeContext.Provider>
      </AuthContext.Provider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  pausa.ativa = true;
  vi.clearAllMocks();
  listarInvestimentos.mockResolvedValue({ investimentos: [ATIVO] });
  obterConfigInvestimento.mockResolvedValue({ rendaMensal: 5000, percentualSugestao: 0.1, sugestaoMensal: 500 });
  obterAportesPorCompetencia.mockResolvedValue([{ competencia: mesCorrente, aporte: 300 }]);
});

describe('Investimentos — carga inicial', () => {
  it('soma só os ativos, com rendimento, no patrimônio total', async () => {
    listarInvestimentos.mockResolvedValue({ investimentos: [
      ATIVO, { ...ATIVO, id: 'a9', nome: 'Tesouro', valor: 400, rendimento: 50 },
    ] });
    montar();
    // 1000 + (400 + 50 de rendimento) = 1450.
    await screen.findByText('CDB Inter');
    expect(hero().getByText('R$ 1.450,00')).toBeInTheDocument();
  });

  it('lê o aporte do mês do ledger, não do metadado do ativo', async () => {
    montar();
    await screen.findByText('CDB Inter');
    expect(obterAportesPorCompetencia).toHaveBeenCalledWith(mesCorrente);
    expect(indicador('Aporte do mês').getByText('R$ 300,00')).toBeInTheDocument();
  });

  it('mostra a carteira vinda da API', async () => {
    montar();
    expect(await screen.findByText('CDB Inter')).toBeInTheDocument();
  });

  it('carteira que não carrega não vira patrimônio zero e pode ser tentada de novo', async () => {
    listarInvestimentos.mockRejectedValueOnce(new Error('rede'));
    montar();
    expect(await screen.findByText('Não foi possível carregar seus investimentos.')).toBeInTheDocument();
    expect(screen.queryByText('Patrimônio total')).not.toBeInTheDocument();
    expect(screen.queryByText(/Nenhum investimento registrado/)).not.toBeInTheDocument();

    await userEvent.setup().click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText('CDB Inter')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('meta que não carrega não aparece como renda por configurar', async () => {
    obterConfigInvestimento.mockRejectedValue(new Error('rede'));
    montar();
    await screen.findByText('CDB Inter');
    expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível atualizar todos os dados');
    expect(screen.queryByRole('button', { name: /Editar meta/ })).not.toBeInTheDocument();
  });

  it('mês que falhou aparece como falha, não como aporte zero', async () => {
    obterAportesPorCompetencia.mockResolvedValue([{ competencia: mesCorrente, aporte: null, falhou: true }]);
    montar();
    await screen.findByText('CDB Inter');
    expect(indicador('Aporte do mês').getByText('não foi possível carregar')).toBeInTheDocument();
    expect(screen.queryByText('R$ 0,00')).not.toBeInTheDocument();
    expect(screen.getByText('Não foi possível carregar os aportes de todos os meses.')).toBeInTheDocument();
  });
});

describe('Investimentos — aportes em ativo pausados (RP-12)', () => {
  it('troca o gráfico de evolução e a variação por um aviso', async () => {
    montar();
    await screen.findByText('CDB Inter');
    expect(screen.getByText('A evolução volta depois.')).toBeInTheDocument();
    expect(screen.queryByText(/vs\. mês anterior|sem base de comparação/)).not.toBeInTheDocument();
  });

  it('não abre o aporte em ativo e explica o motivo', async () => {
    const user = userEvent.setup();
    montar();
    await screen.findByText('CDB Inter');

    const aportar = screen.getByRole('button', { name: 'Aportar em CDB Inter' });
    expect(aportar).toHaveAttribute('aria-disabled', 'true');
    expect(aportar).toHaveAccessibleDescription('Aportes em ativos estão pausados.');

    await user.click(aportar);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(aportarAtivo).not.toHaveBeenCalled();
  });
});

describe('Investimentos — aporte em ativo (RI-1), com a pausa desligada, recalcula a tela', () => {
  beforeEach(() => { pausa.ativa = false; });

  it('envia o aporte para a API com o ativo e o valor informados', async () => {
    const user = userEvent.setup();
    aportarAtivo.mockResolvedValue({ ...ATIVO, valor: 1500 });
    obterAportesPorCompetencia.mockResolvedValue([{ competencia: mesCorrente, aporte: 800 }]);

    montar();
    await screen.findByText('CDB Inter');

    await user.click(screen.getByRole('button', { name: 'Aportar em CDB Inter' }));
    await user.type(await screen.findByLabelText('Valor (R$)'), '500');
    await user.click(screen.getByRole('button', { name: 'Confirmar' }));

    await waitFor(() => expect(aportarAtivo).toHaveBeenCalledWith('a1', 500));
  });

  it('atualiza patrimônio e aporte do mês depois do aporte', async () => {
    const user = userEvent.setup();
    aportarAtivo.mockResolvedValue({ ...ATIVO, valor: 1500 });
    // O ledger passa a devolver o novo aporte do mês (300 + 500).
    obterAportesPorCompetencia
      .mockResolvedValueOnce([{ competencia: mesCorrente, aporte: 300 }])
      .mockResolvedValue([{ competencia: mesCorrente, aporte: 800 }]);

    montar();
    await screen.findByText('CDB Inter');
    expect(hero().getByText('R$ 1.000,00')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Aportar em CDB Inter' }));
    await user.type(await screen.findByLabelText('Valor (R$)'), '500');
    await user.click(screen.getByRole('button', { name: 'Confirmar' }));

    // Patrimônio: 1500 (ativo). Aporte do mês: 800.
    await waitFor(() => expect(hero().getByText('R$ 1.500,00')).toBeInTheDocument());
    expect(indicador('Aporte do mês').getByText('R$ 800,00')).toBeInTheDocument();
  });

  it('relê o ledger após o aporte — sem isso o mês e o gráfico ficam defasados', async () => {
    const user = userEvent.setup();
    aportarAtivo.mockResolvedValue({ ...ATIVO, valor: 1500 });

    montar();
    await screen.findByText('CDB Inter');
    expect(obterAportesPorCompetencia).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Aportar em CDB Inter' }));
    await user.type(await screen.findByLabelText('Valor (R$)'), '500');
    await user.click(screen.getByRole('button', { name: 'Confirmar' }));

    await waitFor(() => expect(obterAportesPorCompetencia).toHaveBeenCalledTimes(2));
  });

  it('recusa aporte sem valor sem chamar a API', async () => {
    const user = userEvent.setup();
    montar();
    await screen.findByText('CDB Inter');

    await user.click(screen.getByRole('button', { name: 'Aportar em CDB Inter' }));
    await user.click(await screen.findByRole('button', { name: 'Confirmar' }));

    expect(aportarAtivo).not.toHaveBeenCalled();
    expect(await screen.findByText(/valor de aporte maior que zero/)).toBeInTheDocument();
  });

  it('mostra o erro do backend quando o aporte é rejeitado', async () => {
    const user = userEvent.setup();
    aportarAtivo.mockRejectedValue({ response: { data: { erro: 'Competência inválida.' } } });

    montar();
    await screen.findByText('CDB Inter');

    await user.click(screen.getByRole('button', { name: 'Aportar em CDB Inter' }));
    await user.type(await screen.findByLabelText('Valor (R$)'), '500');
    await user.click(screen.getByRole('button', { name: 'Confirmar' }));

    expect(await screen.findByText('Competência inválida.')).toBeInTheDocument();
  });
});

describe('Investimentos — carregamento e estados vazios', () => {
  it('mostra o indicador de carregamento antes dos dados chegarem', async () => {
    // O ⏳ ficava parado: a página usava `style={{ animation: 'spin …' }}` apontando para um
    // keyframe do styled-components, cujo nome é hasheado em build.
    let liberar;
    listarInvestimentos.mockReturnValue(new Promise(resolve => { liberar = resolve; }));

    montar();

    expect(screen.getByText(/Carregando seus dados/)).toBeInTheDocument();

    liberar({ investimentos: [ATIVO] });
    await screen.findByText('CDB Inter');
    expect(screen.queryByText(/Carregando seus dados/)).not.toBeInTheDocument();
  });

  it('convida a começar quando não há ativo', async () => {
    listarInvestimentos.mockResolvedValue({ investimentos: [] });
    obterAportesPorCompetencia.mockResolvedValue([{ competencia: mesCorrente, aporte: 0 }]);

    montar();

    expect(await screen.findByText('Nenhum investimento registrado ainda.')).toBeInTheDocument();
  });

  it('não quebra o patrimônio com carteira vazia', async () => {
    listarInvestimentos.mockResolvedValue({ investimentos: [] });
    obterAportesPorCompetencia.mockResolvedValue([{ competencia: mesCorrente, aporte: 0 }]);

    montar();
    await screen.findByText('Nenhum investimento registrado ainda.');

    expect(hero().getByText('R$ 0,00')).toBeInTheDocument();
    expect(hero().queryByText(/∞|NaN/)).not.toBeInTheDocument();
  });
});

describe('Investimentos — meta mensal (RM-1/RM-2)', () => {
  it('persiste renda e percentual no formato do backend', async () => {
    const user = userEvent.setup();
    salvarConfigInvestimento.mockResolvedValue({ rendaMensal: 5000, percentualSugestao: 0.2, sugestaoMensal: 1000 });

    montar();
    await screen.findByText('CDB Inter');

    await user.click(screen.getByRole('button', { name: /Editar meta/ }));
    await screen.findByLabelText('Renda mensal (R$)');

    await user.click(screen.getByRole('button', { name: 'Salvar meta' }));

    // Percentual vai como fração (0..1), não como inteiro.
    await waitFor(() => expect(salvarConfigInvestimento).toHaveBeenCalledWith({
      rendaMensal: 5000,
      percentualSugestao: 0.1,
    }));
  });

  it('mantém o editor aberto quando o backend recusa a config', async () => {
    const user = userEvent.setup();
    salvarConfigInvestimento.mockRejectedValue({ response: { data: { erro: 'Percentual inválido.' } } });

    montar();
    await screen.findByText('CDB Inter');

    await user.click(screen.getByRole('button', { name: /Editar meta/ }));
    await user.click(await screen.findByRole('button', { name: 'Salvar meta' }));

    expect(await screen.findByText('Percentual inválido.')).toBeInTheDocument();
    expect(screen.getByLabelText('Renda mensal (R$)')).toBeInTheDocument();
  });
});

describe('Investimentos — CRUD de ativo', () => {
  const NOVO_ATIVO = {
    id: 'a2', nome: 'Tesouro Selic', tipo: 'CDB', taxa: '',
    valor: 300, rendimento: 0, rendimentoLiquido: 0, rendimentoCalculado: false,
    indexador: null, mesInicio: mesCorrente,
  };

  it('cria o ativo com o saldo pré-existente informado (RI-6 semeia saldoBase)', async () => {
    const user = userEvent.setup();
    criarInvestimento.mockResolvedValue(NOVO_ATIVO);

    montar();
    await screen.findByText('CDB Inter');

    await user.click(screen.getByRole('button', { name: 'Investimento' }));
    await user.type(await screen.findByLabelText('Nome / Descrição'), 'Tesouro Selic');
    await user.type(screen.getByLabelText('Valor já aportado (R$)'), '300');
    await user.click(screen.getByRole('button', { name: 'Registrar' }));

    await waitFor(() => expect(criarInvestimento).toHaveBeenCalledWith(
      expect.objectContaining({ nome: 'Tesouro Selic', valor: 300 }),
    ));
    expect(await screen.findByText('Tesouro Selic')).toBeInTheDocument();
  });

  it('soma o ativo criado ao patrimônio sem esperar novo carregamento', async () => {
    const user = userEvent.setup();
    criarInvestimento.mockResolvedValue(NOVO_ATIVO);

    montar();
    await screen.findByText('CDB Inter');

    await user.click(screen.getByRole('button', { name: 'Investimento' }));
    await user.type(await screen.findByLabelText('Nome / Descrição'), 'Tesouro Selic');
    await user.type(screen.getByLabelText('Valor já aportado (R$)'), '300');
    await user.click(screen.getByRole('button', { name: 'Registrar' }));

    // 1000 + 300 = 1300.
    await waitFor(() => expect(hero().getByText('R$ 1.300,00')).toBeInTheDocument());
  });

  it('recusa criação sem nome, sem chamar a API', async () => {
    const user = userEvent.setup();
    montar();
    await screen.findByText('CDB Inter');

    await user.click(screen.getByRole('button', { name: 'Investimento' }));
    await user.click(await screen.findByRole('button', { name: 'Registrar' }));

    expect(criarInvestimento).not.toHaveBeenCalled();
    expect(await screen.findByText(/Preencha o nome do ativo/)).toBeInTheDocument();
  });

  it('recusa criação sem valor aportado, sem chamar a API', async () => {
    const user = userEvent.setup();
    montar();
    await screen.findByText('CDB Inter');

    await user.click(screen.getByRole('button', { name: 'Investimento' }));
    await user.type(await screen.findByLabelText('Nome / Descrição'), 'Tesouro Selic');
    await user.click(screen.getByRole('button', { name: 'Registrar' }));

    expect(criarInvestimento).not.toHaveBeenCalled();
    expect(await screen.findByText(/Informe o valor já aportado/)).toBeInTheDocument();
  });

  it('edita só metadados — RI-3 proíbe mandar valor no PUT', async () => {
    const user = userEvent.setup();
    atualizarInvestimento.mockResolvedValue({ ...ATIVO, nome: 'CDB Inter II' });

    montar();
    await screen.findByText('CDB Inter');

    await user.click(screen.getByRole('button', { name: 'Editar CDB Inter' }));
    const nome = await screen.findByLabelText('Nome / Descrição');
    await user.clear(nome);
    await user.type(nome, 'CDB Inter II');
    await user.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(atualizarInvestimento).toHaveBeenCalledWith('a1', {
      tipo: 'CDB', nome: 'CDB Inter II', taxa: '110% CDI', mesInicio: mesCorrente,
    }));
  });

  it('exclui o ativo após confirmação e recalcula o patrimônio', async () => {
    const user = userEvent.setup();
    removerInvestimento.mockResolvedValue(undefined);

    montar();
    await screen.findByText('CDB Inter');

    await user.click(screen.getByRole('button', { name: 'Excluir CDB Inter' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Excluir investimento' });
    await user.click(within(dialogo).getByRole('button', { name: 'Excluir' }));

    await waitFor(() => expect(removerInvestimento).toHaveBeenCalledWith('a1'));
    await waitFor(() => expect(screen.queryByText('CDB Inter')).not.toBeInTheDocument());
    expect(hero().getByText('R$ 0,00')).toBeInTheDocument();
  });

  it('não exclui o ativo se o usuário cancelar', async () => {
    const user = userEvent.setup();
    montar();
    await screen.findByText('CDB Inter');

    await user.click(screen.getByRole('button', { name: 'Excluir CDB Inter' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Excluir investimento' });
    await user.click(within(dialogo).getByRole('button', { name: 'Cancelar' }));

    expect(removerInvestimento).not.toHaveBeenCalled();
    expect(screen.getByText('CDB Inter')).toBeInTheDocument();
  });
});
