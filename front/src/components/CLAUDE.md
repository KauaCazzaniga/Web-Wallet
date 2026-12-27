# components/

Responsabilidade: componentes React reutilizáveis fora do escopo de uma única página.

## `base/`: o sistema visual em componentes

Tokens e regras em `styles/CLAUDE.md`. Tela nova usa estes; não criar botão, janela ou aviso próprio.

| Componente | Uso |
|---|---|
| `Casca` `{ titulo }` | moldura da tela: navegação, largura, título da aba |
| `Navegacao` | única navegação, com o "Lançar" (funciona em qualquer tela; com `?mes=` sugere uma data dele). Topo no computador, barra inferior até 760 px. Tela nova entra em `PRINCIPAIS` ou `DEMAIS` |
| `Botao` `$variante` | `principal` (uma por tela), `contorno` (padrão), `texto`, `perigo` (só excluir). `BotaoIcone` exige `aria-label` |
| `Segmento` `{ rotulo, opcoes, valor, aoMudar }` | uma entre poucas opções à vista (`aria-pressed`) |
| `Campo` `{ rotulo, dica, erro }` | liga rótulo, dica e erro ao controle filho |
| `Dialogo` `{ titulo, aoFechar, bloqueado, largura }` | janela: prende e devolve o foco, Esc e clique fora fecham, exceto com `bloqueado`. Botões em `Acoes` |
| `Painel` `$pessoa` | agrupa um assunto; com `$pessoa`, na cor dela. Não aninhar |
| `Lista` | `Secao`, `Total`, `Lista`, `Item`: seção sem moldura com itens separados por linha. `Caminho`: link de 44 px para outra tela |
| `Avatar` `{ pessoa, decorativo }` | cor e inicial; `decorativo` quando o nome já está ao lado |
| `Texto` | `TituloTela`, `TituloSecao`, `Nota`, `Valor`, `Erro`, `SoLeitor` (só para leitor de tela: usar quando o mesmo rótulo se repete na tela) |
| `IconeCategoria` `{ categoria }` | traço do sistema, ou o emoji da categoria criada pela pessoa |

Aviso depois de uma ação: `useAviso().avisar(mensagem, { tipo, acoes })` (`contexts/AvisoContext`).

## Arquivos raiz

### `ProtectedRoute.jsx`
Guarda de rota: sem sessão, leva a `/login` com o endereço pedido em `state.de`, e o login volta a ele. Envolve todas as rotas privadas em `App.jsx`.

### `CarregandoPagina.jsx`
Espera enquanto o código de uma rota é baixado (`role="status"`). Só aparece depois de 250 ms.

### `ui/AvisoFalha.jsx`
Falha de carga com "Tentar de novo" (`role="alert"`). Props `{ children, onTentar, tentando }`. Herda a cor
do texto. Usar sempre no lugar de zeros.

### `dashboard/MetaInvestimentoCard.jsx`
Indicador da meta de investimento mensal. Props `{ aportadoNoMes, sugestaoMensal, onConfigurarRenda }`.
Semântica de cores **invertida** (RM-4): aportado `<` sugestão = vermelho ("faltam R$ X");
`≥` = verde (meta batida); `sugestaoMensal === 0` (renda não configurada) = neutro com CTA
"Informe sua renda"; qualquer dos dois valores `null` = não carregou (`falhou`, `onTentarDeNovo`). Moeda via `Intl` pt-BR com arredondamento; cores de status via variáveis
locais que reusam `--dash-*` (positivo = `--dash-primary`, déficit = `--dash-danger-*`). Expõe
`data-state` para testes. É o protagonista do `MetaInvestimentoPanel`, na aba Investimentos.

A barra de progresso é `transform: scaleX()` com `transform-origin: left`, **nunca `width`**
(regra de performance da fundação de movimento — `width` força layout a cada quadro), e a
mensagem de meta batida entra com um pop curto (`$celebra`). Ambos são desligados sob
`prefers-reduced-motion`. Curvas vêm de `motion/tokens.EASE_CSS`.

### `SeletorDestinoInvestimento.jsx`
Destino de um aporte: tipo de ativo (`TIPOS_INVESTIMENTO`) + nome e taxa. Não busca nada na
API. **Os cofrinhos foram descontinuados na interface** (2026-12): os dados seguem no banco,
mas nenhuma tela os lista nem os oferece como destino.

Prop `onChange(destino)`: `{ novoDestino:{ destinoTipo:'ativo', nome, tipo, taxa } }` quando há
tipo e nome; `null` enquanto incompleto ou ao trocar o tipo. Cada aporte cria um ativo novo:
não há opção de escolher um ativo existente.

Com `APORTE_ATIVO_PAUSADO`, escolher um tipo de ativo mostra uma nota: a transação é gravada,
mas o valor do ativo não muda até a etapa 2 (RP-12).

Usado em `NovoLancamento` e em `LinhaDoExtrato`, sempre que a categoria é `Investimentos`.

## `mes/`: blocos da tela Mês

Recebem contas prontas de `utils/mes`; nenhum soma lançamento por conta própria.

| Componente | O que mostra |
|---|---|
| `QuantoResta` | quanto ainda dá para gastar, por dia, e a barra do limite: pago por pessoa, previsto hachurado, livre |
| `Encontro` | os dois círculos em escala, com a casa na interseção (geometria em `utils/encontro`) e a legenda com valores. Sozinho, o segundo círculo é o convite |
| `ParaOndeFoi` | categorias em blocos ou linhas (`eu.formato`); cada uma abre Lançamentos já filtrado |
| `SaldosEFaturas` | dinheiro nas contas e faturas a pagar, **nunca somados**; atualização do banco e falha por banco |
| `LimitesDoMes` | limite único do mês e limites por categoria; `combinarLimites` preserva o que não aparece |
| `SeletorDeMes` | setas e lista; mês à frente só quando já tem parcela a vencer |

