# controllers/

Responsabilidade: lógica de negócio das rotas — recebe `req`/`res`, chama
modelos, retorna JSON.

## Arquivos

### `authController.js`
- `register` — cria usuário (bcrypt na senha via pre-save do model User) + envia **código** de
  verificação por e-mail (não falha o cadastro se o e-mail não sair)
- `login` — valida credenciais e retorna JWT assinado com `JWT_SECRET`; **403** se `emailVerified` false
- `verifyEmail` — `{ email, code }`: confirma o e-mail por código (idempotente, limite de tentativas→429, `timingSafeEqual`)
- `resendVerification` — `{ email }` (rate-limit): regenera e reenvia o código; resposta genérica (anti-enumeration)
- `forgotPassword` — gera **código de 6 dígitos**, salva o hash sha256 + expiração (15 min),
  zera `resetPasswordAttempts` e envia o código por e-mail (Resend). Resposta sempre genérica
  (anti-enumeration).
- `resetPassword` — recebe `{ email, code, newPassword }`; valida código (não expirado, dentro
  de 5 tentativas → senão `429`), confere o hash com `crypto.timingSafeEqual`, troca a senha e
  limpa token/expiração/tentativas. E-mail e código nunca vivem no frontend.

> Dependências de I/O do authController (`connectDB`, `emailService`) são CommonJS — ver a nota
> de testes no `CLAUDE.md` raiz: `vi.mock` não intercepta `require()` aqui; use o curto-circuito
> de `global.mongoose.conn` e a ponte CJS `authController.testdeps.js`.

### `walletController.js`
Toda a lógica financeira. Funções internas (não exportadas):

| Função | Descrição |
|--------|-----------|
| `atualizarResumo(wallet)` | Recalcula receitas, despesas e saldo_atual |
| `normalizarLimites(limites)` | Converte Map/Mongoose Map para plain object |
| `competenciaEhValida(c)` | Regex `^\d{4}-\d{2}$` |
| `obterSnapshotResumo(wallet)` | Snapshot numérico do resumo |
| `resumoMudou(antes, depois)` | Compara dois snapshots |
| `serializarWallet(wallet)` | toObject + filtra soft-deleted + normaliza limites |
| `obterCompetenciaAnterior(c)` | Retorna mês anterior em "YYYY-MM" |
| `obterWalletAnteriorMaisRecente(uid, c)` | Query wallet mais recente antes de `c` |
| `montarWalletInicial(uid, c)` | Herda saldo_atual do mês anterior |
| `montarExtratoVirtual(uid, c)` | Extrato para meses sem wallet criada |
| `sincronizarCarteirasEmCadeia(uid)` | Propaga saldo entre meses em ordem |
| `obterOuCriarWallet(uid, c)` | findOne ou create |
| `adicionarTransacaoNaWallet(wallet, payload)` | Push e retorna a transação criada; carrega `investimentoRef` quando informado |
| `extrairInvestimentoRef(tx)` | `{ destinoTipo, destinoId:string }` ou `null` (subdoc Mongoose ou plain) |
| `contribuicaoTransacao(tx)` | Sinal §3.1: `despesa → +valor` (entra), `receita → −valor` (saque) |
| `recalcularSaldoDestino(uid, destinoTipo, destinoId)` | **Custo de mutação.** Varre todas as `Wallet.transacoes` ativas vinculadas ao destino, soma com sinal, soma `saldoBase` e persiste em `Goal.valorAtual`/`Investment.valor`. Idempotente. Retorna o novo saldo |
| `projetarSaldoDestino(uid, tipo, id, ajustes)` | Projeta o saldo do destino com `{ excluirIds, overrides, extras }` **sem** persistir — usado para validar RW-4 (saldo ≥ 0) antes de salvar |
| `resolverDestinoInvestimento(uid, comp, payload)` | RW-1/RW-6: se vier `novoDestino` cria Goal/Investment (mesmas validações de criação) e devolve a ref; senão valida `investimentoRef` (estrutura + existência + ownership). Lança `Error` com `.status` 400/404 |

### Helpers compartilhados (`_helpers`)
Além de `obterOuCriarWallet`, `adicionarTransacaoNaWallet`, `atualizarResumo`,
`sincronizarCarteirasEmCadeia`, `competenciaEhValida` (usados pelo `subscriptionController`),
o `_helpers` expõe para os controllers de Goal/Investment reutilizarem o roteamento de aportes:
`recalcularSaldoDestino`, `resolverDestinoInvestimento`, `projetarSaldoDestino`,
`extrairInvestimentoRef`. Importar via `require('./walletController')._helpers`.

Métodos exportados (rotas):

