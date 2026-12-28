# components/

Responsabilidade: componentes React reutilizáveis fora do escopo de uma única página.

## `base/`: o sistema visual em componentes

Tokens e regras em `styles/CLAUDE.md`. Tela nova usa estes; não criar botão, janela ou aviso próprio.

| Componente | Uso |
|---|---|
| `Casca` `{ titulo }` | moldura da tela: navegação, largura (`LARGURA`, a mesma do menu), título da aba |
| `Navegacao` | única navegação, com o "Lançar" (funciona em qualquer tela; com `?mes=` sugere uma data dele). Topo no computador, barra inferior até 760 px. Tela nova entra em `PRINCIPAIS` (as três da barra do celular) ou `DEMAIS` (dentro do "Mais"; com `topo`, também na barra do computador) |
| `Botao` `$variante` | `principal` (uma por tela), `contorno` (padrão), `texto`, `perigo` (só excluir). `BotaoIcone` exige `aria-label` |
| `Segmento` `{ rotulo, opcoes, valor, aoMudar }` | uma entre poucas opções à vista (`aria-pressed`) |
| `Campo` `{ rotulo, dica, erro }` | liga rótulo, dica e erro ao controle filho |
| `Marcar` | caixa de marcar com o texto ao lado: o filho é um `<input type="checkbox">` e o rótulo |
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
| `QuantoResta` | quanto ainda dá para gastar, por dia, e a barra do limite: pago por pessoa, previsto hachurado, livre. Embaixo, quanto sobra reservando as contas do mural: **não muda o número principal** |
| `Encontro` | os dois círculos em escala, com a casa na interseção (geometria em `utils/encontro`) e a legenda com valores. Sozinho, o segundo círculo é o convite |
| `ParaOndeFoi` | categorias em blocos ou linhas (`eu.formato`); cada uma abre Lançamentos já filtrado |
| `SaldosEFaturas` | dinheiro nas contas e faturas a pagar, **nunca somados**; o que já foi pago da fatura; atualização do banco e falha por banco |
| `BancoParado` | perto do número principal: de quem é o banco sem novidade há 2 dias ou mais, e quem resolve |
| `LimitesDoMes` | limite único do mês e limites por categoria; `combinarLimites` preserva o que não aparece, e só vai para o servidor o que mudou |
| `SeletorDeMes` | setas e lista; mês à frente só quando já tem parcela a vencer |

## `lancamentos/`

| Componente | O que faz |
|---|---|
| `LinhaLancamento` | uma linha, na cor da dona. Com 1000 px ou mais de lista, vira tabela, com a conta em coluna própria. `acoes` são só da dona; `false` mantém a coluna vazia para alinhar com as outras |
| `ListaPorDia` | agrupa por dia; é o `container` que diz à linha quanto espaço há; `acoesDe(lancamento)` decide as ações |
| `DialogoCategoria` | troca em dois toques; na linha da outra pessoa explica o que ela permite |
| `NovoLancamento` | gasto, receita, devolução de um gasto (RP-20) ou aporte. Aporte exige destino (RW-1) |
| `Repetidos` | "Parece repetido": o que foi lançado e também chegou pelo banco (RP-21). Só a dona vê os botões |
| `EditarLancamento` | envia **só os campos alterados** (RP-7), pelas regras de `utils/edicaoTransacao`. O PATCH não aceita `investimentoRef`, e a janela diz isso |
| `ImportarExtrato` / `RevisarExtrato` / `LinhaDoExtrato` | escolher o PDF, conferir e gravar (`services/importacao`). O que parece já lançado, ou igual a outra linha do extrato, chega desmarcado e diz por quê; aporte sem destino bloqueia; com banco conectado, avisa que pode repetir |
| `CategoriasAprendidas` | regras "usar sempre para" da casa (EC-10), com esquecer |
| `OpcoesDeCategoria` | as `<option>` de categoria, iguais em todo formulário |

## `calendario/`

O mural de vencimentos. É lembrete (CV-1): nenhum destes soma em gasto. As contas ficam em `utils/vencimentos`.

| Componente | O que faz |
|---|---|
| `Folhinha` | o mês em semanas. No computador o nome aparece no dia; no celular, só a marca de cor. Um Tab só: as setas andam pelos dias, e cada dia diz por extenso o que tem |
| `Recado` | um vencimento, preso pela inicial de quem criou. Os dois marcam como pago; só a dona vê o lápis |
| `FormularioVencimento` | pôr, mudar e tirar. O que repete avisa que a mudança vale para todos os meses |
| `SeusAvisos` | e-mail ligado ou não e os aparelhos de quem está logado |
| `LigarIphone` | cria o endereço secreto, mostra **uma vez** e abre a assinatura no iPhone (`webcal:`). O valor fica escondido por padrão |

## `casa/`

| Componente | O que faz |
|---|---|
| `PainelDaPessoa` | contas e cartões de uma pessoa. Só a dona marca a conta como conjunta; `repetida` vira aviso |
| `Convite` | cria, mostra o link **uma única vez** e cancela |
| `ConectarBanco` / `FormularioDeChaves` | passo a passo do Meu Pluggy, cadastro, teste e remoção. O segredo sai da memória ao fechar e nunca é reexibido |
| `CorDaCasa` / `PainelDeCor` | a cor da casa (EC-14): as prontas e a livre, por quadro de cores, vermelho, verde e azul ou código. O site inteiro é a prévia |
| `BarraDaPrevia` | Cancelar e Salvar enquanto há uma cor em teste, em qualquer tela (`ProtectedRoute`). Abre espaço por `--folga-da-previa`: não cobre a navegação, as janelas nem o fim da página |
| `JeitoDeCadaUm` | cor e formato de quem está usando (EC-11). Com uma cor da casa, a escolha vira "Tom claro" ou "Tom escuro" |