## `lancamentos/`

| Componente | O que faz |
|---|---|
| `LinhaLancamento` | uma linha, na cor da dona. `acoes` são só da dona; `false` mantém a coluna vazia para alinhar com as outras |
| `ListaPorDia` | agrupa por dia; `acoesDe(lancamento)` decide as ações |
| `DialogoCategoria` | troca em dois toques; na linha da outra pessoa explica o que ela permite |
| `NovoLancamento` | gasto, receita ou aporte. Aporte exige destino (RW-1) |
| `EditarLancamento` | envia **só os campos alterados** (RP-7), pelas regras de `utils/edicaoTransacao`. O PATCH não aceita `investimentoRef`, e a janela diz isso |
| `ImportarExtrato` / `RevisarExtrato` / `LinhaDoExtrato` | escolher o PDF, conferir e gravar (`services/importacao`). Possível duplicata chega desmarcada; aporte sem destino bloqueia; com banco conectado, avisa que pode repetir |
| `CategoriasAprendidas` | regras "usar sempre para" da casa (EC-10), com esquecer |
| `OpcoesDeCategoria` | as `<option>` de categoria, iguais em todo formulário |

## `casa/`

| Componente | O que faz |
|---|---|
| `PainelDaPessoa` | contas e cartões de uma pessoa. Só a dona marca a conta como conjunta; `repetida` vira aviso |
| `Convite` | cria, mostra o link **uma única vez** e cancela |
| `ConectarBanco` / `FormularioDeChaves` | passo a passo do Meu Pluggy, cadastro, teste e remoção. O segredo sai da memória ao fechar e nunca é reexibido |
| `JeitoDeCadaUm` | cor e formato de quem está usando (EC-11) |

## `entrada/`

Telas sem sessão. `Moldura { titulo }` (marca, fundo e título da aba) e `campos.jsx`: `CampoEmail`, `CampoSenha`
e `CampoCodigo`. `Rodape` agrupa os links do fim.

## `assinaturas/`

| Componente | O que faz |
|---|---|
| `LinhaAssinatura` | dona, próxima cobrança por `dataCivil` e valor. Editar, pausar e excluir só na linha de quem está usando (EC-4) |
| `FormularioAssinatura` | nova ou edição. O serviço é reconhecido pelo nome digitado; não se escolhe de uma lista de marcas |

Os ícones são do sistema: nenhuma logo é buscada em site de terceiros.

## `dashboard/`

Nome antigo, mantido para não mexer em quem importa: `dashboardUtils.js` (categorias, orçamento, dinheiro e datas
de todas as telas) e `MetaInvestimentoCard.jsx`.

## Subpastas com guia próprio

- `relatorios/` — componentes exclusivos da página Relatórios (ver CLAUDE.md lá)
- `investimentos/` — blocos da aba Investimentos (**ver `investimentos/CLAUDE.md`**):
  `InvestimentosKpis` (hero + faixa), `MetaInvestimentoPanel`, `CarteiraPanel`/`AtivoRow`,
  `Sparkline`, `EvolucaoPatrimonialChart`, `modals/` (casca + 3 modais), `investimentosStyles.js` e `investimentosUtils.js`

### `investimentos/EvolucaoPatrimonialChart.jsx`
Painel de evolução patrimonial. Props `{ dados, meses }` — `dados` é a série de
`derivarEvolucaoAportes` (`[{ competencia, mes, aporte, patrimonio }]`, cronológica).

Decisões que **não** devem ser desfeitas sem substituto:
- **Eixo Y duplo.** Aporte (centenas) e patrimônio (milhares) num eixo só transformavam as
  barras em lascas invisíveis. O `yAxisId="aporte"` é `hide` e existe só para dar escala,
  com domínio `[0, maiorAporte × 2.4]` — confina as barras à faixa inferior, deixando o
  traço do patrimônio como elemento principal.
- **Leitura no lugar de tooltip flutuante.** O cabeçalho `Readout` (mês, patrimônio, aporte,
  variação) reage ao hover via `onMouseMove`/`activeTooltipIndex`; o `Tooltip` do recharts
  fica com `content={() => null}`, servindo só para desenhar o crosshair. Em repouso a
  leitura mostra o mês mais recente. Tem `role="group"` + `aria-label="Leitura do mês"`,
  necessários porque "Patrimônio" também é nome de botão do seletor.
- **Cores só por variável local** (`--chart-*` no root do painel, derivadas das `--dash-*`).
  A versão anterior tinha `#7F77DD` hardcoded, fora da paleta da marca.
- Estado vazio próprio quando `dados` está vazio (não renderiza seletor nem gráfico).

## Regras

- Componentes aqui devem ser **agnósticos de página** — se só faz sentido em
  uma página, fica no arquivo da página mesmo.
- Estilização com **styled-components** e as variáveis de `styles/tokens`. `--dash-*` só no que a etapa 5
  ainda não migrou. Sem Tailwind, sem inline style exceto valores dinâmicos pontuais.
- Props booleanas de estilo devem ser transient (`$dark`, `$active`, `$off`).
- **Durações e curvas de animação vêm de `motion/tokens`** (`DUR`/`EASE` no Motion,
  `DUR_CSS`/`EASE_CSS` em CSS). Não escrever tempo solto em componente novo.
- Transição CSS nova acompanha `@media (prefers-reduced-motion: reduce)` desligando-a.
- Nunca usar `window.alert` / `window.confirm`: usar `useAviso()` e `Dialogo`.
