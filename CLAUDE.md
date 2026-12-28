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

Personal finance web app, full-stack. **Frontend**: React 19 + Vite 8 + styled-components (movimento em CSS).
**Backend**: Node.js / Express 5 + MongoDB/Mongoose. Users record income/expenses by category,
set monthly spending goals, import bank-statement PDFs via AI (Gemini/Groq/Mistral with fallback
+ local parser), manage recurring subscriptions, keep an investment portfolio, and track net-worth reports.
Feito para um casal: cada pessoa entra com a própria conta e os dois veem tudo. Telas: **Mês** (`/mes`, a principal),
**Lançamentos**, **Calendário** (`/calendario`), **Nossa casa** (`/casa`), **Assinaturas**, **Investimentos**, **Relatórios** e **Configurações**.
O Dashboard foi substituído; `/dashboard` redireciona. `/` é a **página pública** (`pages/Inicio`) para quem não entrou e
leva ao Mês quem entrou. **O cadastro continua fechado** (EC-12): ela leva a `/login` e explica o convite, sem link para
`/register`. É sempre clara, sem mudar o tema salvo (`styles/EstiloPublico`): bege, ou na cor da casa que este aparelho já viu (EC-14). Endereço que não existe leva a Mês ou a Entrar.

### DDD — main aggregates

- **Lancamento** — o ledger: um documento por movimentação (origem `pluggy`, `manual` ou `pdf`).
- **ConexaoBancaria / ContaBancaria** — conexões e contas vindas da Pluggy.
- **Orcamento** — limites de gasto por competência `"YYYY-MM"`. Única fonte das metas de gasto.
- **CategoriaPersonalizada** — categorias criadas pela pessoa, referenciadas pelo nome.
- **Wallet** — arquivo **somente leitura** dos dados anteriores à Pluggy (RP-0).
- **Investment** — asset portfolio (saldo derivado do ledger, rendimento derivado da curva).
- **Goal/Cofrinho** — **descontinuado na interface** (2026-12): backend e dados permanecem, nenhuma
  tela usa essas rotas.
- **Subscription** — recurring subscriptions.
- **Vencimento** — recado do mural do calendário: lembrete, nunca lançamento (CV-1). **LinkCalendario** (aparelho
  ligado) e **AvisoEnviado** (e-mail que já foi) apoiam os avisos.
- **Auth/User** — registration, login, email verification, password reset.
- **Espaco / ConviteEspaco** — o casal (até 2 pessoas) e o convite de uso único. Quem não tem espaço
  vê só os próprios dados.
- **RegraCategoria** — categoria aprendida por destinatário, da casa (EC-10).
- **CredencialPluggy / ItemPluggy** — credencial da Pluggy por pessoa, cifrada, e o dono de cada item.

Each has its own model, controller and business rules in the backend, and must have dedicated
domain tests. Pure, testable domain logic lives in `back/src/utils/validators.js` and
`front/src/utils/*.js`.

---

## Commands

