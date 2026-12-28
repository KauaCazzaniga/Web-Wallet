// Testes: tela Nossa casa
// Domínio: Espaco: convite com link de uma vez só, contas de cada um, chaves do banco, a cor da casa e o jeito
//   de cada um.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import api from '../services/api';
import { limparTentativas } from '../hooks/useSincronizacaoBancaria';
import { ANA, BIA, ESPACO, SOZINHA, erroHttp, renderizar, simularApi } from '../testes/renderizar';
import { useCorDaCasa } from '../contexts/EspacoContext';
import Casa from './Casa';

vi.mock('../services/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn(), defaults: { headers: {} } },
}));

const TOKEN = 'tok3n-'.repeat(6);
const SEGREDO = 'segredo-muito-secreto';
const UUID = '11111111-2222-4333-8444-555555555555';
const SEM_CHAVES = { origem: null, configurado: false, quantidadeDeConexoes: 0, podeCadastrar: true, atualizadoEm: null };
const COM_CHAVES = { origem: 'cadastro', configurado: true, quantidadeDeConexoes: 1, podeCadastrar: true, atualizadoEm: '2026-12-01' };
const conta = (id, usuario_id, extra = {}) => ({
  _id: id, usuario_id, banco: `Banco ${id}`, tipo: 'corrente', numeroFinal: '11', saldo: 100, conjunta: false, repetida: false, ...extra,
});

/** A tela, a cor que o site está mostrando e um jeito de sair dela sem desmontar os contextos. */
function TelaComCor() {
  const [aberta, setAberta] = useState(true);
  const { corNoSite } = useCorDaCasa();
  return (
    <>
      {aberta && <Casa />}
      <span data-testid="no-site">{corNoSite ?? 'original'}</span>
      <button type="button" onClick={() => setAberta(false)}>trocar de tela</button>
    </>
  );
}

const montar = (rotas = {}) => {
  const servidor = simularApi(api, {
    'GET /espaco': ESPACO,
    'GET /categorias': { categorias: [] },
    'GET /contas': { contas: [] },
    'GET /pluggy/status': { disponivel: false },
    'GET /pluggy/credenciais': SEM_CHAVES,
    ...rotas,
  });
  renderizar(<TelaComCor />, { rota: '/casa' });
  return { ...servidor, user: userEvent.setup() };
};
const de = (chamadas, metodo) => chamadas.filter((c) => c.rota.startsWith(metodo));

beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); sessionStorage.clear(); limparTentativas(); });

describe('Convite', () => {
  it('mostra o link uma única vez, com o token só no fragmento, e deixa cancelar', async () => {
    let convite = null;
    const { chamadas, user } = montar({
      'GET /espaco': () => ({ ...SOZINHA, convite }),
      'POST /espaco/convites': ({ email }) => {
        convite = { id: 'k1', email, expiraEm: '2027-01-02T00:00:00.000Z' };
        return { convite, token: TOKEN };
      },
      'DELETE /espaco/convites/k1': () => { convite = null; return {}; },
    });
    await user.type(await screen.findByLabelText('E-mail da pessoa'), 'bia@exemplo.com');
    await user.click(screen.getByRole('button', { name: 'Criar convite' }));

    const link = new URL((await screen.findByLabelText('Link do convite')).value);
    expect(link.pathname + link.search).toBe('/convite');
    expect(link.hash).toBe(`#${TOKEN}`);
    // Em nenhum armazenamento do navegador: recarregar já não mostra.
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain(TOKEN);

    await user.click(screen.getByRole('button', { name: 'Copiar link' }));
    expect(await navigator.clipboard.readText()).toBe(link.href);

    await user.click(screen.getByRole('button', { name: 'Cancelar convite' }));
    expect(await screen.findByLabelText('E-mail da pessoa')).toBeInTheDocument();
    expect(de(chamadas, 'DELETE')).toHaveLength(1);
  });

  it('convite já criado aparece sem o link, com o caminho para criar outro', async () => {
    montar({ 'GET /espaco': { ...SOZINHA, convite: { id: 'k1', email: 'bia@exemplo.com', expiraEm: '2027-01-02' } } });
    expect(await screen.findByText('bia@exemplo.com')).toBeInTheDocument();
    expect(screen.queryByLabelText('Link do convite')).not.toBeInTheDocument();
    expect(screen.getByText(/cancele e crie outro/)).toBeInTheDocument();
  });

  it('e-mail inválido é avisado no campo, sem ir ao servidor', async () => {
    const { chamadas, user } = montar({ 'GET /espaco': SOZINHA });
    const campo = await screen.findByLabelText('E-mail da pessoa');
    await user.type(campo, 'bia');
    await user.click(screen.getByRole('button', { name: 'Criar convite' }));
    expect(campo).toBeInvalid();
    expect(de(chamadas, 'POST')).toHaveLength(0);
  });

  it('com a casa formada não há convite a fazer', async () => {
    montar();
    expect(await screen.findByRole('region', { name: 'Contas de Bia' })).toBeInTheDocument();
    expect(screen.queryByText(/Convide quem divide/)).not.toBeInTheDocument();
  });
});

