// Utilitário: transaction
// Responsabilidade: ler o dia de uma data vinda da API ou de um PDF
// Depende de: nada (funções puras)

/**
 * Dia do calendário ("YYYY-MM-DD") de uma data vinda da API. Data sem hora é gravada como
 * meia-noite UTC: convertê-la para o fuso do Brasil mostraria o dia anterior. Data com hora
 * (lançamento do banco) usa o fuso local.
 * @param {string|Date|null} raw
 * @returns {string|null}
 */
export const dataCivil = (raw) => {
  const texto = raw instanceof Date && !Number.isNaN(raw.getTime()) ? raw.toISOString() : raw;
  return normalizeDate(String(texto || '').replace(/T00:00:00(\.0+)?Z$/, ''));
};

/**
 * Normaliza uma string de data para o formato "YYYY-MM-DD".
 * Aceita ISO strings, objetos Date e strings já no formato correto.
 * @param {string|Date|null} raw
 * @returns {string|null}
 */
export const normalizeDate = (raw) => {
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(raw))) return String(raw).slice(0, 10);

  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return null;

  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
