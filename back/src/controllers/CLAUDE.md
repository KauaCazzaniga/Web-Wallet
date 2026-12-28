# controllers/

Responsabilidade: lógica de negócio das rotas — recebe `req`/`res`, chama
modelos, retorna JSON.

## Arquivos

### `authController.js`
- `register` — `{ name, email, password, convite }`, **só com convite** (EC-12). Cria usuário (bcrypt na senha via
  pre-save do model User) + envia **código** de verificação por e-mail (não falha o cadastro se o e-mail não sair).
  Repetido em conta não verificada, grava nome e senha **junto** com o código novo, senão valeria a senha de quem
  cadastrou o e-mail antes. A resposta é a mesma (200) para conta nova, à espera do código, no teto de envios e já
  confirmada: quem convida escolhe o e-mail, então a diferença diria a ela quem tem conta
- **Teto de códigos (por conta)** — 5 envios em 24 h somando `register` e `resend-verification` (10 no `forgot-password`), e 5 tentativas
  por código. Os dois contadores são `findOneAndUpdate` com o limite no filtro, então requisições simultâneas
  não passam juntas
- `login` — valida credenciais e retorna JWT assinado com `JWT_SECRET`. Senha errada e e-mail sem conta respondem
  igual, com o mesmo trabalho de bcrypt; **403** com `needsVerification: true` se `emailVerified` false
- `verifyEmail` — `{ email, code }`: confirma o e-mail por código (limite de tentativas→429, `timingSafeEqual`). Conta já
  confirmada responde como código inválido, igual a e-mail sem conta
- `resendVerification` — `{ email }` (rate-limit): regenera e reenvia o código; resposta genérica (anti-enumeration)
- `forgotPassword` — gera **código de 6 dígitos**, salva o hash sha256 + expiração (15 min),
  zera `resetPasswordAttempts` e envia o código por e-mail (Resend). Resposta sempre genérica
  (anti-enumeration).
- `resetPassword` — recebe `{ email, code, newPassword }`; valida código (não expirado, dentro
  de 5 tentativas → senão `429`), confere o hash com `crypto.timingSafeEqual`, troca a senha e
  limpa token/expiração/tentativas. E-mail e código nunca vivem no frontend.

> Dependências de I/O do authController (`connectDB`, `emailService`) são CommonJS — ver a nota
> de testes no `CLAUDE.md` raiz: `vi.mock` não intercepta `require()` aqui; use o curto-circuito
> de `global.mongoose.conn` e a ponte CJS `authController.testdeps.js`.

### Espaço do casal (EC-1 a EC-14)

**Decisão (2026-12-26, aceita): o acesso é filtrado pelos IDs das pessoas do espaço, resolvidos no banco a cada
requisição. Nenhum documento ganha `espaco_id`.**

- **Motivo**: não exige migração em produção, onde há outros usuários; `wallets` é somente leitura (RP-0) e não
  poderia receber o campo; cada documento continua com a própria dona, que é quem pode excluir; desfazer o espaço
  ou voltar o código não exige volta de dados; e não há o risco de um `espaco_id` indefinido casar com todos os
  documentos antigos.
- **Alternativa recusada**: gravar `espaco_id` em cada documento. Uma consulta mais simples, ao custo de migração
  de todas as coleções, regravação quando o casal se forma ou se desfaz e um campo a mais para esquecer.
- **Custo aceito**: uma consulta indexada a mais por requisição e `$in` de até 2 IDs, coberto pelos índices que já
  começam por `usuario_id`.
- **Rever se** o espaço puder ter muitas pessoas ou alguém puder estar em mais de um.

