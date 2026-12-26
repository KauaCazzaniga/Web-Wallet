// Helper de teste (não é uma suíte): re-exporta o bcbService via require CJS.
// No vitest, `import` (ESM) e `require` (CJS) de um módulo CommonJS retornam objetos
// DIFERENTES. O investmentController consome o bcbService via require, então espiar o
// objeto importado por ESM não intercepta nada: o controller segue chamando o serviço
// real, que vai ao Mongoose sem conexão e trava a suíte até o timeout.
// Esta ponte entrega a mesma instância CJS que o controller usa.
module.exports = require('../services/bcbService');