| Método | Rota | Descrição |
|--------|------|-----------|
| `obterDashboard` | GET /dashboard | Resumo + últimas 5 transações + gastos por categoria |
| `iniciarMes` | POST /iniciar | Cria wallet para competência |
| `adicionarTransacao` | POST /transacao | Adiciona e sincroniza; aceita `investimentoRef`/`novoDestino` e roteia o aporte (RW-1..RW-3, RW-6) |
| `editarTransacao` | PATCH /transacao/:id | Edita campos (PATCH parcial); move de mês se a data mudar de competência; preserva `investimentoRef` (RW-5) e bloqueia saldo negativo do destino (RW-4) |
| `importarTransacoes` | POST /transacoes/importar | Bulk import (PDF); valida/roteia destino por item (RW-1/RW-2) e recalcula cada destino afetado |
| `obterExtrato` | GET /extrato/:competencia | Retorna wallet ou extrato virtual |
| `deletarTransacao` | DELETE …/transacao/:id | Soft-delete individual; recalcula o destino e bloqueia saldo negativo (RW-4) |
| `deletarTodasTransacoes` | DELETE /:competencia/transacoes | Soft-delete em lote |
| `listarMeses` | GET /meses | Meses com transações ativas |
| `totalInvestido` | GET /total-investido?ate=YYYY-MM | Soma acumulada de investimentos até o mês |
| `definirLimites` | PUT /:competencia/limites | Salva limites_gastos na wallet |

## Regras

- **`sincronizarCarteirasEmCadeia` apenas em mutações, nunca em leituras.**
  Chamar após qualquer operação que altere saldo (add, delete, import, iniciarMes).
  `obterExtrato` **não chama** — os saldos já estão corretos porque toda mutação
  sincroniza a cadeia antes de retornar. Re-adicionar o sync em `obterExtrato` causaria
  full-scan do banco em toda troca de mês (regressão de performance intencional removida).
  `obterDashboard` ainda chama o sync como self-healing path para falhas parciais.
- **Falha parcial em mutação**: se `sincronizarCarteirasEmCadeia` falhar após `wallet.save()`,
  o chain fica temporariamente inconsistente. O próximo carregamento do Dashboard cura o chain
  via `obterDashboard`. O frontend invalida o cache após toda mutação, então o próximo fetch
  de qualquer mês virá direto do banco (sem servir dado stale).
- **Soft-delete obrigatório**: nunca remover transação do array — setar `deletadoEm`.
  Isso também vale para o `editarTransacao` quando a data muda de mês: a transação é
  soft-deletada na carteira de origem e recriada na carteira do mês destino (não é um
  hard-move), preservando histórico e o encadeamento de saldos.
- **Competência**: validar com `competenciaEhValida` antes de qualquer operação.
- `totalInvestido` filtra `categoria === 'Investimentos'` **e** `tipo === 'despesa'`
  para evitar dupla contagem caso alguém registre receita com essa categoria.
- O parâmetro `ate` (query string) em `totalInvestido` é `$lte` na competência —
  permite calcular patrimônio acumulado até determinado mês.

### Roteamento de aportes (Wallet RW-1..RW-6) — a transação é a fonte da verdade

O saldo de cada cofrinho/ativo é **derivado** das transações vinculadas (`investimentoRef`),
nunca editado à mão. Convenção de sinais (§3.1): `despesa = +valor` (entra no destino),
`receita = −valor` (saque). `Goal.valorAtual` / `Investment.valor` = `saldoBase + Σ contribuições`.

- **RW-1** Transação `categoria === 'Investimentos'` **exige** destino (`investimentoRef`
  existente **ou** `novoDestino` para criar na hora). Sem destino → `400`. `investimentoRef`/
  `novoDestino` só são aceitos quando a categoria é `Investimentos` → senão `400`.
- **RW-2** Coerência tipo×movimento via `movimentoCoerente(destinoTipo, tipo)`: cofrinho aceita
  `despesa` (depósito) e `receita` (saque); ativo aceita **só** `despesa` (aporte). Incoerente → `400`.
- **RW-3** Após `wallet.save()` + `sincronizarCarteirasEmCadeia`, chamar
  `recalcularSaldoDestino(uid, tipo, id)` para materializar o saldo do destino.
  É **custo de mutação** — nunca chamar em leituras.
- **RW-4** Edição/exclusão que deixaria o saldo do destino **negativo** → `409`. Calculado
  **antes** de persistir via `projetarSaldoDestino` (deleção: `excluirIds`; edição de valor/tipo:
  `overrides`). Invariante: o saldo persistido nunca é negativo (RG-3).
- **RW-5** Ao mover uma transação de mês (soft-delete na origem + recriação no destino), o
  `investimentoRef` é **preservado** na recriação; a soma é a mesma → saldo do destino inalterado.
- **RW-6** Criação na hora (`novoDestino`): `resolverDestinoInvestimento` cria Goal/Investment
  (mesmas validações de criação — cofrinho `valorMeta ≥ 1`, `cor #rrggbb`; ativo `tipo` válido)
  **antes** de gravar a transação e vincula o `_id` resultante.

`editarTransacao` não edita `investimentoRef` diretamente (preserva o vínculo existente).
Ownership continua sendo regra de negócio: `verifyTransactionOwnership` injeta `req.wallet`
apenas para transações do próprio usuário; transação de outro → `403/404`.

### `goalController.js` (Cofrinho)

