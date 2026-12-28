# utils/

Responsabilidade: funções puras e helpers sem estado React.

## Arquivos

### `movimentos.js`

**Regra única de como uma transação conta no mês (RP-9 e RP-20).** Nenhuma tela deduz "se não é
receita, é despesa": é assim que transferência vira gasto.

| Export | Descrição |
|--------|-----------|
| `ehReceita` / `ehDespesa` / `ehTransferencia` | Teste do `tipo` |
| `ehEstorno(tx)` | Despesa que entra: devolução de um gasto (RP-20), do cartão ou marcada pela pessoa |
| `TIPO_DEVOLUCAO` / `movimentoDoTipo(tipo)` | O tipo dos formulários e os campos que ele vira na API |
| `valorComoDespesa(tx)` | Peso nas despesas, **com sinal**: estorno abate. Toda soma de gasto usa esta função, nunca `tx.valor` |
| `direcaoDe(tx)` | `'entrada'`, `'saida'` ou `null`; dado antigo sem `direcao` deriva do tipo |
| `calcularTotais(txs)` | `{ receitas, despesas, resultado }`, sem transferências |
| `rotuloTipo(tx)` | Receita, Despesa, Devolução, Aporte, Resgate, Transferência enviada/recebida |
| `CATEGORIA_TRANSFERENCIA` | `'Transferência'` |

### `mes.js`

As contas da tela Mês, todas puras.

| Export | Regra |
|--------|-------|
| `limiteDaCasa(limites)` | O limite único do mês; sem ele, a soma dos limites por categoria; `null` sem nenhum |
| `assinaturasPrevistas(...)` | Ativas que ainda vão cair **neste** mês, nunca antes de `cobra_desde`. A que já caiu (pelo nome com valor próximo, ou por valor igual a até 5 dias) sai da lista, e cada lançamento paga uma assinatura só. Nome curto casa só como palavra inteira ("Max" não é "Maxi") |
| `reservarMural(...)` | O que sobra guardando as contas do mural ainda não pagas até o fim do mês. Lembrete não vira gasto (CV-1) |
| `quantoDaParaGastar(...)` | `limite − gasto − previsto`; `porDia` arredonda para baixo e só existe no mês atual com sobra |
| `montarEhDaCasa(contas)` | **É da casa:** gasto fixo, categoria `Casa` e tudo que sai de conta conjunta. A tela explica isso em uma frase |
| `montarEhDe(pessoaId, contas)` | Filtro por pessoa; conta conjunta é das duas (EC-5) |
| `dividirGastos(...)` | `{ total, casa, so, pago }`; casa + `so` de cada uma é sempre o total |
| `montarCategorias(...)` | Uma linha por categoria; oculta vai para "Outras categorias", para a soma continuar fechando |
| `opcoesDeMes`, `nomeDoMes`, `somarMeses`, `fraseDoMes` | Navegação entre meses e a frase principal |

Com filtro por pessoa, a tela não compara com o limite: ele é da casa.

### `assinaturas.js`

As datas de cobrança são de `vencimentos.cobrancasEntre`. `resumirAssinaturas` (por mês, por ano e por pessoa, só ativas), `custoPorMes` (anual / 12), `categoriaPeloNome` e
`tipoDoServico`.

### `vencimentos.js`

O calendário inteiro em funções puras: `ocorrencias` (dias em que cai, CV-3), `recadosDoMes`, `resumirMural` (falta pagar, com
os sem valor à parte), `tambemCaem` (assinaturas e faturas), `semanasDoMes`, `quandoVence` e `descreverAvisos`.
**`ocorrencias` tem uma gêmea em `back/src/utils/vencimentos.js`**, que decide e-mail e iPhone: as duas mudam juntas, e as suítes
usam os mesmos casos.

### `dinheiro.js`

`lerReais` (texto → número, com **ponto de milhar**: "7.000" são sete mil), `paraCampo` e `erroDeValor`. Todo campo de valor usa
`components/base/Dinheiro`, que é texto com teclado de número: `type="number"` lia "7.000" como 7.

### `sessao.js`

A entrada guardada no aparelho: `lerSessao`, `guardarSessao`, `apagarSessao`, `tokenVencido` e `aoPerderSessao`. Fica fora de
`services/api` porque as telas também a usam, e os testes trocam aquele módulo inteiro.

### `encontro.js`

`montarCirculos({ a, b, casa })`: posição e raio dos dois círculos. Área de cada um = só dela + casa; área da
interseção = casa.

### `pessoas.js`

`montarPessoas(membros)` (nome curto, inicial e `tom`) e `corDe(pessoa, tom)`. Mesma cor nas duas: a segunda usa o tom 2.
`TOM_NA_CASA` diz, com uma cor da casa, qual dos dois tons dela é de quem (EC-14).

### `cor.js`
**Tem uma gêmea em `back/src/utils/cor.js`**, e `styles/paleta.js` tem outra, `coresDoEmail.js`: é o que põe a cor da casa no e-mail.
Mudou a conta ou um token claro aqui, muda lá; a suíte do back compara as duas.