| Regra | O que vale |
|-------|-----------|
| **EC-1** | Convite de uso único, 24 h, preso ao e-mail. Token de 32 bytes aparece uma vez, na resposta de quem convidou; no banco, só o sha256. Convite novo cancela o anterior. Aceitar exige login com o e-mail convidado e verificado. Quem não é o convidado recebe 403 sem saber o estado do convite |
| **EC-2** | Espaço lido no banco a cada requisição, nunca do corpo nem do token. Sem pessoa válida, 403; banco fora, 500 |
| **EC-3** | Leitura de lançamentos, contas, conexões, orçamento, ativos, cofrinhos e assinaturas passa por `utils/escopo`. Item devolve `usuario_id`. `?membro=` restringe a uma pessoa **do espaço** |
| **EC-4** | A outra pessoa troca a categoria de um lançamento e mais nada. Ativo, cofrinho e assinatura dela são só leitura (404 ao alterar). Aporte só em destino próprio |
| **EC-5** | Conta `conjunta` é "dos dois": conta e lançamentos dela aparecem no `?membro=` de ambos, e a soma dos dois filtros pode passar do total da casa. Só a dona marca, e só dentro de um espaço |
| **EC-6** | Um orçamento por casa: o de quem convidou (`membros[0]`). O da outra pessoa **continua gravado** e só vale enquanto o primeiro não tiver nenhum. Gravar limites, de qualquer das duas, grava no de `membros[0]` |
| **EC-7** | Credencial da Pluggy por pessoa, cifrada, conferida na Pluggy antes de gravar, nunca devolvida nem logada. Um item tem uma única dona (409). A dona do ambiente continua no ambiente. As duas veem a idade dos dados dos bancos da casa e **qualquer uma manda reler** (`acessosDaCasa`), sempre com a credencial da dona; chaves e códigos seguem só dela |
| **EC-8** | Pix entre as duas é transferência quando o documento da outra ponta é o da outra pessoa. Ver abaixo |
| **EC-9** | Uma sincronização por vez no espaço, porque a conciliação lê os lançamentos das duas. Trava atômica que expira em 5 min e é solta no `finally` |
| **EC-10** | Categoria aprendida: "usar sempre para <destinatário>". Vale para a casa, uma por destinatário e tipo. Ver abaixo |
| **EC-11** | O jeito de cada um (`cor` azul/rosa, `formato` linhas/blocos) fica no `User` e só a própria pessoa muda. Sem escolha gravada: azul/linhas para quem convidou, rosa/blocos para quem aceitou. Nunca decidir por nome |
| **EC-12** | Cadastro só com convite: token e e-mail do mesmo convite, em aberto. Não gasta o convite (quem gasta é o aceite). Toda recusa é o mesmo 403. O token vai no corpo e o log só leva `err.name` |
| **EC-13** | Sair do espaço: qualquer uma das duas, sem depender da outra, com efeito na requisição seguinte. Só o documento `Espaco` é apagado. Ver abaixo |
| **EC-14** | Uma cor por casa, `#rrggbb` ou `null` (a original), em `User.corDaCasa` de `membros[0]`, como o orçamento (EC-6). Qualquer uma das duas muda; vale a última escolha. O formato é conferido no Joi **e** no app, porque o valor vira CSS. Ao sair, a cor fica com quem convidou e a outra pessoa volta à que tinha. Suíte: `testes/espaco.cor.test.js` |

**EC-13 em detalhe** (`espacoService.sair`). Nada é apagado nem reescrito, porque todo documento já tem dona:
- o orçamento da casa é o de `membros[0]` (EC-6), então fica com quem convidou;
- `conjunta` continua gravada na conta, mas `contaController` só a devolve dentro de um espaço. Se as duas voltarem a
  dividir, a marca volta junto;
- Pix entre as duas que já virou transferência (EC-8) continua transferência; os novos voltam a ser receita e despesa;
- lançamento em categoria criada pela outra pessoa mantém o nome da categoria;
- repetir não é erro: na saída simultânea, a segunda encontra o espaço já desfeito e recebe a mesma resposta;
- uma sincronização que já estava em andamento termina com os membros que leu no começo.

Suíte de EC-12 e EC-13: `testes/espaco.entrada.test.js`, com o caminho inteiro da convidada.

### Calendário e avisos (CV-1 a CV-6)

`vencimentoController` (o mural) e `calendarioController` (avisos de cada pessoa, aparelhos e a tarefa diária) só traduzem
HTTP. As regras ficam em `services/vencimentoService`, `linkCalendarioService` e `avisosService`, sobre as funções puras de
`utils/vencimentos`, `utils/calendarioIcs` e `utils/emailAvisos`.

| Regra | O que vale |
|-------|-----------|
| **CV-1** | Vencimento é lembrete. Não cria lançamento, não entra em receitas, despesas, limite nem relatório, e marcar como pago não muda valor nenhum: o gasto de verdade chega pelo banco |
| **CV-2** | Os dois veem o mural. Só a dona edita e exclui: a outra pessoa recebe 403, um terceiro 404. Item criado é sempre de quem está logado. Até 200 por pessoa. Exclusão é `ativo: false` |
| **CV-3** | `unica`, `mensal` ou `anual`, contando sempre da **primeira** data: 31/01 cai em 28/02 e volta a 31/03; 29/02 cai em 28/02 nos anos comuns |
| **CV-4** | `pagos` guarda dia e quem marcou. Vale para aquele dia só; qualquer uma das duas marca e desmarca; marcar de novo mantém quem marcou primeiro. Escrita atômica (`$push`/`$pull`), para dois toques juntos não se apagarem |
| **CV-5** | Um e-mail por dia e por pessoa da casa, com tudo que está para avisar. Só para e-mail confirmado e quem não desligou (`User.avisosPorEmail`). Ver abaixo |
| **CV-6** | O iPhone assina `/api/calendario/mural/<token>.ics`. Ver abaixo |

