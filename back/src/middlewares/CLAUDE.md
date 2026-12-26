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

### `resourceOwnership.js`
Exporta `verifyTransactionOwnership`.

Verifica que a transação referenciada em `req.params.transacaoId` pertence ao
usuário autenticado. Faz uma query combinada:
```js
Lancamento.findOne({ _id: transacaoId, usuario_id })
```
Em caso de sucesso anexa `req.lancamento` ao request para o controller reutilizar
sem segundo round-trip ao banco. Em caso de falha, inclusive
id malformado, responde `403`.

**Depende de `auth.js`** — `req.usuarioId` deve estar preenchido antes.
Usado nas rotas de edição (`PATCH`) e exclusão individual de transação.

### `validate.js`
Schemas Joi do body. `CATEGORIAS_VALIDAS` vale para nova transação e importação e precisa
conter **toda** categoria de `CATEGORIAS_IMPORTACAO` (frontend), inclusive o rótulo
`Assinaturas Online`, e `Transferência`: uma única linha com categoria fora da lista recusa o lote inteiro.
Suíte em `validate.test.js`.

## Regras

- **Nunca pular `auth.js`** em rotas que acessem dados do usuário.
- `verifyTransactionOwnership` deve vir **depois** de `authMiddleware` na cadeia,
  nunca antes.
- Novos middlewares de autorização (ex: ownership de outros recursos) devem
  seguir o mesmo padrão: query + inject no `req` + `next()`.
- Erros de middleware retornam sempre JSON `{ erro: "..." }`, nunca HTML.
