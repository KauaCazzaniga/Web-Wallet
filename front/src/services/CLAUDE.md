# services/

Responsabilidade: clientes HTTP e integrações com serviços externos.

## Arquivos

### `api.js`

Instância Axios configurada para comunicação com o backend Node.js.

| Configuração | Valor |
|-------------|-------|
| `baseURL` | `http://localhost:3000/api` |
| `timeout` | 10 000 ms |

**Interceptor de requisição:** injeta `Authorization: Bearer <token>` se
`@WebWallet:token` existir no localStorage.

**Interceptor de resposta:** loga erro `401` no console (token expirado).
Não faz logout automático — comportamento a implementar futuramente.

**Uso:**
```js
import api from '../services/api';

// GET
const { data } = await api.get('/wallet/extrato/2025-03');

// POST
await api.post('/wallet/transacao', { competencia, tipo, categoria, valor, descricao });

// PUT
await api.put(`/wallet/${comp}/limites`, { limites });

// DELETE
await api.delete(`/wallet/${comp}/transacao/${id}`);
```

### `extratos.js`

Cache único do extrato por mês, usado por todas as telas.

| Função | O que faz |
|--------|-----------|
| `obterExtrato(mes, { ignorarCache })` | `{ transacoes, limites }`; lança em falha |
| `carregarMeses(meses)` | `[{ competencia, extrato, falhou }]`: um mês com falha não derruba os outros; `extrato` traz o último conhecido ou `null` |
| `ultimoExtrato(mes)` | Último carregado, mesmo vencido |
| `limparExtratos()` / `aoLimparExtratos(fn)` | Invalida todos os meses após mutação / avisa a tela aberta |
| `esquecerExtratos()` | Descarta tudo: login, logout, troca de token |

### `metas.js`

Limites por categoria. Leitura em `extrato.limites`; gravação só por `salvarLimites(mes, limites)`, usada
por Configurações e `GerenciarMetas`. `combinarLimites` preserva o que a tela não mostra.
`enviarMetasLocais` manda uma vez as metas antigas do navegador, com `somenteNovos`: o servidor vence.

### `categorias.js`

CRUD de `/categorias`. Renomear e remover limpam os extratos, porque mexem em lançamentos e metas.
`enviarCategoriasLocais` leva as antigas do navegador (409 = já existe).

### `pluggy.js`

| Função | Endpoint |
|--------|----------|
| `obterStatusPluggy()` | `GET /pluggy/status` |
| `sincronizarConexao(id, { forcarColeta })` | `POST /pluggy/conexoes/:id/sincronizar` (timeout próprio de 120 s) |
| `listarContas()` | `GET /contas` |

As credenciais da Pluggy ficam só no servidor. Nada delas passa por aqui.

### `subscriptionService.js`

CRUD de assinaturas. `lancarCobranca` foi removido (RP-14).

### `investments.js`

Wrapper axios dos endpoints de investimentos. Exporta `TIPOS_INVESTIMENTO`
(`Object.freeze`) — espelha o enum `TIPOS_VALIDOS` do model `Investment.js`, fonte única
no frontend.

| Função | Endpoint |
|--------|----------|
| `aportarAtivo(id, valor, competencia?)` | `PATCH /investments/:id/aportar` |
| `obterConfigInvestimento()` | `GET /investments/config` → `{ rendaMensal, percentualSugestao, sugestaoMensal }` |
| `salvarConfigInvestimento(payload)` | `PUT /investments/config` (body `{ rendaMensal?, percentualSugestao? }`) |
| `obterAportesPorCompetencia(competenciaFinal, meses?)` | `GET /wallet/extrato/:mes` (um por mês da janela) → `[{ competencia, aporte, falhou }]` cronológico |

`obterAportesPorCompetencia` lê o **ledger** (transações `categoria: 'Investimentos'`) e
soma via `utils/aportes`. Fica aqui, e não na página, para nenhuma tela precisar saber que
"aporte" mora no extrato da carteira — foi esse vazamento que fez a aba Investimentos
derivar aporte de `mesInicio` e não captar histórico. Usa `carregarMeses`: mês que falha vem com
`falhou` e `aporte: null` (ou o último valor conhecido), nunca 0. `aportarAtivo` limpa os extratos.

As rotas `/investments/goals*` continuam no backend, mas o frontend não as usa mais.

## Regras

- **Não criar instâncias Axios avulsas** — importar sempre esta instância para
  que o interceptor de autenticação funcione.
- Chamadas à API Gemini/Groq/Mistral (parsing de PDF) **não passam por aqui** —
  são feitas diretamente em `geminiParser.js` com chaves do `.env` do frontend.
- Se o backend mudar de porta, alterar **apenas** o `baseURL` aqui.
- Não adicionar lógica de retry neste arquivo — tratar erros em cada chamada
  individualmente ou em utils dedicados.
