# styles/

Responsabilidade: o sistema visual. `tokens.js` é a fonte única de cor, raio, espaço, tipografia e
sombra; `EstiloGlobal.jsx` publica tudo como variáveis CSS no `<html>`. Movimento fica em
`motion/tokens.js`; o reset, em `src/index.css`.

## Como funciona

Quatro escolhas independentes, cada uma num lugar:

| Escolha | Quem decide | Atributo no `<html>` | Muda |
|---|---|---|---|
| Tema: claro (padrão) ou escuro | `ThemeContext`, por aparelho | `data-tema` | neutros, sombra, versões das cores |
| Jeito: azul ou rosa | `EspacoContext`, guardado no servidor por pessoa (EC-11) | `data-jeito` | fundo, cor de ação, cantos |
| Cor da casa (EC-14): a original ou qualquer `#rrggbb` | `EspacoContext`, uma por casa | nenhum: `EstiloDaCasa` publica por cima | tudo, menos cantos, tipografia e o sentido de erro e acerto |
| Formato: linhas ou blocos | idem (`eu.formato`) | nenhum: o componente lê | como as categorias aparecem |

- **O jeito é de quem está usando; a cor da pessoa é dela para os dois.** `--acao` muda conforme quem
  entrou. O que identifica uma pessoa vem de `corDe(pessoa, tom)` (`utils/pessoas`), nunca de `--acao`.
- Se as duas escolherem a mesma cor, a segunda usa o tom 2, mais escuro. A inicial no `Avatar` e o nome
  na legenda garantem que a cor nunca é a única pista.
- **Nunca escrever nome de pessoa no código**: os nomes vêm dos membros (`useEspaco().pessoas`).

## Variáveis

- Superfícies: `--fundo` (página), `--superficie` (painel, campo), `--trilho` (fundo de barra), `--linha`
  (divisória), `--contorno` (borda de campo, 3:1), `--veu`, `--sombra` (só no que flutua).
- Texto: `--titulo`, `--texto`, `--apagado` (o mais claro permitido para texto).
- Ação e estado: `--acao`, `--acao-texto` (sobre `--acao`), `--acao-suave`, `--positivo`, `--negativo`.
- Mistura, a terceira cor: `--mistura` (preenchimento em degradê, com `--tinta` por cima) e `--mistura-fina`
  (traço ou ponto, metade azul e metade rosa). São as duas cores **lado a lado**, com um respiro pérola no meio:
  fundidas direto virariam roxo, que não existe neste sistema (há teste). É igual para os dois e não é de ninguém.
  Marca só: a ação principal do app (Lançar), a tela atual, o que está sob o mouse, o que é de hoje, o valor por dia e o
  encontro dos dois. `--marca-texto` é a versão para atrás de letra e `--luz`, o brilho neutro sob o mouse. São imagens de fundo: não servem para `color`, `border-color` nem `box-shadow`.
- Pessoas: `--p-<azul|rosa|azul2|rosa2>-<vivo|suave|fundo|forte|texto|linha>` e `--casa` (cinza neutro, a série da casa em gráficos). `vivo` é o tom bebê
  de círculo, avatar e barra, nos dois temas, com letra em `--tinta`; `suave` preenche área grande sob texto do tema, `fundo` é painel, `forte` é marca fina, `texto` é texto sobre `fundo`.
- Cantos: `--raio-menor`, `--raio`, `--raio-maior`. Espaço: `--e1` a `--e8` (4, 8, 12, 16, 24, 32, 44, 56 px).
- Tipografia: `--f-titulo` (Outfit: títulos e valores), `--f-texto` (Nunito); `--t-mini` 14, `--t-corpo` 16,
  `--t-destaque` 18, `--t-h2` 22, `--t-h1` 32, `--t-livre` 76. **Nada menor que 14 px**, salvo o rótulo da barra inferior.

## Ícone (`icone.js`)

Dois "V", um de cada pessoa, que juntos formam o W. `iconeDaAba(paleta)` desenha o da aba: `EstiloDaCasa` o troca pela cor da casa, e
dentro do SVG há uma versão para aba clara e outra para escura (quem decide é o aparelho). Sem cor, é igual a `public/favicon.svg`,
e o teste confere. Os do celular são PNGs do mesmo desenho sobre um fundo claro: `apple-touch-icon` (iPhone, em `index.html`),
`icon-192`, `icon-512` e `icon-maskable-512` (Android, no manifesto em `vite.config.js`). **Não mudam com a cor**: o aparelho guarda o
ícone ao instalar. Mudou o desenho, refazer os PNGs.

