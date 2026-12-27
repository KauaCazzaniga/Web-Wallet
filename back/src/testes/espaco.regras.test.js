// Testes: categoria aprendida por destinatário (EC-10) e o jeito de cada um (EC-11), pelas rotas
// reais, com uma terceira pessoa. Nomes e documentos fictícios.

import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import User from '../models/User';
import Wallet from '../models/Wallet';
import Lancamento from '../models/Lancamento';
import RegraCategoria from '../models/RegraCategoria';
import CategoriaPersonalizada from '../models/CategoriaPersonalizada';
import { ESCRITAS } from './bancoFalso';
import { ANA, BIA, TERCEIRO, montarBanco, juntar, subir } from './espacoServidor';

let servidor;
let pedir;
let banco;

beforeAll(async () => { servidor = await subir(); pedir = servidor.pedir; });
afterAll(() => servidor.fechar());
beforeEach(() => { banco = montarBanco(); });
afterEach(() => {
  for (const metodo of ESCRITAS) expect(Wallet[metodo]).not.toHaveBeenCalled(); // RP-0
  vi.restoreAllMocks();
});

let sequencia = 0;
const lancar = (usuario_id, descricao, o = {}) => {
  const { tipo = 'despesa', categoria = 'Outros' } = o;
  sequencia += 1;
  return banco.semear(Lancamento, {
    usuario_id, origem: 'pluggy', idExterno: `x${sequencia}`, data_hora: '2026-12-10', competencia: '2026-12',
    tipo, direcao: tipo === 'receita' ? 'entrada' : 'saida', valor: 50, categoria, descricao,
    bruto: { dia: '2026-12-10', valor: 50, direcao: 'saida', descricao, categoriaId: null }, ...o,
  });
};
const categoriaDe = ({ _id }) => banco.docs(Lancamento).find((l) => String(l._id) === String(_id)).categoria;
const ensinar = (quem, lancamento, categoria) =>
  pedir(quem, 'POST', '/regras-categoria', { transacaoId: String(lancamento._id), categoria });