**CV-5 em detalhe.** A Vercel não garante a entrega da tarefa: pode falhar sem repetir ou rodar duas vezes. Por isso:
- cada aviso é reservado em `AvisoEnviado` **antes** do envio, com `_id` = pessoa, vencimento, dia e antecedência. O banco recusa o
  segundo, então rodar de novo não repete e-mail;
- se o envio falhar, a reserva é solta, a execução seguinte tenta de novo e a resposta é 502;
- `avisosPendentes` recupera o aviso de um dia em que a tarefa não rodou, enquanto o vencimento não passou;
- venceu e ninguém marcou como pago: mais um e-mail no dia seguinte, uma vez só (até 3 dias depois, se a tarefa falhou). Vencimento
  sem nenhum aviso marcado não cobra;
- pago não avisa. O assunto começa pelo nome da conta. Nem ele nem a linha da prévia levam valor: aparecem na tela bloqueada;
- o visual é o da página inicial, na cor da casa (`espacoService.corDaCasaDe`, EC-14). O remetente sai como "Waltrix" (`comNome`);
- a resposta tem só contagens (`{ enviados, falhas }`): ela vai para o log da tarefa.

**CV-6 em detalhe.** Calendário assinado não envia cabeçalho nem corpo, então a chave vai no endereço. O que limita o risco:
- token de 32 bytes, devolvido uma vez; no banco, só o sha256. Até 5 por pessoa. Desligar apaga e o endereço passa a dar 404;
- só leitura, e só de vencimentos. O valor sai no evento apenas se a pessoa pedir (`mostrarValor`);
- o espaço é lido **a cada busca**: quem saiu da casa deixa de receber o mural da outra na busca seguinte;
- `Cache-Control: private, no-store` e limite por IP. Nunca logar o caminho desta rota;
- falha responde 503, **nunca calendário vazio**: o aparelho apagaria os eventos.
Cada vez vira um evento próprio, do último mês ao próximo ano, com alerta às 9h. Pago aparece com ✓ e sem alerta. Quando o
aparelho busca de novo é decisão dele, e a pessoa precisa deixar "Remover Alarmes" desligado ao assinar.

Suítes: `testes/calendario.rotas.test.js` (dona, a outra pessoa, terceiro e sem espaço), `utils/vencimentos.test.js`,
`utils/calendarioIcs.test.js`, `utils/emailAvisos.test.js` e `utils/coresDoEmail.test.js` (as cores do e-mail são as do site).

**EC-10 em detalhe** (`services/regraCategoriaService.js`). O destinatário sai da descrição do banco por
`utils/destinatario.js`, sem nenhum número: documento nunca chega à regra. Só alcança lançamento de origem `pluggy`,
receita ou despesa, que ninguém editou à mão (RP-7); digitado e PDF já tiveram a categoria escolhida por alguém. No
PDF a regra entra antes, como sugestão: `sugerir` devolve a categoria de cada linha e quem importa confere. A
sincronização aplica as regras **depois** de `classificar`, senão ela desfaria a categoria aprendida. Desfazer
recalcula a categoria sugerida (`categoriaDoApp`), sem guardar a anterior. Qualquer das duas pessoas ensina, troca e
desfaz. Suíte: `testes/espaco.regras.test.js`.

**EC-8 em detalhe.** O documento da outra pessoa vem de `taxNumber` das contas que **ela** conectou, lido na Pluggy a
cada sincronização, usado em memória e descartado. Só vale com exatamente um CPF. O que se grava é
`bruto.contraparteMembro`, um booleano. Sem documento, nada é presumido por nome: o Pix segue como receita ou
despesa. As regras de par (RP-4 genérica e RP-5) valem só entre contas da **mesma** pessoa, senão um pagamento de
uma casaria por coincidência com um recebimento da outra.

