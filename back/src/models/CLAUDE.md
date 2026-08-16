# models/

Responsabilidade: schemas Mongoose e modelos do MongoDB.

## Arquivos

### `User.js`
Campos: `name`, `email` (unique, lowercase), `password` (select: false).

Configuração de investimento (sub-documento `configInvestimento`, valor único por usuário):
`rendaMensal` (Number, default 0, min 0) e `percentualSugestao` (Number, default 0.10,
faixa `[0.0001, 1]`). `sugestaoMensal` é **derivado** (não armazenado):
`rendaMensal × percentualSugestao`.

Redefinição de senha (todos `select: false`): `resetPasswordToken` (hash sha256 do código
de 6 dígitos), `resetPasswordExpires` (Date, 15 min), `resetPasswordAttempts` (Number,
default 0 — limite anti-brute-force, máx. 5).

Verificação de e-mail (mesmo padrão do reset, todos `select: false` exceto `emailVerified`):
`emailVerified` (Boolean, default false), `emailVerificationToken` (hash sha256 do código de
6 dígitos), `emailVerificationExpires` (Date, 24 h) e `emailVerificationAttempts` (Number,
default 0 — limite máx. 5).

Hook `pre('save')`: se `password` foi modificada, aplica `bcrypt.genSalt(10)` +
`bcrypt.hash`. Não usa `next()` — a função é async e o Mongoose detecta o fim.

### `Wallet.js`
Documento principal da aplicação. Um por `(usuario_id, competencia)`.

**Índice único:** `{ usuario_id: 1, competencia: 1 }` — violação retorna
erro `code 11000` tratado em `iniciarMes`.

**Export:** `mongoose.models.Wallet || mongoose.model(...)` — guarda contra
`OverwriteModelError` em reloads/testes (mesmo padrão de User/Goal/Investment).

Sub-schema `transacaoSchema`:
| Campo | Tipo | Obs |
|-------|------|-----|
| `data_hora` | Date | default: now |
| `tipo` | String | enum: receita / despesa |
| `categoria` | String | valor livre (regulares ou `gastos_fixos.*`) |
| `valor` | Number | obrigatório |
| `descricao` | String | obrigatório |
| `tags` | [String] | opcional |
| `importadoViaPdf` | Boolean | default: false |
| `deletadoEm` | Date | null = ativo; soft-delete |
| `investimentoRef` | Object | opcional; vínculo com destino de investimento |

`investimentoRef` (sub-documento opcional — vincula a transação a um cofrinho/ativo):
`destinoTipo` (String, enum `cofrinho`/`ativo`, default `null`) e `destinoId` (ObjectId,
default `null`). Ambos `null` = transação comum; preenchido = transação roteada para um
destino de investimento (saldo do destino é derivado das transações vinculadas). Campo
**opcional com default `null`**, então documentos antigos seguem serializando sem migração
de schema (o enum não é `required`, logo aceita `null`).

Schema `walletSchema`:
| Campo | Tipo | Obs |
|-------|------|-----|
| `usuario_id` | ObjectId | ref: User |
| `competencia` | String | formato "YYYY-MM" |
| `resumo` | Object | saldo_inicial, total_receitas, total_despesas, saldo_atual |
| `transacoes` | [transacaoSchema] | embedded |
| `limites_gastos` | Map\<String, Number\> | categoria → limite em R$ |

### `Goal.js` (Cofrinho)
Meta financeira com progresso. Campos: `nome`, `icone`, `cor` (`#rrggbb`), `valorMeta`
(min 1), `valorAtual` (min 0 — nunca negativo), `prazo` (`YYYY-MM` ou null), `ativo`
(soft-delete).

`saldoBase` (Number, default 0, min 0) — saldo congelado na migração (o que o cofrinho já
tinha antes da feature de roteamento de aportes). `valorAtual` permanece no schema, mas
passa a ser **projeção mantida**: `valorAtual = saldoBase + Σ contribuição(tx vinculada)`,
recalculada a cada mutação vinculada (não mais editada direto por `depositar`).

