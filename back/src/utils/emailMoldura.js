// Util: emailMoldura
// Responsabilidade: a moldura de todo e-mail do app: a marca, o painel na mistura das duas cores, o cartão claro e o
//   rodapé. Layout em tabela e estilo na própria tag, que é o que os leitores aceitam: o <style> só melhora (fontes
//   do site onde dá), e nada depende dele. Sem imagem: nada para bloquear nem para carregar. Puro.
// Depende de: utils/coresDoEmail

'use strict';

const { coresDoEmail } = require('./coresDoEmail');

const F_TITULO = "'Outfit', 'Avenir Next', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const F_TEXTO = "'Nunito', 'Avenir Next', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const FONTES = 'https://fonts.googleapis.com/css2?family=Nunito:wght@400;600;700&family=Outfit:wght@500;600&display=swap';
const TABELA = 'role="presentation" cellpadding="0" cellspacing="0" border="0"';

/** Texto de fora (título, nome) nunca entra cru no HTML. */
const escapar = (texto) => String(texto ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const primeiroNome = (nome) => String(nome || '').trim().split(/\s+/)[0];
/** "Oi, Ana. " ou nada, quando não há nome. */
const saudacao = (nome) => (primeiroNome(nome) ? `Oi, ${escapar(primeiroNome(nome))}. ` : '');

const paragrafo = (c, html, topo = 0) => `<div style="padding-top:${topo}px;font-family:${F_TEXTO};font-size:17px;line-height:1.55;color:${c.texto};">${html}</div>`;

/** A cor também na célula: leitor que ignora o arredondado do link ainda mostra um botão. */
const botao = (c, texto, endereco) => `<table ${TABELA}><tr>
            <td bgcolor="${c.acao}" style="border-radius:12px;background-color:${c.acao};">
              <a href="${endereco}" style="display:inline-block;padding:15px 26px;border-radius:12px;font-family:${F_TEXTO};font-size:17px;font-weight:700;line-height:1.2;color:${c.acaoTexto};text-decoration:none;">${texto}</a>
            </td>
          </tr></table>`;

/** O ponto da marca: metade de cada cor. */
const ponto = (c) => `<td style="padding-left:6px;vertical-align:middle;"><table ${TABELA}><tr>
              <td width="6" height="12" bgcolor="${c.tracoInicio}" style="width:6px;height:12px;border-radius:6px 0 0 6px;font-size:0;line-height:0;">&nbsp;</td>
              <td width="6" height="12" bgcolor="${c.tracoFim}" style="width:6px;height:12px;border-radius:0 6px 6px 0;font-size:0;line-height:0;">&nbsp;</td>
            </tr></table></td>`;

/**
 * @param {object} params
 * @param {string} params.previa   - a linha que aparece na lista de e-mails e na tela bloqueada. Sem valores
 * @param {string|null} [params.cor] - cor da casa (EC-14)
 * @param {(cores: object) => string} params.painel - HTML sobre a mistura: letra sempre em `cores.tinta`
 * @param {(cores: object) => string} params.corpo
 * @param {string} params.rodape
 * @returns {string} HTML completo
 */
const moldura = ({ previa, cor, painel, corpo, rodape }) => {
    const c = coresDoEmail(cor);
    return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="light" />
  <meta name="supported-color-schemes" content="light" />
  <meta name="format-detection" content="telephone=no, date=no, address=no, email=no" />
  <title>Waltrix</title>
  <style>@import url('${FONTES}');</style>
  <style>a[x-apple-data-detectors] { color: inherit !important; text-decoration: none !important; font: inherit !important; }</style>
</head>
<body style="margin:0;padding:0;background-color:${c.fundo};">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:${c.fundo};">${escapar(previa)}${'&#847;&zwnj;&nbsp;'.repeat(60)}</div>
  <table ${TABELA} width="100%" bgcolor="${c.fundo}" style="background-color:${c.fundo};">
    <tr><td align="center" style="padding:28px 14px 36px;">
      <table ${TABELA} width="100%" style="max-width:560px;">
        <tr><td style="padding:0 6px 16px;"><table ${TABELA}><tr>
            <td style="font-family:${F_TITULO};font-size:26px;font-weight:600;line-height:1.2;letter-spacing:-0.3px;color:${c.titulo};">Waltrix</td>
            ${ponto(c)}
          </tr></table></td></tr>
        <tr><td bgcolor="${c.misturaMeio}" style="padding:26px 22px;border-radius:24px 24px 0 0;background-color:${c.misturaMeio};background-image:linear-gradient(105deg,${c.misturaInicio} 6%,${c.misturaMeio} 50%,${c.misturaFim} 94%);">
          ${painel(c)}
        </td></tr>
        <tr><td bgcolor="${c.superficie}" style="padding:26px 22px 30px;border-radius:0 0 24px 24px;background-color:${c.superficie};">
          ${corpo(c)}
        </td></tr>
        <tr><td style="padding:20px 8px 0;font-family:${F_TEXTO};font-size:14px;line-height:1.55;color:${c.apagado};">${rodape}</td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
};

module.exports = { F_TITULO, F_TEXTO, TABELA, escapar, saudacao, paragrafo, botao, moldura };
