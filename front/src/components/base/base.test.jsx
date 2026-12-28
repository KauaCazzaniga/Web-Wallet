import React, { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import api from '../../services/api';
import { ANA, BIA, ESPACO, SOZINHA, erroHttp, renderizar, simularApi } from '../../testes/renderizar';
import { useAviso } from '../../contexts/AvisoContext';
import { useEspaco } from '../../contexts/EspacoContext';
import Avatar from './Avatar';
import Botao from './Botao';
import Campo from './Campo';
import Casca from './Casca';
import Dialogo from './Dialogo';
import Navegacao from './Navegacao';
import Segmento from './Segmento';
import { AMPLO, LARGO, LARGURA } from '../../styles/tokens';

vi.mock('../../services/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn(), defaults: { headers: {} } },
}));

beforeEach(() => {
  localStorage.clear();
  simularApi(api, { 'GET /espaco': ESPACO });
});

describe('Dialogo', () => {
  function Cena({ bloqueado }) {
    const [aberto, setAberto] = useState(false);
    return (
      <>
        <Botao onClick={() => setAberto(true)}>Abrir</Botao>
        {aberto && <Dialogo titulo="Limite do mês" aoFechar={() => setAberto(false)} bloqueado={bloqueado}><Botao>Salvar</Botao></Dialogo>}
      </>
    );
  }

  it('recebe o foco ao abrir, prende o Tab e devolve o foco a quem abriu', async () => {
    renderizar(<Cena />);
    await userEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    const janela = screen.getByRole('dialog', { name: 'Limite do mês' });
    expect(janela).toHaveFocus();

    await userEvent.tab({ shift: true });
    expect(screen.getByRole('button', { name: 'Salvar' })).toHaveFocus();
    await userEvent.tab();
    expect(within(janela).getByRole('button', { name: 'Fechar' })).toHaveFocus();

    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Abrir' })).toHaveFocus();
  });

  it('enquanto salva, nem Esc nem clique fora fecham', async () => {
    renderizar(<Cena bloqueado />);
    await userEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    await userEvent.keyboard('{Escape}');
    fireEvent.mouseDown(screen.getByRole('dialog').parentElement);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

describe('Segmento e Campo', () => {
  it('marca a opção escolhida e avisa só quando muda', async () => {
    const aoMudar = vi.fn();
    renderizar(<Segmento rotulo="De quem" valor="a" aoMudar={aoMudar} opcoes={[{ valor: 'a', nome: 'Ana' }, { valor: 'b', nome: 'Bia' }]} />);
    const grupo = screen.getByRole('group', { name: 'De quem' });
    expect(within(grupo).getByRole('button', { name: 'Ana' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(within(grupo).getByRole('button', { name: 'Ana' }));
    await userEvent.click(within(grupo).getByRole('button', { name: 'Bia' }));
    expect(aoMudar.mock.calls).toEqual([['b']]);
  });

  it('liga rótulo, dica e erro ao controle', () => {
    renderizar(<Campo rotulo="Valor" dica="Em reais" erro="Digite um valor."><input /></Campo>);
    const campo = screen.getByLabelText('Valor');
    expect(campo).toHaveAccessibleDescription('Em reais Digite um valor.');
    expect(campo).toBeInvalid();
  });
});

describe('Avatar', () => {
  it('diz de quem é, porque a cor sozinha não basta', () => {
    renderizar(<Avatar pessoa={{ ...BIA, curto: 'Bia', inicial: 'B', tom: 'rosa' }} />);
    expect(screen.getByRole('img', { name: 'Bia' })).toHaveTextContent('B');
  });
});

describe('Navegacao', () => {
  it('leva às três telas principais e marca a atual', async () => {
    renderizar(<Navegacao />, { rota: '/mes' });
    const telas = screen.getByRole('navigation', { name: 'Telas' });
    expect(within(telas).getByRole('link', { name: 'Mês' })).toHaveAttribute('aria-current', 'page');
    await userEvent.click(within(telas).getByRole('link', { name: 'Nossa casa' }));
    expect(screen.getByTestId('endereco')).toHaveTextContent('/casa');
  });

  it('o menu da conta alcança o que não está nas três telas, fecha com Esc e devolve o foco', async () => {
    renderizar(<Navegacao />, { rota: '/mes' });
    const conta = screen.getByRole('button', { name: 'Sua conta' });
    await userEvent.click(conta);
    expect(screen.getByRole('link', { name: 'Assinaturas' })).toHaveAttribute('href', '/assinaturas');
    expect(screen.getByRole('link', { name: 'Configurações' })).toHaveAttribute('href', '/configuracoes');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('link', { name: 'Configurações' })).not.toBeInTheDocument();
    expect(conta).toHaveFocus();
  });

  it('troca o tema e sai da conta', async () => {
    const logout = vi.fn();
    renderizar(<Navegacao />, { rota: '/mes', auth: { logout } });
    await userEvent.click(screen.getByRole('button', { name: 'Sua conta' }));
    await userEvent.click(screen.getByRole('button', { name: 'Usar tema escuro' }));
    expect(document.documentElement.dataset.tema).toBe('escuro');
    await userEvent.click(screen.getByRole('button', { name: 'Sair' }));
    expect(logout).toHaveBeenCalled();
    expect(screen.getByTestId('endereco')).toHaveTextContent('/login');
  });

  it('"Lançar" abre o formulário em qualquer tela, com uma data do mês aberto', async () => {
    renderizar(<Navegacao />, { rota: '/relatorios?mes=2026-02' });
    await userEvent.click(screen.getByRole('button', { name: 'Lançar' }));
    expect(screen.getByRole('dialog', { name: 'Novo lançamento' })).toBeInTheDocument();
    expect(screen.getByLabelText('Data').value).toMatch(/^2026-02-/);
  });
});

describe('Casca', () => {
  it('o conteúdo usa a tela do monitor, alinhado com o menu', () => {
    renderizar(<Casca titulo="Mês"><p>corpo</p></Casca>);
    const conteudo = getComputedStyle(screen.getByRole('main'));
    const menu = getComputedStyle(screen.getByRole('banner'));
    expect(conteudo.maxWidth).toBe(LARGURA.maxima);
    expect(menu.maxWidth).toBe(conteudo.maxWidth);
    // Num monitor de 1920 px, a largura máxima não pode voltar a deixar a tela com cara de celular.
    expect(parseInt(LARGURA.maxima, 10) / 1920).toBeGreaterThan(0.9);
  });

  it('a coluna a mais só entra depois de o menu inteiro já caber no topo', () => {
    expect(parseInt(AMPLO, 10)).toBeGreaterThan(parseInt(LARGO, 10));
    expect(parseInt(AMPLO, 10)).toBeLessThan(1920);
  });
});

describe('Aviso', () => {
  it('é anunciado, oferece a ação e some depois dela', async () => {
    const desfazer = vi.fn();
    const Cena = () => {
      const { avisar } = useAviso();
      return <Botao onClick={() => avisar('Categoria trocada.', { acoes: [{ nome: 'Desfazer', aoClicar: desfazer }] })}>Trocar</Botao>;
    };
    renderizar(<Cena />);
    await userEvent.click(screen.getByRole('button', { name: 'Trocar' }));
    expect(screen.getByRole('status')).toHaveTextContent('Categoria trocada.');
    await userEvent.click(screen.getByRole('button', { name: 'Desfazer' }));
    expect(desfazer).toHaveBeenCalled();
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('some sozinho, mas espera enquanto o foco está nele', async () => {
    vi.useFakeTimers();
    try {
      const Cena = () => { const { avisar } = useAviso(); return <Botao onClick={() => avisar('Salvo.')}>Salvar</Botao>; };
      renderizar(<Cena />);
      fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
      fireEvent.focus(screen.getByRole('button', { name: 'Fechar aviso' }));
      act(() => { vi.advanceTimersByTime(20000); });
      expect(screen.getByText('Salvo.')).toBeInTheDocument();
      fireEvent.blur(screen.getByRole('button', { name: 'Fechar aviso' }));
      act(() => { vi.advanceTimersByTime(5000); });
      expect(screen.queryByText('Salvo.')).not.toBeInTheDocument();
    } finally { vi.useRealTimers(); }
  });
});

describe('o jeito de cada pessoa', () => {
  function Cena() {
    const { eu, pessoas, temEspaco, definirJeito } = useEspaco();
    const [erro, setErro] = useState('');
    return (
      <>
        <p>{temEspaco ? pessoas.map((p) => `${p.curto}:${p.tom}`).join(' ') : `só ${eu.curto}`}</p>
        <Botao onClick={() => definirJeito({ cor: 'rosa' }).catch(() => setErro('falhou'))}>Rosa</Botao>
        <output>{erro}</output>
      </>
    );
  }
  const jeito = () => document.documentElement.dataset.jeito;

  it('a cor da tela é a que a própria pessoa escolheu, não o nome dela', async () => {
    simularApi(api, { 'GET /espaco': { ...ESPACO, membros: [{ ...ANA, cor: 'rosa' }, { ...BIA, cor: 'azul' }] } });
    renderizar(<Cena />);
    expect(await screen.findByText('Ana:rosa Bia:azul')).toBeInTheDocument();
    expect(jeito()).toBe('rosa');
  });

  it('com a mesma cor, as duas continuam distinguíveis', async () => {
    simularApi(api, {
      'GET /espaco': ESPACO,
      'PATCH /espaco/preferencias': { ...ESPACO, membros: [{ ...ANA, cor: 'rosa' }, BIA] },
    });
    renderizar(<Cena />);
    await screen.findByText('Ana:azul Bia:rosa');
    await userEvent.click(screen.getByRole('button', { name: 'Rosa' }));
    expect(await screen.findByText('Ana:rosa Bia:rosa2')).toBeInTheDocument();
    expect(jeito()).toBe('rosa');
  });

  it('se o servidor recusar, volta ao que era', async () => {
    simularApi(api, { 'GET /espaco': ESPACO, 'PATCH /espaco/preferencias': erroHttp(500) });
    renderizar(<Cena />);
    await screen.findByText('Ana:azul Bia:rosa');
    await userEvent.click(screen.getByRole('button', { name: 'Rosa' }));
    expect(await screen.findByText('falhou')).toBeInTheDocument();
    await waitFor(() => expect(jeito()).toBe('azul'));
  });

  it('uma pessoa só, ou o servidor fora do ar, não impedem o uso', async () => {
    simularApi(api, { 'GET /espaco': SOZINHA });
    const { unmount } = renderizar(<Cena />);
    expect(await screen.findByText('só Ana')).toBeInTheDocument();
    unmount();
    simularApi(api, { 'GET /espaco': erroHttp(503) });
    renderizar(<Cena />);
    expect(await screen.findByText('só Ana')).toBeInTheDocument();
  });
});
