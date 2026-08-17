// Testes: página Investimentos (integração dos blocos)
// Domínio: Investment/Goal — o fio que liga interação → API → estado → números na tela.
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
  listarInvestimentos, listarCofrinhos, obterConfigInvestimento,
  obterAportesPorCompetencia, aportarAtivo, depositarCofrinho, salvarConfigInvestimento,
  criarInvestimento, atualizarInvestimento, removerInvestimento,
  criarCofrinho, atualizarCofrinho, removerCofrinho,
} from '../services/investments';

vi.mock('../services/investments', () => ({
  listarInvestimentos: vi.fn(),
  listarCofrinhos: vi.fn(),
  obterConfigInvestimento: vi.fn(),
  obterAportesPorCompetencia: vi.fn(),
  aportarAtivo: vi.fn(),
  depositarCofrinho: vi.fn(),
  salvarConfigInvestimento: vi.fn(),
  criarInvestimento: vi.fn(),
  atualizarInvestimento: vi.fn(),
  removerInvestimento: vi.fn(),
  criarCofrinho: vi.fn(),
  atualizarCofrinho: vi.fn(),
  removerCofrinho: vi.fn(),
  TIPOS_INVESTIMENTO: ['CDB', 'LCI', 'LCA', 'Tesouro', 'Poupança', 'Ações', 'FII', 'Cripto', 'Outro'],
}));

// A competência corrente é do relógio do sistema — o mês do fixture acompanha, senão o
// "Aporte do Mês" nunca casaria com a série.
const mesCorrente = (() => {
  const hoje = new Date();
  return `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}`;
})();

const ATIVO = { id: 'a1', nome: 'CDB Inter', tipo: 'CDB', taxa: '110% CDI', valor: 1000, rendimento: 0, mesInicio: mesCorrente };
const COFRINHO = { id: 'c1', nome: 'Viagem Europa', icone: '✈️', cor: '#3b82f6', meta: 2000, atual: 500, prazo: null };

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
  vi.clearAllMocks();
  listarInvestimentos.mockResolvedValue({ investimentos: [ATIVO] });
  listarCofrinhos.mockResolvedValue({ cofrinhos: [COFRINHO] });
  obterConfigInvestimento.mockResolvedValue({ rendaMensal: 5000, percentualSugestao: 0.1, sugestaoMensal: 500 });
  obterAportesPorCompetencia.mockResolvedValue([{ competencia: mesCorrente, aporte: 300 }]);
});

describe('Investimentos — carga inicial', () => {
  it('soma ativos e cofrinhos no patrimônio total', async () => {
    montar();
    // 1000 (ativo) + 500 (cofrinho) = 1500.
    await screen.findByText('CDB Inter');
    expect(hero().getByText('R$ 1.500,00')).toBeInTheDocument();
  });

  it('lê o aporte do mês do ledger, não do metadado do ativo', async () => {
    montar();
    await screen.findByText('CDB Inter');
    expect(obterAportesPorCompetencia).toHaveBeenCalledWith(mesCorrente);
    expect(indicador('Aporte do mês').getByText('R$ 300,00')).toBeInTheDocument();
  });

  it('mostra a carteira e os cofrinhos vindos da API', async () => {
    montar();
    expect(await screen.findByText('CDB Inter')).toBeInTheDocument();
    expect(screen.getByText('Viagem Europa')).toBeInTheDocument();
  });

  it('avisa quando a carga falha em vez de mostrar tela vazia sem explicação', async () => {
    listarInvestimentos.mockRejectedValue(new Error('rede'));
    montar();
    expect(await screen.findByText(/Erro ao carregar dados/)).toBeInTheDocument();
  });
});

