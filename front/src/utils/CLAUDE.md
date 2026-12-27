# utils/

Responsabilidade: funções puras e helpers sem estado React.

## Arquivos

### `movimentos.js`

**Regra única de como uma transação conta no mês (RP-9 e RP-20).** Nenhuma tela deduz "se não é
receita, é despesa": é assim que transferência vira gasto.

| Export | Descrição |
|--------|-----------|
| `ehReceita` / `ehDespesa` / `ehTransferencia` | Teste do `tipo` |
| `ehEstorno(tx)` | Despesa que entra: devolução no cartão (RP-20) |
| `valorComoDespesa(tx)` | Peso nas despesas, **com sinal**: estorno abate. Toda soma de gasto usa esta função, nunca `tx.valor` |
| `direcaoDe(tx)` | `'entrada'`, `'saida'` ou `null`; dado antigo sem `direcao` deriva do tipo |
| `calcularTotais(txs)` | `{ receitas, despesas, resultado }`, sem transferências |
| `rotuloTipo(tx)` | Receita, Despesa, Estorno, Aporte, Resgate, Transferência enviada/recebida |
| `CATEGORIA_TRANSFERENCIA` | `'Transferência'` |

### `mes.js`

As contas da tela Mês, todas puras.

| Export | Regra |
|--------|-------|
| `limiteDaCasa(limites)` | O limite único do mês; sem ele, a soma dos limites por categoria; `null` sem nenhum |
| `assinaturasPrevistas(...)` | Ativas que ainda vão cair **neste** mês. A que já caiu (pelo nome, ou por valor igual a até 5 dias) sai da lista, e cada lançamento paga uma assinatura só |
| `quantoDaParaGastar(...)` | `limite − gasto − previsto`; `porDia` arredonda para baixo e só existe no mês atual com sobra |
| `montarEhDaCasa(contas)` | **É da casa:** gasto fixo, categoria `Casa` e tudo que sai de conta conjunta. A tela explica isso em uma frase |
| `montarEhDe(pessoaId, contas)` | Filtro por pessoa; conta conjunta é das duas (EC-5) |
| `dividirGastos(...)` | `{ total, casa, so, pago }`; casa + `so` de cada uma é sempre o total |
| `montarCategorias(...)` | Uma linha por categoria; oculta vai para "Outras categorias", para a soma continuar fechando |
| `opcoesDeMes`, `nomeDoMes`, `fraseDoMes` | Navegação entre meses e a frase principal |

Com filtro por pessoa, a tela não compara com o limite: ele é da casa.

### `assinaturas.js`

`resumirAssinaturas` (por mês, por ano e por pessoa, só ativas), `custoPorMes` (anual / 12), `categoriaPeloNome` e
`tipoDoServico`.

### `encontro.js`

`montarCirculos({ a, b, casa })`: posição e raio dos dois círculos. Área de cada um = só dela + casa; área da
interseção = casa.

### `pessoas.js`

`montarPessoas(membros)` (nome curto, inicial e `tom`) e `corDe(pessoa, tom)`. Mesma cor nas duas: a segunda usa o tom 2.

### `lancamentos.js`

`agruparPorDia`, `filtrarLancamentos` (busca sem acento, pessoa, categoria, conta), `valorComSinal`, `notaDoTipo`
e as datas por extenso.

### `convite.js`

O token do convite vem no fragmento (`/convite#token`), que o navegador não envia ao servidor. `receberConvite`
guarda na aba (`sessionStorage`); a página limpa o endereço na mesma hora. `destinoAposEntrar` leva ao convite
pendente depois do login ou à rota pedida.

### `edicaoTransacao.js`

Regras do modal de edição: `tiposPermitidos` (o sentido do dinheiro de lançamento do banco é
fixo), `aplicarTipo`/`aplicarCategoria` (tipo e categoria se acompanham, RP-10) e
`montarAlteracoes` (só os campos que mudaram, RP-7).

### `duplicatas.js`

`marcarDuplicatas(doPdf, jaLancadas, chavesImportadas)`: dia, valor e direção iguais, contando um para um
contra lançamentos de qualquer origem. Dois cafés de mesmo valor no dia, com um já lançado, marcam um só.

### `contas.js`

`rotuloConta` ("Nome ••1234"), `separarContas`, `resumirContas` (disponível e faturas, sem somar os dois), `formatarMomento` e `resumirSincronizacao`
(mensagem única para o resultado de várias conexões).

### `carregarPagina.js`

Embrulha o `import()` das rotas. Falhou: atualiza o service worker e recarrega, no máximo uma vez por
minuto; sem internet ou na segunda falha, lança o erro para o `ErrorBoundary`.

