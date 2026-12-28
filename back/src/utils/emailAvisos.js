// Util: emailAvisos
// Responsabilidade: assunto e corpo do e-mail de vencimentos (CV-5). O nome da conta é o que mais aparece: no
//   assunto e no painel, ao lado da folhinha do dia. Os outros vencimentos vêm em lista. Puro.
// Depende de: utils/emailMoldura

'use strict';

const { F_TITULO, F_TEXTO, TABELA, escapar, saudacao, paragrafo, botao, moldura } = require('./emailMoldura');

const ENDERECO = 'https://www.waltrix.com.br/calendario';
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

const emReais = (valor) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valor);
const mesDe = (dia) => MESES[Number(dia.slice(5, 7)) - 1];
const semanaDe = (dia) => SEMANA[new Date(`${dia}T00:00:00.000Z`).getUTCDay()];
const porExtenso = (dia) => `${semanaDe(dia)}, ${Number(dia.slice(8))} de ${mesDe(dia)}`;
const vence = (faltam) => {
    if (faltam < 0) return faltam === -1 ? 'venceu ontem' : `venceu há ${-faltam} dias`;
    return `vence ${faltam === 0 ? 'hoje' : faltam === 1 ? 'amanhã' : `em ${faltam} dias`}`;
};

/** Sem valor: o assunto aparece na tela bloqueada. */
const assuntoDosVencimentos = (itens) => {
    const [primeiro, ...outros] = itens;
    const inicio = `${String(primeiro.titulo).replace(/\s+/g, ' ')} ${vence(primeiro.faltam)}`;
    if (!outros.length) return inicio;
    return `${inicio}, e mais ${outros.length === 1 ? '1 vencimento' : `${outros.length} vencimentos`}`;
};

/** A folhinha do mural: mês em cima, dia embaixo. A grande leva também o dia da semana. */
const folhinha = (c, dia, grande) => {
    const [largura, raio] = grande ? [100, 14] : [54, 9];
    const mes = mesDe(dia).slice(0, 3);
    return `<table ${TABELA} width="${largura}" style="width:${largura}px;">
              <tr><td align="center" bgcolor="${c.acao}" style="padding:${grande ? 7 : 2}px 0;border-radius:${raio}px ${raio}px 0 0;background-color:${c.acao};font-family:${F_TEXTO};font-size:${grande ? 16 : 14}px;font-weight:700;line-height:1.3;color:${c.acaoTexto};">${mes}</td></tr>
              <tr><td align="center" bgcolor="${c.superficie}" style="padding:${grande ? '8px 0 11px' : '4px 0 5px'};border:1px solid ${c.linha};border-top:0;border-radius:0 0 ${raio}px ${raio}px;background-color:${c.superficie};font-family:${F_TITULO};font-size:${grande ? 50 : 23}px;font-weight:500;line-height:1.05;color:${c.titulo};">${Number(dia.slice(8))}${grande ? `<div style="padding-top:3px;font-family:${F_TEXTO};font-size:14px;font-weight:400;line-height:1.3;color:${c.apagado};">${semanaDe(dia)}</div>` : ''}</td></tr>
            </table>`;
};

const destaque = (c, i) => `<table ${TABELA} width="100%"><tr>
            <td width="100" style="width:100px;vertical-align:middle;">${folhinha(c, i.dia, true)}</td>
            <td style="padding-left:20px;vertical-align:middle;color:${c.tinta};word-break:break-word;">
              <div style="font-family:${F_TITULO};font-size:30px;font-weight:600;line-height:1.12;letter-spacing:-0.4px;color:${c.tinta};">${escapar(i.titulo)}</div>
              <div style="padding-top:6px;font-family:${F_TEXTO};font-size:18px;font-weight:700;line-height:1.35;color:${c.tinta};">${vence(i.faltam)}</div>
              ${i.valor ? `<div style="padding-top:10px;font-family:${F_TITULO};font-size:24px;font-weight:500;line-height:1.2;color:${c.tinta};">${escapar(emReais(i.valor))}</div>` : ''}
            </td>
          </tr></table>`;

const linha = (c, i) => `<tr>
            <td width="54" style="width:54px;padding:14px 0;border-top:1px solid ${c.linha};vertical-align:middle;">${folhinha(c, i.dia, false)}</td>
            <td style="padding:14px 10px 14px 16px;border-top:1px solid ${c.linha};vertical-align:middle;word-break:break-word;">
              <div style="font-family:${F_TITULO};font-size:19px;font-weight:500;line-height:1.3;color:${c.titulo};">${escapar(i.titulo)}</div>
              <div style="font-family:${F_TEXTO};font-size:15px;line-height:1.45;color:${c.texto};">${vence(i.faltam)}, ${semanaDe(i.dia)}</div>
            </td>
            <td align="right" style="padding:14px 0;border-top:1px solid ${c.linha};vertical-align:middle;font-family:${F_TITULO};font-size:18px;font-weight:500;color:${c.titulo};white-space:nowrap;">${i.valor ? escapar(emReais(i.valor)) : ''}</td>
          </tr>`;

/**
 * @param {{ name: string, cor?: string|null, itens: Array<{ titulo: string, valor: number|null, dia: string, faltam: number }> }} params
 *   itens: do que vence antes para o que vence depois. cor: a da casa (EC-14)
 * @returns {string} HTML completo
 */
const emailDeVencimentos = ({ name, itens, cor }) => {
    const [primeiro, ...outros] = itens;
    const frase = outros.length
        ? 'Estas contas estão no mural da casa e ainda não foram marcadas como pagas.'
        : 'Esta conta está no mural da casa e ainda não foi marcada como paga.';
    const jaPagou = itens.some((i) => i.faltam < 0) ? ' Se já pagou, é só marcar no calendário.' : '';
    return moldura({
        cor,
        previa: `${porExtenso(primeiro.dia).replace(/^./, (l) => l.toUpperCase())}. ${frase}`,
        painel: (c) => destaque(c, primeiro),
        corpo: (c) => `${paragrafo(c, `${saudacao(name)}${frase}${jaPagou}`)}
          ${outros.length ? `<div style="padding:24px 0 12px;font-family:${F_TITULO};font-size:21px;font-weight:500;line-height:1.3;color:${c.titulo};">Também no mural</div>
          <table ${TABELA} width="100%">${outros.map((i) => linha(c, i)).join('')}</table>` : ''}
          <div style="padding-top:${outros.length ? 14 : 22}px;">${botao(c, 'Abrir o calendário', ENDERECO)}</div>
          <div style="padding-top:14px;font-family:${F_TEXTO};font-size:15px;line-height:1.5;color:${c.apagado};">Quem pagar marca, e os dois veem.</div>`,
        rodape: 'Para não receber mais estes avisos, desligue o e-mail na tela Calendário. A outra pessoa da casa continua recebendo os dela.',
    });
};

module.exports = { assuntoDosVencimentos, emailDeVencimentos };