describe('Contas de cada um', () => {
  it('só a dona marca a conta como conjunta; a do outro diz que é, sem controle', async () => {
    const contas = [conta('A', ANA.id), conta('B', BIA.id, { conjunta: true })];
    const { chamadas, user } = montar({
      // Lista nova a cada resposta, como na API: a mesma referência não redesenharia a tela.
      'GET /contas': () => ({ contas: [...contas] }),
      'PATCH /contas/A': ({ conjunta }) => { contas[0] = { ...contas[0], conjunta }; return {}; },
    });
    const minhas = within(await screen.findByRole('region', { name: 'Contas de Ana' }));
    const dela = within(screen.getByRole('region', { name: 'Contas de Bia' }));
    expect(await dela.findByText(/Conjunta/)).toBeInTheDocument();
    expect(dela.queryByRole('checkbox')).not.toBeInTheDocument();
    await user.click(minhas.getByRole('checkbox', { name: 'Conta conjunta: Banco A, final 11' }));
    await waitFor(() => expect(minhas.getByRole('checkbox')).toBeChecked());
    expect(de(chamadas, 'PATCH')[0].corpo).toEqual({ conjunta: true });
  });

  it('avisa quando os dois conectaram a mesma conta', async () => {
    montar({ 'GET /contas': { contas: [conta('A', ANA.id, { repetida: true })] } });
    expect(await screen.findByText(/Bia também conectou esta conta, e os lançamentos entram em dobro/)).toBeInTheDocument();
  });
});

