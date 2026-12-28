// Middleware: validate
// Responsabilidade: valida req.body com um schema Joi antes de chegar ao controller
const Joi = require('joi');
const { diaCivil } = require('../utils/lancamentos');
const { AVISOS_POSSIVEIS, REPETICOES } = require('../utils/vencimentos');

/**
 * Retorna um middleware Express que valida req.body contra o schema Joi fornecido.
 * Erros de validação resultam em 400 com a mensagem do primeiro erro.
 * @param {Joi.Schema} schema
 */
const validate = (schema) => (req, res, next) => {
    const { error, value } = schema.validate(req.body, { abortEarly: true, stripUnknown: true });
    if (!error) req.body = value;
    if (error) {
        return res.status(400).json({ erro: error.details[0].message });
    }
    next();
};

// ── Schemas ───────────────────────────────────────────────────────────────────

/** Categorias do app. Nome reservado: categoria personalizada não pode repetir nenhum. */
const CATEGORIAS_VALIDAS = [
    'Alimentação', 'Transporte', 'Lazer', 'Saúde',
    'Compras', 'Vestuário', 'Casa', 'Educação',
    'Pet', 'Serviços', 'Seguros', 'Impostos e Taxas',
    'Salário', 'Investimentos', 'Outros',
    // Movimentação entre contas próprias: gravada como transferência, fora dos totais.
    'Transferência',
    // Rótulo unificado que o frontend sugere no import e oferece na Nova Transação.
    'Assinaturas Online',
    'gastos_fixos.aluguel', 'gastos_fixos.energia', 'gastos_fixos.agua',
    'gastos_fixos.internet', 'gastos_fixos.celular', 'gastos_fixos.gas',
    'gastos_fixos.streaming', 'gastos_fixos.cartaoCredito',
    'gastos_fixos.assinaturasIA', 'gastos_fixos.planoSaude',
    'gastos_fixos.seguroCarro', 'gastos_fixos.condominio',
];

// Uma regra só para criar, importar e editar: texto de 1 a 60. A pessoa tem categorias próprias, e o
// model guarda o nome livre.
const categoriaSchema = Joi.string().trim().min(1).max(60).messages({
    'string.empty': 'categoria não pode estar vazia.',
    'string.min': 'categoria não pode estar vazia.',
    'string.max': 'categoria deve ter até 60 caracteres.',
    'any.required': 'categoria é obrigatória.',
});

// Vínculo opcional com um destino de investimento (cofrinho/ativo) existente.
// destinoTipo + destinoId; validação de existência/ownership fica no controller (RW-1).
const investimentoRefSchema = Joi.object({
    destinoTipo: Joi.string().valid('cofrinho', 'ativo').required(),
    destinoId: Joi.string().required(),
});

// Payload para criar o destino na hora (RW-6). Os campos variam por tipo; a
// validação fina (valorMeta ≥ 1, tipo de ativo válido, cor #rrggbb) fica no controller.
const novoDestinoSchema = Joi.object({
    destinoTipo: Joi.string().valid('cofrinho', 'ativo').required(),
    nome: Joi.string().min(1).max(120).required(),
    // Campos de cofrinho
    valorMeta: Joi.number().positive(),
    cor: Joi.string(),
    icone: Joi.string(),
    prazo: Joi.string().allow('', null),
    // Campos de ativo
    tipo: Joi.string(),
    taxa: Joi.string().allow('', null),
}).unknown(false);

const transacaoSchema = Joi.object({
    competencia: Joi.string().pattern(/^\d{4}-\d{2}$/).required().messages({
        'string.pattern.base': 'competencia deve estar no formato YYYY-MM.',
        'any.required': 'competencia é obrigatória.',
    }),
    tipo: Joi.string().valid('receita', 'despesa').required().messages({
        'any.only': 'tipo deve ser "receita" ou "despesa".',
        'any.required': 'tipo é obrigatório.',
    }),
    // Só importa em despesa: a que entra é a devolução de um gasto (RP-20).
    direcao: Joi.string().valid('entrada', 'saida').optional(),
    categoria: categoriaSchema.required(),
    valor: Joi.number().positive().required().messages({
        'number.positive': 'valor deve ser positivo.',
        'any.required': 'valor é obrigatório.',
    }),
    descricao: Joi.string().min(1).max(200).required().messages({
        'string.min': 'descricao não pode estar vazia.',
        'string.max': 'descricao não pode ter mais de 200 caracteres.',
        'any.required': 'descricao é obrigatória.',
    }),
    tags: Joi.array().items(Joi.string().max(50)).max(10).default([]),
    data_hora: Joi.string().isoDate().allow('', null).optional(),
    importadoViaPdf: Joi.boolean().optional(),
    // Roteamento de aporte (§6.2): destino existente OU criação na hora.
    investimentoRef: investimentoRefSchema.optional(),
    novoDestino: novoDestinoSchema.optional(),
});