**Frontend** (`front/`): `npm install` · `npm run dev` (http://localhost:5173) ·
`npm run build` · `npm run lint` · `npm run test` (Vitest + RTL).

**Backend** (`back/src/`): `npm install` · `node server.js` (port 3000 / `PORT`) ·
`npm run test` (Vitest).

**Ambiente de teste** (`teste/`): `npm install` · `npm start` (site em http://localhost:5180, painel em `/api/teste/`) ·
`npm run montado` (o build, como na produção, na 5181) · `npm run celular` (também na rede Wi-Fi) · `npm test`.
**Toda mudança é conferida aqui antes de publicar.** É a API e o site de verdade sobre MongoDB local, Pluggy simulada e caixa de
e-mail falsa, com Ana e Beto inventados. O painel entra como cada um, recomeça os dados e provoca situações (fatura paga antes,
banco parado, devolução). A trava (`ambiente.cjs`) recusa outro banco, não repassa variável do computador à API e
bloqueia toda conexão para fora: **nunca** criar `.env` em `teste/` nem afrouxar isso. Regra nova que dependa do banco ou de dias
passando ganha um cenário em `cenarios.cjs`. Já `npm run dev` com `node server.js` usa o banco do `.env`, que é o de **produção**.

The frontend expects the API at `http://localhost:3000/api` (see `front/src/services/api.js`).
On boot, `server.js` runs an idempotent `runMigrations()` (legacy categories + `saldoBase`).
It fires from `app.listen` locally **and** at module load on Vercel (once per cold start),
because the serverless handler imports the app and `require.main === module` is false there —
see `models/CLAUDE.md`. Every migration must be idempotent *and* cheap when there's nothing to do.

---

## Project layout (high level)

```
Web-Wallet/
├── teste/                       # ambiente de teste (não vai ao ar): ligar, servidor, ambiente (trava), banco-falso (Pluggy),
│                                #   semente, cenarios, painel.html, faixa.html (a etiqueta "Teste")
├── front/src/
│   ├── App.jsx                  # Router + providers (Theme > Auth > FinanceGate > Espaco > Aviso)
│   ├── pages/                   # Mes, Lancamentos, Calendario, Casa, AceitarConvite, Assinaturas, Relatorios,
│   │                            #   Investimentos, Configuracoes, Login, Register, ForgotPassword,
│   │                            #   VerifyEmail, Inicio (pública, em "/")
│   ├── components/              # base/ (sistema visual), mes/, lancamentos/, calendario/, casa/, investimentos/, relatorios/,
│   │                            #   assinaturas/, ajustes/ (Configurações), entrada/ (telas sem sessão)
│   ├── styles/                  # tokens.js (cores, raios, espaços, tipografia), paleta.js (o site a partir da cor
│   │                            #   da casa), icone.js (o da aba), EstiloGlobal, EstiloDaCasa, EstiloPublico
│   ├── context/FinanceContext.jsx   # categorias da casa (servidor), ocultas e controle de importação (localStorage)
│   ├── contexts/                # AuthContext, ThemeContext, EspacoContext (pessoas da casa), AvisoContext
│   ├── hooks/                   # useTransactions, useMesSelecionado, useTrocaDeCategoria,
│   │                            #   useSincronizacaoBancaria, useRepetidos
│   ├── motion/                  # tokens.js, efeitos.js, rolagem.js, ponteiro.js, useDeslizar.js, useReducedMotion.js
│   ├── pwa/                     # regrasDeCache.js (o que o service worker guarda), limparCaches.js
│   ├── constants/               # gastosFixos.js, assinaturas.js (single source — do not hardcode)
│   ├── utils/                   # validators/parsers/calc — pure functions, prime test targets
│   ├── testes/                  # renderizar.jsx: tela com os contextos, duas pessoas fictícias e API simulada
│   └── services/                # api.js (axios + JWT interceptor), extratos (cache), espaco, lancamentos,
│                                #   importacao, metas, pluggy, investments, subscriptions, vencimentos, repetidos
└── back/src/
    ├── server.js                # Express app, helmet/CORS, routes, error handler, migrations
    ├── routes/                  # authRoutes, walletRoutes, aiRoutes, investmentRoutes, subscriptionRoutes,
    │                            #   espacoRoutes, pluggyRoutes, contaRoutes, regraCategoriaRoutes,
    │                            #   vencimentoRoutes, calendarioRoutes, avisoRoutes
    ├── controllers/             # auth, wallet, ai (proxy), investment, goal, subscription
    ├── middlewares/             # auth (JWT → req.usuarioId), espaco (→ req.espaco), limites, validate (Joi),
    │                            #   resourceOwnership, tarefaAgendada (cron da Vercel)
    ├── utils/                   # validators.js (pure domain), escopo.js (filtro de dono), cofre.js (AES-GCM),
    │                            #   taxaParser/rendimento/tributacao
    │                            #   (motor de rendimento), emailService, emailMoldura (a de todo e-mail),
    │                            #   emailAvisos, emailTemplates (códigos), cor e coresDoEmail (cor da casa no e-mail),
    │                            #   vencimentos (dias em que cai), calendarioIcs (arquivo do iPhone)
    ├── services/                # bcbService (Banco Central), pluggyService (API), sincronizacaoService,
    │                            #   ledgerService (operações do ledger, usadas pelos controllers),
    │                            #   espacoService, credenciaisPluggyService, regraCategoriaService,
    │                            #   vencimentoService, linkCalendarioService, avisosService
    ├── testes/                  # bancoFalso.js: banco em memória para testar regra sobre estado gravado
    └── models/                  # User, Lancamento, ContaBancaria, ConexaoBancaria, Orcamento, Wallet
                                 #   (arquivo), Investment, Goal, Subscription, RateSeries, Espaco,
                                 #   ConviteEspaco, CredencialPluggy, ItemPluggy, RegraCategoria,
                                 #   Vencimento, LinkCalendario, AvisoEnviado
```

---

## Backend — domains & business rules

All routes except `/`, `/api/auth/register`, `/api/auth/login`, forgot/reset require JWT via
`authMiddleware` (injects `req.usuarioId`). Outras duas sem sessão, cada uma com a própria chave:
`GET /api/calendario/mural/<token>.ics` (CV-6) e `GET /api/avisos/diario` (CV-5). Input validated with Joi in `middlewares/validate.js`.

- **Espaço do casal** (`/api/espaco`) — até 2 pessoas. Regras EC-1 a EC-14, decisão e motivo em
  `back/src/controllers/CLAUDE.md`. O essencial:
  - **Toda consulta de leitura monta o filtro com `filtroDono(membrosDe(req))`** (`utils/escopo.js`), ou
    `donosDaLeitura(req)` quando aceita `?membro=`. Nunca escrever `{ usuario_id: ... }` à mão com valor
    vindo da requisição. Lista vazia ou ID inválido lança 403: o filtro nunca amplia por engano.
  - O espaço é lido no banco a cada requisição (`middlewares/espaco`), nunca do corpo nem do token.
    Rota nova que lê dados da casa precisa de `authMiddleware` e depois `resolverEspaco`; sem ele, só os
    dados da própria pessoa aparecem.
  - **Escrever é por pessoa.** A outra pessoa só troca a categoria de um lançamento. Valor, data, tipo,
    exclusão, ativos e assinaturas são da dona. Item criado é sempre de quem está logado.
  - Orçamento é **um por casa**: o de quem convidou (`membros[0]`, EC-6).
  - Cada pessoa tem `cor` e `formato` (`PATCH /espaco/preferencias`, EC-11), que saem nos membros do `GET`.
  - A casa tem **uma cor** (`PUT /espaco/cor`, `#rrggbb` ou `null` = azul e rosa, EC-14). Qualquer uma das duas muda, e vale
    para as duas. **O site inteiro a segue**, sem exceção de tela, inclusive os tons de cada pessoa.
  - Sair (`POST /espaco/sair`, EC-13) apaga só o vínculo: cada pessoa fica com o que é seu.
- **Categorias aprendidas** (`/api/regras-categoria`, EC-10) — "usar sempre para <destinatário>", da casa toda.
  Alcança só o que veio do banco e ninguém editou à mão; aplicada também em cada sincronização. Sem documento.
  Na importação de PDF vale como sugestão (`POST /sugerir`), que a pessoa confere antes de gravar.

- **Lançamentos** (`/api/wallet/*`, mesmas rotas de antes) — coleção `lancamentos`. O resumo do mês é
  calculado na leitura e **não há saldo encadeado**: `saldo_inicial` = 0 e `saldo_atual` =
  `resultado` = receitas − despesas. `tipo ∈ {receita, despesa, transferencia}`; transferência tem
  `direcao` e fica fora de receitas e despesas. **Nenhum código novo escreve em `wallets`** (RP-0):
  é isso que permite desfazer a mudança voltando só o código. Edição do usuário em lançamento do
  banco vence a sincronização (RP-7). Exclusão marca `deletadoEm`.
  **Gasto em dobro (RP-21):** o lançado à mão ou por PDF que depois chega pelo banco é apontado (`GET /wallet/repetidos`), nunca
  juntado sozinho; só a dona responde. **Limites** mudam por `PATCH /wallet/:competencia/limites`, só com o que mudou: `PUT` com a lista
  inteira desfaria a mudança da outra pessoa.
  Aporte (`categoria === 'Investimentos'`) é transferência e exige destino
  (`investimentoRef`/`novoDestino`, RW-1) quando manual ou de PDF; destino negativo → 409 (RW-4).
- **Categorias personalizadas** (`/api/categorias`) — GET/POST/PATCH/DELETE. Renomear leva lançamentos e
  metas junto; remover manda os lançamentos para `Outros` e tira a meta
  (`services/categoriaService.trocarCategoria`). Nome do app ou repetido → 409.
- **Pluggy** (`GET /api/pluggy/status`, `POST /api/pluggy/conexoes/:id/sincronizar`,
  `GET /api/contas`, `/api/pluggy/credenciais`) — cada pessoa com a própria credencial: a de
  `PLUGGY_USER_EMAIL` vem do ambiente; quem está em um espaço cadastra a sua, cifrada (EC-7).
  Outro banco entra só com o código (`POST /credenciais/conexoes`), usando as chaves guardadas; conexão
  extinta na Pluggy (404) é solta nessa hora, para o banco refeito reaproveitar conta e histórico (RP-17). **Qualquer uma das duas manda reler os
  bancos da casa**, sempre com a credencial da dona. Idempotente
  por `(usuario_id, idExterno)`, com trava de 5 min por conexão e por espaço (EC-9). A chave temporária
  da Pluggy (`X-API-KEY`) vive presa ao cliente de cada credencial: **nunca** guardá-la em variável do módulo. Falha da Pluggy vira 502, **nunca 401** (derrubaria a sessão).
  **O app não consegue forçar a busca no banco**: conexão do Meu Pluggy recusa o `PATCH` (`coleta: 'automatica'`). O Meu
  Pluggy busca uma vez por dia; o app relê a Pluggy ao abrir (1 h) ou pelo botão. `dadosDe` é a idade dos dados do banco.
  Documentos e contas de terceiros nunca são gravados em campo próprio, logados nem devolvidos; a
  descrição do banco é gravada como veio. Compra parcelada conta no mês da compra + (n − 1).
  O `balance` do cartão é o **limite usado**, não a fatura: a fatura atual vem de
  `utils/faturas.js` (RP-18), que desconta o já pago: `valor` é o que falta, `total` a fatura inteira.
  Variáveis: `PLUGGY_CLIENT_ID`, `PLUGGY_CLIENT_SECRET`, `PLUGGY_ITEM_IDS`, `PLUGGY_USER_EMAIL` e
  `PLUGGY_CRIPTO_CHAVE` (32 bytes em base64; sem ela, só o cadastro pela tela responde 503).
  Pix entre as duas pessoas do espaço é transferência, comprovado por documento em memória (EC-8).
  Pagamento reembolsado por inteiro na mesma conta se anula com o reembolso (RP-19).
  Crédito no cartão que não é pagamento é **estorno** (RP-20): `despesa` com `direcao: 'entrada'`, que
  abate da categoria e nunca conta como receita. Na conta, vale o mesmo para o que o banco chama de devolução ("Pix devolvido",
  "Estorno", "Reembolso de pagamento"), na categoria do pagamento original; o resto a pessoa marca ao lançar ou editar. A fatura inclui o que a pessoa excluiu do app.
  Regras RP-0 a RP-19 (a RP-20 está aqui e em `controllers/CLAUDE.md`): `docs/superpowers/specs/2026-12-26-pluggy-etapa1-design.md`.
- **Investment** (`/api/investments`) — `tipo ∈ TIPOS_VALIDOS`. Invariants: `rendimento ≥ 0`,
  `mesInicio` in `YYYY-MM`. `valor` é **projeção derivada** (`saldoBase + Σ aportes vinculados`):
  `PATCH /:id/aportar` cria tx `despesa` vinculada e recalcula (RI-1/RI-2); `PUT /:id` **rejeita
  `valor`** no body (RI-3); atualizar `rendimento` não gera transação (RI-4). `POST /investments`
  semeia `saldoBase = valor` (RI-6) — sem isso o primeiro recálculo apaga o valor inicial.
  Soft-delete (`ativo = false`). Config de investimento por usuário em `GET|PUT /config` (estática, antes de
  `/:id`): `{ rendaMensal, percentualSugestao, sugestaoMensal }`, `sugestaoMensal` derivado
  (`renda × percentual`), `percentual ∈ (0,1]` (RM-1/RM-2).
  **`rendimento` também é projeção derivada** quando a `taxa` é interpretável (RR-1): acumula a
  curva do indexador (CDI/Selic/IPCA+spread/pré/poupança) sobre as parcelas datadas do ledger,
  e `POST`/`PUT` com `rendimento` no body respondem **400**, espelhando o RI-3. Taxa não
  interpretável segue manual. Recálculo é **na leitura** com guarda de frescor (RR-7) e degrada
  sem derrubar nada (RR-8). `GET /investments/indicadores` (estática, antes de `/:id`) devolve os
  indicadores do dia do BCB. Ver `controllers/CLAUDE.md`.
  **Ativos congelados até a etapa 2 da Pluggy (RP-12):** com `INVESTIMENTOS_CONGELADOS`
  (`config/investimentos.js`) ligado, `aportar` responde 409 e a leitura não recalcula rendimento.
  O descrito acima volta a valer quando ele for desligado, junto de `APORTE_ATIVO_PAUSADO` no front.
- **Goal/Cofrinho** (`/api/investments/goals`) — descontinuado na interface, mantido no backend.
  Invariants: `valorMeta ≥ 1`, `valorAtual ≥ 0`
  (**never negative**), `cor` `#rrggbb`, `prazo` null or `YYYY-MM`. `valorAtual` é **projeção derivada**
  (`saldoBase + Σ vínculos do arquivo + Σ vínculos em lancamentos`, RP-11): `PATCH /:id/depositar`
  cria transferência vinculada (saída = depósito, entrada = saque) e recalcula (RG-1); saque acima
  do saldo → 409 (RG-2). Soft-delete preserva os lançamentos. `/goals` declared **before** `/:id`.
- **Subscription** (`/api/subscriptions`) — `billing_cycle ∈ {mensal, anual}`, `valor ≥ 0.01`,
  `status ∈ {ativo, pausado, cancelado}`. Só acompanhamento: a
  cobrança chega pelo banco, então não existe mais `lancar`. `next_charge_date` vencida é avançada
  só na resposta (RP-14); `cobra_desde` é a informada, e nada é previsto antes dela. Soft-delete.
- **Calendário e avisos** (`/api/vencimentos`, `/api/calendario`, `/api/avisos/diario`) — regras CV-1 a CV-6 em
  `back/src/controllers/CLAUDE.md`. O essencial:
  - Vencimento é **lembrete** (CV-1): não entra em total nenhum, nem vira lançamento quando é marcado como pago.
  - Os dois veem e marcam como pago; só a dona edita e exclui (CV-2, CV-4). Pago vale para **um dia**, não para a série.
  - Cada repetição é contada a partir da **primeira** data (dia 31 → 28/02 → 31/03, CV-3). A regra existe nos dois lados:
    `back/src/utils/vencimentos.js` e `front/src/utils/vencimentos.js` mudam juntos.
  - **E-mail** (CV-5): a tarefa da Vercel (`crons` em `back/vercel.json`, 10h UTC = 7h em Brasília) manda um por pessoa, e cobra uma vez, no dia
    seguinte, o que venceu sem ser marcado como pago. Precisa de
    `CRON_SECRET` (16 letras ou mais); sem ela responde 503 e nenhum e-mail sai. O plano gratuito aceita no máximo uma vez por dia.
  - **iPhone** (CV-6): o aparelho assina um endereço secreto e busca sozinho, no ritmo dele. É a **única** exceção à regra de
    não pôr token em endereço, porque calendário assinado não tem outro jeito; por isso o endereço só lê, pode ser desligado
    a qualquer hora e só o sha256 é guardado.
- **Auth** (`/api/auth`) — `register`, `login` (rate-limit 10/15min/IP), `me`. A entrada dura **30 dias**; vencida, o site leva a
  `/login` e explica (`utils/sessao`). **Cadastro só com
  convite** (EC-12): `register` exige o token do convite no corpo e o mesmo e-mail convidado, não gasta o convite e
  responde igual exista ou não a conta. `login` também não diz se o e-mail tem conta. Email verification
  and password reset both use a 6-digit numeric code, stored as sha256 hash, with expiry, max 5
  attempts (`429`) and constant-time compare (`crypto.timingSafeEqual`). O código de verificação tem
  ainda teto **por conta**: 5 envios em 24 h, somando cadastro repetido e reenvio (redefinição de senha:
  10), e cada tentativa é
  contada antes da comparação. Limite por IP só vale com `trust proxy`, ligado **apenas na Vercel**
  (`process.env.VERCEL`, 1 salto): fora dela o `X-Forwarded-For` é forjável. Email via Resend
  (`utils/emailService.js`, lazy client `getResend()` so tests don't need the key).
- **AI proxy** (`/api/ai/{gemini,groq,mistral}`) — injects API keys server-side (never exposed to
  the browser); rate-limit 15 req/min per user; provider `401/403` remapped to `502` so the
  frontend JWT-expiry interceptor doesn't fire.

`utils/validators.js` (pure domain — prime test target): `competenciaEhValida`,
`tipoInvestimentoEhValido`, `valorPositivo`, `valorNaoNegativo`, `corHexEhValida`,
`prazoEhValido`, `stringObrigatoria`, `sanitizarValor`, `destinoTipoEhValido`,
`movimentoCoerente`, `refInvestimentoEhValida`, `percentualSugestaoValido`, `sugestaoMensal`,
`saldoBaseReparado`.

`utils/vencimentos.js` (puro): `ocorrencias`, `avisosPendentes`, `estaPago`, `somarDias`, `diasEntre`.

`utils/emailMoldura.js` (puro): a moldura de **todo** e-mail (tabela, estilo na tag, sem imagem). E-mail novo usa `moldura`, passa texto
de fora por `escapar` e só usa as cores que recebe.

`utils/escopo.js` (puro): `ehId`, `filtroDono`, `membrosDe`, `donosDaLeitura`.

**Motor de rendimento (puro, sem I/O — alvo primário de teste):** `utils/taxaParser.js`
(`interpretarTaxa`), `utils/rendimento.js` (`fatorAcumulado`, `parcelasDoAtivo`,
`calcularRendimento`) e `utils/tributacao.js` (`aliquotaIR`, `aliquotaIOF`,
`tributosDoAporte`). O único componente com I/O é `services/bcbService.js`.

---

## Performance & cache

- **Totais são calculados na leitura** a partir de `lancamentos` (índice por usuário e competência).
  Saldo de destino é custo de **mutação** (`recalcularSaldoDestino`), nunca de leitura.
- **Exceção deliberada: rendimento recalcula na LEITURA** (`GET /investments`, RR-7), quando
  os ativos não estão congelados. O contrato acima vale para **saldo**, que só muda quando alguém mexe; **rendimento muda sozinho com o
  tempo**. A guarda de frescor faz disso 1× por dia por ativo, e a varredura de carteiras só
  acontece se algum ativo estiver desatualizado — uma vez para todos os destinos
  (`coletarParcelasPorDestino`), não uma por ativo. Ver `controllers/CLAUDE.md`.
- **Cada página é baixada ao entrar na rota** (`lazy(carregarPagina(...))` em `App.jsx`, um `Suspense`
  com `key` por rota). Página nova segue o mesmo padrão: `import` estático de página põe o código dela
  no Login. Se o pedaço sumiu por causa de uma publicação nova, `utils/carregarPagina` atualiza o service
  worker e recarrega **uma vez**. Leitor e parser de PDF entram por `import()` em `services/importacao`.
- **Pacotes do build** (`codeSplitting` em `vite.config.js`): `vendor-react` precisa da maior
  `priority`, senão React cai no pacote de outra biblioteca e toda rota passa a baixá-la.
- **O service worker nunca guarda resposta de `/api/`** (`pwa/regrasDeCache.js`): o cache é por URL e
  ignora o token, então mostraria dados de um usuário para outro. `limparCachesDeDados()` roda ao abrir o
  app e no logout. O leitor de PDF fica fora da instalação do PWA.
- **Cache de extratos no front** (`services/extratos`): um só, por mês, para todas as telas (Mês,
  Lançamentos, Relatórios, série de aportes, Configurações), com validade de 5 min e pedidos iguais compartilhados.
  **Toda mutação chama `limparExtratos()`**, nunca só o mês da tela:
  editar a data, sincronizar ou renomear categoria mexe em vários meses. As telas abertas recarregam
  sozinhas por `aoLimparExtratos`. Login, logout e troca de token descartam tudo.

---

## Code standards

- **UI**: styled-components v6 for all components. No Tailwind and no chart library: don't introduce them.
- **Mistura e efeitos**: a terceira cor é `--mistura` (azul e rosa lado a lado, sem fundir em roxo): marca a ação
  principal, onde a pessoa está, o que é de hoje e o encontro dos dois. O tema escuro é grafite neutro. Resposta ao mouse e
  ao toque vem de `motion/efeitos.js` e `motion/ponteiro.js`, já embutida em `components/base/*`: tela nova usa os
  componentes base e não recria hover. Ver `front/src/styles/CLAUDE.md`.
- **Movimento**: toda duração e curva vem de `front/src/motion/tokens.js`, em CSS, sem biblioteca de animação. Só a
  página pública (`/`) tem cena conduzida pela rolagem (`motion/rolagem.js`), sempre nativa. Animar **só
  `transform` e `opacity`**: barra que enche é `scaleX()`, **nunca `width`**. Todo bloco animado respeita
  `prefers-reduced-motion`, e sob ela o conteúdo aparece **visível e estático**. Ver `front/src/motion/CLAUDE.md`.
- **Gráficos** são HTML e CSS (`components/relatorios`, `investimentos/AportesPorMes`), com `marcaDe(pessoa)`, valor em texto e
  tabela ou lista equivalente. Um eixo só, em reais abreviados. Nada depende de passar o mouse.
- **Falha de API nunca vira zero nem "nenhuma transação".** Mostrar `components/ui/AvisoFalha` ("Tentar
  de novo"), com o último dado carregado quando houver. Mês que falhou é nomeado e fica fora de totais e
  médias; exportação incompleta não é gerada. Falha ao salvar nunca aparece como sucesso.
- **Mês futuro é só consulta de parcelas a vencer**: o app abre sempre no mês atual, mês passado
  aceita lançamento, e o mês do lançamento é o da data informada. O mês aberto fica em `?mes=`.
- **Sistema visual**: `front/src/styles/tokens.js` é a fonte única de cor, raio, espaço, tipografia e sombra;
  `EstiloGlobal` publica tudo como variável CSS no `<html>`. **Ler `front/src/styles/CLAUDE.md` antes de criar tela.**
  Tema claro (padrão) ou escuro por aparelho; jeito azul ou rosa por pessoa (EC-11). Nunca escrever cor fora de
  `tokens.js`. O tema chega pelas variáveis: componente não lê `isDark`.
- **Largura**: as telas de dentro usam a tela toda (`LARGURA` em `tokens.js`, a mesma no menu e no conteúdo) e ganham uma coluna a partir
  de `AMPLO` (1600 px). Nunca pôr largura máxima própria na página. A página pública não segue isso.
- **Componentes base** (`front/src/components/base`): toda página começa por `Casca`; botão, janela, campo, aviso e
  lista vêm daí. Alvo de toque de 44 px, contraste AA e foco visível são regra, não detalhe.
- **A cor identifica a pessoa para os dois** (`corDe`, `utils/pessoas`), nunca sozinha: vem com inicial ou nome. Com uma cor
  da casa, são dois tons dela, um claro e um escuro.
- **Cor da casa (EC-14)**: `styles/paleta.js` calcula o site inteiro a partir de uma cor, com contraste AA para **qualquer** cor. Tela
  nova acompanha sozinha se usar só as variáveis; `coresNoLugar.test.js` falha se alguma cor for escrita fora de `styles/`. Só não
  seguem a cor: erro e acerto, os objetos da ilustração da página inicial e os e-mails com código, que vão para quem não entrou. O
  e-mail de vencimentos segue: `back/src/utils/coresDoEmail.js` é a gêmea de `paleta.js`, e o teste dela lê os arquivos do front. A prévia vale em todas as telas até salvar ou cancelar.
  Nunca escrever nome de pessoa no código: usar `useEspaco().pessoas`.
- **Quanto ainda dá para gastar** (`utils/mes`): limite único da casa − gasto − assinaturas previstas que ainda não
  caíram; a que já caiu não conta duas vezes. As contas do mural vêm em uma segunda linha (`reservarMural`), sem mudar esse número. **É da casa:** gasto fixo, categoria `Casa` e conta conjunta. O limite
  fica em `Orcamento.limites` com a chave `LIMITE_DO_MES`, que nunca pode aparecer como categoria.
- **Token de convite** só no fragmento (`#`) do link e no corpo do pedido; sai do endereço ao ser lido e nunca vai
  para log. O do calendário vai no endereço (CV-6): aparece uma vez, na janela que o cria, e nunca é reexibido.
- **Components**: functional + hooks only (zero class components, except `ErrorBoundary`).
- **No `window.alert` / `window.confirm`** — use `useAviso()` and `Dialogo`.
- **Money**: always `Intl.NumberFormat('pt-BR', { style:'currency', currency:'BRL' })`, rounding
  first (`Math.round(v*100)/100` or `roundTo()`). Never render raw floats.
- **Campo de valor** é sempre `components/base/Dinheiro` + `utils/dinheiro` (`lerReais`): "7.000" são sete mil. Nunca `type="number"`.
- **Naming**: Components PascalCase; util functions camelCase; module constants UPPER_SNAKE_CASE;
  transient style props `$prefixed` (`$aberto`, `$ativo`).
- **File header** on new files: `// Componente: ... / Responsabilidade: ... / Depende de: ...`.
  JSDoc on functions over 10 lines.
- **Persistent state**: read via lazy `useState(() => { try { JSON.parse(...) } catch { default } })`,
  write via `useEffect` with the right dependency.
- **Constants**: don't hardcode gastos-fixos or assinaturas lists — import `GASTOS_FIXOS` /
  `ASSINATURAS`. A category is a fixed expense when it `startsWith("gastos_fixos.")`; subscriptions
  `startsWith("assinaturas.")`.
- **Categoria nova do app** entra em cinco lugares: `CAT_ICONS` (`dashboardUtils.js`), `CATEGORIAS_IMPORTACAO` e
  `REGRAS` (`utils/categorizador.js` do front **e** do back, com a mesma saída), `CATEGORIAS_VALIDAS`
  (`middlewares/validate.js`) e `MAPA` (`utils/categoriasPluggy.js`). Termo do categorizador casa só no
  começo de palavra, e até 6 letras só como palavra inteira ("game" não pode achar "pagamento").
- **Soft-delete only** for Investment/Goal/Subscription (`ativo = false`) — never hard-delete.
- **Don't expose AI keys** in the frontend — always go through `/api/ai/*`.
- **`recentTransactions` from `/dashboard` is only the last 5** — use `/extrato/:competencia` for
  full counts/history.
- **Roteamento de aportes (frontend)**: o destino de um aporte é escolhido pelo
  `SeletorDestinoInvestimento` e anexado como `novoDestino` (só tipo de ativo; cada aporte cria um ativo). É **obrigatório** em:
  `NovoLancamento` (categoria `Investimentos`) e cada linha da revisão do extrato. Bloqueio com mensagem no campo ou
  botão desabilitado. **`Investimentos` é categoria de
  primeira classe**: precisa estar em `CAT_ICONS`/`CATS` (`dashboard/dashboardUtils.js`, ícone 📈)
  para aparecer no select de lançar e editar — sem isso a categoria nunca é selecionável e o
  `SeletorDestinoInvestimento` não renderiza. No import já vem de `CATEGORIAS_IMPORTACAO`. A meta mensal usa cores **invertidas**
  (`investimentos/MetaDoMes`): abaixo do alvo = vermelho, no/acima = verde, renda não configurada =
  neutro com CTA. Saldo de ativo **nunca** é exibido negativo.
- **Rendimento é derivado da curva, nunca digitado** (quando a taxa é interpretável). A UI não
  reinterpreta a taxa: quem decide é o backend, via `rendimentoCalculado`/`indexador` no payload
  de `GET /investments`. O **bruto** é o número principal (KPI, patrimônio, resumo) porque é o que
  o extrato do banco mostra e o que mantém isento e tributado comparáveis; o líquido de IR/IOF é
  leitura secundária na linha do ativo. **Rendimento nunca vira transação** — é curva, não fluxo
  de caixa: fica fora de receitas/despesas, do `saldo_atual`, do orçamento e da quebra por
  categoria. Ativo marcado a mercado (Ações/FII/Cripto) nunca é calculável por indexador.
- **Aporte é sempre derivado do ledger, nunca do ativo.** A meta e os aportes por mês
  saem das transações `categoria === 'Investimentos'` da competência, via
  `front/src/utils/aportes.js` (`somarAportes`), fonte única. Só Investimentos mostra aporte; Relatórios não repete. **Nunca** derivar de
  `Investment.mesInicio`/`valor`: `mesInicio` é o mês de criação do ativo, então aporte em ativo
  antigo não conta; lançamento antigo vinculado a cofrinho
  continua contando como aporte. Aporte é **líquido**:
  saída soma, entrada subtrai; `despesa`/`receita` só valem para dado antigo sem `direcao`. Na aba Investimentos o
  `valor` do ativo é read-only na edição (RI-3); mudar saldo só via **Aportar**.
- **`Investimentos` não é categoria orçável.** Aporte é transferência de patrimônio, não
  consumo: fica fora do orçamento mensal e da quebra por categoria de gasto — contá-lo faria o
  orçamento estourar quanto mais a pessoa investe. Regra única em
  `ehCategoriaDeGasto` (`dashboard/dashboardUtils.js`), aplicada por
  `somarDespesasOrcaveis`, `limitesOrcaveis` e `montarCategorias` (`utils/mes`) e em `LimitesDoMes`. O acompanhamento do aporte é o `investimentos/MetaDoMes`, por pessoa, e não um limite.
  **Aporte é `transferencia`**: não entra em receitas, despesas nem no resultado do mês. A categoria **permanece** em `CATS`/`CAT_ICONS`, senão deixa
  de ser selecionável ao lançar e o `SeletorDestinoInvestimento` some.
- **Patrimônio = soma dos ativos (valor + rendimento)**, na aba Investimentos.
  `utils/investimentos.test.js` trava a regra.
- **A quebra por categoria fecha com o total de despesas**: o que não tem linha própria (oculta, de
  renda) é somado em "Outras categorias" (`montarCategorias`, `utils/mes`).
- **Possível duplicata na importação** (`utils/duplicatas`): dia, valor e direção iguais aos de um
  lançamento de qualquer origem, contando um para um, ou linha igual a outra do mesmo extrato. Vem desmarcada; a descrição só
  desempata. O leitor nunca joga fora linha repetida: duas compras iguais no dia são duas.
- **Ícone** (`styles/icone.js`): o da aba segue a cor da casa; os PNGs do iPhone e do Android são fixos.
- **Ativos congelados (RP-12)**: Investimentos mostra um aviso curto (`MOTIVO_APORTE_PAUSADO`) e não mostra **Aportar**. Não há
  curva de patrimônio: os valores parados a fariam mentir.
- **Um lugar para cada coisa**: exportar só em Configurações; limites só em Mês; cor da casa, tom de cada um, bancos, convite e sair da casa só em
  Nossa casa; aportes só em Investimentos; vencimentos, e-mail e aparelhos só em Calendário. As outras telas apontam para lá.
- **Só a dona edita** ativo, assinatura e categoria criada; os dois veem de quem é cada um.
- **Exportação**: célula que começa com `=`, `+`, `-` ou `@` recebe apóstrofo (`utils/exportacao`), porque a descrição vem de terceiros.
- **Resultado do mês, não saldo.** KPIs saem de `calcularTotais` (`front/src/utils/movimentos.js`).
  Saldo real só em `mes/SaldosEFaturas`, onde o disponível nas contas e as faturas a pagar nunca são
  somados. Não usar `saldo_inicial`/`saldo_atual` em tela nova.
- **Transferência não é receita nem despesa.** Usar `ehReceita`/`ehDespesa`/`ehTransferencia`; nunca
  deduzir "se não é receita, é despesa". Somar gasto é sempre com `valorComoDespesa` (estorno abate, RP-20). `Transferência` fica fora de `CATS`/`CAT_ICONS`.
- **O mês é a `competencia`, não a data.** Data sem hora vem como meia-noite UTC: ler com `dataCivil`.
- **Sincronização bancária**: `services/pluggy.js` → `hooks/useSincronizacaoBancaria.js`. Bancos dos dois, uma conexão
  por vez, em segundo plano, no máximo uma tentativa automática a cada 15 min. Falha nunca bloqueia
  a tela; `disponivel: false` não mostra nada. Banco sem novidade há 2 dias aparece junto do número principal, com o nome de quem resolve.
- **Edição envia só o que mudou** (`montarAlteracoes`): campo enviado deixa de ser atualizado pela
  sincronização. A edição não tem seletor de destino, porque o PATCH não aceita `investimentoRef`.

---

## Testing (DDD — mandatory)

Run: `cd front && npm run test` · `cd back/src && npm run test`. A change is done only when the
affected suites pass.

**Setup**: Vitest 4 + React Testing Library 16; `jsdom` on the frontend; global mocks in
`front/src/test-setup.js` (`matchMedia`, `scrollIntoView`).
`asyncUtilTimeout: 5000` (mesmo arquivo) dá folga ao `findBy*` com a máquina ocupada.
`testTimeout: 20000` in `front/vite.config.js` — page-level `userEvent` tests chain several
click/type steps and intermittently blow the 5s default under the parallel suite load (they
pass in isolation). Don't lower it without re-checking those.
jsdom não mede layout nem tem `:hover`: teste cobre regra, interação e nome acessível; o visual se confere em captura.
Janela fecha de forma assíncrona depois de salvar: usar `waitFor`.

**Tela nova**: usar `testes/renderizar.jsx` (`renderizar`, `simularApi`, `erroHttp`): monta os contextos reais com
Ana e Bia e falha em rota não simulada. Aviso é procurado pelo texto: `role="status"` e `role="alert"` ficam sempre no DOM.

**Domain-oriented rules**:
- **Name tests by the rule**: `it('rejeita aporte com valor negativo')`, not `it('retorna 400')`.
- **Test aggregate invariants**: Wallet (competence `YYYY-MM`, positive value, transfers outside totals),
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
  O mesmo vale para `services/bcbService` (ponte `controllers/investmentController.testdeps.js`):
  sem ela o controller chama o serviço real, bate num Mongoose sem conexão e a suíte **trava até
  o timeout** em vez de falhar com mensagem. O próprio `bcbService` ainda expõe `_deps`
  (`axios`, `RateSeries`, `agora`) para o teste do serviço nunca tocar a rede.

**Espaço do casal**: `testes/espaco.rotas.test.js`, `testes/espaco.pluggy.test.js` e `testes/espaco.entrada.test.js` sobem o app real em
porta livre, com JWT e `bancoFalso` (`testes/espacoServidor.js`). Rota nova que lê ou altera dados entra ali
com quatro casos: a dona, a outra pessoa do espaço, um terceiro e alguém sem espaço. O calendário tem a sua,
`testes/calendario.rotas.test.js`, com o envio de e-mail trocado pela ponte `avisos.testdeps.js`: teste nunca manda e-mail real.

**Known gaps**: `goalController.test.js` e `investmentController.test.js` testam cópias dos
controllers; a cobertura dos reais está em `aportes.test.js` e nas suítes `rendimento`/`saldoBase`.
Testes do hook de sincronização chamam `limparTentativas()`: a memória de tentativas é do módulo. (`walletController` now covers `editarTransacao` **and** o roteamento de
aportes RW-1..RW-6.)

O motor de rendimento (RR-1..RR-8) tem suíte por unidade: `utils/taxaParser.test.js`,
`utils/rendimento.test.js`, `utils/tributacao.test.js`, `services/bcbService.test.js` e
`controllers/investmentController.rendimento.test.js`. Quase tudo roda sem rede e sem banco,
porque quase tudo é função pura. Dois testes merecem atenção ao mexer no motor: o **âncora com
dado real** (0,051660% a.d. × 252 ≈ 13,90% a.a., que é o que a série 4389 do BCB publica — se a
convenção de 252 quebrar, ele acusa) e o que trava a **base do IR ser o pós-IOF**.
`investmentController.rendimento.test.js` segue o padrão de `investmentController.saldoBase`
(método REAL exportado), **não** a reimplementação de `investmentController.test.js`.

---

## Backlog

- [ ] **Migração `saldoBase` do boot falha no Mongoose 9** (`server.js`: `updateMany` com pipeline exige
      `updatePipeline: true`). O erro cai no catch e o reparo seguinte também não roda.
- [ ] Pix entre o casal quando só uma pessoa conectou banco: cada uma informar o próprio CPF nas
      Configurações, guardado como HMAC (EC-8).
- [ ] Conta conjunta conectada pelas duas pessoas conta em dobro: hoje só o aviso `repetida` em `/contas`.
- [ ] Pluggy etapa 2: posições reais dos investimentos e fim do congelamento.
- [ ] Pluggy etapa 3: faturas, assinaturas detectadas e remoção do que perder sentido.
- [ ] Aviso por e-mail e no iPhone também para assinaturas e faturas, que hoje só aparecem na tela Calendário.
- [ ] Conversão de moeda: conta em moeda estrangeira é somada como BRL.
- [ ] **`GET /investments/indicadores` ainda não tem consumidor no frontend** — a rota existe e
      está testada, mas nenhum componente mostra o CDI/IPCA do dia. Dívida assumida ao entregar
      o motor de rendimento (2026-08-19).
- [ ] Curva do patrimônio (aporte + rendimento, um eixo só) em Investimentos, quando as posições reais chegarem.
- [ ] Rentabilidade em % sobre o aportado, por ativo e consolidada.
- [ ] Marcação a mercado para Ações/FII/Cripto via cotação (brapi.dev responde sem token).
- [ ] IGP-M (série 189 do SGS) — hoje cai em manual.
- [ ] IPCA com pro-rata intramês, se a divergência do mês corrente incomodar.
- [ ] Financial health score (planned).
- [ ] `front/vercel.json` devolve `index.html` com status 200 e cache de 1 ano para arquivo inexistente
      em `/assets/`: excluir `/assets/` do rewrite.
- [ ] Botão para instalar o app: hoje só pelo menu do navegador.
- [ ] A primeira conta de um banco vazio não pode ser criada pela API (EC-12): precisa ser semeada.
