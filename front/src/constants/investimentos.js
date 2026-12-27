// Constante: investimentos
// Responsabilidade: interruptor da pausa de aportes em ativo. Espelha
//   `INVESTIMENTOS_CONGELADOS` do backend (RP-12): até as posições virem do banco
//   (etapa 2), `PATCH /investments/:id/aportar` responde 409.
// Depende de: nada

export const APORTE_ATIVO_PAUSADO = true;

export const MOTIVO_APORTE_PAUSADO =
  'Aportes em ativos estão pausados até as posições virem direto do banco.';

// O patrimônio de ativos congelados não anda, então a curva seria uma linha inventada.
export const MOTIVO_EVOLUCAO_OCULTA =
  'O gráfico de evolução do patrimônio volta quando as posições vierem direto do banco.';
