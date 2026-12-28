// Testes: tela Calendário
// Domínio: Vencimento. O mural é dos dois, só a dona edita, pagar vale para um dia, e cada um cuida dos seus avisos.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import api from '../services/api';
import { ANA, BIA, ESPACO, SOZINHA, erroHttp, renderizar, simularApi } from '../testes/renderizar';
import Calendario from './Calendario';

vi.mock('../services/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn(), defaults: { headers: {}, baseURL: 'https://app.exemplo/api' } },
}));

const vencimento = (extra) => ({
  _id: 'v1', usuario_id: ANA.id, titulo: 'Luz', valor: 180, data: '2026-03-11', repeticao: 'mensal', avisos: [1, 0], pagos: [], ...extra,
});
const DOIS = [vencimento(), vencimento({ _id: 'v2', usuario_id: BIA.id, titulo: 'Internet', valor: null, data: '2026-03-20', avisos: [] })];
const AVISOS = { email: ANA.email, emailConfirmado: true, avisosPorEmail: true, aparelhos: [] };

const montar = (rotas = {}, rota = '/calendario') => {
  const servidor = simularApi(api, {
    'GET /espaco': ESPACO, 'GET /categorias': { categorias: [] }, 'GET /subscriptions': [], 'GET /contas': { contas: [] },
    'GET /vencimentos': { vencimentos: DOIS }, 'GET /calendario': AVISOS, ...rotas,
  });
  renderizar(<Calendario />, { rota });
  return { ...servidor, user: userEvent.setup({ advanceTimers: vi.advanceTimersByTime }) };
};
const pedido = (chamadas, rota) => chamadas.filter((c) => c.rota.startsWith(rota));
const recado = async (titulo) => within((await screen.findByText(titulo, { selector: 'strong' })).closest('li'));
const dia = (nome) => screen.getByRole('button', { name: nome });

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 2, 10, 12) });
});
afterEach(() => vi.useRealTimers());

describe('o mural da casa', () => {
  it('mostra o que vence, de quem é e quanto falta, com o que não tem valor à parte', async () => {
    montar();
    const luz = await recado('Luz');
    expect(luz.getByText('Vence amanhã, quarta')).toBeInTheDocument();
    expect(luz.getByRole('img', { name: 'Ana' })).toBeInTheDocument();
    expect((await recado('Internet')).getByText('Todo mês, sem aviso')).toBeInTheDocument();
    expect(screen.getByText(/a pagar em 2 vencimentos, 1 sem valor informado/)).toBeInTheDocument();
  });

  it('só a dona edita; marcar como pago é dos dois', async () => {
    montar();
    expect((await recado('Luz')).getByRole('button', { name: 'Editar Luz' })).toBeInTheDocument();
    const daBia = await recado('Internet');
    expect(daBia.queryByRole('button', { name: /Editar/ })).not.toBeInTheDocument();
    expect(daBia.getByRole('button', { name: 'Marcar Internet como pago' })).toBeInTheDocument();
  });

  it('pagar vale para aquele dia e pode ser desfeito', async () => {
    const { user, chamadas } = montar({
      'PATCH /vencimentos/v2/pago': ({ dia: d, pago }) => ({ ...DOIS[1], pagos: pago ? [{ dia: d, por: ANA.id }] : [] }),
    });
    await user.click((await recado('Internet')).getByRole('button', { name: 'Marcar Internet como pago' }));
    expect(await (await recado('Internet')).findByText('Pago, você marcou')).toBeInTheDocument();
    expect(pedido(chamadas, 'PATCH')[0].corpo).toEqual({ dia: '2026-03-20', pago: true });
    await user.click((await recado('Internet')).getByRole('button', { name: 'Desmarcar Internet como pago' }));
    expect(await (await recado('Internet')).findByText(/Vence em 20 de março/)).toBeInTheDocument();
  });

  it('falha ao marcar não aparece como pago', async () => {
    const { user } = montar({ 'PATCH /vencimentos/v1/pago': erroHttp(500) });
    await user.click((await recado('Luz')).getByRole('button', { name: 'Marcar Luz como pago' }));
    expect(await screen.findByText('Não foi possível marcar Luz. Tente de novo.')).toBeInTheDocument();
    expect((await recado('Luz')).getByText('Vence amanhã, quarta')).toBeInTheDocument();
  });

  it('falha ao carregar não vira mural vazio', async () => {
    let falhar = true;
    const { user } = montar({ 'GET /vencimentos': () => (falhar ? erroHttp(500) : { vencimentos: DOIS }) });
    expect(await screen.findByText('Não foi possível carregar o mural de vencimentos.')).toBeInTheDocument();
    expect(screen.queryByText(/Nada no mural/)).not.toBeInTheDocument();
    falhar = false;
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText('Luz', { selector: 'strong' })).toBeInTheDocument();
  });

  it('assinaturas e faturas aparecem à parte e não entram no que falta pagar', async () => {
    montar({
      'GET /subscriptions': [{ _id: 's1', usuario_id: BIA.id, nome: 'Música', valor: 21.9, billing_cycle: 'mensal', next_charge_date: '2026-03-15T00:00:00.000Z', status: 'ativo' }],
      'GET /contas': { contas: [{ _id: 'c1', tipo: 'cartao', banco: 'Banco Azul', usuario_id: ANA.id, fatura: { vencimento: '2026-03-18', valor: 900 } }] },
    });
    const secao = within(await screen.findByRole('region', { name: 'Também vai cair' }));
    expect(secao.getAllByRole('listitem').map((li) => li.querySelector('strong').textContent)).toEqual(['Música', 'Fatura Banco Azul']);
    expect(screen.getByRole('region', { name: 'Mural de março' }).querySelector('p').textContent.replace(/\s/g, ' ')).toBe('R$ 180,00');
  });
});

