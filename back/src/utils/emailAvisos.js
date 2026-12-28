// Util: emailAvisos
// Responsabilidade: assunto e corpo do e-mail de vencimentos, nas cores claras do app. Layout em tabela e
//   estilo na própria tag, que é o que os leitores de e-mail aceitam. Puro.
// Depende de: nada

'use strict';

const FONTE = "'Nunito', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const COR = { fundo: '#F4F6FA', cartao: '#FFFFFF', titulo: '#2A3450', texto: '#465070', apagado: '#5A6381', linha: '#E6E9F1', azul: '#8CC4F2', rosa: '#FBA6C3' };
const ENDERECO = 'https://www.waltrix.com.br/calendario';
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** Título e nome são texto livre: nunca entram crus no HTML. */
const escapar = (texto) => String(texto ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const emReais = (valor) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valor);
const porExtenso = (dia) => `${Number(dia.slice(8))} de ${MESES[Number(dia.slice(5, 7)) - 1]}`;
const quando = (faltam) => (faltam <= 0 ? 'hoje' : faltam === 1 ? 'amanhã' : `em ${faltam} dias`);
const primeiroNome = (nome) => String(nome || '').trim().split(/\s+/)[0];

/** Sem valor: o assunto aparece na tela bloqueada. */
const assuntoDosVencimentos = (itens) => {
    const [primeiro, ...outros] = itens;
    const inicio = `${String(primeiro.titulo).replace(/\s+/g, ' ')} vence ${quando(primeiro.faltam)}`;
    if (!outros.length) return inicio;
    return `${inicio}, e mais ${outros.length === 1 ? '1 vencimento' : `${outros.length} vencimentos`}`;
};

/**
 * @param {{ name: string, itens: Array<{ titulo: string, valor: number|null, dia: string, faltam: number }> }} params
 * @returns {string} HTML completo
 */
const emailDeVencimentos = ({ name, itens }) => {
    const nome = primeiroNome(name);
    const linhas = itens.map((i) => `
          <tr>
            <td style="padding:14px 0;border-top:1px solid ${COR.linha};font-family:${FONTE};">
              <div style="font-size:17px;font-weight:700;color:${COR.titulo};line-height:1.35;">${escapar(i.titulo)}</div>
              <div style="font-size:15px;color:${COR.texto};line-height:1.5;">Vence ${quando(i.faltam)}, ${porExtenso(i.dia)}</div>
            </td>
            <td align="right" style="padding:14px 0 14px 16px;border-top:1px solid ${COR.linha};font-family:${FONTE};font-size:17px;font-weight:700;color:${COR.titulo};white-space:nowrap;">${i.valor ? escapar(emReais(i.valor)) : ''}</td>
          </tr>`).join('');

    return `<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /><meta name="color-scheme" content="light" /><title>Waltrix</title></head>
<body style="margin:0;padding:0;background-color:${COR.fundo};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${COR.fundo}">
    <tr><td align="center" style="padding:32px 16px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${COR.cartao}" style="max-width:520px;border-radius:16px;overflow:hidden;">
        <tr>
          <td width="50%" height="6" bgcolor="${COR.azul}" style="font-size:0;line-height:0;">&nbsp;</td>
          <td width="50%" height="6" bgcolor="${COR.rosa}" style="font-size:0;line-height:0;">&nbsp;</td>
        </tr>
        <tr><td colspan="2" style="padding:28px 28px 8px;font-family:${FONTE};">
          <div style="font-size:18px;font-weight:700;color:${COR.titulo};">Waltrix</div>
          <div style="padding-top:18px;font-size:24px;font-weight:700;line-height:1.25;color:${COR.titulo};">${itens.length === 1 ? 'Um vencimento chegando' : `${itens.length} vencimentos chegando`}</div>
          <div style="padding:8px 0 16px;font-size:16px;line-height:1.5;color:${COR.texto};">${nome ? `Oi, ${escapar(nome)}. ` : ''}Isto está no mural da casa e ainda não foi marcado como pago.</div>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${linhas}
          </table>
        </td></tr>
        <tr><td colspan="2" style="padding:12px 28px 28px;font-family:${FONTE};">
          <a href="${ENDERECO}" style="display:inline-block;padding:14px 22px;border-radius:10px;background-color:${COR.titulo};color:#FFFFFF;font-size:16px;font-weight:700;text-decoration:none;">Abrir o calendário</a>
          <div style="padding-top:22px;font-size:14px;line-height:1.5;color:${COR.apagado};">Para não receber mais estes avisos, desligue o e-mail na tela Calendário. A outra pessoa da casa continua recebendo os dela.</div>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
};

module.exports = { assuntoDosVencimentos, emailDeVencimentos };
