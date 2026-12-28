# pages/

Responsabilidade: páginas completas — gerenciam estado local, fazem fetch e
compõem componentes.

## Arquivos

### `Inicio.jsx` (`/`, só para quem não entrou)

A página pública. Quem já entrou vai direto ao Mês, sem vê-la (`ForaDaSessao`, em `App.jsx`). Só leva a `/login` e à
explicação do convite: **nenhum caminho para cadastro aberto** (EC-12). Não chama o servidor. Blocos em
`components/inicio`; cores em `styles/EstiloPublico`, sempre claras: bege, ou a cor da casa guardada no aparelho. A rolagem conta um dia da casa, da mesa do café à janela à
noite (`useCinema`, ver `components/CLAUDE.md`); com movimento reduzido, a mesma página aparece parada e na ordem.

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

Lista por dia, com busca e filtros por natureza (saídas ou entradas), pessoa, categoria e conta, que vêm e ficam no
endereço (a tela Mês abre já filtrada). **Saídas** é gasto, com a devolução que o abate, então a soma é a despesa do mês;
transferência, inclusive o pagamento de fatura de cartão conectado, só aparece em Tudo. Trocar a categoria vale para qualquer lançamento; editar e excluir só aparecem nos próprios. Também
abriga a importação de PDF e as categorias aprendidas.

### `Calendario.jsx` (`/calendario`)

O que vence e quando: a folhinha do mês, o mural de vencimentos da casa e os avisos de quem está logado. Blocos em
`components/calendario`, contas em `utils/vencimentos`.

- O mês fica em `?mes=`; tocar em um dia filtra o mural e já sugere a data do próximo recado.
- **Assinaturas e faturas** aparecem à parte ("Também vai cair"), nunca somadas ao que falta pagar nem com aviso próprio.
- Vencimento sem valor é contado à parte, nunca como zero. O mês atual traz também o que ficou em aberto há até 31 dias.
- Se só assinaturas ou contas falharem, o mural continua e a tela diz o que faltou. Falha ao marcar nunca aparece como pago.

### `Casa.jsx` (`/casa`, "Nossa casa")

Quem está na casa, contas e cartões de cada um, convite, conexão com o banco, a cor da casa (EC-14), o jeito de cada um e sair da casa
(EC-13, com o efeito explicado antes). Blocos em `components/casa`.

### `AceitarConvite.jsx` (`/convite`)

Rota aberta, sem login obrigatório. O token chega em `#`, sai do endereço ao ser lido (`utils/convite`) e a página
mostra quem convidou **antes** de qualquer confirmação. Sem login, a pessoa entra ou se cadastra e volta para cá.

### `Assinaturas.jsx` (`/assinaturas`)

Quanto custa por mês (anual dividido por 12), por pessoa, e a lista de ativas e paradas. Só acompanhamento: a
cobrança chega pelo banco (RP-14). A dona aparece em cada linha e só ela edita, pausa ou exclui. Pausada sai do
total e do que ainda vai cair em Mês. Excluir só tira da lista depois de o servidor confirmar.

### `Investimentos.jsx` (`/investimentos`)

Quanto a casa tem investido, de quem é cada ativo, a meta do mês de quem está usando e os aportes por mês. Blocos em
`components/investimentos`.

- **Falha:** ativos, meta e aportes carregam cada um por si. O que nunca carregou não aparece (nem patrimônio zero, nem
  "informe a renda"), e o aviso oferece tentar de novo.
- **A outra pessoa vê, mas só a dona edita.** O filtro por pessoa vale também para os aportes; a meta só aparece para a
  própria.
- Suíte: `Investimentos.test.jsx`, só com o HTTP simulado. `constants/investimentos` é um mock mutável, para o aporte em
  ativo continuar coberto com a pausa desligada.

### `Relatorios.jsx` (`/relatorios`)

Quanto gastamos, em quê e quem, em 3, 6 ou 12 meses. Contas em `utils/relatorio`, blocos em
`components/relatorios`. Escolher um mês no gráfico troca o período por ele e o compara com o anterior.

- Mês que não carregou é nomeado, aparece como "Não carregou" e fica fora de totais, média e comparação.
- A lista começa no primeiro mês com lançamento. Não há mês futuro: só teria parcela a vencer.
- Lê `/contas` para saber o que é conta conjunta; se falhar, avisa que a divisão está incompleta.
- Não exporta (Configurações) nem mostra aportes (Investimentos).

### `Configuracoes.jsx`
- Quatro painéis de `components/ajustes`: conta e senha, aparência, baixar os dados e categorias. O que é de outra tela não
  se repete: limites em Mês; cor, formato, bancos, convite e sair da casa em Nossa casa.
- **Categorias da casa**: só quem criou renomeia ou remove, como no servidor. Remover leva os lançamentos para `Outros`.
- **Baixar os dados** é o único lugar de exportação (Relatórios aponta para `#exportar`). Não oferece mês futuro e não gera
  arquivo se algum mês ou parte falhar. Na cópia, o limite único do mês sai em `limiteDoMes`, fora de `metas`.

### `Login.jsx`, `Register.jsx`, `VerifyEmail.jsx`, `ForgotPassword.jsx`

Telas de fora do app, montadas com `components/entrada` (`Moldura` e os campos de e-mail, senha e código).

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
- **A partir de 1600 px (`AMPLO`) cada tela ganha uma coluna**, com a mesma ordem de leitura do código: Mês sobe contas e faturas para
  o lado do resumo; Lançamentos prende os filtros à esquerda; Calendário põe o mural em duas colunas; Nossa casa, uma pilha de cartões
  debaixo de cada pessoa. Entre 760 e 1600 px, o desenho de sempre.
- **Toda página de dentro começa por `<Casca titulo="...">`** (`components/base`): navegação, largura e título da
  aba. Nenhuma página tem menu próprio.
- **Do Dashboard antigo:** lançar virou o botão "Lançar" de qualquer tela; importar, em Lançamentos; metas, no
  limite da tela Mês; assinaturas, em `/assinaturas`; patrimônio, meta e aporte, em Investimentos. Registrar aporte
  é um novo lançamento com a categoria Investimentos. `/dashboard` redireciona para `/mes`.
- `competenciaHoje()` retorna o mês atual em "YYYY-MM" — usar sempre que precisar
  do mês padrão sem depender de estado.
- Não há mais saldo encadeado entre meses. Mutação chama `limparExtratos()`, e as telas abertas recarregam.
