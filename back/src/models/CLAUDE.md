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
default 0 — limite máx. 5). `emailVerificationEnvios` e `emailVerificationJanelaEm` contam os envios da
janela de 24 h (máx. 5). Opcionais: conta antiga sem eles começa uma janela nova.

Hook `pre('save')`: se `password` foi modificada, aplica `bcrypt.genSalt(10)` +
`bcrypt.hash`. Não usa `next()` — a função é async e o Mongoose detecta o fim.

### `Lancamento.js`
O ledger. Um documento por movimentação, de origem `pluggy`, `manual` ou `pdf`.

- **Índice único parcial** `(usuario_id, idExterno)` quando `idExterno` é string: é ele que garante a
  idempotência (RP-1). Manual e PDF têm null.
- `data_hora` é o **dia civil de São Paulo gravado como meia-noite UTC**, a mesma convenção do
  `"YYYY-MM-DD"` do frontend. Converter com `utils/lancamentos`, nunca com `getMonth()`.
- `tipo` `receita|despesa|transferencia`; `direcao` `entrada|saida`, coerente com o tipo:
  receita só entra; despesa sai, ou **entra quando é a devolução de um gasto** (RP-20). `valor` > 0.
- `diferenteDe`: os do banco que a pessoa disse serem outro gasto (RP-21). Só em manual e PDF.
- `categoriaEditada`, `tipoEditado` (cobre a direção), `dataEditada`, `descricaoEditada`,
  `valorEditado`: o que a sincronização não pode tocar (RP-7).
- `deletadoEm` é exclusão do usuário; `ausenteDesde`, pendente que sumiu do banco (RP-8).
- `bruto`: fatos do banco para classificar e recasar. Não sai na API e não leva documento de ninguém.
  `bruto.contraparteMembro` é só `true|false`: a outra ponta é a outra pessoa do espaço (EC-8).

### `ConexaoBancaria.js`, `ContaBancaria.js`
Item da Pluggy, único por `(usuario_id, itemId)`, com a trava `sincronizandoDesde` (expira em 5 min; o
status `sincronizando` deriva dela). Conta, única por `(usuario_id, idExterno)`: guarda só os 4 finais e
`chaveNumero`, HMAC do número com `JWT_SECRET`. Em cartão, `saldo` é o valor devido. `conjunta` (default false)
é marcada pela dona; a sincronização nunca a toca (EC-5).

### `Espaco.js`, `ConviteEspaco.js`
`Espaco.membros`: exatamente 2 IDs, **com ordem** (o primeiro convidou, EC-6). O índice único sobre a lista impede
a mesma pessoa em dois espaços. `sincronizandoDesde` é a trava da EC-9. O espaço nasce no aceite: não existe
espaço de uma pessoa. `ConviteEspaco` guarda só `tokenHash` (sha256, `select: false`), o e-mail convidado,
`expiraEm` (24 h), `usadoEm` e `canceladoEm`.

### `CredencialPluggy.js`, `ItemPluggy.js`
`CredencialPluggy._id` é o ID do usuário; `cifrado` (`select: false`) guarda Client ID e Secret em AES-256-GCM,
com o ID do dono autenticado junto, então o texto copiado para outra pessoa não abre. `ItemPluggy._id` é o itemId:
dá unicidade no sistema inteiro sem mexer nos índices de `ConexaoBancaria`.

### `RegraCategoria.js`
Categoria aprendida (EC-10), única por `(usuario_id, chave, tipo)`. `chave` é o destinatário normalizado e sem
números. Assim como a categoria personalizada, guarda o **nome** da categoria.

### `Vencimento.js`, `LinkCalendario.js` e `AvisoEnviado.js`
O mural do calendário e os avisos dele (CV-1 a CV-6, em `controllers/CLAUDE.md`). Coleções novas, sem migração.

| Model | Guarda | Atenção |
|-------|--------|---------|
| `Vencimento` | `titulo`, `valor` (ou `null`), `data`, `repeticao`, `avisos` (7, 3, 1 ou 0 dias antes), `pagos: [{ dia, por }]`, `ativo` | `data` e `dia` são **texto** `YYYY-MM-DD`: com `Date`, o fuso mudaria o dia |
| `LinkCalendario` | `tokenHash` (sha256, `select: false`, único), `mostrarValor`, `ultimoAcesso` | O token não é guardado. Desligar **apaga** o documento |
| `AvisoEnviado` | `_id` = `pessoa:vencimento:dia:dias` | O `_id` é a trava contra e-mail repetido. Some sozinho em 60 dias (TTL) |

### Preferências em `User.js`
`preferenciaCor` e `preferenciaFormato` (EC-11), opcionais e sem default: ausente significa "não escolheu", e o
padrão vem da ordem no espaço. `avisosPorEmail` (CV-5) segue a mesma ideia: ausente significa que recebe.
`corDaCasa` (EC-14) é da casa, e não da pessoa: num espaço só vale a de quem convidou. Ausente ou `null` é a original.

### Compatibilidade do espaço do casal
**Sem migração e sem script.** Só coleções novas e campos opcionais com default; nenhum índice existente mudou.
Voltar o código anterior não exige volta de dados: ele ignora as coleções e os campos novos.

