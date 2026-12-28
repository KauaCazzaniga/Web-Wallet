// Util: emailTemplates
// Responsabilidade: os e-mails com código: confirmar o e-mail no cadastro e trocar a senha. Vão para quem ainda não
//   entrou, então ficam sempre nas cores originais. Puro.
// Depende de: utils/emailMoldura

'use strict';

const { F_TITULO, F_TEXTO, TABELA, saudacao, paragrafo, moldura } = require('./emailMoldura');

/** Em dois grupos, para ler e digitar. */
const emGrupos = (code) => (String(code).length === 6 ? `${String(code).slice(0, 3)} ${String(code).slice(3)}` : String(code));

const emailDeCodigo = ({ name, code, titulo, frase, prazo, previa, senaoFoi }) => moldura({
    previa,
    painel: (c) => `<div style="font-family:${F_TITULO};font-size:30px;font-weight:600;line-height:1.15;letter-spacing:-0.4px;color:${c.tinta};">${titulo}</div>
          <table ${TABELA} width="100%" style="margin-top:18px;"><tr>
            <td align="center" bgcolor="${c.superficie}" style="padding:20px 8px 18px;border:1px solid ${c.linha};border-radius:16px;background-color:${c.superficie};">
              <div style="font-family:${F_TITULO};font-size:42px;font-weight:600;line-height:1.1;letter-spacing:4px;color:${c.titulo};white-space:nowrap;">${emGrupos(code)}</div>
              <div style="padding-top:8px;font-family:${F_TEXTO};font-size:15px;line-height:1.4;color:${c.apagado};">vale por ${prazo}</div>
            </td>
          </tr></table>`,
    corpo: (c) => paragrafo(c, `${saudacao(name)}${frase}`),
    rodape: senaoFoi,
});

/** @param {{ name: string, code: string }} params */
const verificationEmail = ({ name, code }) => emailDeCodigo({
    name, code,
    titulo: 'Confirme o seu e-mail',
    frase: 'Digite este código na tela do Waltrix para terminar o cadastro.',
    prazo: '24 horas',
    previa: `O seu código é ${code}`,
    senaoFoi: 'Se não foi você, ignore este e-mail. Nada acontece sem o código.',
});

/** @param {{ name: string, code: string }} params */
const passwordResetEmail = ({ name, code }) => emailDeCodigo({
    name, code,
    titulo: 'Crie uma senha nova',
    frase: 'Digite este código na tela do Waltrix para trocar a senha.',
    prazo: '15 minutos',
    previa: `O seu código é ${code}`,
    senaoFoi: 'Se não foi você, ignore este e-mail. A sua senha continua a mesma.',
});

module.exports = { verificationEmail, passwordResetEmail };