### `transaction.js`

`normalizeTransaction` e `dataCivil`. **Data sem hora vem como meia-noite UTC**: usar
`dataCivil`, porque `new Date()` no fuso do Brasil mostraria o dia anterior.

### `relatorioCalc.js`

Cálculos e formatação usados na página Relatórios.

| Export | Descrição |
|--------|-----------|
| `formatCurrencyBRL(value)` | Formata em R$ arredondando antes |
| `formatCompactCurrency(value)` | Ex: `R$ 12,5k` |
| `getCurrentMonthKey()` | "YYYY-MM" do mês atual |
| `shiftMonthKey(monthKey, offset)` | Desloca N meses |
| `getDefaultReportRange()` | `{ inicio, fim }` — últimos 6 meses |
| `listMonthsBetween(inicio, fim)` | Array "YYYY-MM" no intervalo |
| `processarMeses(transacoes, inicio, fim, semDados?)` | Array com receita, despesa, saldo, variações %; `semDados` são os meses que não carregaram, que ficam fora |
| `listarNomesDeMeses(meses)` | "janeiro de 2026 e março de 2026" |

`processarMeses` retorna objetos com:
`{ mes, label, labelCompleto, receita, despesa, saldo, saldoAcumulado, varReceita, varDespesa, mesAnteriorLabel }`

O mês de cada transação é a `competencia`; a data só serve de reserva. Parcela tem a data da
compra e pertence ao mês da cobrança. `saldoAcumulado` é resultado acumulado, não saldo de conta.

### `geminiParser.js`

Parser de extratos bancários via IA com fallback multi-provider.

| Export | Descrição |
|--------|-----------|
| `parseBankStatement(texto, apiKey?)` | Sanitiza, batcheia e chama Gemini → Groq → Mistral |
| `GEMINI_SYSTEM_PROMPT` | Prompt fixo do parser |

Fluxo: sanitização → ≤ 60 linhas = 1 chamada / > 60 = chunks de 50 com 6 s de delay.
Erro 429: aguarda 15 s, 1 retry. Falha final: mensagem amigável.

**Corte de seção (Santander).** `construirBlocosTransacao` para de coletar ao encontrar,
**depois** que a movimentação começou (há ao menos um bloco), um cabeçalho de seção
secundária do Extrato Consolidado: `Saldos por Período`, `Compras com Cartão`,
`Comprovantes de Pagamento`, `Índices Econômicos` ou o rodapé legal `Se você não tem
Limite…` (`SECTION_STOP_PATTERNS`). Sem isso, com a extração legível, o parser local
varria o saldo diário, as cópias das compras no cartão e os índices (CDI/IPCA) como se
fossem transações — dezenas de duplicatas e ruídos. A guarda "só após o 1º bloco" evita
casar com o `Compras com Cartão de Débito` que aparece no Resumo, no topo do extrato.
Vale para o caminho de IA também (reusa `construirBlocosTransacao` via `compactarTextoParaIA`).
No **Extrato de Conta Corrente** do Santander (outro layout), o corte é a tabela
`Data Saldo (R$)`, que abre o fechamento: sem ele, o saldo anterior e o saldo da conta
viravam duas receitas fantasmas por extrato.
Suíte em `bankStatementParser.test.js`.

### `pdfExtractor.js`

| Export | Descrição |
|--------|-----------|
| `extractTextFromPdf(file)` | Lê PDF via pdfjs-dist (CDN worker), retorna texto |
| `montarTextoDaPagina(items)` | Remonta o texto de uma página a partir dos itens do pdfjs (exportado só para teste) |

Preserva quebras de linha pela posição Y dos itens da página. **O espaço entre
fragmentos é decidido pelo gap horizontal, não por `join(' ')`.** Alguns PDFs (ex.:
Extrato Consolidado Inteligente do Santander) emitem **um fragmento por glifo**;
juntar com espaço fixo quebrava `01/09` em `01 / 09` e `19,96-` em `19 , 96 -`, e
**nenhum** regex do `bankStatementParser` casava — a importação devolvia 0 transações.
A regra: insere espaço só quando `item.x − fimDoAnterior > tamanhoFonte × 0.1`
(`SPACE_GAP_RATIO`). Dentro de uma palavra/número o gap é ~0; entre palavras é ≥ ~0.2em.
Vale para PDFs de fragmento-por-palavra também (colunas distantes → um espaço só).
Suíte em `pdfExtractor.test.js`. `isEvalSupported: false` é obrigatório nesta versão do leitor (CVE-2024-4367); travado em `pdfExtractor.seguranca.test.js`.

