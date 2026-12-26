// Testes: pluggyService — HTTP simulado por `_deps`, nunca a rede.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import service from './pluggyService';

const CURSOR = '?accountId=acc&after=MjAyNi0wNS0xMA%3D%3D';
const originais = { ...service._deps };
let respostas;
let chamadas;
let agora;

const erroHttp = (status) => Object.assign(new Error('Request failed SEGREDO'), {
  response: { status, data: { cpf: '11122233344' } }, config: { headers: { 'X-API-KEY': 'CHAVE' } },
});

beforeEach(() => {
  process.env.PLUGGY_CLIENT_ID = 'id';
  process.env.PLUGGY_CLIENT_SECRET = 'SEGREDO';
  service.limparChave();
  chamadas = [];
  respostas = [];
  agora = 0;
  service._deps.agora = () => agora;
  service._deps.axios = { request: vi.fn(async (config) => {
    chamadas.push(config);
    if (config.url.endsWith('/auth')) return { data: { apiKey: `CHAVE${chamadas.length}` } };
    const r = respostas.shift();
    if (r instanceof Error) throw r;
    return { data: r };
  }) };
});
afterEach(() => {
  Object.assign(service._deps, originais);
  delete process.env.PLUGGY_CLIENT_ID;
  delete process.env.PLUGGY_CLIENT_SECRET;
});

const semAuth = () => chamadas.filter((c) => !c.url.endsWith('/auth'));

describe('autenticação', () => {
  it('a chave vai no header X-API-KEY e é reaproveitada enquanto vale', async () => {
    respostas = [{ id: 'i' }, { id: 'i' }, { id: 'i' }];
    await service.obterItem('i');
    await service.obterItem('i');
    expect(chamadas).toHaveLength(3);
    expect(semAuth()[0].headers).toEqual({ 'X-API-KEY': 'CHAVE1' });
    agora = 111 * 60 * 1000;
    await service.obterItem('i');
    expect(chamadas).toHaveLength(5);
  });

  it('chave recusada é renovada uma vez só', async () => {
    respostas = [erroHttp(401), { id: 'i' }];
    await expect(service.obterItem('i')).resolves.toEqual({ id: 'i' });
    respostas = [erroHttp(403), erroHttp(403)];
    await expect(service.obterItem('i')).rejects.toMatchObject({ status: 502 });
  });
});

describe('erros', () => {
  it.each([401, 404, 429, 500])('erro %i da Pluggy vira 502, sem segredo nem dado bancário', async (status) => {
    respostas = [erroHttp(status), erroHttp(status)];
    const erro = await service.obterItem('i').catch((e) => e);
    expect(erro.status).toBe(502);
    expect(JSON.stringify({ ...erro, m: erro.message, s: erro.stack })).not.toMatch(/SEGREDO|CHAVE|11122233344/);
  });

  it('resposta sem lista é erro, não conta vazia', async () => {
    respostas = [{}];
    await expect(service.listarContas('i')).rejects.toMatchObject({ status: 502 });
  });
});

describe('paginação de lançamentos', () => {
  it('segue o cursor relativo até o fim e junta as páginas', async () => {
    respostas = [
      { results: Array.from({ length: 500 }, (_, i) => ({ id: i })), next: CURSOR },
      { results: [{ id: 'ultimo' }], next: null },
    ];
    const lista = await service.listarTransacoes('acc', '2025-12-26');
    expect(lista).toHaveLength(501);
    expect(semAuth().map((c) => c.url)).toEqual([
      'https://api.pluggy.ai/v2/transactions?accountId=acc&dateFrom=2025-12-26',
      `https://api.pluggy.ai/v2/transactions${CURSOR}`,
    ]);
    expect(semAuth().every((c) => c.maxRedirects === 0)).toBe(true);
  });

  it.each(['https://malicioso.com/v2/transactions?after=1', '//malicioso.com/x', '/auth?x=1', 'http://api.pluggy.ai/v2/transactions?a=1'])(
    'não envia a chave para %s', async (next) => {
      respostas = [{ results: [], next }];
      await expect(service.listarTransacoes('acc', '2025-12-26')).rejects.toMatchObject({ status: 502 });
      expect(semAuth()).toHaveLength(1);
    });

  it('falha no meio lança, em vez de devolver leitura parcial', async () => {
    respostas = [{ results: [{ id: 1 }], next: CURSOR }, erroHttp(500)];
    await expect(service.listarTransacoes('acc', '2025-12-26')).rejects.toMatchObject({ status: 502 });
  });

  it('cursor que se repete não prende a sincronização', async () => {
    respostas = [{ results: [], next: CURSOR }, { results: [], next: CURSOR }];
    await expect(service.listarTransacoes('acc', '2025-12-26')).rejects.toMatchObject({ status: 502 });
  });
});

describe('EC-7 — uma chave temporária por credencial', () => {
  const ANA = { clientId: 'ana', clientSecret: 's-ana' };
  const BIA = { clientId: 'bia', clientSecret: 's-bia' };
  let usos;
  beforeEach(() => {
    usos = [];
    service._deps.axios = { request: vi.fn(async (config) => {
      if (config.url.endsWith('/auth')) {
        // Bia autentica mais devagar: as duas autenticações ficam em andamento juntas.
        await new Promise((ok) => { setTimeout(ok, config.data.clientId === 'bia' ? 15 : 5); });
        return { data: { apiKey: `chave:${config.data.clientId}:${config.data.clientSecret}` } };
      }
      usos.push([config.url.split('/').pop(), config.headers['X-API-KEY']]);
      return { data: { id: 'i' } };
    }) };
  });

  it('chamadas simultâneas e alternadas usam sempre a chave da própria credencial', async () => {
    const [ana, bia] = [service.criarCliente(ANA), service.criarCliente(BIA)];
    await Promise.all([ana.obterItem('ana'), bia.obterItem('bia'), service.obterItem('id'), ana.obterItem('ana'), bia.obterItem('bia')]);
    for (let i = 0; i < 3; i += 1) { await ana.obterItem('ana'); await bia.obterItem('bia'); await service.obterItem('id'); }
    expect(usos).toHaveLength(14);
    for (const [dono, chave] of usos) expect(chave.split(':')[1]).toBe(dono);
  });

  it('credencial trocada não herda a chave da anterior', async () => {
    await service.criarCliente(BIA).obterItem('bia');
    await service.criarCliente({ ...BIA, clientSecret: 's-novo' }).obterItem('bia');
    expect(usos.at(-1)[1]).toBe('chave:bia:s-novo');
  });
});