**Trava e corte da Vercel.** Se a função for cortada no meio, o `finally` não roda; as duas travas (conexão e espaço)
são datas, e quem chega depois de 5 min as toma. Nenhuma precisa de limpeza manual.

### `walletController.js`
Fluxo de caixa mensal sobre a coleção `lancamentos` (um documento por movimentação). As rotas são as
de antes; o armazenamento mudou. Spec: `docs/superpowers/specs/2026-12-26-pluggy-etapa1-design.md`.

> **RP-0: `wallets` é somente leitura.** Nenhum caminho chama `save`/`create`/`update*` em
> `Wallet`. Ela só é lida em `services/ledgerService`: vínculos de cofrinho (RP-11), parcelas do
> motor de rendimento e herança de metas (RP-13). A exceção são as migrações legadas do boot.

| Método | Rota | Descrição |
|--------|------|-----------|
| `obterDashboard` | GET /dashboard | Último mês **até hoje** (parcela pendente cria mês futuro), 5 últimas, gastos por categoria |
| `iniciarMes` | POST /iniciar | Grava um `Orcamento` com os limites herdados; 400 se o mês já tem orçamento ou lançamento |
| `adicionarTransacao` | POST /transacao | Cria lançamento `manual` e roteia o aporte |
| `editarTransacao` | PATCH /transacao/:id | PATCH parcial; mudar de mês mantém o mesmo `_id` |
| `importarTransacoes` | POST /transacoes/importar | Confere o lote inteiro antes de gravar; origem `pdf` |
| `obterExtrato` | GET /extrato/:competencia | `{ competencia, resumo, transacoes, limites, limites_gastos }` |
| `deletarTransacao` | DELETE …/transacao/:id | Marca `deletadoEm` |
| `listarMeses` | GET /meses | Meses com lançamento visível, inclusive futuros |
| `definirLimites` | PUT /:competencia/limites | Grava o `Orcamento` do mês e devolve os limites finais. `somenteNovos: true` só acrescenta categorias ausentes. O site usa só na migração dos limites locais |
| `alterarLimites` | PATCH /:competencia/limites | `{ mudancas: { categoria: valor \| null } }`: mexe só no que mudou, para uma pessoa não desfazer a mudança da outra |

- **RP-9** `receitas` e `despesas` ignoram `transferencia`. **Não há saldo encadeado**:
  `saldo_inicial` é sempre 0 e `saldo_atual === resultado`. O resumo é calculado na leitura.
- **RP-20 Devolução de um gasto** é `tipo: 'despesa'` com `direcao: 'entrada'`. No cartão é automática (estorno). Na conta,
  também, quando o banco diz que devolveu ("Pix devolvido", "Estorno", "Reembolso"), mas "Pix recebido" nunca é. O resto a
  pessoa marca, ao lançar ou editar. Abate da categoria e das
  despesas, nunca é receita. Toda soma de gasto usa `utils/lancamentos.valorComoDespesa` (gêmea de
  `valorComoDespesa` em `front/src/utils/movimentos.js`), nunca `valor` direto.
- **Visível** = `{ deletadoEm: null, ausenteDesde: null }` (`ledger.VISIVEL`). Toda consulta que
  alimenta tela ou total usa esse filtro.
- **RP-7** Em lançamento da Pluggy, cada campo editado recebe a marca `*Editado(a)`, **só se o valor
  mudou de fato**: o frontend pode mandar o formulário inteiro.
- **Edição de tipo** (`utils/lancamentos.resolverEdicaoDeTipo`): virar transferência mantém a direção,
  salvo `direcao` no corpo; sair dela deriva o tipo da direção; lançamento vinculado é sempre
  transferência. `despesa` com `direcao` marca ou desmarca a devolução; no que veio do banco o sentido é fato, e só vale o que já é.
  No cartão, o que entra nunca vira receita.
- **RP-13** Limites: `Orcamento` do mês, senão o anterior mais recente, senão o `limites_gastos` da
  carteira arquivada mais recente.

### `repetidosController.js` (RP-21)

Gasto lançado à mão, ou por PDF, que depois chega pelo banco contaria duas vezes. `GET /repetidos` aponta os pares dos últimos 90
dias (`utils/repetidos`): mesma pessoa, valor e direção, até 3 dias, um para um. **Nada é juntado sozinho**: enquanto ninguém
responde, os dois contam. Os dois da casa veem; só a dona decide (404 para os outros).
- `juntar`: fica o do banco, com a categoria e o nome que ela deu, marcados como edição (RP-7); o outro ganha `deletadoEm`. O que ela
  já tinha corrigido no do banco vence. O nome de PDF não passa: é o do banco escrito de outro jeito.