describe('a folhinha', () => {
  it('cada dia diz em voz alta o que tem, e tocar nele filtra o mural', async () => {
    const { user } = montar();
    await screen.findByText('Luz', { selector: 'strong' });
    expect(dia('10 de março, hoje')).toHaveAttribute('aria-current', 'date');
    await user.click(dia('11 de março: Luz'));
    expect(screen.getByRole('heading', { name: '11 de março' })).toBeInTheDocument();
    expect(screen.queryByText('Internet', { selector: 'strong' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ver o mês todo' }));
    expect(screen.getByText('Internet', { selector: 'strong' })).toBeInTheDocument();
  });

  it('as setas do teclado andam pelos dias, com uma parada só no Tab', async () => {
    const { user } = montar();
    await screen.findByText('Luz', { selector: 'strong' });
    dia('10 de março, hoje').focus();
    await user.keyboard('{ArrowRight}');
    expect(dia('11 de março: Luz')).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(dia('18 de março')).toHaveFocus();
    await user.keyboard('{Home}{ArrowLeft}');
    expect(dia('1 de março')).toHaveFocus();
    expect(screen.getAllByRole('button', { name: /de março/ }).filter((b) => b.tabIndex === 0)).toHaveLength(1);
  });

  it('o mês seguinte repete o que é todo mês, e o endereço guarda o mês', async () => {
    const { user } = montar();
    await screen.findByText('Luz', { selector: 'strong' });
    await user.click(screen.getByRole('button', { name: 'Próximo mês' }));
    expect(screen.getByRole('heading', { name: 'Mural de abril' })).toBeInTheDocument();
    expect(dia('11 de abril: Luz')).toBeInTheDocument();
    expect(screen.getByTestId('endereco')).toHaveTextContent('/calendario?mes=2026-04');
    await user.click(screen.getByRole('button', { name: 'Voltar para hoje' }));
    expect(screen.getByRole('heading', { name: 'Mural de março' })).toBeInTheDocument();
  });

  it('endereço com mês inválido abre no mês atual', async () => {
    montar({}, '/calendario?mes=2026-13');
    expect(await screen.findByRole('heading', { name: 'Mural de março' })).toBeInTheDocument();
  });
});

describe('pôr, mudar e tirar', () => {
  it('sem nome ou sem dia, não envia e diz o que falta', async () => {
    const { user, chamadas } = montar();
    await user.click(await screen.findByRole('button', { name: 'Novo vencimento' }));
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(screen.getByText('Diga o que vence.')).toBeInTheDocument();
    expect(screen.getByText('Escolha o dia.')).toBeInTheDocument();
    expect(pedido(chamadas, 'POST')).toHaveLength(0);
  });

  it('o dia aberto já vem no formulário, e sem valor vai vazio, nunca zero', async () => {
    const { user, chamadas } = montar({ 'POST /vencimentos': (corpo) => ({ ...vencimento(), ...corpo, _id: 'v9' }) });
    await screen.findByText('Luz', { selector: 'strong' });
    await user.click(dia('25 de março'));
    await user.click(screen.getByRole('button', { name: 'Adicionar neste dia' }));
    await user.type(screen.getByLabelText('O que vence'), 'IPTU');
    await user.click(screen.getByLabelText('7 dias antes'));
    await user.click(screen.getByLabelText('No dia'));
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('IPTU', { selector: 'strong' })).toBeInTheDocument();
    expect(pedido(chamadas, 'POST')[0].corpo).toEqual({ titulo: 'IPTU', valor: null, data: '2026-03-25', repeticao: 'unica', avisos: [1, 7] });
  });

  it('excluir pede confirmação e avisa que sai de todos os meses', async () => {
    const { user, chamadas } = montar({ 'DELETE /vencimentos/v1': { mensagem: 'ok' } });
    await user.click((await recado('Luz')).getByRole('button', { name: 'Editar Luz' }));
    await user.click(screen.getByRole('button', { name: 'Excluir' }));
    expect(screen.getByRole('dialog', { name: 'Excluir Luz?' })).toHaveTextContent('em todos os meses');
    expect(pedido(chamadas, 'DELETE')).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Excluir' }));
    await waitFor(() => expect(screen.queryByText('Luz', { selector: 'strong' })).not.toBeInTheDocument());
  });

  it('a recusa do servidor aparece na janela, que continua aberta com o que foi digitado', async () => {
    const { user } = montar({ 'PATCH /vencimentos/v1': erroHttp(409, 'O mural está cheio.') });
    await user.click((await recado('Luz')).getByRole('button', { name: 'Editar Luz' }));
    await user.clear(screen.getByLabelText('O que vence'));
    await user.type(screen.getByLabelText('O que vence'), 'Energia');
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('O mural está cheio.')).toBeInTheDocument();
    expect(screen.getByLabelText('O que vence')).toHaveValue('Energia');
  });
});

describe('os avisos de cada um', () => {
  it('desligar o e-mail vale para quem está logado', async () => {
    const { user, chamadas } = montar({ 'PATCH /calendario/preferencias': (c) => ({ ...AVISOS, ...c }) });
    const email = within(await screen.findByRole('group', { name: 'Aviso por e-mail' }));
    await user.click(email.getByRole('button', { name: 'Desligado' }));
    await waitFor(() => expect(email.getByRole('button', { name: 'Desligado' })).toHaveAttribute('aria-pressed', 'true'));
    expect(pedido(chamadas, 'PATCH')[0].corpo).toEqual({ avisosPorEmail: false });
  });

  it('ligar o iPhone abre a assinatura do calendário, com o valor escondido por padrão', async () => {
    const { user, chamadas } = montar({ 'POST /calendario/aparelhos': { link: { id: 'l1' }, token: 'segredo' } });
    await user.click(await screen.findByRole('button', { name: 'Ligar' }));
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(await screen.findByRole('link', { name: 'Abrir no Calendário' })).toHaveAttribute('href', 'webcal://app.exemplo/api/calendario/mural/segredo.ics');
    expect(pedido(chamadas, 'POST')[0].corpo).toEqual({ mostrarValor: false });
    await user.click(screen.getByRole('button', { name: 'Terminei' }));
    await waitFor(() => expect(document.body.innerHTML).not.toContain('segredo'));
  });

  it('desligar um aparelho pede confirmação', async () => {
    const { user, chamadas } = montar({
      'GET /calendario': { ...AVISOS, aparelhos: [{ id: 'l1', mostrarValor: false, ultimoAcesso: null }] }, 'DELETE /calendario/aparelhos/l1': { mensagem: 'ok' },
    });
    await user.click(await screen.findByRole('button', { name: 'Desligar o calendário 1' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Desligar' }));
    await waitFor(() => expect(screen.queryByText('Calendário ligado')).not.toBeInTheDocument());
    expect(pedido(chamadas, 'DELETE')).toHaveLength(1);
  });

  it('quem está só não vê texto para dois', async () => {
    montar({ 'GET /espaco': SOZINHA, 'GET /vencimentos': { vencimentos: [] } });
    expect(await screen.findByText('O que vence e quando, com aviso antes.')).toBeInTheDocument();
    expect(screen.queryByText(/Mural, /)).not.toBeInTheDocument();
  });
});