// PATCH parcial de transação — só os campos enviados são alterados (mín. 1).
const editarTransacaoSchema = Joi.object({
    tipo: Joi.string().valid('receita', 'despesa', 'transferencia').messages({
        'any.only': 'tipo deve ser "receita", "despesa" ou "transferencia".',
    }),
    // Vale em transferência e, em despesa, para marcar a devolução de um gasto (RP-20). Em receita vem do tipo.
    direcao: Joi.string().valid('entrada', 'saida').messages({
        'any.only': 'direcao deve ser "entrada" ou "saida".',
    }),
    categoria: categoriaSchema,
    valor: Joi.number().positive().messages({
        'number.positive': 'valor deve ser positivo.',
    }),
    descricao: Joi.string().min(1).max(200).messages({
        'string.min': 'descricao não pode estar vazia.',
        'string.max': 'descricao não pode ter mais de 200 caracteres.',
    }),
    data_hora: Joi.string().isoDate().messages({
        'string.isoDate': 'data deve estar no formato ISO (YYYY-MM-DD).',
    }),
}).min(1).messages({
    'object.min': 'Informe ao menos um campo para editar.',
});

const iniciarMesSchema = Joi.object({
    competencia: Joi.string().pattern(/^\d{4}-\d{2}$/).required().messages({
        'string.pattern.base': 'competencia deve estar no formato YYYY-MM.',
        'any.required': 'competencia é obrigatória.',
    }),
});

const importacaoItemSchema = Joi.object({
    competencia: Joi.string().pattern(/^\d{4}-\d{2}$/).required(),
    tipo: Joi.string().valid('receita', 'despesa').required(),
    categoria: categoriaSchema.required(),
    valor: Joi.number().positive().required(),
    descricao: Joi.string().min(1).max(200).required(),
    tags: Joi.array().items(Joi.string().max(50)).max(10).default([]),
    data_hora: Joi.string().isoDate().allow('', null).optional(),
    // Roteamento de aporte por item (§6.2): destino existente OU criação na hora.
    investimentoRef: investimentoRefSchema.optional(),
    novoDestino: novoDestinoSchema.optional(),
});

const importacaoSchema = Joi.object({
    transacoes: Joi.array().items(importacaoItemSchema).min(1).max(200).required().messages({
        'array.min': 'Informe ao menos uma transação.',
        'array.max': 'Máximo de 200 transações por importação.',
        'any.required': 'transacoes é obrigatório.',
    }),
});

const limiteValorSchema = Joi.number().min(0).required();
const definirLimitesSchema = Joi.object({
    limites: Joi.object().pattern(Joi.string(), limiteValorSchema).required().messages({
        'any.required': 'limites é obrigatório.',
    }),
    // Migração das metas que só existiam no navegador: não sobrescreve as do servidor.
    somenteNovos: Joi.boolean().default(false),
});

/** Só o que a pessoa mudou: null tira o limite. */
const alterarLimitesSchema = Joi.object({
    mudancas: Joi.object().pattern(Joi.string().max(80), Joi.number().positive().allow(null).messages({
        '*': 'O limite deve ser um valor maior que zero.',
    })).min(1).max(100).required().messages({
        'any.required': 'mudancas é obrigatório.',
        'object.min': 'Nenhuma mudança informada.',
    }),
});

const nomeCategoriaSchema = Joi.string().trim().min(1).max(60).messages({
    'string.empty': 'Informe o nome da categoria.',
    'string.max': 'O nome deve ter até 60 caracteres.',
    'any.required': 'Informe o nome da categoria.',
});
const iconeCategoriaSchema = Joi.string().trim().min(1).max(16);
const criarCategoriaSchema = Joi.object({ nome: nomeCategoriaSchema.required(), icone: iconeCategoriaSchema });
const editarCategoriaSchema = Joi.object({ nome: nomeCategoriaSchema, icone: iconeCategoriaSchema }).min(1).messages({
    'object.min': 'Informe o nome ou o ícone.',
});

// Config de investimento por usuário (§4.4/RM-2). PATCH parcial: ao menos 1 campo.
// rendaMensal ≥ 0; percentualSugestao em (0, 1]. A validação fina (RM-2) é
// reforçada no controller via percentualSugestaoValido.
const investmentConfigSchema = Joi.object({
    rendaMensal: Joi.number().min(0).messages({
        'number.min': 'rendaMensal não pode ser negativa.',
    }),
    percentualSugestao: Joi.number().greater(0).max(1).messages({
        'number.greater': 'percentualSugestao deve ser maior que 0.',
        'number.max': 'percentualSugestao deve ser no máximo 1 (100%).',
    }),
}).min(1).messages({
    'object.min': 'Informe ao menos um campo (rendaMensal ou percentualSugestao).',
});

const conviteSchema = Joi.object({
    email: Joi.string().trim().lowercase().email().max(254).required().messages({
        '*': 'Informe um e-mail válido.',
    }),
});

/** Só da própria pessoa: não existe campo para dizer de quem é. */
const preferenciasSchema = Joi.object({
    cor: Joi.string().valid('azul', 'rosa').messages({ '*': 'Escolha azul ou rosa.' }),
    formato: Joi.string().valid('linhas', 'blocos').messages({ '*': 'Escolha linhas ou blocos.' }),
}).min(1).messages({ 'object.min': 'Informe a cor ou o formato.' });