- `separar`: guarda o par em `diferenteDe` e não pergunta de novo.
Transferência e aporte com destino ficam de fora: não contam em dobro, e o aporte move o saldo de um ativo.

### Roteamento de aportes (RW-1 a RW-6, RP-10, RP-11)

- **RP-10** Categoria `Investimentos` com `despesa|receita` é gravada como `transferencia`
  `saida|entrada`. O mesmo vale para `Transferência`, sem destino.
- **RW-1** `Investimentos` digitado ou de PDF **exige** `investimentoRef` ou `novoDestino`; destino fora
  dessa categoria → 400. O que vem do banco (RP-6) não exige.
- **RW-2** Ativo só aceita saída. Conferido **antes** de criar o destino, para não deixar órfão.
- **RW-3** Depois de gravar, `ledger.recalcularSaldoDestino`. Custo de mutação, nunca em leitura.
- **RW-4** Criar, editar ou excluir que deixe o destino negativo → **409**, via `projetarSaldoDestino`
  antes de gravar.
- **RW-5** Mover de mês preserva o vínculo. **RW-6** `novoDestino` cria o cofrinho ou ativo.
- **RP-11** `valorAtual = saldoBase + Σ vínculos do arquivo + Σ vínculos em lancamentos`.

### `categoriaController.js` (categorias personalizadas)

**A categoria é da casa:** as duas pessoas do espaço veem e usam todas, e a repetida aparece uma vez. Só
quem criou renomeia ou remove (404 para a outra), e a mudança vale para os lançamentos das duas e para o
orçamento da casa. Suíte: `testes/espaco.categorias.test.js`. As categorias
aprendidas (EC-10) são renomeadas junto; remover a categoria remove as regras que apontam para ela.

Lançamentos e orçamentos guardam o **nome** da categoria. Por isso renomear e remover passam por
`services/categoriaService.trocarCategoria`: renomear leva lançamentos (inclusive excluídos) e metas de
todos os meses; remover manda os lançamentos para `Outros` e tira a meta. A categoria é gravada por
último, então repetir após uma falha conclui o serviço. Meta que só existe na carteira arquivada é
copiada para um `Orcamento` (RP-0). Nome de categoria do app, ou repetido sem diferenciar maiúsculas,
responde 409; categoria de outra pessoa, 404.

### `goalController.js` (Cofrinho)

`depositar(valor, competencia?)`: valor positivo é depósito (saída), negativo é saque (entrada). Cria o
lançamento vinculado e recalcula. Saque maior que o saldo → **409** com o máximo disponível (era 400).
`criar` valida nome, `valorMeta`, cor e prazo. `remover` é soft-delete e não toca em lançamentos.

### `pluggyController.js` e `contaController.js`

- `GET /pluggy/status`: quem não é `PLUGGY_USER_EMAIL` nem cadastrou credencial recebe `disponivel: false` e
  `configurado: false` (RP-15), sem saber se o servidor está configurado.
  O status traz as conexões da casa, as próprias primeiro, cada uma com `usuario_id`.
- `POST /pluggy/conexoes/:id/sincronizar`: 403, 404 (fora da casa), 409 (em andamento) e 502 (Pluggy). **Nunca 401**,
  que derrubaria a sessão no frontend.
- `credencialPluggyController`: situação, cadastro, teste e remoção (EC-7). Recusa da Pluggy vira 422, nunca 401.
  Remover apaga a credencial e tira as contas da tela; os lançamentos ficam.
- `GET /contas`: contas das duas pessoas, só as ativas de conexões que a dona ainda tem configuradas. `repetida`
  avisa que as duas conectaram a mesma conta. Disponível e
  cartões somados à parte. Serialização por lista branca. A fatura (RP-18) desconta o que já foi pago e inclui o que a pessoa excluiu do
  app: o banco continua cobrando. Só o pendente que sumiu do banco (`ausenteDesde`) fica de fora.

A regra está em `services/sincronizacaoService.js`:

```
trava (RP-16) → lê item, contas e lançamentos → grava contas → concilia em memória → 1 bulkWrite → solta
```

- **RP-1** Upsert por `(usuario_id, idExterno)` com `$setOnInsert`, mais o índice único. Releitura
  completa de 12 meses a cada vez; sem diferença, nenhuma escrita.
- **RP-7** Cada campo editável é uma operação à parte com a marca **no filtro**: edição feita durante a
  sincronização também vence.
