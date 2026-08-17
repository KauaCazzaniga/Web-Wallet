# Web-Wallet — Guide for Claude Code

## ⚠️ Maintenance policy (READ FIRST)

These rules are **mandatory** and override any default behavior.

1. **Read on startup** — At the start of **every** session, read this `CLAUDE.md` in full and
   use it as the source of truth for architecture, patterns and business rules. If code and
   guide conflict, flag the divergence to the user instead of assuming.
2. **Record every change** — **Every** code change (new module, function, route, model,
   business rule, behavior change or removal) must be reflected in this guide in the same
   delivery. A change that alters behavior **without** updating the guide is incomplete.
3. **Mandatory unit tests (business rule + DDD)** — Every change ships with unit tests that
   validate the **business rule** involved, organized by **domain (DDD)** (see Testing).

> Work cycle: **read the guide → change code → write/adjust domain tests → update this guide
> → run `vitest run` in the affected packages.**

---

## Overview

Personal finance web app, full-stack. **Frontend**: React 19 + Vite 8 + styled-components + Motion (animação).
**Backend**: Node.js / Express 5 + MongoDB/Mongoose. Users record income/expenses by category,
set monthly spending goals, import bank-statement PDFs via AI (Gemini/Groq/Mistral with fallback
+ local parser), manage recurring subscriptions, keep an investment portfolio and savings goals
("cofrinhos"), and track net-worth reports. Pages **Dashboard**, **Relatórios**, **Investimentos**
and **Configurações** are functional.

### DDD — main aggregates

- **Wallet** — monthly cash flow by competence `"YYYY-MM"`, embedded transactions.
- **Investment** — asset portfolio.
- **Goal/Cofrinho** — savings goal with progress.
- **Subscription** — recurring subscriptions.
- **Auth/User** — registration, login, email verification, password reset.

Each has its own model, controller and business rules in the backend, and must have dedicated
domain tests. Pure, testable domain logic lives in `back/src/utils/validators.js` and
`front/src/utils/*.js`.

---

## Commands