## Cor da casa (`paleta.js` e `EstiloDaCasa.jsx`)

- `paletaDaCasa(cor)` devolve as **mesmas variáveis** dos tokens, nos dois temas. Sem cor escolhida não publica nada, e o site é o
  original, sem um pixel de diferença. Variável de cor nova em `tokens.js` precisa entrar também em `paleta.js`.
- A claridade de cada superfície e de cada tom é fixa; só o matiz vem da cor. Por isso o contraste vale para qualquer uma, e
  `paleta.test.js` confere mais de 1.700, inclusive preto, branco, cinza e neon.
- **Cada pessoa é um tom**, claro ou escuro (`TOM_NA_CASA`, em `utils/pessoas`), nas mesmas variáveis `--p-*`. É a claridade que separa
  as duas, para valer também para quem não distingue cores.
- Erro continua vermelho e acerto continua verde. Se a casa for quase da mesma cor, entra o tom que mais se afasta dela.
- Variáveis de apoio: `--clarao-*` (topo das telas), `--brilho-*` (sombra do Lançar e faixa do aviso). Usar essas, e não `--p-azul-*` ou
  `--p-rosa-*`, quando a cor é de enfeite e não de uma pessoa.
- Cores prontas em `CORES_DA_CASA` (`tokens.js`): nenhuma amarela nem roxa (há teste). A livre pode ser qualquer uma.

## Página pública (`PUBLICO` e `EstiloPublico.jsx`)

- `PUBLICO.claro` traz os beges de quem ainda não entrou: fundo, superfície, `--areia` (faixa e mesa), trilho, linha, contorno,
  a ação na cor do título e as cores de café e de folha, só da ilustração. Exceção à regra do par no escuro: a página é sempre clara.
- `EstiloPublico` é montado só na rota `/`, para visitante. Enquanto está na tela, vence tema e jeito no `<html>` (fundo ao puxar,
  `color-scheme`, rolagem, foco). Não toca em `data-tema` nem no `localStorage`. `NEUTROS` e `JEITOS` não mudam.
- Em aparelho que já viu uma cor da casa, os degraus do bege são refeitos nessa cor (`paletaPublica`). Café, madeira e folha ficam na
  cor natural.
- `--apagado` não vai sobre `vivo` (4,2:1), e bege novo não pode puxar para o amarelo (há teste).

## Regras

- O escuro original é grafite neutro nos dois jeitos: a cor vem das pessoas, da ação e da mistura, nunca do fundo.
- Cor nova só em `tokens.js`, com o par no escuro e em `paleta.js`. `coresNoLugar.test.js` acusa cor escrita em tela ou componente. `tokens.test.js` mede o contraste AA de todas as
  combinações: texto 4,5:1; contorno e marca 3:1. As cores das pessoas passaram no validador de
  daltonismo nos dois temas; ao mexer nelas, validar de novo.
- Texto usa tinta de texto, não a cor da pessoa. A cor fica na marca ao lado.
- Larguras (`tokens.js`): `CELULAR` 760 px (barra inferior, uma coluna), `LARGO` 1040 px (Nossa casa, Investimentos e Relatórios no
  topo) e `AMPLO` 1600 px (monitor de mesa: cabe mais uma coluna).
- **O site usa a tela toda.** Menu e conteúdo têm a mesma `LARGURA` (até 1888 px, com margem que cresce junto). Espaço que sobra vira
  coluna, nunca texto nem cartão esticado: parágrafo segue com `max-width` em `ch`. A página pública tem largura própria.
- Lista que aparece larga numa tela e estreita em outra se arruma por `@container`, e não pela tela (`lancamentos/ListaPorDia`).
- Alvo de toque: 44 px. Animar só `transform` e `opacity`; barra é `scaleX`.
- Resposta ao mouse e ao toque vem de `motion/efeitos.js` (`onda`, `linhaViva`, `comMouse`); não recriar por tela.
  Dentro de painel colorido, a linha acesa usa `--realce`, que o `Painel` define.
- Não usar Tailwind. Props de estilo são transientes (`$aberto`).
- Os nomes antigos (`--dash-*`, `--rel-*`, `--cfg-*`, `--btn-*`) e o `AppContainer` não existem mais: o tema chega só por estas
  variáveis, sem `isDark` no componente.