- **RP-8** Ausência só com `status: UPDATED` sem `PARTIAL_SUCCESS` e com a conta lida até o fim.
- **Classificação (RP-4 a RP-6, RP-19 e RP-20)** roda sobre **todos** os lançamentos da Pluggy do usuário, porque o par
  pode estar em outra conexão. Usa `bruto` (fatos do banco), nunca os campos editáveis. Na conta,
  descrição que diz fatura e cartão vence a categoria do banco (Mercado Pago manda "Serviços"). Pagamento reembolsado por inteiro
  na mesma conta sai de receitas e despesas (RP-19). Devolução parcial abate o gasto na categoria do pagamento, inclusive a que a
  pessoa deu a ele: o último do mesmo nome em 90 dias ou, sem nome, o de mesmo valor em 10. Como tudo é reclassificado a
  cada sincronização, a regra alcança os meses passados sem migração.
- **RP-17** `providerId` vem null, então o casamento é por assinatura (dia, direção, valor, descrição
  crua e parcela), 1:1. Contas: banco + tipo + HMAC do número, com o nome desempatando.
- **Privacidade** Documento, titular e contas de terceiros são lidos em memória e descartados em
  `utils/pluggyMapper`. Log de erro leva só nome e código.

### `subscriptionController.js`
CRUD com soft-delete. **RP-14**: a rota `lancar` não existe mais; `next_charge_date` vencida é avançada
**na resposta** por `utils/assinaturas.proximaCobranca`, sem gravar. `cobra_desde` é a data como foi informada: antes dela não há
cobrança a prever.

### `investmentController.js` (Ativo + Config)

> **RP-12: ativos congelados** por `config/investimentos.INVESTIMENTOS_CONGELADOS`. Enquanto ligado,
> `listar` não recalcula, `aportar` responde 409 e `recalcularSaldoDestino` não toca em ativo. Um
> lançamento vinculado a ativo é aceito e fica no ledger. O que segue descreve o descongelado.

`valor` do ativo é projeção derivada (`saldoBase + Σ aportes`), via `services/ledgerService`. A config de investimento (User) vive **neste** controller.

| Método | Rota | Descrição |
|--------|------|-----------|
| `criar` | POST /investments | RI-6: cria ativo (`tipo` válido, `valor ≥ 0`, `mesInicio` YYYY-MM) semeando `saldoBase = valor` |
| `listar` | GET /investments | Lista ativos ativos do usuário **e materializa o rendimento derivado** (RR-7, self-healing na leitura) |
| `aportar` | PATCH /investments/:id/aportar | RI-1: cria transferência de saída vinculada (`investimentoRef`→ativo) e deriva `valor` (RI-2) |
| `atualizar` | PUT /investments/:id | RI-3 rejeita `valor`; **RR-1 rejeita `rendimento`** quando a taxa é interpretável (`400`). Editáveis: `nome`, `taxa`, `tipo`, `mesInicio` (+ `rendimento` só em ativo manual) |
| `remover` | DELETE /investments/:id | RI-5: soft-delete preserva as transações vinculadas |
| `obterIndicadores` | GET /investments/indicadores | Indicadores do dia do BCB (CDI a.a., meta Selic, IPCA, poupança). Estática → **antes de `/:id`** |
| `obterConfig` | GET /investments/config | RM-1: `{ rendaMensal, percentualSugestao, sugestaoMensal }` do próprio usuário; defaults `{0, 0.10, 0}` |
| `atualizarConfig` | PUT /investments/config | RM-2: salva em `User.configInvestimento`; `rendaMensal ≥ 0`, `percentualSugestao ∈ (0,1]` |

- **RI-1/RI-2** `aportar` cria transferência de saída vinculada e materializa `valor` via
  `recalcularSaldoDestino`. Aporte exige `valor > 0`; resgate de ativo está fora de escopo.
- **RI-3** PUT com `valor` no body → `400` (bloqueado antes do `findOne`). **RI-4** atualizar
  `rendimento` **não** gera transação nem recalcula. **RI-5** soft-delete não toca no ledger.
- **RI-6** `criar` grava o `valor` informado **também em `saldoBase`**. Esse valor é saldo
  pré-existente e ainda não tem transação vinculada; sem semear o `saldoBase` a projeção vira
  `valor = 0 + Σ` e o **primeiro** `recalcularSaldoDestino` (disparado pelo primeiro aporte)
  apaga silenciosamente o valor inicial. Não confundir com a criação-na-hora de
  `resolverDestinoInvestimento`, onde `saldoBase: 0` é correto porque o destino nasce vazio e
  todo o valor vem da transação. Reparo dos ativos já gravados errado: ver a migração em
  `models/CLAUDE.md`.
