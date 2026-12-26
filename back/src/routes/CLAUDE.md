# routes/

Responsabilidade: mapear URLs para controllers e encadear middlewares.

## Arquivos

### `authRoutes.js`
Rotas públicas (sem autenticação):
```
POST /api/auth/register             # cria conta + envia código de verificação por e-mail
POST /api/auth/login                # rate-limit: 10 / 15 min por IP
POST /api/auth/verify-email         # { email, code } — verifica e-mail por código
POST /api/auth/resend-verification  # rate-limit: 5 / 15 min por IP — reenvia código de verificação
POST /api/auth/forgot-password      # rate-limit: 5 / 15 min por IP — envia código de reset (6 dígitos)
POST /api/auth/reset-password       # { email, code, newPassword }
```
Rota protegida (via `authMiddleware`): `GET /api/auth/me`.

### `walletRoutes.js`
Todas as rotas protegidas por `authMiddleware` (via `router.use`).
Prefixo montado em `server.js`: `/api/wallet`.

| Método | Caminho | Middleware extra | Controller |
|--------|---------|-----------------|-----------|
| GET | `/meses` | — | `listarMeses` |
| GET | `/total-investido` | — | `totalInvestido` |
| GET | `/dashboard` | — | `obterDashboard` |
| POST | `/iniciar` | — | `iniciarMes` |
| POST | `/transacao` | — | `adicionarTransacao` |
| POST | `/transacoes/importar` | — | `importarTransacoes` |
| GET | `/extrato/:competencia` | — | `obterExtrato` |
| PATCH | `/transacao/:transacaoId` | `verifyTransactionOwnership` + `validate(editarTransacao)` | `editarTransacao` |
| PATCH | `/:competencia/transacao/:transacaoId` | `verifyTransactionOwnership` + `validate(editarTransacao)` | `editarTransacao` |
| DELETE | `/transacao/:transacaoId` | `verifyTransactionOwnership` | `deletarTransacao` |
| DELETE | `/:competencia/transacao/:transacaoId` | `verifyTransactionOwnership` | `deletarTransacao` |
| PUT | `/:competencia/limites` | — | `definirLimites` |

### `investmentRoutes.js`
Todas protegidas por `authMiddleware` (via `router.use`). Prefixo em `server.js`: `/api/investments`.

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

### `pluggyRoutes.js` e `contaRoutes.js`
Protegidas por `authMiddleware`. Prefixos `/api/pluggy` e `/api/contas`.

| Método | Caminho | Controller |
|--------|---------|-----------|
| GET | `/pluggy/status` | `pluggyController.status` |
| POST | `/pluggy/conexoes/:id/sincronizar` | `pluggyController.sincronizar` |
| GET | `/contas` | `contaController.listar` |

### `categoriaRoutes.js`
Prefixo `/api/categorias`: GET `/`, POST `/` (`{ nome, icone? }`), PATCH `/:id`, DELETE `/:id`.

### `subscriptionRoutes.js`
CRUD de assinaturas em `/api/subscriptions`. A rota `/:id/lancar` foi removida (RP-14).

## Regras

- **Rotas estáticas antes de rotas com parâmetro** — `/meses` e `/total-investido`
  devem vir antes de `/:competencia/...` para não serem capturadas como parâmetro.
- Qualquer nova rota que acesse dados de uma transação específica deve passar
  por `verifyTransactionOwnership`.
- Não colocar lógica de negócio aqui — apenas mapeamento e middlewares.