### `erroImportacao.js`

| Export | Descrição |
|--------|-----------|
| `mensagemErroImportacao(err, padrao)` | Motivo do backend (`{ erro }`) → aviso de servidor inacessível → `message` local → `padrao` |

Usado por `ImportarExtrato` na leitura e na confirmação. Nunca exibir a `message` do
axios quando houve resposta HTTP: ela esconde o motivo real. Suíte em `erroImportacao.test.js`.

### `categorizador.js`

| Export | Descrição |
|--------|-----------|
| `CATEGORIAS_IMPORTACAO` | Array de categorias disponíveis no modal de importação |
| `sugerirCategoria(descricao)` | Sugere categoria por termos no começo de palavra (termo de até 6 letras exige a palavra inteira). "Mercado Pago" é ignorado antes de casar: é meio de pagamento, não mercado. Mesmas regras de `back/src/utils/categorizador.js` |
| `gerarChaveTransacao({data, valor, descricao})` | Chave de deduplicação |
| `prepararTransacoesImportadas(transacoes)` | Normaliza + sugere categoria + `incluir: true` |

### `aportes.js`

Regra de aporte derivada do **ledger** — fonte única no frontend. Todo consumidor que
precise saber "quanto foi aportado" tem de passar por aqui.

| Export | Descrição |
|--------|-----------|
| `CATEGORIA_INVESTIMENTO` | `'Investimentos'` — categoria que marca a transação como aporte |
| `MESES_EVOLUCAO` | Tamanho padrão da janela do gráfico (6) |
| `contribuicaoAporte(tx)` | Sinal pela direção: saída → `+valor`, entrada → `−valor` (formato antigo: `despesa`/`receita`); 0 sem direção, em outra categoria ou soft-deletada |
| `somarAportes(transacoes)` | Aporte líquido de uma competência (depósitos − saques) |
| `competenciasRecentes(competenciaFinal, n)` | Janela `"YYYY-MM"` em ordem cronológica |
| `rotularCompetencia(competencia)` | `'2026-08'` → `'ago 26'` (tira ponto e ` de ` do ICU) |
| `derivarEvolucaoAportes(serie, patrimonioAtual)` | Série `{ mes, aporte, patrimonio }` do gráfico |
| `variacaoPercentual(atual, anterior)` | Variação %; `null` sem base de comparação (evita "+∞%") |
| `variacaoUltimoMes(serie)` | Variação do último ponto contra o anterior |
| `sequenciaDeAportes(serie)` | `{ meses, saturada, emRisco, incompleta }` — meses seguidos aportando; `incompleta` quando parou num mês que não carregou |

**`variacaoPercentual` é compartilhada de propósito**: o `EvolucaoPatrimonialChart` e o hero
de `InvestimentosKpis` exibem a MESMA variação. Ela era função local do gráfico; o hero
reimplementar seria como as duas leituras passariam a divergir.

`sequenciaDeAportes` conta de trás para frente a partir do mês mais recente. Se o mês corrente
ainda não teve aporte, a sequência anterior **não** é zerada — vem com `emRisco: true`, porque
o mês em curso ainda pode receber aporte (zerar no dia 1º puniria quem está em dia). Satura
(`saturada: true`) quando consome toda a janela: o ledger só traz 6 meses, então a UI mostra
"6+". Sequência real mais longa exige endpoint dedicado no backend — **não** N requests no
cliente.

**Por que existe**: aporte **nunca** se deriva de metadado do ativo. `Investment.mesInicio`
é o mês de *criação* do ativo, não do aporte — usá-lo faz aporte em ativo antigo sumir.
Lançamento antigo vinculado a cofrinho continua contando como aporte. Espelha `contribuicao`
(`utils/lancamentos.js`) do backend, então as duas pontas somam com o mesmo sinal.

`derivarEvolucaoAportes` reconstrói o patrimônio **de trás para frente** a partir do
patrimônio atual (`patrimônio do mês anterior = patrimônio do mês − aporte do mês`), de
modo que o último ponto sempre bate com o KPI. Nunca produz patrimônio negativo. Para no mês que não
carregou (`aporte: null`).

## Regras

- **Funções puras** — nenhum import de React, nenhuma chamada de hook aqui.
- **Nunca exibir floats sem arredondar** — usar `Math.round(v * 100) / 100`
  ou `formatCurrencyBRL` antes de exibir qualquer valor monetário.
- `parseBankStatement` é caro (chamada de API) — não chamar por transação
  individual, sempre passar o texto completo do extrato.
- `gerarChaveTransacao` normaliza acentos e ignora case para deduplicação —
  não reimplementar esta lógica em outros lugares.