- **RM-1** `sugestaoMensal` é **derivado** (`rendaMensal × percentualSugestao`, via função pura),
  nunca armazenado. **RM-2** validação fina reforçada no controller (`valorNaoNegativo`,
  `percentualSugestaoValido`) além do middleware `validate(schemas.investmentConfig)`, porque os
  testes chamam o controller direto. `atualizarConfig` faz partial update (preserva campo ausente).
  **`configInvestimento` é um nested path tipado** → `atualizarConfig` chama
  `user.markModified('configInvestimento')` antes de `save()`; sem isso o Mongoose pode não
  persistir a atribuição do objeto inteiro (a resposta do PUT mostra o valor calculado, mas um
  `GET /config` seguinte lê o default e a meta aparece como R$ 0 no Dashboard).

### Rendimento por indexador (RR-1..RR-8) — a segunda fonte derivada

Origem: `docs/superpowers/specs/2026-08-19-rendimento-investimentos-design.md`.

A Abordagem A passa a ter **dois** caminhos derivados, com a mesma disciplina. A transação
continua sendo o ledger único; o rendimento é **curva, não fluxo de caixa** — não entra em
receitas/despesas, não toca `resumo.saldo_atual`, não entra no orçamento nem na quebra por
categoria, e **nunca vira transação**.

```
arquivo + lancamentos ┬→ recalcularSaldoDestino ─────→ Investment.valor
  tx { investimentoRef }
                    └──→ coletarParcelasPorDestino ─┐
                                                    ├─→ calcularRendimento ─→ Investment.rendimento
RateSeries (cache do BCB) ──→ bcbService ───────────┘                        Investment.rendimentoLiquido
```

**Unidades** (todas puras exceto o serviço):

| Unidade | Papel |
|---------|-------|
| `utils/taxaParser.js` | `"110% CDI"` → `{ indexador, percentual, spread, taxaAnual, calculavel }` |
| `utils/rendimento.js` | parcelas + série → fator → rendimento bruto/líquido |
| `utils/tributacao.js` | IR regressivo + IOF, por parcela |
| `models/RateSeries.js` | cache das séries do BCB |
| `services/bcbService.js` | **camada anticorrupção** do SGS (ver abaixo) |
| `services/ledgerService.coletarParcelasPorDestino` | ledger → parcelas datadas por destino |
| `investmentController.recalcularRendimentos` | orquestra e persiste |

- **RR-1 Derivado manda.** Taxa interpretável ⇒ `rendimento` é projeção derivada e
  read-only: `POST /investments` **e** `PUT /:id` com `rendimento` no body respondem `400`,
  espelhando o RI-3. Taxa não interpretável (vazia, "Variável", Ações/FII/Cripto) ⇒ segue
  manual e o campo é aceito. No `PUT` a taxa avaliada é a **resultante** — trocar a taxa e
  mandar rendimento no mesmo request já bloqueia.
- **RR-1.1 Não existe `rendimentoBase`.** O acumulado de um ativo antigo é reconstruído pela
  própria curva (o `saldoBase` rende desde o dia 1 de `mesInicio`). Ver `models/CLAUDE.md`.
- **RR-2 Acúmulo por parcela.** Cada aporte rende da sua própria `data_hora`; o `saldoBase`
  rende desde o dia 1 de `mesInicio`.
- **RR-3 Janela semiaberta** `[data da parcela, hoje)`: o dia da aplicação conta, o dia
  corrente não. **As datas publicadas na série são o calendário de dias úteis** — feriado sai
  de graça, sem tabela da B3. É também o que torna o número estável durante o dia.
- **RR-4 Fator por indexador.** O percentual incide sobre a **taxa diária**
  (`1 + (v_d/100) × p`), nunca sobre o fator (`(1 + v_d/100)^p`). Convenção de mercado para
  "% do CDI"; com o CDI atual a distância entre as duas é pequena (≈ R$ 0,43 em R$ 100.000
  por um ano) e cresce com o prazo — travar a convenção é acertar o contrato.
- **RR-5 Saque é parcela negativa** (sinal §3.1). O rendimento tem piso em 0, e o líquido
  usa `max(0, bruto − tributos)` para nunca superar o bruto.
