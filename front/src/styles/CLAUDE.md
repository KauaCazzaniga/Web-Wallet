# styles/

Responsabilidade: o sistema visual. `tokens.js` é a fonte única de cor, raio, espaço, tipografia e
sombra; `EstiloGlobal.jsx` publica tudo como variáveis CSS no `<html>`. Movimento fica em
`motion/tokens.js`; o reset, em `src/index.css`.

## Como funciona

Três escolhas independentes, cada uma num lugar:

| Escolha | Quem decide | Atributo no `<html>` | Muda |
|---|---|---|---|
| Tema: claro (padrão) ou escuro | `ThemeContext`, por aparelho | `data-tema` | neutros, sombra, versões das cores |
| Jeito: azul ou rosa | `EspacoContext`, guardado no servidor por pessoa (EC-11) | `data-jeito` | fundo, cor de ação, cantos |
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
- Contraste: `--destaque` (amarelo sol), `--destaque-texto` (sobre ele), `--destaque-suave` (fundo claro),
  `--destaque-forte` (texto e marca fina). É a terceira cor, igual para os dois, e **não é de ninguém**. Marca só: a ação
  principal do app (Lançar), a tela e a linha em que a pessoa está, o que é de hoje, o que ainda vai cair, o encontro
  dos dois e o valor por dia. Não usar para pessoa, erro nem enfeite: se tudo destaca, nada destaca. Sobre branco o
  amarelo não tem 3:1; onde ele for a única pista, juntar traço de `--destaque-texto`, como na hachura.
- Pessoas: `--p-<azul|rosa|azul2|rosa2>-<suave|fundo|forte|texto|linha>` e `--casa` (a interseção). `suave` preenche
  área grande, `fundo` é painel, `forte` é marca fina, `texto` é texto sobre `fundo`.
- Cantos: `--raio-menor`, `--raio`, `--raio-maior`. Espaço: `--e1` a `--e8` (4, 8, 12, 16, 24, 32, 44, 56 px).
- Tipografia: `--f-titulo` (Outfit: títulos e valores), `--f-texto` (Nunito); `--t-mini` 14, `--t-corpo` 16,
  `--t-destaque` 18, `--t-h2` 22, `--t-h1` 32, `--t-livre` 76. **Nada menor que 14 px**, salvo o rótulo da barra inferior.

## Regras

- Cor nova só em `tokens.js`, com o par no escuro. `tokens.test.js` mede o contraste AA de todas as
  combinações: texto 4,5:1; contorno e marca 3:1. As cores das pessoas passaram no validador de
  daltonismo nos dois temas; ao mexer nelas, validar de novo.
- Texto usa tinta de texto, não a cor da pessoa. A cor fica na marca ao lado.
- Larguras: 760 px (barra inferior, uma coluna) e 1000 px (Investimentos e Relatórios no topo).
- Alvo de toque: 44 px. Animar só `transform` e `opacity`; barra é `scaleX`.
- Resposta ao mouse e ao toque vem de `motion/efeitos.js` (`onda`, `linhaViva`, `comMouse`); não recriar por tela.
  Dentro de painel colorido, a linha acesa usa `--realce`, que o `Painel` define.
- Tailwind está instalado e não é usado. Props de estilo são transientes (`$aberto`).

## Migrar uma tela antiga

1. A `Casca` já está em todas as telas. O que resta é o `AppContainer` dentro dela, só com as cores antigas.
2. Trocar `--dash-*`, `--rel-*` e `--cfg-*` pelas variáveis acima e apagar as declarações do `AppContainer`.
   `cssLegado()` já aponta `--dash-*` para os tokens fora dele: componente antigo funciona numa tela nova.
3. Trocar toast por `useAviso()`, modal por `Dialogo`, botões por `Botao`, blocos por `Painel`.
4. Linha que só leva a outra tela usa `Caminho` (`base/Lista`). Texto do tipo "passe o mouse" não serve no celular.
5. `isDark` e `$dark` deixam de ser necessários: o tema chega pelas variáveis.
