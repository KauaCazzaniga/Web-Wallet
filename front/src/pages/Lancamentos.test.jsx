// Testes: tela Lançamentos
// Domínio: Lancamento da casa: achar, trocar a categoria, ensinar a regra e respeitar de quem é cada um.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import api from '../services/api';
import { esquecerExtratos } from '../services/extratos';
import { limparTentativas } from '../hooks/useSincronizacaoBancaria';
import { ANA, BIA, ESPACO, erroHttp, renderizar, simularApi } from '../testes/renderizar';
import Lancamentos from './Lancamentos';

vi.mock('../services/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn(), defaults: { headers: {} } },
}));

const gasto = (id, usuario_id, categoria, valor, extra = {}) => ({
  _id: id, usuario_id, categoria, valor, tipo: 'despesa', direcao: 'saida', descricao: `Compra ${id}`,
  data: '2026-11-05', competencia: '2026-11', origem: 'pluggy', ...extra,
});
let lancamentos;
const CONTAS = [
  { _id: 'c1', usuario_id: ANA.id, banco: 'Banco Um', tipo: 'corrente', numeroFinal: '11', saldo: 1000 },
];
const ROTA = '/lancamentos?mes=2026-11';

const montar = (rotas = {}, rota = ROTA) => {
  const servidor = simularApi(api, {
    'GET /espaco': ESPACO,
    'GET /categorias': { categorias: [] },
    'GET /wallet/meses': { meses: ['2026-11'] },
    'GET /wallet/extrato/2026-11': () => ({ transacoes: lancamentos, limites: {} }),
    'GET /contas': { contas: CONTAS },
    'GET /pluggy/status': { disponivel: false },
    'PATCH /wallet/transacao/*': ({ categoria }, caminho) => {
      const id = caminho.split('/').pop();
      lancamentos = lancamentos.map((l) => (l._id === id ? { ...l, categoria } : l));
      return { transacao: lancamentos.find((l) => l._id === id) };
    },
    ...rotas,
  });
  renderizar(<Lancamentos />, { rota });
  return { ...servidor, user: userEvent.setup() };
};
const enviados = (chamadas, metodo) => chamadas.filter((c) => c.rota.startsWith(metodo));

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  esquecerExtratos();
  limparTentativas();
  lancamentos = [
    gasto('mercado', ANA.id, 'Outros', 300, { contaId: 'c1', destinatario: 'Mercado Azul' }),
    gasto('farmácia', BIA.id, 'Saúde', 100),
    gasto('cinema', ANA.id, 'Lazer', 50, { origem: 'manual' }),
  ];
});