- **RR-6 Tributação por parcela.** **IOF primeiro, IR sobre o que sobra** — inverter a base
  do IR é o erro silencioso que a suíte trava. LCI/LCA/Poupança isentos.
- **RR-7 Frescor e idempotência.** Recalcula quando `rendimentoAtualizadoEm` é anterior ao
  último ponto da série; na prática 1× por dia por ativo.
- **RR-8 Degradação graciosa.** Todo o `recalcularRendimentos` vive num `try/catch` mudo: BCB
  fora do ar, cache vazio ou erro de escrita ⇒ `GET /investments` responde `200` com os
  valores persistidos. **O rendimento nunca zera por falha de infraestrutura** — velho é
  melhor que zerado.

**Ownership é regra de negócio**: as parcelas saem de consultas filtradas por `usuario_id`, então
ativo de outro usuário nunca entra na conta — e isso é caso de teste.

#### Por que o recálculo é na LEITURA (e não viola o contrato de performance)

O contrato do `CLAUDE.md` raiz manda sincronizar em mutação, nunca em leitura. Ele foi
escrito para **saldo**, que só muda quando alguém mexe. **Rendimento muda sozinho com o
tempo**: ninguém precisa mutar nada para o CDI de ontem entrar na conta. O custo é pago na
ordem certa:

1. Ativos com taxa interpretável — nenhum ⇒ sai sem tocar em rede nem banco.
2. Séries do `bcbService` — um `findOne` por série quando o cache está fresco.
3. **Só se algum ativo estiver atrás do último ponto**, uma varredura do arquivo e do ledger para
   **todos** os destinos de uma vez (e não uma por ativo, como faz `recalcularSaldoDestino`).
4. `save()` só nos ativos recalculados.


**Invalidação do carimbo** (senão a curva nova só valeria no próximo dia útil):
`recalcularSaldoDestino` zera `rendimentoAtualizadoEm` do ativo — cobre aporte, edição,
exclusão e import de uma vez, inclusive transação retroativa; e `atualizar` zera quando
`taxa`, `tipo` ou `mesInicio` mudam.

#### `services/bcbService.js` — camada anticorrupção

O formato do BCB (`dd/MM/yyyy`, número como **string**, campo `dataFim` só na poupança)
**morre nessa fronteira**: para dentro do domínio só circula `{ data: Date, valor: Number }`.
Trocar de fonte (brapi, B3) é trocar esse arquivo, sem tocar em regra de negócio.

Restrições reais da API, confirmadas por requisição:

- **Janela máxima de 10 anos** em série diária — acima disso o SGS devolve **HTTP 406**.
  `blocosDeJanela` quebra a busca em blocos de 9 anos.
- Série diária **só publica em dia útil** — daí o calendário sair de graça (RR-3).
- Todas as datas comparadas em **meia-noite UTC**, o mesmo espaço em que o Mongoose grava o
  `"YYYY-MM-DD"` que o frontend manda. Misturar com fuso local deslocaria a parcela um dia.

Séries: 12 (CDI), 11 (Selic), 433 (IPCA), 195 (Poupança), 432 (Meta Selic). A 4389 (CDI
anualizado) **não** é consumida — serve de âncora ao teste de `utils/rendimento`.

Busca **só o delta** a partir do último ponto conhecido, faz merge sem duplicar data (ponto
novo vence, porque o BCB revisa valor publicado) e sincroniza **uma vez por dia por série**.

> **Teste**: as dependências entram por `bcbService._deps` (`axios`, `RateSeries`, `agora`).
> E o `investmentController` consome o serviço via `require`, então espiá-lo a partir de um
> `import` ESM **não intercepta nada** — use a ponte CJS `investmentController.testdeps.js`.
> Sem ela o controller chama o serviço real, bate num Mongoose sem conexão e a suíte trava
> até o timeout (foi exatamente o que aconteceu ao escrever a suíte).

## Testes sobre banco em memória

`testes/bancoFalso.js` instala nos models um banco em memória com os operadores que o backend usa e
passa os documentos pelo schema real. Preferir isso a mocks por chamada quando a regra é sobre o estado
gravado (idempotência, trava, saldo). Operador não suportado lança, em vez de casar por engano.
Serviços consumidos por `require` entram pela ponte `pluggy.testdeps.js`.

Depósito, saque e aporte são testados sobre o controller real em `aportes.test.js`.
`goalController.test.js` e `investmentController.test.js` ainda testam uma **cópia** do controller.