Contas de cor puras: `normalizarCor` (única porta de entrada de uma cor de fora: o que não for `#rrggbb` vira `null`), `contraste`,
`garantirContraste` (muda só a claridade, e só o que falta) e as conversões do painel. Quem monta o site é `styles/paleta`.

### `lancamentos.js`

`agruparPorDia`, `filtrarLancamentos` (busca sem acento, natureza, pessoa, categoria, conta), `valorComSinal`, `notaDoTipo`
e as datas por extenso.

### `convite.js`

O token do convite vem no fragmento (`/convite#token`), que o navegador não envia ao servidor. `receberConvite`
guarda na aba (`sessionStorage`); a página limpa o endereço na mesma hora. `destinoAposEntrar` leva ao convite
pendente depois do login ou à rota pedida.

### `edicaoTransacao.js`

Regras do modal de edição: `tiposPermitidos` (o sentido do dinheiro de lançamento do banco é
fixo), `aplicarTipo`/`aplicarCategoria` (tipo e categoria se acompanham, RP-10) e
`montarAlteracoes` (só os campos que mudaram, RP-7). O que entrou pode ser devolução de um gasto; no cartão, nunca receita.

### `duplicatas.js`

`marcarDuplicatas(doPdf, jaLancadas, chavesImportadas)`: dia, valor e direção iguais, contando um para um
contra lançamentos de qualquer origem. Dois cafés de mesmo valor no dia, com um já lançado, marcam um só. Linha igual a outra do
mesmo arquivo também vem desmarcada, com outro motivo em `avisoDuplicata`.

### `contas.js`

`bancosParados` (2 dias ou mais sem novidade), `rotuloConta` ("Nome ••1234"), `separarContas`, `resumirContas` (disponível e faturas, sem somar os dois), `formatarMomento` e `resumirSincronizacao`
(mensagem única para o resultado de várias conexões).

### `carregarPagina.js`

Embrulha o `import()` das rotas. Falhou: atualiza o service worker e recarrega, no máximo uma vez por
minuto; sem internet ou na segunda falha, lança o erro para o `ErrorBoundary`.

### `transaction.js`

`dataCivil`. **Data sem hora vem como meia-noite UTC**: usar
`dataCivil`, porque `new Date()` no fuso do Brasil mostraria o dia anterior.

### `exportacao.js`

`mesesEntre`, `montarCsv` e `montarCopia`: o conteúdo dos arquivos de Configurações. Descrição que parece fórmula sai como
texto; o limite do mês sai em `limiteDoMes`, fora de `metas`.

### `relatorio.js`

| Export | Regra |
|--------|-------|
| `montarRelatorio(...)` | `{ linhas, total, media }`. Usa `dividirGastos` e `montarCategorias` de `mes.js`: Relatórios e Mês nunca dão números diferentes. Mês sem dados fica fora de tudo |
| `comparar(agora, antes)` | `{ valor, percentual }`; percentual `null` sobre base zero ou negativa |
| `mesesAte`, `listarNomesDeMeses` | Meses do período e nomes para frase (`somarMeses` é de `mes.js`) |
| `valorCurto`, `marcasDoEixo` | "R$ 1,2 mil" e marcas redondas. Só para eixo e topo de coluna |

### `bankStatementParser.js`

Lê o texto do extrato: primeiro o parser local; a IA só entra quando ele não reconhece o suficiente.

| Export | Descrição |
|--------|-----------|
| `parseBankStatement(texto)` | Parser local e, se preciso, Gemini → Groq → Mistral, sempre pelo proxy `/api/ai/*` |

Fluxo da IA: até 120 linhas = 1 chamada; acima disso, lotes de 90 (no Gemini, 600 ms entre eles).
Gemini com 503 tenta mais uma vez; qualquer outra falha passa ao próximo. Se todos falharem, vale o que o parser
local achou; sem nada, mensagem amigável.

**Compras iguais no mesmo dia são duas.** O parser não tira linha repetida: quem aponta é `marcarDuplicatas`, e a pessoa decide.

**Ano.** Extrato que escreve só "28/12" e "03/01" passa por `descobrirAnos`: na virada, cada mês fica no seu ano. A referência é a
maior data completa do texto que não esteja no futuro. Vale também para a leitura por IA, que recebe só as linhas e não teria de onde
tirar o ano.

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

### `investimentos.js`

`resumirCarteira` (total, rendimento e por pessoa), `totalDoAtivo` (valor + rendimento bruto), `parteNaCarteira`,
`rendimentoLiquido` (só quando difere do bruto), `metaDoMes` e `nomeDoTipo`.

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
| `sequenciaDeAportes(serie)` | `{ meses, saturada, emRisco, incompleta }` — meses seguidos aportando; `incompleta` quando parou num mês que não carregou |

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

## Regras

- **Funções puras** — nenhum import de React, nenhuma chamada de hook aqui.
- **Nunca exibir floats sem arredondar** — usar `fmtCurrency` (`dashboardUtils`)
  antes de exibir qualquer valor monetário.
- `parseBankStatement` é caro (chamada de API) — não chamar por transação
  individual, sempre passar o texto completo do extrato.
- `gerarChaveTransacao` normaliza acentos e ignora case para deduplicação —
  não reimplementar esta lógica em outros lugares.