describe('Investimentos — aporte em ativo (RI-1) recalcula a tela', () => {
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
    expect(hero().getByText('R$ 1.500,00')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Aportar em CDB Inter' }));
    await user.type(await screen.findByLabelText('Valor (R$)'), '500');
    await user.click(screen.getByRole('button', { name: 'Confirmar' }));

    // Patrimônio: 1500 (ativo) + 500 (cofrinho) = 2000. Aporte do mês: 800.
    await waitFor(() => expect(hero().getByText('R$ 2.000,00')).toBeInTheDocument());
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

describe('Investimentos — movimentação de cofrinho (RG-1) recalcula a tela', () => {
  it('envia o depósito e atualiza o saldo do cofrinho', async () => {
    const user = userEvent.setup();
    depositarCofrinho.mockResolvedValue({ ...COFRINHO, atual: 700 });

    montar();
    await screen.findByText('Viagem Europa');

    await user.click(screen.getByRole('button', { name: 'Movimentar Viagem Europa' }));
    await user.type(await screen.findByLabelText('Valor (R$)'), '200');
    await user.click(screen.getByRole('button', { name: 'Confirmar' }));

    await waitFor(() => expect(depositarCofrinho).toHaveBeenCalledWith('c1', 200));
    const cartao = (await screen.findByText('Viagem Europa')).closest('[data-concluido]');
    expect(within(cartao).getByText('R$ 700,00')).toBeInTheDocument();
  });

  it('relê o ledger após movimentar o cofrinho (depósito também é aporte)', async () => {
    const user = userEvent.setup();
    depositarCofrinho.mockResolvedValue({ ...COFRINHO, atual: 700 });

    montar();
    await screen.findByText('Viagem Europa');

    await user.click(screen.getByRole('button', { name: 'Movimentar Viagem Europa' }));
    await user.type(await screen.findByLabelText('Valor (R$)'), '200');
    await user.click(screen.getByRole('button', { name: 'Confirmar' }));

    await waitFor(() => expect(obterAportesPorCompetencia).toHaveBeenCalledTimes(2));
  });
});

describe('Investimentos — saque de cofrinho (RG-1: receita subtrai)', () => {
  it('envia valor negativo como saque e reduz o saldo exibido', async () => {
    const user = userEvent.setup();
    depositarCofrinho.mockResolvedValue({ ...COFRINHO, atual: 300 });

    montar();
    await screen.findByText('Viagem Europa');

    await user.click(screen.getByRole('button', { name: 'Movimentar Viagem Europa' }));
    await user.type(await screen.findByLabelText('Valor (R$)'), '-200');
    await user.click(screen.getByRole('button', { name: 'Confirmar' }));

    await waitFor(() => expect(depositarCofrinho).toHaveBeenCalledWith('c1', -200));
    const cartao = (await screen.findByText('Viagem Europa')).closest('[data-concluido]');
    expect(within(cartao).getByText('R$ 300,00')).toBeInTheDocument();
  });

  it('recusa movimentação de valor zero sem chamar a API', async () => {
    const user = userEvent.setup();
    montar();
    await screen.findByText('Viagem Europa');

    await user.click(screen.getByRole('button', { name: 'Movimentar Viagem Europa' }));
    await user.type(await screen.findByLabelText('Valor (R$)'), '0');
    await user.click(screen.getByRole('button', { name: 'Confirmar' }));

    expect(depositarCofrinho).not.toHaveBeenCalled();
    expect(await screen.findByText(/valor diferente de zero/)).toBeInTheDocument();
  });

  it('propaga o erro do backend quando o saque excede o saldo (RG-2)', async () => {
    const user = userEvent.setup();
    depositarCofrinho.mockRejectedValue({
      response: { data: { erro: 'Saque acima do saldo. Disponível: R$ 500,00.' } },
    });

    montar();
    await screen.findByText('Viagem Europa');

    await user.click(screen.getByRole('button', { name: 'Movimentar Viagem Europa' }));
    await user.type(await screen.findByLabelText('Valor (R$)'), '-900');
    await user.click(screen.getByRole('button', { name: 'Confirmar' }));

    expect(await screen.findByText(/Saque acima do saldo/)).toBeInTheDocument();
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

  it('convida a começar quando não há ativo nem cofrinho', async () => {
    listarInvestimentos.mockResolvedValue({ investimentos: [] });
    listarCofrinhos.mockResolvedValue({ cofrinhos: [] });
    obterAportesPorCompetencia.mockResolvedValue([{ competencia: mesCorrente, aporte: 0 }]);

    montar();

    expect(await screen.findByText('Nenhum investimento registrado ainda.')).toBeInTheDocument();
    expect(screen.getByText('Nenhum cofrinho criado ainda.')).toBeInTheDocument();
  });

  it('não quebra o patrimônio com carteira vazia', async () => {
    listarInvestimentos.mockResolvedValue({ investimentos: [] });
    listarCofrinhos.mockResolvedValue({ cofrinhos: [] });
    obterAportesPorCompetencia.mockResolvedValue([{ competencia: mesCorrente, aporte: 0 }]);

    montar();
    await screen.findByText('Nenhum cofrinho criado ainda.');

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
    valor: 300, rendimento: 0, mesInicio: mesCorrente,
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

    // 1000 + 300 (ativos) + 500 (cofrinho) = 1800.
    await waitFor(() => expect(hero().getByText('R$ 1.800,00')).toBeInTheDocument());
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
    // Sobra só o cofrinho: 500.
    expect(hero().getByText('R$ 500,00')).toBeInTheDocument();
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

describe('Investimentos — CRUD de cofrinho', () => {
  const NOVO_COFRINHO = {
    id: 'c2', nome: 'Notebook', icone: '✈️', cor: '#3b82f6',
    meta: 4000, atual: 0, prazo: null,
  };

  it('cria o cofrinho com nome e meta', async () => {
    const user = userEvent.setup();
    criarCofrinho.mockResolvedValue(NOVO_COFRINHO);

    montar();
    await screen.findByText('Viagem Europa');

    await user.click(screen.getByRole('button', { name: 'Cofrinho' }));
    await user.type(await screen.findByLabelText('Nome da meta'), 'Notebook');
    await user.type(screen.getByLabelText('Meta (R$)'), '4000');
    await user.click(screen.getByRole('button', { name: 'Criar' }));

    await waitFor(() => expect(criarCofrinho).toHaveBeenCalledWith(
      expect.objectContaining({ nome: 'Notebook', meta: 4000 }),
    ));
    expect(await screen.findByText('Notebook')).toBeInTheDocument();
  });

  it('recusa criação de cofrinho sem meta, sem chamar a API', async () => {
    const user = userEvent.setup();
    montar();
    await screen.findByText('Viagem Europa');

    await user.click(screen.getByRole('button', { name: 'Cofrinho' }));
    await user.type(await screen.findByLabelText('Nome da meta'), 'Notebook');
    await user.click(screen.getByRole('button', { name: 'Criar' }));

    expect(criarCofrinho).not.toHaveBeenCalled();
    expect(await screen.findByText(/Preencha nome e meta/)).toBeInTheDocument();
  });

  it('edita metadados do cofrinho sem carregar saldo no payload (RG-1)', async () => {
    const user = userEvent.setup();
    atualizarCofrinho.mockResolvedValue({ ...COFRINHO, nome: 'Viagem Ásia' });

    montar();
    await screen.findByText('Viagem Europa');

    await user.click(screen.getByRole('button', { name: 'Editar Viagem Europa' }));
    const nome = await screen.findByLabelText('Nome da meta');
    await user.clear(nome);
    await user.type(nome, 'Viagem Ásia');
    await user.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(atualizarCofrinho).toHaveBeenCalledWith('c1', expect.objectContaining({
      nome: 'Viagem Ásia', meta: 2000,
    })));
    // `valorAtual` é projeção do ledger — não pode viajar no PUT de metadados.
    expect(atualizarCofrinho.mock.calls[0][1]).not.toHaveProperty('atual');
    expect(await screen.findByText('Viagem Ásia')).toBeInTheDocument();
  });

  it('exclui o cofrinho pelo modal de edição, após confirmação', async () => {
    const user = userEvent.setup();
    removerCofrinho.mockResolvedValue(undefined);

    montar();
    await screen.findByText('Viagem Europa');

    await user.click(screen.getByRole('button', { name: 'Editar Viagem Europa' }));
    await user.click(await screen.findByRole('button', { name: 'Excluir' }));

    const dialogo = await screen.findByRole('dialog', { name: 'Excluir cofrinho' });
    await user.click(within(dialogo).getByRole('button', { name: 'Excluir' }));

    await waitFor(() => expect(removerCofrinho).toHaveBeenCalledWith('c1'));
    await waitFor(() => expect(screen.queryByText('Viagem Europa')).not.toBeInTheDocument());
  });

  it('mantém o cofrinho na tela e avisa quando a exclusão falha', async () => {
    const user = userEvent.setup();
    removerCofrinho.mockRejectedValue(new Error('rede'));

    montar();
    await screen.findByText('Viagem Europa');

    await user.click(screen.getByRole('button', { name: 'Editar Viagem Europa' }));
    await user.click(await screen.findByRole('button', { name: 'Excluir' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Excluir cofrinho' });
    await user.click(within(dialogo).getByRole('button', { name: 'Excluir' }));

    expect(await screen.findByText(/Erro ao remover cofrinho/)).toBeInTheDocument();
    expect(screen.getByText('Viagem Europa')).toBeInTheDocument();
  });
});
