// Config: investimentos
// Responsabilidade: interruptor único do congelamento de ativos (RP-12). Enquanto ligado, a
//   leitura não recalcula rendimento, `aportar` responde 409 e lançamento vinculado a ativo
//   não altera `Investment.valor`. A etapa 2 desliga aqui, e só aqui.
// Depende de: (nada)
//
// Consumir sempre como `configInvestimentos.INVESTIMENTOS_CONGELADOS`, sem desestruturar:
// é a leitura no momento do uso que deixa os testes do motor ligarem e desligarem a chave.

'use strict';

module.exports = {
    INVESTIMENTOS_CONGELADOS: true,
    MENSAGEM_CONGELADOS:
        'Os ativos estão congelados até a carteira ser sincronizada com o banco. O aporte não foi registrado.',
};
