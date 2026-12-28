# routes/

Responsabilidade: mapear URLs para controllers e encadear middlewares.

## Arquivos

### `authRoutes.js`
Rotas públicas (sem autenticação):
```
POST /api/auth/register             # { name, email, password, convite } — só com convite (EC-12)
POST /api/auth/login                # rate-limit: 10 / 15 min por IP
POST /api/auth/verify-email         # { email, code } — verifica e-mail por código
POST /api/auth/resend-verification  # rate-limit: 5 / 15 min por IP — reenvia código de verificação
POST /api/auth/forgot-password      # rate-limit: 5 / 15 min por IP — envia código de reset (6 dígitos)
POST /api/auth/reset-password       # { email, code, newPassword }
```
Rota protegida (via `authMiddleware`): `GET /api/auth/me`.

### `walletRoutes.js`
Todas as rotas protegidas por `authMiddleware` e `resolverEspaco` (via `router.use`).
Prefixo montado em `server.js`: `/api/wallet`. `/meses`, `/dashboard` e `/extrato` aceitam `?membro=<id>`.

| Método | Caminho | Middleware extra | Controller |
|--------|---------|-----------------|-----------|
| GET | `/meses` | — | `listarMeses` |
| GET | `/dashboard` | — | `obterDashboard` |
| POST | `/iniciar` | — | `iniciarMes` |
| POST | `/transacao` | — | `adicionarTransacao` |
| POST | `/transacoes/importar` | — | `importarTransacoes` |
| GET | `/extrato/:competencia` | — | `obterExtrato` |
| GET | `/repetidos` | — | `repetidosController.listar` (RP-21) |
| POST | `/repetidos/juntar` · `/repetidos/separar` | — | `juntar` · `separar` (`{ nossoId, doBancoId }`, só da dona) |
| PATCH | `/transacao/:transacaoId` | `verifyTransactionEdit` + `validate(editarTransacao)` | `editarTransacao` |
| PATCH | `/:competencia/transacao/:transacaoId` | `verifyTransactionEdit` + `validate(editarTransacao)` | `editarTransacao` |
| DELETE | `/transacao/:transacaoId` | `verifyTransactionOwnership` | `deletarTransacao` |
| DELETE | `/:competencia/transacao/:transacaoId` | `verifyTransactionOwnership` | `deletarTransacao` |
| PUT | `/:competencia/limites` | — | `definirLimites` |
| PATCH | `/:competencia/limites` | `validate(alterarLimites)` | `alterarLimites` |

### `investmentRoutes.js`
Todas protegidas por `authMiddleware` e `resolverEspaco`. Prefixo em `server.js`: `/api/investments`.
As duas listagens (`/` e `/goals`) aceitam `?membro=<id>`; o resto é só da dona.

| Método | Caminho | Middleware extra | Controller |
|--------|---------|-----------------|-----------|
| GET | `/config` | — | `investmentController.obterConfig` |
| PUT | `/config` | `validate(investmentConfig)` | `investmentController.atualizarConfig` |
| GET | `/indicadores` | — | `investmentController.obterIndicadores` |
| GET | `/` | — | `investmentController.listar` |
| POST | `/` | — | `investmentController.criar` |
| PATCH | `/:id/aportar` | — | `investmentController.aportar` |
| PUT | `/:id` | — | `investmentController.atualizar` |
| DELETE | `/:id` | — | `investmentController.remover` |
| GET | `/goals` | — | `goalController.listar` |
| POST | `/goals` | — | `goalController.criar` |
| PUT | `/goals/:id` | — | `goalController.atualizar` |
| PATCH | `/goals/:id/depositar` | — | `goalController.depositar` |
| DELETE | `/goals/:id` | — | `goalController.remover` |

- **`/config`, `/indicadores` e `/goals` são estáticas → declaradas ANTES de `/:id`** (senão `:id` captura
  `config`/`indicadores`/`goals`). `/:id/aportar` é seguro (sufixo fixo após o parâmetro).

### `espacoRoutes.js`
Protegidas por `authMiddleware`. Prefixo `/api/espaco`. Os `POST` têm `limitePorPessoa()`.