describe('EC-10 — categoria aprendida', () => {
  it('vale para os lançamentos das duas pessoas que ninguém editou à mão', async () => {
    juntar(banco);
    const daAna = lancar(ANA, 'Pix enviado Carlos Lima');
    const daBia = lancar(BIA, 'PIX CARLOS LIMA 123.456.789-09');
    const editado = lancar(BIA, 'Pix enviado Carlos Lima', { categoria: 'Lazer', categoriaEditada: true });
    const digitado = lancar(ANA, 'Carlos Lima', { origem: 'manual', idExterno: null, bruto: null });
    const outro = lancar(ANA, 'Pix enviado Carlos Limeira');
    const recebido = lancar(ANA, 'Pix recebido Carlos Lima', { tipo: 'receita' });
    const doTerceiro = lancar(TERCEIRO, 'Pix enviado Carlos Lima');

    const r = await ensinar(BIA, daAna, 'Saúde');
    expect(r.status).toBe(201);
    expect(r.body).toEqual({ regra: { id: expect.any(String), destinatario: 'Carlos Lima', tipo: 'despesa', categoria: 'Saúde' }, atualizados: 2 });
    expect([daAna, daBia].map(categoriaDe)).toEqual(['Saúde', 'Saúde']);
    expect([editado, digitado, outro, recebido, doTerceiro].map(categoriaDe)).toEqual(['Lazer', 'Outros', 'Outros', 'Outros', 'Outros']);
  });

  it('nunca guarda nem devolve documento', async () => {
    const r = await ensinar(ANA, lancar(ANA, 'Pix Carlos Lima 123.456.789-09'), 'Saúde');
    expect(r.texto + JSON.stringify(banco.docs(RegraCategoria).map(({ chave, nome }) => [chave, nome]))).not.toMatch(/456/);
  });

  it('a casa tem uma regra por destinatário: ensinar de novo troca, de quem quer que seja', async () => {
    juntar(banco);
    const l = lancar(ANA, 'Pix enviado Carlos Lima');
    await ensinar(ANA, l, 'Saúde');
    await ensinar(BIA, l, 'Casa');
    expect((await pedir(ANA, 'GET', '/regras-categoria')).body.regras.map((r) => r.categoria)).toEqual(['Casa']);
    expect(categoriaDe(l)).toBe('Casa');
  });

  it('desfazer devolve a categoria sugerida, e a outra pessoa também pode', async () => {
    juntar(banco);
    const l = lancar(ANA, 'Padaria Aurora', { categoria: 'Alimentação' });
    const { regra } = (await ensinar(ANA, l, 'Lazer')).body;
    expect(categoriaDe(l)).toBe('Lazer');
    expect((await pedir(BIA, 'DELETE', `/regras-categoria/${regra.id}`)).body.atualizados).toBe(1);
    expect(categoriaDe(l)).toBe('Alimentação');
    expect(banco.docs(RegraCategoria)).toHaveLength(0);
  });

  it('a terceira pessoa não ensina com lançamento alheio, não vê nem desfaz a regra', async () => {
    juntar(banco);
    const l = lancar(ANA, 'Pix enviado Carlos Lima');
    expect((await ensinar(TERCEIRO, l, 'Lazer')).status).toBe(404);
    const { regra } = (await ensinar(ANA, l, 'Saúde')).body;
    expect((await pedir(TERCEIRO, 'GET', '/regras-categoria')).body).toEqual({ regras: [] });
    expect((await pedir(TERCEIRO, 'DELETE', `/regras-categoria/${regra.id}`)).status).toBe(404);
    expect(banco.docs(RegraCategoria)).toHaveLength(1);
    expect(categoriaDe(l)).toBe('Saúde');
  });

  it('sem sessão, nenhuma das rotas responde', async () => {
    for (const [metodo, caminho] of [['GET', ''], ['POST', ''], ['DELETE', `/${ANA}`]]) {
      expect((await pedir(null, metodo, `/regras-categoria${caminho}`)).status).toBe(401);
    }
  });

  it('recusa transferência, lançamento digitado, destinatário irreconhecível e pedido malformado', async () => {
    expect((await ensinar(ANA, lancar(ANA, 'Pix Carlos Lima'), 'Investimentos')).status).toBe(400);
    expect((await ensinar(ANA, lancar(ANA, 'Pix Carlos Lima', { tipo: 'transferencia', categoria: 'Transferência' }), 'Lazer')).status).toBe(422);
    expect((await ensinar(ANA, lancar(ANA, 'Pix enviado 123'), 'Lazer')).status).toBe(422);
    expect((await ensinar(ANA, lancar(ANA, 'Carlos Lima', { origem: 'manual' }), 'Lazer')).status).toBe(422);
    expect((await ensinar(ANA, lancar(ANA, 'Pix Carlos Lima', { deletadoEm: new Date() }), 'Lazer')).status).toBe(404);
    expect((await pedir(ANA, 'POST', '/regras-categoria', { transacaoId: { $ne: null }, categoria: 'Lazer' })).status).toBe(400);
    expect(banco.docs(RegraCategoria)).toHaveLength(0);
  });

  describe('no extrato em PDF, como sugestão', () => {
    const sugerir = (quem, lancamentos) => pedir(quem, 'POST', '/regras-categoria/sugerir', { lancamentos });

    it('sugere a categoria aprendida por qualquer uma das duas, na ordem pedida e sem gravar nada', async () => {
      juntar(banco);
      await ensinar(BIA, lancar(BIA, 'Pix enviado Carlos Lima'), 'Saúde');
      const antes = JSON.stringify(banco.docs(Lancamento));
      const r = await sugerir(ANA, [
        { descricao: 'Mercado Sol', tipo: 'despesa' },
        { descricao: 'PIX CARLOS LIMA 123.456.789-09', tipo: 'despesa' },
        { descricao: 'Pix recebido Carlos Lima', tipo: 'receita' },
        { descricao: '', tipo: 'despesa' },
      ]);
      expect(r).toMatchObject({ status: 200, body: { sugestoes: [null, 'Saúde', null, null] } });
      expect(JSON.stringify(banco.docs(Lancamento))).toBe(antes);
    });

    it('a terceira pessoa não recebe as regras da casa, e sem sessão não há resposta', async () => {
      juntar(banco);
      await ensinar(ANA, lancar(ANA, 'Pix enviado Carlos Lima'), 'Saúde');
      const pergunta = [{ descricao: 'Pix enviado Carlos Lima', tipo: 'despesa' }];
      expect((await sugerir(TERCEIRO, pergunta)).body).toEqual({ sugestoes: [null] });
      expect((await sugerir(null, pergunta)).status).toBe(401);
    });

    it('recusa pedido malformado ou grande demais', async () => {
      const linha = { descricao: 'x', tipo: 'despesa' };
      for (const ruim of [undefined, 'x', [{ descricao: { $ne: 1 }, tipo: 'despesa' }], [{ ...linha, tipo: 'transferencia' }], Array(1001).fill(linha)]) {
        expect((await sugerir(ANA, ruim)).status).toBe(400);
      }
    });
  });

  it('o extrato diz a quem a categoria pode ser ensinada', async () => {
    lancar(ANA, 'Pix enviado Carlos Lima 123.456.789-09');
    lancar(ANA, 'Almoço', { origem: 'manual' });
    const { transacoes } = (await pedir(ANA, 'GET', '/wallet/extrato/2026-12')).body;
    expect(transacoes.map((t) => t.destinatario)).toEqual(['Carlos Lima', null]);
  });

  it('renomear a categoria leva a regra junto; remover a categoria remove a regra', async () => {
    juntar(banco);
    const categoria = banco.semear(CategoriaPersonalizada, { usuario_id: ANA, nome: 'Feira', chave: 'feira' });
    await ensinar(BIA, lancar(BIA, 'Pix enviado Carlos Lima'), 'Feira');
    await pedir(ANA, 'PATCH', `/categorias/${categoria._id}`, { nome: 'Hortifruti' });
    expect(banco.docs(RegraCategoria)[0].categoria).toBe('Hortifruti');
    await pedir(ANA, 'DELETE', `/categorias/${categoria._id}`);
    expect(banco.docs(RegraCategoria)).toHaveLength(0);
  });
});