## `entrada/`

Telas sem sessão. `Moldura { titulo }` (marca, fundo e título da aba) e `campos.jsx`: `CampoEmail`, `CampoSenha`
e `CampoCodigo`. `Rodape` agrupa os links do fim.

## `inicio/`: a página pública

| Arquivo | O que faz |
|---|---|
| `base` | tipografia da página, `Largura`, os botões `Cheio` e `Quieto` (sobre `Botao`), `Conta` (valor que conta até o final), `aoMexer` (resposta ao gesto) e `camada` (profundidade com o mouse) |
| `useCinema.js` | liga o movimento da página a partir de atributos no HTML; `useMovimento` diz se ela anima e se cabe a cena presa |
| `Topo` / `Rodape` | marca, Entrar e "Recebi um convite"; relógio da manhã à noite e as duas cores que se encontram no fim da página; o lembrete de que o cadastro é por convite |
| `Abertura` | a pergunta em letra grande, a mesa que se monta e, presa à rolagem, a cena em que as contas do casal se juntam (`useCenaPresa`, `Soma`) |
| `objetos`, `Discos`, `cenas` | os desenhos, em SVG: peças da mesa, os dois círculos com o encontro recortado, e os que acompanham cada trecho |
| `Conversa`, `ComoFunciona`, `MesNoPapel` | perguntas com resposta, do convite aos gastos, e o mês em um cupom |
| `CabeNoMes` | experimentar um gasto e ver quanto sobra, com a mesma conta da tela Mês (`cabeNoMes`, em `exemplo.js`). No celular (até 680 px), resultado, calendário e sugestões cabem juntos em uma tela, nessa ordem também no HTML (há teste): não pôr nada entre eles |
| `RegrasDaCasa` | o que cada um vê e controla. Cada frase é uma regra EC do servidor: mudou a regra, muda o texto |
| `Chamada` | Entrar e a explicação do convite (`#convite`) |
| `exemplo.js` | o casal, os valores fictícios e as somas da página. Todo número sai daqui e fecha com os outros (há teste). Único lugar com nome de pessoa no código |

Nenhum link leva a `/register` (EC-12, há teste). Afirmação nova só com o código que a comprova; sem depoimento, número de
usuários ou preço.

**Movimento.** O CSS descreve sempre a página pronta; o JavaScript só acrescenta de onde cada peça vem. Se ele não rodar, ou
com movimento reduzido, tudo aparece no lugar.

- `data-cena="cover|entry|contain"` marca o trecho de rolagem; os filhos usam `data-entra` (nome em `ENTRADAS`), `data-conta`,
  `data-de` e `data-ate` (0 a 1). O elemento com `data-cena` **não pode se mover**: é ele que é medido. Perto do fim da página, use
  `entry`, porque `cover` nunca terminaria.
- `data-mexe` ganha `data-mexendo` por 1,1 s quando o mouse entra ou o dedo toca. `data-fundo` recebe `--mx`/`--my` do mouse.
- A cena presa é `position: sticky` com rolagem nativa: ninguém escuta `wheel` nem `touchmove` (há teste). Abaixo de 540 px de
  altura, ou sem movimento, a soma vira um bloco comum logo abaixo da mesa. A seção usa `overflow: clip`: `hidden` quebraria o
  `sticky` e a linha do tempo.
- Os `data-disco` precisam da mesma animação, no mesmo trecho: o miolo do encontro anda ao contrário do recorte.
- O leitor de tela tem o valor final desde o começo; o número que conta é `aria-hidden`.
- O vapor para sozinho em menos de 5 s (WCAG 2.2.2). Não há animação contínua.

## `assinaturas/`

| Componente | O que faz |
|---|---|
| `LinhaAssinatura` | dona, próxima cobrança por `dataCivil` e valor. Editar, pausar e excluir só na linha de quem está usando (EC-4) |
| `FormularioAssinatura` | nova ou edição. O serviço é reconhecido pelo nome digitado; não se escolhe de uma lista de marcas |

Os ícones são do sistema: nenhuma logo é buscada em site de terceiros.

## `ajustes/`: seções de Configurações

| Componente | O que faz |
|---|---|
| `ContaESenha` | conta aberta e o caminho para trocar a senha (e-mail vai no `state` da rota) |
| `Aparencia` | tema, por aparelho. A cor de cada pessoa fica em Nossa casa |
| `Exportar` | planilha e cópia completa (`utils/exportacao`). Mês que falha é nomeado e nenhum arquivo sai incompleto |
| `CategoriasDaCasa` / `FormularioCategoria` | criar; renomear e remover só para quem criou (`dona`) |
| `EscolherVisiveis` | quais categorias aparecem ao lançar, por pessoa e aparelho |

## `dashboard/`

Nome antigo, mantido para não mexer em quem importa: só `dashboardUtils.js` (categorias, orçamento, dinheiro e datas de
todas as telas).

## Subpastas com guia próprio

`relatorios/` e `investimentos/`.

## Regras

- Componentes aqui devem ser **agnósticos de página** — se só faz sentido em
  uma página, fica no arquivo da página mesmo.
- Estilização com **styled-components** e as variáveis de `styles/tokens`. Sem Tailwind, sem inline style exceto valores dinâmicos pontuais.
- Props booleanas de estilo devem ser transient (`$aberto`, `$ativo`).
- **Durações e curvas de animação vêm de `motion/tokens`** (`DUR_CSS`/`EASE_CSS`). Não escrever tempo solto em componente novo.
- Transição CSS nova acompanha `@media (prefers-reduced-motion: reduce)` desligando-a.
- Nunca usar `window.alert` / `window.confirm`: usar `useAviso()` e `Dialogo`.