describe('Conectar bancos', () => {
  it('soma outro banco só com o código, sem pedir as chaves nem mexer no que já está conectado', async () => {
    const { chamadas, user } = montar({
      'GET /pluggy/credenciais': COM_CHAVES,
      'POST /pluggy/credenciais/conexoes': { ...COM_CHAVES, quantidadeDeConexoes: 2 },
    });
    await user.click(await screen.findByRole('button', { name: 'Adicionar outro banco' }));
    const janela = within(screen.getByRole('dialog'));
    expect(janela.queryByLabelText('Client ID')).not.toBeInTheDocument();
    expect(janela.queryByLabelText('Client Secret')).not.toBeInTheDocument();
    await user.type(janela.getByRole('textbox'), UUID);
    await user.click(janela.getByRole('button', { name: 'Conferir e conectar' }));
    expect(await screen.findByText(/2 bancos conectados/)).toBeInTheDocument();
    expect(de(chamadas, 'POST /pluggy/credenciais/conexoes')[0].corpo).toEqual({ itemIds: [UUID] });
  });

  const preencher = async (user) => {
    const janela = within(screen.getByRole('dialog'));
    await user.type(janela.getByLabelText('Client ID'), UUID);
    await user.type(janela.getByLabelText('Client Secret'), SEGREDO);
    await user.type(janela.getByLabelText('Códigos das conexões'), UUID);
    await user.click(janela.getByRole('button', { name: 'Conferir e conectar' }));
  };

  it('o segredo é digitado oculto, enviado uma vez e nunca reexibido', async () => {
    const { chamadas, user } = montar({ 'PUT /pluggy/credenciais': COM_CHAVES });
    await user.click(await screen.findByRole('button', { name: 'Cadastrar as chaves' }));
    expect(screen.getByLabelText('Client Secret')).toHaveAttribute('type', 'password');
    await preencher(user);
    expect(await screen.findByRole('button', { name: 'Trocar chaves ou bancos' })).toBeInTheDocument();
    expect(de(chamadas, 'PUT')[0].corpo).toEqual({ clientId: UUID, clientSecret: SEGREDO, itemIds: [UUID] });

    await user.click(screen.getByRole('button', { name: 'Trocar chaves ou bancos' }));
    expect(screen.getByLabelText('Client Secret')).toHaveValue('');
    expect(document.body.innerHTML).not.toContain(SEGREDO);
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain(SEGREDO);
  });

  it('chave recusada mantém o formulário aberto com o motivo', async () => {
    const { user } = montar({ 'PUT /pluggy/credenciais': erroHttp(400, 'A Pluggy não aceitou essas chaves.') });
    await user.click(await screen.findByRole('button', { name: 'Cadastrar as chaves' }));
    await preencher(user);
    expect(await within(screen.getByRole('dialog')).findByText('A Pluggy não aceitou essas chaves.')).toBeInTheDocument();
  });

  it('testar diz o resultado; desconectar confirma antes', async () => {
    let situacao = COM_CHAVES;
    const { chamadas, user } = montar({
      'GET /pluggy/credenciais': () => situacao,
      'POST /pluggy/credenciais/testar': { ok: true, erro: null },
      'DELETE /pluggy/credenciais': () => { situacao = SEM_CHAVES; return {}; },
    });
    await user.click(await screen.findByRole('button', { name: 'Testar conexão' }));
    expect(await screen.findByText(/Tudo certo/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Desconectar' }));
    expect(de(chamadas, 'DELETE')).toHaveLength(0);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Desconectar' }));
    expect(await screen.findByRole('button', { name: 'Cadastrar as chaves' })).toBeInTheDocument();
  });

  it('quem ainda não pode cadastrar vê o porquê e a alternativa', async () => {
    montar({ 'GET /espaco': SOZINHA, 'GET /pluggy/credenciais': { ...SEM_CHAVES, podeCadastrar: false } });
    expect(await screen.findByText(/abre quando a casa tem duas pessoas/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cadastrar as chaves' })).not.toBeInTheDocument();
  });
});

describe('Sair da casa (EC-13)', () => {
  it('explica o efeito, só sai depois de confirmar, e a tela volta a ser de uma pessoa', async () => {
    const { chamadas, user } = montar({ 'POST /espaco/sair': SOZINHA });
    await user.click(await screen.findByRole('button', { name: 'Sair da casa' }));
    const janela = within(screen.getByRole('dialog', { name: 'Deixar de dividir a casa com Bia?' }));
    expect(janela.getByText(/Nada é apagado/)).toBeInTheDocument();
    expect(janela.getByText('Os limites do mês ficam com você, que fez o convite.')).toBeInTheDocument();
    expect(janela.getByText(/Conta conjunta passa a aparecer só para quem a conectou/)).toBeInTheDocument();
    expect(de(chamadas, 'POST')).toHaveLength(0);
    await user.click(janela.getByRole('button', { name: 'Sair da casa' }));
    expect(await screen.findByText(/Por enquanto só você está aqui/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sair da casa' })).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('para quem aceitou o convite, os limites ficam com a outra pessoa', async () => {
    const { user } = montar({ 'GET /espaco': { ...ESPACO, membros: [{ ...BIA, voce: false }, ANA] } });
    await user.click(await screen.findByRole('button', { name: 'Sair da casa' }));
    expect(screen.getByText('Os limites do mês ficam com Bia, que fez o convite.')).toBeInTheDocument();
  });

  it('se falhar, a casa continua e a pessoa é avisada', async () => {
    const { user } = montar({ 'POST /espaco/sair': erroHttp(500) });
    await user.click(await screen.findByRole('button', { name: 'Sair da casa' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Sair da casa' }));
    expect(await screen.findByText('Não foi possível sair agora. Tente de novo.')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Contas de Bia' })).toBeInTheDocument();
  });

  it('quem usa sozinho não vê a opção', async () => {
    montar({ 'GET /espaco': SOZINHA });
    expect(await screen.findByText(/Por enquanto só você está aqui/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sair da casa' })).not.toBeInTheDocument();
  });
});

describe('O jeito de cada um', () => {
  it('muda só o de quem está usando, e a aparência acompanha', async () => {
    const { chamadas, user } = montar({
      'PATCH /espaco/preferencias': ({ cor }) => ({ ...ESPACO, membros: [{ ...ANA, cor }, BIA] }),
    });
    const jeito = within(await screen.findByRole('region', { name: 'O jeito de cada um' }));
    expect(document.documentElement.dataset.jeito).toBe('azul');
    await user.click(jeito.getByRole('button', { name: 'Rosa' }));
    await waitFor(() => expect(document.documentElement.dataset.jeito).toBe('rosa'));
    expect(de(chamadas, 'PATCH')[0].corpo).toEqual({ cor: 'rosa' });
    // As duas com a mesma cor: a tela explica como continuam diferentes.
    expect(jeito.getByText(/num tom mais escuro/)).toBeInTheDocument();
  });

  it('se não guardar, volta ao que era e avisa', async () => {
    const { user } = montar({ 'PATCH /espaco/preferencias': erroHttp(500) });
    const jeito = within(await screen.findByRole('region', { name: 'O jeito de cada um' }));
    await user.click(jeito.getByRole('button', { name: 'Rosa' }));
    expect(await screen.findByText(/Não foi possível guardar a sua escolha/)).toBeInTheDocument();
    expect(document.documentElement.dataset.jeito).toBe('azul');
  });
});

describe('A cor da casa (EC-14)', () => {
  const VERDE = '#5fb283';
  const abrirPainel = async (rotas = {}) => {
    const tudo = montar({ 'PUT /espaco/cor': ({ cor }) => ({ ...ESPACO, corDaCasa: cor }), ...rotas });
    const painel = within(await screen.findByRole('region', { name: 'A cor da casa' }));
    return { ...tudo, painel, opcao: (name) => painel.getByRole('radio', { name }) };
  };
  /** O que o site mostra agora: `EstiloDaCasa` publica só isto. */
  const noSite = () => screen.getByTestId('no-site').textContent;

  it('a original vem primeiro e marcada; escolher outra só mostra a prévia, sem gravar nada', async () => {
    const { chamadas, user, painel, opcao } = await abrirPainel();
    expect(painel.getAllByRole('radio')[0]).toBe(opcao('Azul e rosa'));
    expect(opcao('Azul e rosa')).toBeChecked();
    expect(painel.queryByRole('button', { name: /Salvar/ })).not.toBeInTheDocument();
    await user.click(opcao('Folha'));
    expect(noSite()).toBe(VERDE);
    expect(painel.getByRole('region', { name: 'Cor em teste' })).toHaveTextContent('Por enquanto só você está vendo esta cor.');
    expect(de(chamadas, 'PUT')).toHaveLength(0);
    expect(localStorage.getItem('@WebWallet:corDaCasa')).toBeNull();
  });

  it('salvar grava para os dois e fecha a prévia', async () => {
    const { chamadas, user, painel, opcao } = await abrirPainel();
    await user.click(opcao('Folha'));
    await user.click(painel.getByRole('button', { name: 'Salvar para nós dois' }));
    expect(await screen.findByText('Cor guardada. Bia vê a mudança ao abrir o app.')).toBeInTheDocument();
    expect(de(chamadas, 'PUT').map((c) => [c.rota, c.corpo])).toEqual([['PUT /espaco/cor', { cor: VERDE }]]);
    expect(noSite()).toBe(VERDE);
    expect(painel.queryByRole('button', { name: /Salvar/ })).not.toBeInTheDocument();
  });

  it('cancelar volta à cor guardada, e escolher de novo a guardada não deixa nada para salvar', async () => {
    const { user, painel, opcao } = await abrirPainel({ 'GET /espaco': { ...ESPACO, corDaCasa: VERDE } });
    expect(opcao('Folha')).toBeChecked();
    await user.click(opcao('Coral'));
    await user.click(painel.getByRole('button', { name: 'Cancelar' }));
    expect(noSite()).toBe(VERDE);
    expect(opcao('Folha')).toBeChecked();
    expect(document.activeElement).toHaveTextContent('A cor da casa');
    await user.click(opcao('Coral'));
    await user.click(opcao('Folha'));
    expect(painel.queryByRole('button', { name: 'Cancelar' })).not.toBeInTheDocument();
  });

  it('trocar de tela não desfaz a prévia: dá para ver a cor no site inteiro antes de decidir', async () => {
    const { user, opcao } = await abrirPainel();
    await user.click(opcao('Coral'));
    expect(noSite()).toBe('#f07a70');
    await user.click(screen.getByRole('button', { name: 'trocar de tela' }));
    expect(screen.queryByRole('region', { name: 'A cor da casa' })).not.toBeInTheDocument();
    expect(noSite()).toBe('#f07a70');
  });

  it('se não guardar, o site volta à cor de antes, avisa e deixa tentar de novo com a mesma cor', async () => {
    let falhar = true;
    const { chamadas, user, painel, opcao } = await abrirPainel({
      'PUT /espaco/cor': ({ cor }) => (falhar ? erroHttp(500) : { ...ESPACO, corDaCasa: cor }),
    });
    await user.click(opcao('Folha'));
    await user.click(painel.getByRole('button', { name: 'Salvar para nós dois' }));
    expect(await screen.findByText('Não foi possível guardar a cor. O site voltou à de antes.')).toBeInTheDocument();
    expect(screen.queryByText(/Cor guardada/)).not.toBeInTheDocument();
    expect(noSite()).toBe('original');
    expect(opcao('Azul e rosa')).toBeChecked();
    falhar = false;
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText(/Cor guardada/)).toBeInTheDocument();
    expect(noSite()).toBe(VERDE);
    expect(de(chamadas, 'PUT').map((c) => c.corpo)).toEqual([{ cor: VERDE }, { cor: VERDE }]);
  });

  it('dá para voltar à original', async () => {
    const { chamadas, user, painel, opcao } = await abrirPainel({ 'GET /espaco': { ...ESPACO, corDaCasa: VERDE } });
    await user.click(opcao('Azul e rosa'));
    expect(noSite()).toBe('original');
    await user.click(painel.getByRole('button', { name: 'Salvar para nós dois' }));
    await waitFor(() => expect(de(chamadas, 'PUT')[0].corpo).toEqual({ cor: null }));
  });

  it('quem usa sozinho também escolhe, sem falar em dois', async () => {
    const { chamadas, user, painel, opcao } = await abrirPainel({ 'GET /espaco': SOZINHA, 'PUT /espaco/cor': ({ cor }) => ({ ...SOZINHA, corDaCasa: cor }) });
    expect(painel.queryByText(/dois/)).not.toBeInTheDocument();
    await user.click(opcao('Mar'));
    await user.click(painel.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Cor guardada.')).toBeInTheDocument();
    expect(de(chamadas, 'PUT')).toHaveLength(1);
  });

  describe('Outra cor', () => {
    const abrirLivre = async (rotas) => {
      const tudo = await abrirPainel(rotas);
      await tudo.user.click(tudo.opcao('Outra cor'));
      return { ...tudo, codigo: tudo.painel.getByLabelText('Código da cor') };
    };

    it('parte da cor que está na tela, e cor guardada fora das prontas já abre no painel', async () => {
      const { user, painel, opcao } = await abrirPainel({ 'GET /espaco': { ...ESPACO, corDaCasa: '#123456' } });
      expect(opcao('Outra cor')).toBeChecked();
      expect(painel.getByLabelText('Código da cor')).toHaveValue('#123456');
      await user.click(opcao('Coral'));
      expect(painel.queryByLabelText('Código da cor')).not.toBeInTheDocument();
      await user.click(opcao('Outra cor'));
      expect(painel.getByLabelText('Código da cor')).toHaveValue('#f07a70');
    });

    it('cada canal muda só a sua parte da cor', async () => {
      const { painel } = await abrirLivre({ 'GET /espaco': { ...ESPACO, corDaCasa: '#102030' } });
      const canal = (name) => painel.getByRole('slider', { name });
      expect(['Vermelho', 'Verde', 'Azul'].map((n) => canal(n).value)).toEqual(['16', '32', '48']);
      fireEvent.change(canal('Verde'), { target: { value: '255' } });
      expect(noSite()).toBe('#10ff30');
      fireEvent.change(canal('Azul'), { target: { value: '0' } });
      expect(noSite()).toBe('#10ff00');
    });

    it.each(['#ABCDEF', 'abcdef', '  #abcdef '])('o código colado como %j vale na hora', async (texto) => {
      const { user, codigo } = await abrirLivre();
      await user.clear(codigo);
      await user.paste(texto);
      expect(noSite()).toBe('#abcdef');
      expect(codigo).toHaveValue('#abcdef');
    });

    it('código pela metade não muda o site, explica o formato e não deixa salvar outra cor no lugar', async () => {
      const { chamadas, user, painel, codigo } = await abrirLivre();
      const antes = noSite();
      await user.clear(codigo);
      await user.type(codigo, '#12zz');
      expect(noSite()).toBe(antes);
      expect(codigo).not.toBeInvalid();
      await user.click(painel.getByRole('button', { name: 'Salvar para nós dois' }));
      expect(codigo).toBeInvalid();
      expect(codigo).toHaveFocus();
      expect(painel.getByText(/Use seis letras de A a F ou números/)).toBeInTheDocument();
      expect(de(chamadas, 'PUT')).toHaveLength(0);
    });

    it('o espectro responde às setas do teclado e ao arrasto', async () => {
      const { user, painel } = await abrirLivre({ 'GET /espaco': { ...ESPACO, corDaCasa: '#ff0000' } });
      const espectro = painel.getByRole('slider', { name: 'Todas as cores' });
      espectro.focus();
      await user.keyboard('{ArrowRight}');
      expect(noSite()).toBe('#ff1500'); // 5 graus adiante
      await user.keyboard('{ArrowDown}');
      expect(noSite()).toBe('#f01400'); // um pouco mais escura
      espectro.getBoundingClientRect = () => ({ left: 0, top: 0, width: 360, height: 100 });
      fireEvent.pointerDown(espectro, { clientX: 120, clientY: 50, buttons: 1 });
      expect(noSite()).toBe('#00ff00');
      fireEvent.pointerMove(espectro, { clientX: 240, clientY: 50, buttons: 1 });
      expect(noSite()).toBe('#0000ff');
      fireEvent.pointerMove(espectro, { clientX: 0, clientY: 50, buttons: 0 }); // já soltou
      expect(noSite()).toBe('#0000ff');
    });

    it('diz quando a cor precisou mudar de tom para dar para ler, e só nesse caso', async () => {
      const { user, painel, codigo } = await abrirLivre();
      const colar = async (cor) => { await user.clear(codigo); await user.paste(cor); };
      await colar('#ffff00');
      expect(painel.getByText('Botões e textos usam um tom mais escuro, para dar para ler.')).toBeInTheDocument();
      await colar('#1d5e97');
      expect(painel.queryByText(/para dar para ler/)).not.toBeInTheDocument();
    });
  });
});

describe('Sair da casa com uma cor escolhida (EC-14)', () => {
  it('diz com quem a cor fica', async () => {
    const { user } = montar({ 'GET /espaco': { ...ESPACO, corDaCasa: '#5fb283' } });
    await user.click(await screen.findByRole('button', { name: 'Sair da casa' }));
    expect(screen.getByText('A cor da casa também. Quem aceitou o convite volta à cor que tinha antes.')).toBeInTheDocument();
  });
});