**Frontend** (`front/`): `npm install` · `npm run dev` (http://localhost:5173) ·
`npm run build` · `npm run lint` · `npm run test` (Vitest + RTL).

**Backend** (`back/src/`): `npm install` · `node server.js` (port 3000 / `PORT`) ·
`npm run test` (Vitest).

The frontend expects the API at `http://localhost:3000/api` (see `front/src/services/api.js`).
On boot, `server.js` runs an idempotent `runMigrations()` (legacy categories + `saldoBase`).
It fires from `app.listen` locally **and** at module load on Vercel (once per cold start),
because the serverless handler imports the app and `require.main === module` is false there —
see `models/CLAUDE.md`. Every migration must be idempotent *and* cheap when there's nothing to do.

---

## Project layout (high level)

```
Web-Wallet/
├── front/src/
│   ├── App.jsx                  # Router + providers (Theme > Auth > FinanceGate > ErrorBoundary)
│   ├── pages/                   # Dashboard, Relatorios, Investimentos, Configuracoes, Login,
│   │                            #   Register, ForgotPassword, VerifyEmail, Index
│   ├── components/              # Dashboard, relatorios, subscriptions, import modal, etc.
│   ├── context/FinanceContext.jsx   # Imported transactions + investimentos (per-user localStorage)
│   ├── contexts/                # AuthContext, ThemeContext
│   ├── hooks/                   # useTransactions (cache), useToast, useCountUp, useScrollReveal
│   ├── motion/                  # movement foundation: tokens.js, Reveal.jsx, useReducedMotion.js
│   ├── constants/               # gastosFixos.js, assinaturas.js (single source — do not hardcode)
│   ├── utils/                   # validators/parsers/calc — pure functions, prime test targets
│   └── services/                # api.js (axios + JWT interceptor), investments, subscriptions
└── back/src/
    ├── server.js                # Express app, helmet/CORS, routes, error handler, migrations
    ├── routes/                  # authRoutes, walletRoutes, aiRoutes, investmentRoutes, subscriptionRoutes
    ├── controllers/             # auth, wallet, ai (proxy), investment, goal, subscription
    ├── middlewares/             # auth (JWT → req.usuarioId), validate (Joi), resourceOwnership
    ├── utils/                   # validators.js (pure domain), emailService, emailTemplates
    └── models/                  # User, Wallet, Investment, Goal, Subscription, Transaction
```

---

## Backend — domains & business rules

All routes except `/`, `/api/auth/register`, `/api/auth/login`, forgot/reset require JWT via
`authMiddleware` (injects `req.usuarioId`). Input validated with Joi in `middlewares/validate.js`.

- **Wallet** (`/api/wallet/*`) — monthly cash flow by competence `"YYYY-MM"`. Mutations
  (`adicionarTransacao`, `deletarTransacao`, `importarTransacoes`, `iniciarMes`, `editarTransacao`)
  call `sincronizarCarteirasEmCadeia` after `wallet.save()`; **reads do not** (saldos already
  correct). `editarTransacao` is a partial PATCH; if `data_hora` lands in another month, the
  transaction is soft-deleted at origin and recreated in the destination wallet. `categoria` is a
  free string (preserves custom/`assinaturas.*`). `_helpers` are reused by `subscriptionController`.
  **Investimentos ↔ Dashboard (Abordagem A — a transação é o ledger único):** uma transação
  `categoria === 'Investimentos'` **exige** destino (`investimentoRef:{destinoTipo,destinoId}` ou
  `novoDestino` para criar na hora) — RW-1; `movimentoCoerente` valida tipo×movimento (RW-2);
  após salvar, `recalcularSaldoDestino` (custo de mutação) materializa o saldo do destino (RW-3);
  edição/exclusão que negativaria o destino → `409` (RW-4); mover de mês preserva o vínculo (RW-5).
  Ver `controllers/CLAUDE.md`.
- **Investment** (`/api/investments`) — `tipo ∈ TIPOS_VALIDOS`. Invariants: `rendimento ≥ 0`,
  `mesInicio` in `YYYY-MM`. `valor` é **projeção derivada** (`saldoBase + Σ aportes vinculados`):
  `PATCH /:id/aportar` cria tx `despesa` vinculada e recalcula (RI-1/RI-2); `PUT /:id` **rejeita
  `valor`** no body (RI-3); atualizar `rendimento` não gera transação (RI-4). `POST /investments`
  semeia `saldoBase = valor` (RI-6) — sem isso o primeiro recálculo apaga o valor inicial.
  Soft-delete (`ativo = false`). Config de investimento por usuário em `GET|PUT /config` (estática, antes de
  `/:id`): `{ rendaMensal, percentualSugestao, sugestaoMensal }`, `sugestaoMensal` derivado
  (`renda × percentual`), `percentual ∈ (0,1]` (RM-1/RM-2).
- **Goal/Cofrinho** (`/api/investments/goals`) — invariants: `valorMeta ≥ 1`, `valorAtual ≥ 0`
  (**never negative**), `cor` `#rrggbb`, `prazo` null or `YYYY-MM`. `valorAtual` é **projeção
  derivada** (`saldoBase + Σ tx vinculadas`): `PATCH /:id/depositar` não muta `valorAtual` direto —
  cria tx vinculada (`despesa` = depósito, `receita` = saque) e recalcula (RG-1); saque não excede
  o saldo (RG-2). Soft-delete preserva as tx. `/goals` declared **before** `/:id`.
- **Subscription** (`/api/subscriptions`) — `billing_cycle ∈ {mensal, anual}`, `valor ≥ 0.01`,
  `status ∈ {ativo, pausado, cancelado}`. `POST /:id/lancar` creates a Wallet expense and advances
  `next_charge_date` with end-of-month overflow correction. Soft-delete.
- **Auth** (`/api/auth`) — `register`, `login` (rate-limit 10/15min/IP), `me`. Email verification
  and password reset both use a 6-digit numeric code, stored as sha256 hash, with expiry, max 5
  attempts (`429`) and constant-time compare (`crypto.timingSafeEqual`). Email via Resend
  (`utils/emailService.js`, lazy client `getResend()` so tests don't need the key).
- **AI proxy** (`/api/ai/{gemini,groq,mistral}`) — injects API keys server-side (never exposed to
  the browser); rate-limit 15 req/min per user; provider `401/403` remapped to `502` so the
  frontend JWT-expiry interceptor doesn't fire.

`utils/validators.js` (pure domain — prime test target): `competenciaEhValida`,
`tipoInvestimentoEhValido`, `valorPositivo`, `valorNaoNegativo`, `corHexEhValida`,
`prazoEhValido`, `stringObrigatoria`, `sanitizarValor`, `destinoTipoEhValido`,
`movimentoCoerente`, `refInvestimentoEhValida`, `percentualSugestaoValido`, `sugestaoMensal`,
`saldoBaseReparado`.

---

## Performance & cache

- **Read vs mutation contract**: `sincronizarCarteirasEmCadeia(usuario_id)` propagates
  `saldo_inicial` across months. Call it after **mutations** only. `obterExtrato`/`listarMeses`/
  `totalInvestido` must **not** call it (full-scan regression). `obterDashboard` keeps it as a
  self-healing path.
- **Frontend cache** (`useTransactions`): in-memory `Map` (useRef, 5-min TTL) keyed by competence.
  **Every mutation must call `cacheRef.current.clear()`** (exported as `clearCache()`) — not
  `delete(mes)`, because sync updates `saldo_inicial` in all downstream months. After a mutation:
  `clearCache(); await fetchMesSelecionado({ silent: true, skipCache: true });`. Cache is per hook
  instance (intra-page only).

---

## Code standards

- **UI**: styled-components v6 for all components. Tailwind is installed but **not used** —
  don't introduce it.
- **Movimento**: toda duração/curva/mola vem de `front/src/motion/tokens.js`; entrada de bloco
  é `motion/Reveal` (`once`, escalonado 55 ms). Uso **misto e intencional** do Motion:
  orquestração de entrada, `AnimatePresence` e molas de gesto em Motion; hover e transições
  simples em CSS. Animar **só `transform` e `opacity`** — barra de progresso é `scaleX()` com
  `transform-origin: left`, **nunca `width`**. Todo bloco animado respeita
  `prefers-reduced-motion` (via `motion/useReducedMotion` ou `@media`), e sob ela o conteúdo
  aparece **visível e estático**, nunca em branco. Ver `front/src/motion/CLAUDE.md`.
- **Theme**: dark/light via `$dark={isDark}` on the root; colors are CSS variables (`--dash-*`,
  `--rel-*`) declared on `AppContainer`. Never hardcode colors outside variable declarations.
- **Components**: functional + hooks only (zero class components, except `ErrorBoundary`).
- **No `window.alert` / `window.confirm`** — use the toast system (`notify()`) and React modals.
- **Money**: always `Intl.NumberFormat('pt-BR', { style:'currency', currency:'BRL' })`, rounding
  first (`Math.round(v*100)/100` or `roundTo()`). Never render raw floats.
- **Naming**: Components PascalCase; util functions camelCase; module constants UPPER_SNAKE_CASE;
  transient style props `$prefixed` (`$dark`, `$active`, `$over`).
- **File header** on new files: `// Componente: ... / Responsabilidade: ... / Depende de: ...`.
  JSDoc on functions over 10 lines.
- **Persistent state**: read via lazy `useState(() => { try { JSON.parse(...) } catch { default } })`,
  write via `useEffect` with the right dependency.
- **Constants**: don't hardcode gastos-fixos or assinaturas lists — import `GASTOS_FIXOS` /
  `ASSINATURAS`. A category is a fixed expense when it `startsWith("gastos_fixos.")`; subscriptions
  `startsWith("assinaturas.")`.
- **Soft-delete only** for Investment/Goal/Subscription (`ativo = false`) — never hard-delete.
- **Don't expose AI keys** in the frontend — always go through `/api/ai/*`.
- **`recentTransactions` from `/dashboard` is only the last 5** — use `/extrato/:competencia` for
  full counts/history.
- **Roteamento de aportes (frontend)**: o destino de um aporte é escolhido pelo
  `SeletorDestinoInvestimento` e anexado como `investimentoRef`/`novoDestino`. É **obrigatório** em:
  modal Nova Transação (categoria `Investimentos`), modal Registrar Aporte e cada linha do
  `ImportModal`. Bloqueio via `notify()`/botão desabilitado. **`Investimentos` é categoria de
  primeira classe**: precisa estar em `CAT_ICONS`/`CATS` (`dashboard/dashboardUtils.js`, ícone 📈)
  para aparecer no select de Nova Transação/Editar — sem isso a categoria nunca é selecionável e o
  `SeletorDestinoInvestimento` não renderiza. No import já vem de `CATEGORIAS_IMPORTACAO`. A meta mensal usa cores **invertidas**
  (`MetaInvestimentoCard`): abaixo do alvo = vermelho, no/acima = verde, renda não configurada =
  neutro com CTA. Saldo de cofrinho/ativo **nunca** é exibido negativo.
- **Aporte é sempre derivado do ledger, nunca do ativo.** "Aporte do Mês" e o histórico de
  evolução patrimonial saem das transações `categoria === 'Investimentos'` da competência, via
  `front/src/utils/aportes.js` (`somarAportes`, `derivarEvolucaoAportes`) — fonte única usada
  pelo Dashboard **e** pela aba Investimentos, para as duas não divergirem. **Nunca** derivar de
  `Investment.mesInicio`/`valor`: `mesInicio` é o mês de criação do ativo, então aporte em ativo
  antigo não conta e depósito em cofrinho (sem `mesInicio`) nunca conta. Aporte é **líquido** —
  saque (`receita` em `Investimentos`) subtrai, mesmo sinal do backend. Na aba Investimentos o
  `valor` do ativo é read-only na edição (RI-3); mudar saldo só via **Aportar**.
- **`Investimentos` não é categoria orçável.** Aporte é transferência de patrimônio, não
  consumo: fica fora do orçamento mensal e da quebra por categoria de gasto — contá-lo faria o
  orçamento estourar quanto mais a pessoa investe. Regra única em
  `ehCategoriaDeGasto` (`dashboard/dashboardUtils.js`), aplicada por
  `agregarGastosPorCategoria` e `somarDespesasOrcaveis` e no select de metas do
  `GerenciarMetas`. O acompanhamento do aporte é o `MetaInvestimentoCard`, não um limite.
  **O KPI "Despesas" e o saldo continuam incluindo o aporte** — são saída de caixa, e
  `saldo_inicial + receitas − despesas` precisa fechar com o resumo do backend; o card exibe
  uma nota do quanto foi aporte. A categoria **permanece** em `CATS`/`CAT_ICONS`, senão deixa
  de ser selecionável na Nova Transação e o `SeletorDestinoInvestimento` some.

---

## Testing (DDD — mandatory)

Run: `cd front && npm run test` · `cd back/src && npm run test`. A change is done only when the
affected suites pass.

**Setup**: Vitest 4 + React Testing Library 16; `jsdom` on the frontend; global mocks in
`front/src/test-setup.js` (`matchMedia`, `ResizeObserver`, `scrollIntoView`).
`testTimeout: 20000` in `front/vite.config.js` — the Dashboard `userEvent` tests chain several
click/type steps and intermittently blow the 5s default under the parallel suite load (they
pass in isolation). Don't lower it without re-checking those.
`ResizeObserver` in `test-setup.js` must stay a real **class** — Recharts' `ResponsiveContainer`
calls `new ResizeObserver(...)`, and a `vi.fn()` whose implementation is an arrow function
throws "is not a constructor". Charts still render at size 0 in jsdom, so assert on
headers/controls, not on the SVG.

**Animação em teste**: jsdom **não** tem `IntersectionObserver` (de propósito — não mocar).
`motion/useEntradaNoViewport` devolve `animavel: false` nesse caso, o bloco entra já no
estado final e as asserções leem valores exatos sem esperar quadro. Não existe teste de
quadros de animação — cobrimos regra, interação e acessibilidade. Fechamento de modal
(`AnimatePresence`) desmonta de forma assíncrona: usar `waitFor`. `input[type=range]` não
reage a teclado em jsdom: usar `fireEvent.change`.

**Domain-oriented rules**:
- **Name tests by the rule**: `it('rejeita aporte com valor negativo')`, not `it('retorna 400')`.
- **Test aggregate invariants**: Wallet (competence `YYYY-MM`, positive value, chained balance),
  Investment (valid `tipo`, `valor ≥ 0`, soft-delete hides from listing), Goal (`valorAtual` never
  negative, withdrawal bounded by balance, `cor` `#rrggbb`), Subscription (valid `billing_cycle`,
  no end-of-month overflow), Auth (password hash, code expiry/attempts).
- **Isolate the domain**: prefer testing pure functions without I/O; controllers touching Mongoose
  mock the model. **Ownership/security is a business rule** — cover another user's resource (403/404).
- **Test access**: prefer `getByRole`, `getByLabelText` (exact), `getByText`; never query by CSS
  class. Mock API with `vi.mock('../services/api', ...)` — never real HTTP.

**Backend caveat — `vi.mock` does NOT intercept CJS `require()` here**:
- **Mongoose model**: `import Model` + `vi.spyOn(Model, 'findOne')` works (deduped via
  `mongoose.models.X`).
- **`connectDB`**: short-circuit by setting `global.mongoose.conn = {}` at the top of the test.
- **CJS util objects** (e.g. `emailService`): `import` and `require` return *different* objects in
  vitest — spy through a CJS bridge (`module.exports = require('../utils/x')`) so you get the same
  instance the controller uses (see `controllers/authController.testdeps.js`).

**Known gaps**: `subscriptionController` has no dedicated suite. Any change to that domain must
create/expand the tests. (`walletController` now covers `editarTransacao` **and** o roteamento de
aportes RW-1..RW-6.) A aba Investimentos, que não tinha nenhum teste, agora tem uma suíte por
bloco em `components/investimentos/` (ver o CLAUDE.md de lá) e a fundação de movimento tem
suíte própria em `motion/`.

---

## Backlog

- [ ] Domain tests for `subscriptionController`; expand `walletController` coverage.
- [ ] Financial health score (planned).
- [ ] **AIAdvisor: conversation history** — each API call must include prior messages in
      `contents[]` to keep context between turns (see `AIAdvisor.jsx`).
- [ ] **Migrar o Dashboard para `motion/Reveal`** e aposentar `hooks/useScrollReveal` — hoje
      convivem dois mecanismos de reveal (dívida assumida no redesenho de 2026-08-17).
- [ ] Extrair o shell de navegação duplicado entre as quatro páginas.
- [ ] Endpoint dedicado de sequência de aportes — a janela do ledger é de 6 meses, então a
      sequência exibida no hero satura em "6+".
- [ ] Levar Relatórios ao mesmo patamar visual da aba Investimentos.