describe('Trocar a categoria', () => {
  it('são dois toques, e dá para desfazer', async () => {
    const { chamadas, user } = montar();
    await user.click(await screen.findByRole('button', { name: 'Compra mercado: Outros. Trocar categoria' }));
    await user.click(within(screen.getByRole('dialog', { name: 'O que foi isso?' })).getByRole('button', { name: 'Alimentação' }));
    expect(await screen.findByRole('button', { name: 'Compra mercado: Alimentação. Trocar categoria' })).toBeInTheDocument();
    expect(enviados(chamadas, 'PATCH')[0]).toEqual({ rota: 'PATCH /wallet/transacao/mercado', corpo: { categoria: 'Alimentação' } });

    await user.click(screen.getByRole('button', { name: 'Desfazer' }));
    expect(await screen.findByRole('button', { name: 'Compra mercado: Outros. Trocar categoria' })).toBeInTheDocument();
  });

  it('oferece usar sempre para o destinatário, conta quantos mudaram e deixa desfazer', async () => {
    const { chamadas, user } = montar({
      'POST /regras-categoria': { regra: { id: 'r1', destinatario: 'Mercado Azul', tipo: 'despesa', categoria: 'Alimentação' }, atualizados: 2 },
      'DELETE /regras-categoria/r1': { mensagem: 'ok', atualizados: 2 },
    });
    await user.click(await screen.findByRole('button', { name: 'Compra mercado: Outros. Trocar categoria' }));
    await user.click(screen.getByRole('button', { name: 'Alimentação' }));
    await user.click(await screen.findByRole('button', { name: 'Usar sempre para Mercado Azul' }));
    expect(await screen.findByText(/Mercado Azul sempre em Alimentação\. Mais 2 lançamentos mudaram junto/)).toBeInTheDocument();
    expect(enviados(chamadas, 'POST')[0].corpo).toEqual({ transacaoId: 'mercado', categoria: 'Alimentação' });
    await user.click(screen.getByRole('button', { name: 'Desfazer' }));
    await waitFor(() => expect(enviados(chamadas, 'DELETE')).toHaveLength(1));
  });

  it('sem destinatário não oferece a regra, e a falha diz o motivo', async () => {
    const { user } = montar({ 'PATCH /wallet/transacao/*': erroHttp(409, 'Este lançamento mudou em outro aparelho.') });
    await user.click(await screen.findByRole('button', { name: /Compra cinema: Lazer/ }));
    await user.click(screen.getByRole('button', { name: 'Saúde' }));
    expect(await screen.findByText('Este lançamento mudou em outro aparelho.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Usar sempre/ })).not.toBeInTheDocument();
  });
});

describe('De quem é o lançamento', () => {
  it('editar e excluir só aparecem nos próprios; no do outro, só a categoria, com explicação', async () => {
    const { user } = montar();
    expect(await screen.findByRole('button', { name: 'Excluir Compra mercado' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Excluir Compra farmácia' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Editar Compra farmácia' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Compra farmácia: Saúde/ }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Este lançamento é de Bia: aqui você só troca a categoria.');
  });

  it('excluir pede confirmação dizendo o que acontece', async () => {
    const { chamadas, user } = montar({ 'DELETE /wallet/transacao/cinema': {} });
    await user.click(await screen.findByRole('button', { name: 'Excluir Compra cinema' }));
    const janela = screen.getByRole('dialog', { name: 'Excluir este lançamento?' });
    expect(janela).toHaveTextContent('Não dá para desfazer');
    expect(enviados(chamadas, 'DELETE')).toHaveLength(0);
    await user.click(within(janela).getByRole('button', { name: 'Excluir' }));
    await waitFor(() => expect(enviados(chamadas, 'DELETE')).toHaveLength(1));
  });
});

describe('Gasto que entrou duas vezes (RP-21)', () => {
  const par = (usuario_id) => ({
    nosso: { ...gasto('feira', usuario_id, 'Alimentação', 37.5, { origem: 'manual', data_hora: '2026-11-05' }), descricao: 'Feira' },
    doBanco: { ...gasto('debito', usuario_id, 'Compras', 37.5, { contaId: 'c1', data_hora: '2026-11-06' }), descricao: 'COMPRA DEBITO' },
  });

  it('a dona junta com um toque, e a pergunta some', async () => {
    let repetidos = [par(ANA.id)];
    const { chamadas, user } = montar({
      'GET /wallet/repetidos': () => ({ repetidos }),
      'POST /wallet/repetidos/juntar': () => { repetidos = []; return {}; },
    });
    const caixa = await screen.findByRole('region', { name: 'Parece repetido' });
    expect(caixa).toHaveTextContent('No banco: COMPRA DEBITO, 6 de novembro, Banco Um ••11');
    await user.click(within(caixa).getByRole('button', { name: 'É o mesmo' }));
    expect(await screen.findByText('Feira agora conta uma vez só.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Parece repetido' })).not.toBeInTheDocument());
    expect(enviados(chamadas, 'POST')).toEqual([{ rota: 'POST /wallet/repetidos/juntar', corpo: { nossoId: 'feira', doBancoId: 'debito' } }]);
  });

  it('o da outra pessoa aparece sem botões, dizendo quem confirma', async () => {
    montar({ 'GET /wallet/repetidos': { repetidos: [par(BIA.id)] } });
    const caixa = await screen.findByRole('region', { name: 'Parece repetido' });
    expect(caixa).toHaveTextContent('Bia confirma se é o mesmo.');
    expect(within(caixa).queryByRole('button')).not.toBeInTheDocument();
  });

  it('se não salvar, a pergunta continua e o motivo aparece', async () => {
    const { user } = montar({
      'GET /wallet/repetidos': { repetidos: [par(ANA.id)] },
      'POST /wallet/repetidos/separar': erroHttp(409, 'Estes lançamentos não são mais iguais.'),
    });
    await user.click(await screen.findByRole('button', { name: 'São dois' }));
    expect(await screen.findByText('Estes lançamentos não são mais iguais.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'É o mesmo' })).toBeEnabled();
  });
});

describe('Achar um lançamento', () => {
  it('a busca ignora acento e o resumo acompanha', async () => {
    const { user } = montar();
    await user.type(await screen.findByLabelText('Buscar em novembro'), 'farmacia');
    expect(screen.getByText('Compra farmácia')).toBeInTheDocument();
    expect(screen.queryByText('Compra mercado')).not.toBeInTheDocument();
    expect(screen.getByText(/^1 lançamento/)).toHaveTextContent('100,00');
    await user.type(screen.getByLabelText('Buscar em novembro'), 'xyz');
    expect(screen.getByText(/Nada com esses filtros/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    expect(await screen.findByText('Compra mercado')).toBeInTheDocument();
  });

  it('pessoa, categoria e conta filtram e ficam no endereço', async () => {
    const { user } = montar();
    await screen.findByText('Compra mercado');
    await user.click(within(screen.getByRole('group', { name: 'De quem' })).getByRole('button', { name: 'Ana' }));
    expect(screen.queryByText('Compra farmácia')).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Conta'), 'sem');
    expect(screen.getByText('Compra cinema')).toBeInTheDocument();
    expect(screen.queryByText('Compra mercado')).not.toBeInTheDocument();
    expect(screen.getByTestId('endereco')).toHaveTextContent('/lancamentos?mes=2026-11&pessoa=ana&conta=sem');
  });

  it('mostra só as saídas, com a soma do gasto, e só as entradas', async () => {
    lancamentos = [
      ...lancamentos,
      gasto('salário', ANA.id, 'Salário', 5000, { tipo: 'receita', direcao: 'entrada' }),
      gasto('fatura', ANA.id, 'Transferência', 900, { tipo: 'transferencia' }),
      gasto('devolvida', ANA.id, 'Outros', 30, { direcao: 'entrada' }),
    ];
    const { user } = montar();
    await screen.findByText('Compra salário');
    const botao = (nome) => within(screen.getByRole('group', { name: 'Entrou ou saiu' })).getByRole('button', { name: nome });

    await user.click(botao('Saídas'));
    for (const fora of ['Compra salário', 'Compra fatura']) expect(screen.queryByText(fora)).not.toBeInTheDocument();
    expect(screen.getByText('Compra devolvida')).toBeInTheDocument();
    expect(screen.getByText(/^4 lançamentos\. Saiu/)).toHaveTextContent('420,00');
    expect(within(screen.getByLabelText('Categoria')).queryByRole('option', { name: 'Salário' })).not.toBeInTheDocument();
    expect(screen.getByTestId('endereco')).toHaveTextContent('mes=2026-11&natureza=saida');

    await user.click(botao('Entradas'));
    expect(screen.getByText(/^1 lançamento\. Entrou/)).toHaveTextContent('5.000,00');
    await user.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    expect(screen.getByText(/^6 lançamentos/)).toBeInTheDocument();
  });

  it('natureza desconhecida no endereço não esconde nada', async () => {
    montar({}, `${ROTA}&natureza=outra`);
    expect(await screen.findByText(/^3 lançamentos/)).toBeInTheDocument();
  });

  it('chega da tela Mês já filtrada pela categoria', async () => {
    montar({}, `${ROTA}&categoria=Lazer`);
    expect(await screen.findByText('Compra cinema')).toBeInTheDocument();
    expect(screen.queryByText('Compra mercado')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Categoria')).toHaveValue('Lazer');
  });
});

describe('Estados', () => {
  it('falha não parece lista vazia', async () => {
    montar({ 'GET /wallet/extrato/2026-11': erroHttp(500) });
    expect(await screen.findByText('Não foi possível carregar novembro.')).toBeInTheDocument();
    expect(screen.queryByText(/Nenhum lançamento/)).not.toBeInTheDocument();
  });

  it('mês vazio diz o que fazer', async () => {
    lancamentos = [];
    montar();
    expect(await screen.findByText(/Nenhum lançamento em novembro\. Use o botão Lançar/)).toBeInTheDocument();
  });
});

describe('Categorias aprendidas', () => {
  it('lista as regras da casa e deixa esquecer uma', async () => {
    const { chamadas, user } = montar({
      'GET /regras-categoria': { regras: [{ id: 'r1', destinatario: 'Mercado Azul', tipo: 'despesa', categoria: 'Alimentação' }] },
      'DELETE /regras-categoria/r1': { mensagem: 'ok', atualizados: 0 },
    });
    await user.click(await screen.findByRole('button', { name: 'Categorias aprendidas' }));
    const janela = screen.getByRole('dialog', { name: 'Categorias aprendidas' });
    expect(await within(janela).findByText('Mercado Azul')).toBeInTheDocument();
    await user.click(within(janela).getByRole('button', { name: /Mercado Azul/ }));
    await waitFor(() => expect(enviados(chamadas, 'DELETE')).toHaveLength(1));
  });
});
