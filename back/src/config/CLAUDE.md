# config/

Responsabilidade: inicialização e conexão com serviços externos.

## Arquivos

### `database.js`
Exporta `connectDB()` — função async que conecta o Mongoose ao MongoDB usando
`process.env.MONGODB_URI`. Em caso de falha crítica chama `process.exit(1)` para
evitar que a API suba sem banco.

Chamada em `server.js` antes de qualquer rota ser registrada.

## Regras

- **Não adicionar lógica de negócio aqui** — apenas conexão/configuração de infra.
- Se precisar de um segundo serviço externo (Redis, S3, etc.), criar um arquivo
  separado (`redis.js`, `storage.js`) seguindo o mesmo padrão de exportar uma
  função `connect*` e tratar falha com `process.exit(1)`.
- Variáveis de ambiente obrigatórias para este módulo: `MONGODB_URI`.

### `investimentos.js`
`INVESTIMENTOS_CONGELADOS` (RP-12), interruptor único do congelamento de ativos. Ler sempre pelo objeto
do módulo, sem desestruturar, para o teste poder desligá-lo.

### `pluggy.js`
Lê `PLUGGY_CLIENT_ID`, `PLUGGY_CLIENT_SECRET`, `PLUGGY_ITEM_IDS` e `PLUGGY_USER_EMAIL`. Só no servidor:
nenhum desses valores vai para log ou resposta. Valem só para `PLUGGY_USER_EMAIL`; as credenciais das outras
pessoas ficam em `CredencialPluggy`, e quem escolhe entre as duas é `services/credenciaisPluggyService`.

`PLUGGY_CRIPTO_CHAVE` é lida só por `utils/cofre.js`: 32 bytes em base64 ou 64 hexadecimais. Chave fora desse
formato é tratada como ausente (503 no cadastro). Trocar a chave torna ilegível o que já foi cifrado: a
pessoa cadastra de novo; lançamentos e contas não se perdem.
