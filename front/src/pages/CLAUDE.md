# pages/

Responsabilidade: páginas completas — gerenciam estado local, fazem fetch e
compõem componentes.

## Arquivos

### `Mes.jsx` (`/mes`, a principal)

Responde quanto ainda dá para gastar. A página só busca, filtra e distribui: **toda conta fica em `utils/mes`** e
toda apresentação em `components/mes`.

- **Dados:** extrato (`useTransactions`), contas (`useSincronizacaoBancaria`), assinaturas e espaço. Só mostra
  números com todos carregados: sem as assinaturas, o valor livre sairia maior do que é. Se só elas falharem, a
  tela aparece e diz que o que ainda vai cair não foi descontado.
- **Limite:** o da casa menos o gasto menos as assinaturas previstas. Sem limite, mostra o gasto e convida a
  definir; estourado, diz quanto passou. O filtro por pessoa não compara com o limite.
- **Mês futuro** é só consulta de parcelas a vencer; mês passado não tem previsão nem "por dia".
- **Falha:** sem dados, `AvisoFalha` no lugar dos números; com dados anteriores, acompanha os valores e avisa.
- **Uma pessoa só** funciona inteira: o segundo círculo vira o convite.

### `Lancamentos.jsx` (`/lancamentos`)

Lista por dia, com busca e filtros por pessoa, categoria e conta, que vêm e ficam no endereço (a tela Mês abre já
filtrada). Trocar a categoria vale para qualquer lançamento; editar e excluir só aparecem nos próprios. Também
abriga a importação de PDF e as categorias aprendidas.

### `Casa.jsx` (`/casa`, "Nossa casa")

Quem está na casa, contas e cartões de cada um, convite, conexão com o banco, o jeito de cada um e sair da casa
(EC-13, com o efeito explicado antes). Blocos em `components/casa`.

### `AceitarConvite.jsx` (`/convite`)

Rota aberta, sem login obrigatório. O token chega em `#`, sai do endereço ao ser lido (`utils/convite`) e a página
mostra quem convidou **antes** de qualquer confirmação. Sem login, a pessoa entra ou se cadastra e volta para cá.

### `Assinaturas.jsx` (`/assinaturas`)

Quanto custa por mês (anual dividido por 12), por pessoa, e a lista de ativas e paradas. Só acompanhamento: a
cobrança chega pelo banco (RP-14). A dona aparece em cada linha e só ela edita, pausa ou exclui. Pausada sai do
total e do que ainda vai cair em Mês. Excluir só tira da lista depois de o servidor confirmar.

### `Investimentos.jsx`
**Estado + composição.**
Toda a apresentação vive em `components/investimentos/*` — ver o CLAUDE.md de lá. Antes o
arquivo tinha 1603 linhas e nenhum teste; o redesenho
(`docs/superpowers/specs/2026-08-17-investimentos-redesign-design.md`) quebrou em blocos com
suíte própria.

**Falha:** cada parte (ativos, meta, aportes) carrega por si. A que nunca carregou não aparece (nem
patrimônio zero, nem "renda não configurada"); `AvisoFalha` oferece tentar de novo. Aporte do mês que não
carregou é `null`. Com `APORTE_ATIVO_PAUSADO` o gráfico de evolução dá lugar a `MOTIVO_EVOLUCAO_OCULTA`.

Ordem dos blocos (hierarquia decidida): `InvestimentosKpis` (hero + faixa) →
`EvolucaoPatrimonialChart` → `MetaInvestimentoPanel` → `CarteiraPanel`.
O gráfico **subiu** (era o último) e o formulário de renda **desceu** para trás de um botão
"Editar meta" (era o topo da página).

Bloco de meta: renda mensal + slider de percentual (default 10%), carregado via
`obterConfigInvestimento()` no mount e salvo via
`salvarConfigInvestimento({ rendaMensal, percentualSugestao })`. `sugestaoMensal = renda ×
percentual` calculada em tempo real. Percentual validado em `(0, 1]`. **`salvarConfig` devolve
`boolean`** — o `MetaInvestimentoPanel` só fecha o editor quando salvou.

**O modal com alvo guarda `{ aberto, alvo }`** (`aporteModal`) e o fechamento
altera **só** `aberto`. Os modais têm saída animada (`AnimatePresence`): zerar o alvo no
fechamento faria o nome do ativo sumir no meio do fade.

**Testes**: `Investimentos.test.jsx` cobre a fiação (interação → API → estado → números
recalculados) para aporte, CRUD de ativo, meta mensal e
estados de carregamento/vazio. As suítes de `components/investimentos/` cobrem cada bloco
isolado; esta cobre o que só existe na composição. Asserção de patrimônio precisa ser
escopada pelo hero (`[data-variacao]`) — o total aparece de propósito também na leitura do
gráfico. `patrimonio.integracao.test.jsx` monta a página com os serviços reais
(só o `api` é simulado) e garante que ela não chama `/investments/goals`.

Blocos entram com `Reveal` (`motion/`). Removidos no redesenho por serem código morto:
`invFiltro`/`FilterBar`/`FilterChip` (declarados e nunca renderizados) e os estilos de
alocação por tipo (`AllocGrid`, `AllocDonut`, `AllocLegend`…), resquício de um donut que já
não existia.