/** EC-14: só #rrggbb ou null (a original), porque o valor vira CSS no app. `unknown(false)` recusa campo a mais. */
const corDaCasaSchema = Joi.object({
    cor: Joi.string().lowercase().pattern(/^#[0-9a-f]{6}$/i).allow(null).required().messages({ '*': 'Informe a cor no formato #rrggbb.' }),
}).unknown(false).required().messages({ '*': 'Informe só a cor, no formato #rrggbb.' });

const regraCategoriaSchema = Joi.object({
    transacaoId: Joi.string().hex().length(24).required().messages({ '*': 'Lançamento inválido.' }),
    categoria: categoriaSchema.required(),
});

const sugerirCategoriasSchema = Joi.object({
    lancamentos: Joi.array().max(1000).required().items(Joi.object({
        descricao: Joi.string().allow('').max(500).required(),
        tipo: Joi.string().valid('receita', 'despesa').required(),
    })).messages({ '*': 'Lançamentos inválidos.' }),
});

const tokenDeConviteSchema = Joi.object({
    token: Joi.string().max(200).required().messages({ '*': 'Convite inválido.' }),
});

const editarContaSchema = Joi.object({
    conjunta: Joi.boolean().strict().required().messages({ '*': 'Informe se a conta é dos dois.' }),
});

// Mensagem própria em todos os campos: a padrão do Joi pode repetir o valor recebido, e aqui ele é
// um segredo.
const itemIdsPluggy = Joi.array().items(Joi.string().trim().lowercase().guid().messages({ '*': 'ID de conexão inválido.' }))
    .min(1).max(10).required().messages({ '*': 'Informe de 1 a 10 IDs de conexão.' });
const conexoesPluggySchema = Joi.object({ itemIds: itemIdsPluggy });
const credencialPluggySchema = Joi.object({
    clientId: Joi.string().trim().guid().required().messages({ '*': 'Client ID inválido.' }),
    clientSecret: Joi.string().trim().min(8).max(200).required().messages({ '*': 'Client Secret inválido.' }),
    itemIds: itemIdsPluggy,
});

const diaDeVencimento = Joi.string().custom((dia, ajuda) => (
    diaCivil(dia) === dia && dia >= '2000-01-01' && dia <= '2100-12-31' ? dia : ajuda.error('any.invalid')
)).messages({ '*': 'Escolha um dia válido.' });
const camposDoVencimento = {
    titulo: Joi.string().trim().min(1).max(60).messages({ '*': 'Diga o que vence, em até 60 letras.' }),
    data: diaDeVencimento,
    valor: Joi.number().min(0.01).max(99999999).precision(2).allow(null).messages({ '*': 'Digite um valor maior que zero ou deixe em branco.' }),
    repeticao: Joi.string().valid(...REPETICOES).messages({ '*': 'Escolha se repete.' }),
    avisos: Joi.array().items(Joi.number().valid(...AVISOS_POSSIVEIS)).unique().messages({ '*': 'Escolha quando avisar.' }),
};
/** Nem `pagos` nem dona: um tem rota própria, a outra é sempre quem está logado. */
const criarVencimentoSchema = Joi.object({
    ...camposDoVencimento, titulo: camposDoVencimento.titulo.required(), data: diaDeVencimento.required(),
}).required();
const editarVencimentoSchema = Joi.object(camposDoVencimento).min(1).required().messages({ 'object.min': 'Informe o que mudou.' });
const vencimentoPagoSchema = Joi.object({
    dia: diaDeVencimento.required(),
    pago: Joi.boolean().strict().required().messages({ '*': 'Informe se está pago.' }),
}).required();
const ligarAparelhoSchema = Joi.object({ mostrarValor: Joi.boolean().strict().default(false) }).required();
const preferenciasDeAvisoSchema = Joi.object({
    avisosPorEmail: Joi.boolean().strict().required().messages({ '*': 'Informe se quer receber.' }),
}).required();

module.exports = {
    validate,
    CATEGORIAS_VALIDAS,
    schemas: {
        transacao: transacaoSchema,
        editarTransacao: editarTransacaoSchema,
        iniciarMes: iniciarMesSchema,
        importacao: importacaoSchema,
        definirLimites: definirLimitesSchema,
        alterarLimites: alterarLimitesSchema,
        criarCategoria: criarCategoriaSchema,
        editarCategoria: editarCategoriaSchema,
        investmentConfig: investmentConfigSchema,
        convite: conviteSchema,
        preferencias: preferenciasSchema,
        corDaCasa: corDaCasaSchema,
        regraCategoria: regraCategoriaSchema,
        sugerirCategorias: sugerirCategoriasSchema,
        tokenDeConvite: tokenDeConviteSchema,
        editarConta: editarContaSchema,
        credencialPluggy: credencialPluggySchema,
        conexoesPluggy: conexoesPluggySchema,
        criarVencimento: criarVencimentoSchema,
        editarVencimento: editarVencimentoSchema,
        vencimentoPago: vencimentoPagoSchema,
        ligarAparelho: ligarAparelhoSchema,
        preferenciasDeAviso: preferenciasDeAvisoSchema,
    },
};
