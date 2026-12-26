// Helper de teste (não é uma suíte): ponte CJS para os serviços que os controllers consomem por
// `require`. Importados por ESM, seriam objetos diferentes e espiá-los não interceptaria nada.
module.exports = {
    sincronizacao: require('../services/sincronizacaoService'),
    pluggy: require('../services/pluggyService'),
    credenciais: require('../services/credenciaisPluggyService'),
    configInvestimentos: require('../config/investimentos'),
};