**Aporte do Mês e Evolução Patrimonial vêm do ledger, não do ativo.** `carregarDados` busca
`obterAportesPorCompetencia(mesAtual)` junto de investimentos/config e guarda em
`aportesPorMes` (`[{ competencia, aporte }]`). Daí saem `aporteMes` (KPI + `aportadoNoMes` do
`MetaInvestimentoCard`) e `evolucao` (`derivarEvolucaoAportes(aportesPorMes, patrimonioTotal)`).
**Nunca derivar aporte de `mesInicio`/`valor`** do ativo: `mesInicio` é o mês de criação, então
aporte em ativo antigo não conta. `patrimonioTotal` já
inclui rendimento — não somar `rendimentoTotal` de novo ao ancorar o gráfico.

`mesAtual` usa `competenciaHoje()` (hora local) — `toISOString()` é UTC e viraria o mês cedo
demais no fuso do Brasil, desalinhando da competência que o backend grava.

O gráfico vive em `components/investimentos/EvolucaoPatrimonialChart` (a página só passa
`dados={evolucao}`). A página **não importa recharts** — se precisar de outro gráfico aqui,
crie um componente em `components/investimentos/` em vez de trazer o recharts de volta.

**Toda mutação que cria transação vinculada chama `recarregarAportes()`** (aporte em ativo); sem isso o KPI do mês e o gráfico ficam defasados até o próximo
mount.

**Aporte em ativo está pausado (RP-12)** por `constants/investimentos`: o botão explica o
motivo e o modal não abre.

**Ativo: `valor` é derivado.** Na edição o campo fica `readOnly` e o payload do `PUT` leva só
metadados (`tipo`, `nome`, `taxa`, `mesInicio`) — mandar `valor` devolve `400` por RI-3. Para
mudar o saldo existe a ação **Aportar** (`aportarAtivo` → `PATCH /investments/:id/aportar`), que
cria a transação vinculada. Na criação o `valor` é o saldo pré-existente e vira `saldoBase`.

### `Relatorios.jsx` (`/relatorios`)

Quanto gastamos, em quê e quem, em 3, 6 ou 12 meses. Contas em `utils/relatorio`, blocos em
`components/relatorios`. Escolher um mês no gráfico troca o período por ele e o compara com o anterior.

- Mês que não carregou é nomeado, aparece como "Não carregou" e fica fora de totais, média e comparação.
- A lista começa no primeiro mês com lançamento. Não há mês futuro: só teria parcela a vencer.
- Lê `/contas` para saber o que é conta conjunta; se falhar, avisa que a divisão está incompleta.
- Não exporta (Configurações) nem mostra aportes (Investimentos).

### `Configuracoes.jsx`
- **Metas**: leitura e gravação no servidor, no mês atual (`services/metas`). Sem conseguir ler, não há
  formulário: salvar por cima apagaria o que existe.
- **Categorias personalizadas**: no servidor, pelo `FinanceContext`. Remover pede confirmação e leva os
  lançamentos para `Outros`.
- **Exportar**: não oferece mês futuro e não gera arquivo se algum mês falhar. No backup, o limite único do mês
  sai em `limiteDoMes`, fora de `metas`.

### `Login.jsx`, `Register.jsx`, `VerifyEmail.jsx`, `ForgotPassword.jsx`

Telas de fora do app, montadas com `components/entrada` (`Moldura` e os campos de e-mail, senha e código). **Não existe
página pública:** `/` leva ao Mês com sessão aberta e a Entrar sem ela.

- **Entrar** volta à rota pedida ou ao convite em aberto (`destinoAposEntrar`). `needsVerification` da resposta, e não
  o texto do erro, é o que oferece confirmar o e-mail.
- **Criar conta só com convite (EC-12):** sem token guardado nesta aba não há formulário. O token vai no corpo do
  `register` e continua guardado até o aceite. A resposta não diz se o e-mail já tem conta, então a tela do código
  sempre oferece "Já tem conta confirmada? Entrar".
- **Trocar a senha** serve a quem esqueceu e a quem está dentro (vem de Configurações com o e-mail preenchido).
- `AuthContext` não registra erro no console: o do axios carrega o corpo, com senha e token.

Suíte: `entrada.test.jsx`, com o `App` inteiro e só a API simulada, do link do convite até a casa.

## Regras

- **O mês aberto fica no endereço** (`hooks/useMesSelecionado`), não em contexto.
- **Toda página de dentro começa por `<Casca titulo="...">`** (`components/base`): navegação, largura e título da
  aba. Nenhuma página tem menu próprio.
- **Do Dashboard antigo:** lançar virou o botão "Lançar" de qualquer tela; importar, em Lançamentos; metas, no
  limite da tela Mês; assinaturas, em `/assinaturas`; patrimônio, meta e aporte, em Investimentos. Registrar aporte
  é um novo lançamento com a categoria Investimentos. `/dashboard` redireciona para `/mes`.
- `competenciaHoje()` retorna o mês atual em "YYYY-MM" — usar sempre que precisar
  do mês padrão sem depender de estado.
- Não há mais saldo encadeado entre meses. Mutação chama `limparExtratos()`, e as telas abertas recarregam.
- Relatórios, Investimentos e Configurações ainda declaram as variáveis antigas (`--dash-*`, `--rel-*`, `--cfg-*`)
  num `AppContainer` dentro da `Casca`. É da etapa 5 trocá-las pelos tokens (passo a passo em `styles/CLAUDE.md`).
