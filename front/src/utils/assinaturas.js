// Util: assinaturas
// Responsabilidade: contas e nomes da tela Assinaturas: custo por mês, de quem é e qual serviço é.
// Depende de: constants/assinaturas

import { ASSINATURAS, ASSINATURAS_PREFIX, CATEGORIA_OUTRA_ASSINATURA } from '../constants/assinaturas';

const centavos = (valor) => Math.round(Number(valor || 0) * 100) / 100;

export const estaAtiva = (assinatura) => assinatura.status === 'ativo';

/** Quanto pesa em cada mês: a anual conta um doze avos. */
export const custoPorMes = ({ valor, billing_cycle: ciclo }) => (ciclo === 'anual' ? Number(valor) / 12 : Number(valor));

/**
 * Totais só das ativas: pausada não é cobrada.
 * @returns {{ porMes: number, porAno: number, porPessoa: Record<string, number> }} `porPessoa` é por mês
 */
export const resumirAssinaturas = (assinaturas) => {
  const ativas = assinaturas.filter(estaAtiva);
  const porPessoa = {};
  ativas.forEach((a) => { porPessoa[a.usuario_id] = (porPessoa[a.usuario_id] || 0) + custoPorMes(a); });
  const porMes = ativas.reduce((soma, a) => soma + custoPorMes(a), 0);
  return {
    porMes: centavos(porMes),
    // Do valor sem arredondar: 12 × o arredondado erraria os centavos da anual.
    porAno: centavos(porMes * 12),
    porPessoa: Object.fromEntries(Object.entries(porPessoa).map(([id, valor]) => [id, centavos(valor)])),
  };
};

const compactar = (texto) => String(texto || '').toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * Categoria a partir do nome escrito: "Spotify Duo" é Spotify. Nome curto casa só inteiro ("Max" não pode
 * achar "Maxima Academia").
 */
export const categoriaPeloNome = (nome) => {
  const escrito = ` ${compactar(nome)} `;
  const servico = ASSINATURAS.find((a) => escrito.includes(` ${compactar(a.label)} `));
  return servico ? `${ASSINATURAS_PREFIX}${servico.key}` : CATEGORIA_OUTRA_ASSINATURA;
};

/** 'musica' | 'video' | 'nuvem' | 'ia' | 'criacao' | 'outro' */
export const tipoDoServico = (categoria) =>
  ASSINATURAS.find((a) => `${ASSINATURAS_PREFIX}${a.key}` === categoria)?.tipo || 'outro';
