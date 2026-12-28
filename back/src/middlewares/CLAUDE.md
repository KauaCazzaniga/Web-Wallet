# middlewares/

Responsabilidade: interceptar requisições antes dos controllers para
autenticação e autorização.

## Arquivos

### `auth.js`
Extrai e valida o Bearer token JWT do header `Authorization`.
Em caso de sucesso injeta `req.usuarioId` (string ObjectId) e chama `next()`.
Em caso de falha responde `401`.

Deve ser o **primeiro middleware** em todas as rotas protegidas —
registrado globalmente em `walletRoutes.js` via `router.use(authMiddleware)`.

### `espaco.js`
`resolverEspaco`: lê o espaço no banco e injeta `req.espaco = { id, membros }` (sem espaço, `id: null` e
`membros: [eu]`). Confere `?membro=` e injeta `req.membroFiltro`; pessoa fora do espaço → `403`. Falha do
banco → `500`, nunca segue sem espaço. Vem logo depois de `auth.js`.

### `limites.js`
`limitePorPessoa()`: 20 requisições por 15 min por usuário, em convites, credenciais bancárias e aparelhos.
`limitePorEndereco()`: 60 por 15 min por IP, no endereço do calendário, que não tem sessão.

### `tarefaAgendada.js`
Só deixa passar quem manda `Authorization: Bearer <CRON_SECRET>`, comparado em tempo constante. Sem a variável, ou com menos
de 16 letras, responde 503: a falha é sempre fechada.

### `resourceOwnership.js`
Exporta `verifyTransactionOwnership` (estrito, só a dona) e `verifyTransactionEdit` (EC-4).

Verifica que a transação referenciada em `req.params.transacaoId` pertence ao
usuário autenticado. Faz uma query combinada:
```js
Lancamento.findOne({ _id: transacaoId, usuario_id })
```
Em caso de sucesso anexa `req.lancamento` ao request para o controller reutilizar
sem segundo round-trip ao banco. Em caso de falha, inclusive
id malformado, responde `403`.

**Depende de `auth.js`** — `req.usuarioId` deve estar preenchido antes.
Usado na exclusão individual de transação.

`verifyTransactionEdit` é o do `PATCH`: a dona edita tudo; a outra pessoa do espaço só passa se o corpo tiver
**apenas** `categoria`. Qualquer outro campo → `403`. É lista do que pode, não do que não pode, então campo novo
no schema já nasce proibido para quem não é a dona. Depende de `espaco.js`.

### `validate.js`
Schemas Joi do body. Categoria é texto de 1 a 60, com a **mesma regra** ao criar, importar e editar,
porque a pessoa tem categorias próprias. `CATEGORIAS_VALIDAS` é a lista de nomes do app, que categoria
personalizada não pode usar: categoria nova do app entra aqui.
Suíte em `validate.test.js`.

## Regras

- **Nunca pular `auth.js`** em rotas que acessem dados do usuário. A exceção é o endereço do calendário (CV-6), que troca a
  sessão por um token próprio, só de leitura.
- `verifyTransactionOwnership` deve vir **depois** de `authMiddleware` na cadeia,
  nunca antes.
- Novos middlewares de autorização (ex: ownership de outros recursos) devem
  seguir o mesmo padrão: query + inject no `req` + `next()`.
- Erros de middleware retornam sempre JSON `{ erro: "..." }`, nunca HTML.