describe('EC-11 — o jeito de cada um', () => {
  const jeitos = async (quem) => (await pedir(quem, 'GET', '/espaco')).body.membros.map(({ nome, cor, formato }) => [nome, cor, formato]);

  it('o padrão vem da ordem no espaço: quem convidou é azul em linhas, quem aceitou é rosa em blocos', async () => {
    expect(await jeitos(BIA)).toEqual([['Bia', 'azul', 'linhas']]);
    juntar(banco);
    const esperado = [['Ana', 'azul', 'linhas'], ['Bia', 'rosa', 'blocos']];
    expect(await jeitos(ANA)).toEqual(esperado);
    expect(await jeitos(BIA)).toEqual(esperado);
  });

  it('cada pessoa muda só o seu, e as duas veem a mudança', async () => {
    juntar(banco);
    const r = await pedir(BIA, 'PATCH', '/espaco/preferencias', { cor: 'azul', id: ANA, usuario_id: ANA });
    expect(r.status).toBe(200);
    expect(r.body.membros.map((m) => m.cor)).toEqual(['azul', 'azul']);
    expect(banco.docs(User).find((u) => String(u._id) === ANA).preferenciaCor).toBeUndefined();
    await pedir(BIA, 'PATCH', '/espaco/preferencias', { formato: 'linhas' });
    expect(await jeitos(ANA)).toEqual([['Ana', 'azul', 'linhas'], ['Bia', 'azul', 'linhas']]);
  });

  it('a terceira pessoa muda só a si mesma', async () => {
    juntar(banco);
    await pedir(TERCEIRO, 'PATCH', '/espaco/preferencias', { cor: 'rosa' });
    expect(await jeitos(TERCEIRO)).toEqual([['Caio', 'rosa', 'linhas']]);
    expect(await jeitos(ANA)).toEqual([['Ana', 'azul', 'linhas'], ['Bia', 'rosa', 'blocos']]);
  });

  it.each([[{}], [{ cor: 'verde' }], [{ formato: 'grade' }], [{ cor: { $ne: 1 } }]])('recusa %j', async (corpo) => {
    expect((await pedir(ANA, 'PATCH', '/espaco/preferencias', corpo)).status).toBe(400);
  });

  it('sem sessão responde 401', async () => {
    expect((await pedir(null, 'PATCH', '/espaco/preferencias', { cor: 'rosa' })).status).toBe(401);
  });
});
