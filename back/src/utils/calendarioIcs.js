// Util: calendarioIcs
// Responsabilidade: o arquivo que o calendário do iPhone assina (iCalendar, RFC 5545): um evento de dia
//   inteiro por vencimento, com os alertas. Puro.
// Depende de: utils/vencimentos
//
// Cada vez vira um evento próprio, sem regra de repetição: "todo dia 31" em RRULE pula os meses curtos,
// e assim cada uma pode aparecer como paga.

'use strict';

const { estaPago, ocorrencias, somarDias } = require('./vencimentos');

const TITULO = 'Waltrix';
const ENDERECO = 'https://www.waltrix.com.br/calendario';
/** Os alertas tocam às 9h. */
const HORA = 9;

/** Texto livre não pode abrir outra propriedade: barra, vírgula, ponto e vírgula e quebra são escapados. */
const escapar = (texto) => String(texto)
    .replace(/[\u0000-\u0009\u000b\u000c\u000e-\u001f\u007f]/g, ' ')
    .replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');

/** Linha de no máximo 75 bytes, sem partir uma letra acentuada; a continuação começa com espaço. */
const dobrar = (linha) => {
    const partes = [];
    let atual = '';
    for (const letra of linha) {
        if (Buffer.byteLength(atual + letra) > (partes.length ? 74 : 75)) { partes.push(atual); atual = ''; }
        atual += letra;
    }
    return [...partes, atual].join('\r\n ');
};

const compacto = (dia) => dia.replace(/-/g, '');
const carimbo = (data) => new Date(data).toISOString().replace(/[-:]|\.\d{3}/g, '');
const gatilho = (dias) => (dias ? `-PT${dias * 24 - HORA}H` : `PT${HORA}H`);
const emReais = (valor) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valor).replace(/\u00a0/g, ' ');

const alerta = (dias, titulo) => [
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${titulo}`, `TRIGGER:${gatilho(dias)}`, 'END:VALARM',
];

/**
 * @param {Array<object>} vencimentos
 * @param {{ de: string, ate: string, mostrarValor?: boolean, agora?: Date }} opcoes
 * @returns {string}
 */
const montarCalendario = (vencimentos, { de, ate, mostrarValor = false, agora = new Date() }) => {
    const eventos = vencimentos.flatMap((v) => ocorrencias(v, de, ate).map((dia) => {
        const pago = estaPago(v, dia);
        const nome = mostrarValor && v.valor ? `${v.titulo}, ${emReais(v.valor)}` : v.titulo;
        const titulo = escapar(pago ? `✓ ${nome}` : nome);
        return [
            'BEGIN:VEVENT',
            `UID:${v._id}-${compacto(dia)}@waltrix.com.br`,
            `DTSTAMP:${carimbo(v.updatedAt || agora)}`,
            `DTSTART;VALUE=DATE:${compacto(dia)}`,
            `DTEND;VALUE=DATE:${compacto(somarDias(dia, 1))}`,
            `SUMMARY:${titulo}`,
            `DESCRIPTION:${escapar(pago ? 'Já está pago.' : 'Vence hoje. Está no mural do Waltrix.')}`,
            `URL:${ENDERECO}`,
            // Lembrete não ocupa a agenda.
            'TRANSP:TRANSPARENT',
            ...(pago ? [] : [...(v.avisos || [])].sort((a, b) => b - a).flatMap((dias) => alerta(dias, titulo))),
            'END:VEVENT',
        ];
    }));

    return [
        'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Waltrix//Mural//PT-BR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
        `X-WR-CALNAME:${TITULO}`, 'X-WR-TIMEZONE:America/Sao_Paulo',
        'REFRESH-INTERVAL;VALUE=DURATION:PT4H', 'X-PUBLISHED-TTL:PT4H',
        ...eventos.flat(),
        'END:VCALENDAR',
    ].map(dobrar).join('\r\n') + '\r\n';
};

module.exports = { montarCalendario };