Saldo derivado do ledger (a transação é a fonte da verdade). `depositar` importa
`obterOuCriarWallet`, `adicionarTransacaoNaWallet`, `atualizarResumo`,
`sincronizarCarteirasEmCadeia`, `recalcularSaldoDestino`, `projetarSaldoDestino` de
`require('./walletController')._helpers`.

| Método | Rota | Descrição |
|--------|------|-----------|
| `criar` | POST /investments/goals | Valida `nome`, `valorMeta ≥ 1`, `cor #rrggbb`, `prazo` (reusado na criação-na-hora pelo walletController) |
| `listar` | GET /investments/goals | Lista cofrinhos ativos do usuário |
| `depositar` | PATCH /investments/goals/:id/depositar | RG-1: cria tx vinculada e recalcula (não muta `valorAtual` direto) |
| `remover` | DELETE /investments/goals/:id | RG-5: soft-delete (`ativo=false`), não toca nas transações |

- **RG-1** `depositar(valor, competencia?)` cria uma transação vinculada na Wallet
  (`categoria: 'Investimentos'`, `investimentoRef.destinoTipo: 'cofrinho'`, `destinoId`),
  `tipo` `despesa` se `valor > 0` (depósito) ou `receita` se `valor < 0` (saque), valor sempre
  positivo, na `competencia` informada (default = mês corrente). Depois `sync` + `recalcularSaldoDestino`.
- **RG-2** Saque rejeitado (`400`, com o máximo disponível) se `saldoBase + Σ < 0`
  (projetado via `projetarSaldoDestino` antes de persistir).
- **RG-3** Invariante `valorAtual ≥ 0` (chega a 0, nunca abaixo).
- **RG-4** `valorAtual = saldoBase + Σ contribuição(tx ativa vinculada)`, materializado a cada mutação.
- **RG-5** Soft-delete preserva as transações vinculadas no extrato.
- **RG-6** `criar` é reaproveitado pelo walletController na criação-na-hora (mesmas validações).

### `investmentController.js` (Ativo + Config)

`valor` do ativo é projeção derivada (`saldoBase + Σ aportes`). `aportar` reusa os mesmos
`_helpers` do walletController. A config de investimento (User) vive **neste** controller.

| Método | Rota | Descrição |
|--------|------|-----------|
| `criar` | POST /investments | RI-6: cria ativo (`tipo` válido, `valor ≥ 0`, `mesInicio` YYYY-MM) semeando `saldoBase = valor` |
| `listar` | GET /investments | Lista ativos ativos do usuário |
| `aportar` | PATCH /investments/:id/aportar | RI-1: cria tx `despesa` vinculada (`investimentoRef`→ativo) e deriva `valor` (RI-2) |
| `atualizar` | PUT /investments/:id | RI-3: rejeita `valor` no body (`400`, campo derivado). Editáveis: `nome`, `taxa`, `tipo`, `rendimento`, `mesInicio` |
| `remover` | DELETE /investments/:id | RI-5: soft-delete preserva as transações vinculadas |
| `obterConfig` | GET /investments/config | RM-1: `{ rendaMensal, percentualSugestao, sugestaoMensal }` do próprio usuário; defaults `{0, 0.10, 0}` |
| `atualizarConfig` | PUT /investments/config | RM-2: salva em `User.configInvestimento`; `rendaMensal ≥ 0`, `percentualSugestao ∈ (0,1]` |

- **RI-1/RI-2** `aportar` cria transação `despesa` vinculada e materializa `valor` via
  `recalcularSaldoDestino`. Aporte exige `valor > 0`; resgate de ativo está fora de escopo.
- **RI-3** PUT com `valor` no body → `400` (bloqueado antes do `findOne`). **RI-4** atualizar
  `rendimento` **não** gera transação nem recalcula. **RI-5** soft-delete não toca no ledger.
- **RI-6** `criar` grava o `valor` informado **também em `saldoBase`**. Esse valor é saldo
  pré-existente e ainda não tem transação vinculada; sem semear o `saldoBase` a projeção vira
  `valor = 0 + Σ` e o **primeiro** `recalcularSaldoDestino` (disparado pelo primeiro aporte)
  apaga silenciosamente o valor inicial. Não confundir com a criação-na-hora de
  `resolverDestinoInvestimento`, onde `saldoBase: 0` é correto porque o destino nasce vazio e
  todo o valor vem da transação. Reparo dos ativos já gravados errado: ver a migração em
  `models/CLAUDE.md`.
- **RM-1** `sugestaoMensal` é **derivado** (`rendaMensal × percentualSugestao`, via função pura),
  nunca armazenado. **RM-2** validação fina reforçada no controller (`valorNaoNegativo`,
  `percentualSugestaoValido`) além do middleware `validate(schemas.investmentConfig)`, porque os
  testes chamam o controller direto. `atualizarConfig` faz partial update (preserva campo ausente).
  **`configInvestimento` é um nested path tipado** → `atualizarConfig` chama
  `user.markModified('configInvestimento')` antes de `save()`; sem isso o Mongoose pode não
  persistir a atribuição do objeto inteiro (a resposta do PUT mostra o valor calculado, mas um
  `GET /config` seguinte lê o default e a meta aparece como R$ 0 no Dashboard).