| Método | Caminho | Controller |
|--------|---------|-----------|
| GET | `/` | `espacoController.ver` |
| PATCH | `/preferencias` | `espacoController.definirPreferencias` (`{ cor?, formato? }`, só as próprias) |
| PUT | `/cor` | `espacoController.definirCorDaCasa` (`{ cor }`, da casa, EC-14; com `resolverEspaco`) |
| POST | `/convites` | `espacoController.convidar` |
| POST | `/convites/consultar` | `espacoController.consultar` |
| POST | `/convites/aceitar` | `espacoController.aceitar` |
| DELETE | `/convites/:id` | `espacoController.cancelar` |
| POST | `/sair` | `espacoController.sair` (EC-13, sem corpo) |

O token vai no **corpo**, nunca na URL: caminho e query acabam em log de servidor.

### `pluggyRoutes.js` e `contaRoutes.js`
Protegidas por `authMiddleware` e `resolverEspaco`. Prefixos `/api/pluggy` e `/api/contas`.

| Método | Caminho | Controller |
|--------|---------|-----------|
| GET | `/pluggy/status` | `pluggyController.status` |
| POST | `/pluggy/conexoes/:id/sincronizar` | `pluggyController.sincronizar` |
| GET | `/pluggy/credenciais` | `credencialPluggyController.situacao` |
| PUT | `/pluggy/credenciais` | `credencialPluggyController.cadastrar` |
| POST | `/pluggy/credenciais/conexoes` | `credencialPluggyController.adicionar` |
| POST | `/pluggy/credenciais/testar` | `credencialPluggyController.testar` |
| DELETE | `/pluggy/credenciais` | `credencialPluggyController.remover` |
| GET | `/contas` | `contaController.listar` (aceita `?membro=`) |
| PATCH | `/contas/:id` | `contaController.marcarConjunta` (`{ conjunta }`, só a dona) |

### `categoriaRoutes.js`
Prefixo `/api/categorias`: GET `/`, POST `/` (`{ nome, icone? }`), PATCH `/:id`, DELETE `/:id`.

### `regraCategoriaRoutes.js`
Prefixo `/api/regras-categoria` (EC-10), com `authMiddleware` e `resolverEspaco`: GET `/`, POST `/`
(`{ transacaoId, categoria }`, o destinatário sai do lançamento, nunca do corpo), POST `/sugerir`
(`{ lancamentos: [{ descricao, tipo }] }` → `{ sugestoes }` na mesma ordem, até 1.000, sem gravar) e DELETE `/:id` (desfaz).

### `vencimentoRoutes.js`
Prefixo `/api/vencimentos`, com `authMiddleware` e `resolverEspaco`: GET `/` (aceita `?membro=`), POST `/`, PATCH `/:id` e
DELETE `/:id` (só a dona) e PATCH `/:id/pago` (`{ dia, pago }`, as duas pessoas).

### `calendarioRoutes.js` e `avisoRoutes.js`

| Método | Caminho | Quem entra |
|--------|---------|-----------|
| GET | `/calendario/mural/:arquivo` | **sem sessão**: o token no nome do arquivo (CV-6). Declarada antes do `authMiddleware` |
| GET | `/calendario` | e-mail, se está confirmado, se recebe avisos e os aparelhos ligados |
| PATCH | `/calendario/preferencias` | `{ avisosPorEmail }`, só a própria pessoa |
| POST | `/calendario/aparelhos` | `{ mostrarValor? }`: devolve o token uma vez, com `limitePorPessoa()` |
| DELETE | `/calendario/aparelhos/:id` | só a própria pessoa |
| GET | `/avisos/diario` | só a tarefa da Vercel (`tarefaAgendada`) |

### `subscriptionRoutes.js`
CRUD de assinaturas em `/api/subscriptions`. A listagem aceita `?membro=`. A rota `/:id/lancar` foi removida (RP-14).

## Regras

- **Rotas estáticas antes de rotas com parâmetro** — `/meses` deve vir antes de
  `/:competencia/...` para não ser capturada como parâmetro.
- Qualquer nova rota que acesse dados de uma transação específica deve passar
  por `verifyTransactionOwnership` (ou `verifyTransactionEdit`, no `PATCH`).
- Rota que lê dados da casa: `router.use(authMiddleware, resolverEspaco)`, nessa ordem.
- Não colocar lógica de negócio aqui — apenas mapeamento e middlewares.