### `Orcamento.js`
Limites do mês, único por `(usuario_id, competencia)`. `limites` é lista `{ categoria, valor }` porque
Map do Mongoose recusa chave com ponto (`gastos_fixos.aluguel`).

### `CategoriaPersonalizada.js`
`nome` (1 a 60), `icone` e `chave` (nome em minúsculas), única por `(usuario_id, chave)`. É referenciada
pelo **nome** em `Lancamento.categoria` e `Orcamento.limites`: nunca alterar o nome sem
`services/categoriaService`.

### `Wallet.js` — arquivo, somente leitura (RP-0)
Era o documento principal. Nenhum código novo escreve aqui. Um por `(usuario_id, competencia)`.

**Índice único:** `{ usuario_id: 1, competencia: 1 }` — violação retorna
erro `code 11000`.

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
`rendimento` (min 0), `mesInicio` (`YYYY-MM`), `ativo` (soft-delete).

`saldoBase` (Number, default 0, min 0) — total aportado congelado na migração. `valor` vira
**projeção mantida**: `valor = saldoBase + Σ aportes vinculados`.

**Rendimento derivado (RR-1)** — `rendimento` deixou de ser 100% manual. Quando a `taxa` é
interpretável (`utils/taxaParser`), ele é **projeção derivada da curva do indexador** e
read-only na API, como o `valor` (RI-3); quando não é, continua sendo o número informado à
mão. Campos que acompanham:

| Campo | Tipo | Obs |
|-------|------|-----|
| `rendimento` | Number, min 0 | acumulado **bruto** |
| `rendimentoLiquido` | Number, default 0, min 0 | após IOF + IR (RR-6); 0 em ativo manual |
| `rendimentoAtualizadoEm` | Date, default null | carimbo de frescor (RR-7); `null` = recalcular |

**Não existe `rendimentoBase`** (RR-1.1). O paralelo com `saldoBase` *não* se aplica: o
acumulado de um ativo antigo é reconstruído pela própria curva, porque o `saldoBase` rende
desde o dia 1 de `mesInicio`. Um campo de rendimento pré-existente seria contado duas vezes.

`indexador` e `rendimentoCalculado` **não são persistidos** — saem de `interpretarTaxa` na
serialização. Persistir os dois criaria um terceiro lugar onde a mesma verdade mora, livre
para divergir da `taxa` depois de uma edição.

Rendimento **nunca vira transação**: é curva, não fluxo de caixa. Não toca
`resumo.saldo_atual`, orçamento nem quebra por categoria.

### `RateSeries.js`
Cache persistido das séries do SGS do Banco Central, alimentado por `services/bcbService`.
Um documento por série (`codigo` unique): 12 (CDI), 11 (Selic), 433 (IPCA), 195 (Poupança),
432 (Meta Selic).

| Campo | Tipo | Obs |
|-------|------|-----|
| `codigo` | Number | unique + index; código da série no SGS |
| `nome` | String | só para inspeção no banco |
| `periodicidade` | String | enum `diaria`/`mensal` — decide como o motor acumula |
| `pontos` | `[{ data: Date, valor: Number }]` | ordem cronológica, sem data repetida |
| `sincronizadoEm` | Date | última conversa com o BCB (guarda de frescor) |

**Documento único (e não um doc por data) é escolha deliberada**: o serviço roda em Vercel
serverless, onde cache em memória morre a cada cold start, e a série inteira cabe num
`findOne`. O CDI desde 2000 dá ~6.500 pontos — folgado dentro do limite de 16 MB por
documento. O sub-schema do ponto usa `_id: false`: ponto é **valor**, identificado pela
data, e sem isso o documento carregaria milhares de ObjectIds inúteis.

Uma leitura e, no máximo, uma escrita por dia por série.

### `Transaction.js`
Schema legado separado — **não usado diretamente** nas rotas atuais.
As movimentações ficam em `Lancamento`. Não remover sem verificar
se há referências externas.

## Regras

- **Não alterar `transacaoSchema` sem migração** — documentos existentes no
  MongoDB não têm os campos novos e podem quebrar serialização.
- `Wallet.limites_gastos` é um `Map`: ler com `.lean()`, que devolve objeto simples.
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
  tocadas** — preservadas como histórico genérico.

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

## Rendimento derivado: **sem migração de dados**

A feature de rendimento por indexador (RR-1..RR-8) **não acrescenta nada a
`runMigrations()`**, de propósito:

- Quem tem taxa reconhecível: a **primeira leitura** de `GET /investments` já recalcula e
  sobrescreve o `rendimento` legado digitado à mão (`rendimentoAtualizadoEm` nasce `null`,
  então todo ativo entra desatualizado e é recalculado uma vez).
- Quem não tem: continua manual, e o valor gravado é preservado.
- `rendimentoLiquido` e `rendimentoAtualizadoEm` têm default no schema, então documentos
  antigos seguem serializando sem escrita nenhuma.

Uma migração aqui seria trabalho puro: escreveria o que a primeira leitura escreve de graça.