### `Investment.js`
Item da carteira. Campos: `tipo` (enum `TIPOS_VALIDOS`), `nome`, `taxa`, `valor` (min 0),
`rendimento` (min 0, 100% manual), `mesInicio` (`YYYY-MM`), `ativo` (soft-delete).

`saldoBase` (Number, default 0, min 0) — total aportado congelado na migração. `valor` vira
**projeção mantida**: `valor = saldoBase + Σ aportes vinculados`. `rendimento` continua
manual e **não** gera transação.

### `Transaction.js`
Schema legado separado — **não usado diretamente** nas rotas atuais.
Transações são embedded em `Wallet.transacoes`. Não remover sem verificar
se há referências externas.

## Regras

- **Não alterar `transacaoSchema` sem migração** — documentos existentes no
  MongoDB não têm os campos novos e podem quebrar serialização.
- `limites_gastos` é um `Map` Mongoose — chamar sempre `normalizarLimites()`
  no controller antes de devolver ao cliente (converte para plain object).
- `password` tem `select: false` — para lê-la usar `.select('+password')` na
  query explicitamente.
- `deletadoEm: null` indica transação ativa. Filtrar sempre com
  `!transacao.deletadoEm` antes de exibir ou calcular.

## Quando `runMigrations()` roda

Local (`node server.js`): dentro do `app.listen`, via `require.main === module`.
**Produção (Vercel)**: o app é *importado* como handler serverless, então `require.main` não é o
módulo e aquele ramo nunca executa — por isso há um `else` que dispara `runMigrations()` no
carregamento do módulo, **uma vez por cold start**, sem `await` (não atrasa nem derruba a
primeira requisição). Guardado por `NODE_ENV !== 'test'`. Toda migração daqui tem de ser
idempotente **e barata quando não há o que fazer**, porque cold start acontece com frequência.

## Migração `saldoBase` (em `runMigrations()` do `server.js`, idempotente)

- Para cada `Goal` **sem** `saldoBase`: `saldoBase = valorAtual` atual.
- Para cada `Investment` **sem** `saldoBase`: `saldoBase = valor` atual.
- Guarda de idempotência: `{ saldoBase: { $exists: false } }` — só escreve quando o campo
  está ausente, então rodar repetidas vezes é seguro. Usa `updateMany` com pipeline de
  agregação (`[{ $set: { saldoBase: '$valorAtual' } }]`) para copiar campo-a-campo.
- Transações legadas com `categoria: 'Investimentos'` **sem** `investimentoRef` **não são
  tocadas** — preservadas como histórico genérico (ainda contam em `totalInvestido`).

## Reparo `saldoBase` de ativos criados via formulário (mesmo `runMigrations()`, idempotente)

A migração acima só cobre documentos **sem** o campo. Ativos criados por `POST /investments`
depois da feature nasciam com `valor` preenchido e `saldoBase` no default `0` (bug RI-6, já
corrigido no controller), o que quebrava a projeção `valor = saldoBase + Σ` e fazia o primeiro
recálculo zerar o valor inicial. O reparo reconstrói o saldo pré-existente:

- **Busca os candidatos primeiro** (`{ saldoBase: 0, valor: { $gt: 0 } }`) e sai cedo se não
  houver nenhum — em regime permanente o custo é uma query só. Só então agrega
  `Wallet.transacoes` ativas com `investimentoRef.destinoTipo: 'ativo'` e `destinoId` **entre
  os candidatos**, somando com o sinal §3.1 (`despesa` +, `receita` −) por `destinoId`. A ordem
  importa: o `$unwind` sem esse recorte varreria as carteiras de todos os usuários a cada
  execução.
- Novo valor via `saldoBaseReparado(valor, Σ)` (`utils/validators.js`, função pura testada)
  = `valor − Σ`, nunca negativo. Escreve por `bulkWrite` só onde a diferença é `> 0`.
- **Guarda de idempotência dupla**: ativos criados na hora pelo roteamento de aportes têm
  `saldoBase: 0` legítimo e `valor === Σ` → diferença 0 → ignorados; depois do reparo o
  `saldoBase` deixa de ser 0 e o documento sai do filtro.
- Valor já perdido por um recálculo anterior **não é recuperável** (a diferença já é 0) — o
  reparo protege quem ainda não sofreu o recálculo.
