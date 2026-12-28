// Apoio de teste: espacoServidor
// Responsabilidade: subir o app real (rotas, JWT e middlewares) em uma porta livre, sobre o banco em
//   memória, com um casal e uma terceira pessoa. O isolamento só está provado se passar pela rota.
// Depende de: server.js, testes/bancoFalso

import jwt from 'jsonwebtoken';
import app from '../server.js';
import User from '../models/User';
import Wallet from '../models/Wallet';
import Goal from '../models/Goal';
import Investment from '../models/Investment';
import Subscription from '../models/Subscription';
import Lancamento from '../models/Lancamento';
import Orcamento from '../models/Orcamento';
import ContaBancaria from '../models/ContaBancaria';
import ConexaoBancaria from '../models/ConexaoBancaria';
import CategoriaPersonalizada from '../models/CategoriaPersonalizada';
import Espaco from '../models/Espaco';
import Vencimento from '../models/Vencimento';
import LinkCalendario from '../models/LinkCalendario';
import AvisoEnviado from '../models/AvisoEnviado';
import { instalarBanco, semConexao } from './bancoFalso';

export const ANA = 'a1a1a1a1a1a1a1a1a1a1a1a1';
export const BIA = 'b2b2b2b2b2b2b2b2b2b2b2b2';
export const TERCEIRO = 'c3c3c3c3c3c3c3c3c3c3c3c3';

export const montarBanco = () => {
  semConexao();
  process.env.JWT_SECRET = 'segredo-de-teste';
  const banco = instalarBanco([
    { Model: User, unico: ['email'] }, { Model: Wallet }, { Model: Goal }, { Model: Investment }, { Model: Subscription },
    { Model: Lancamento, unico: ['usuario_id', 'idExterno'] },
    { Model: Orcamento, unico: ['usuario_id', 'competencia'] },
    { Model: ContaBancaria, unico: ['usuario_id', 'idExterno'] },
    { Model: ConexaoBancaria, unico: ['usuario_id', 'itemId'] },
    { Model: CategoriaPersonalizada, unico: ['usuario_id', 'chave'] },
    { Model: Vencimento }, { Model: LinkCalendario, unico: ['tokenHash'] }, { Model: AvisoEnviado, unico: ['_id'] },
  ]);
  for (const [_id, name] of [[ANA, 'Ana'], [BIA, 'Bia'], [TERCEIRO, 'Caio']]) {
    banco.semear(User, { _id, name, email: `${name.toLowerCase()}@teste.com`, password: 'x', emailVerified: true });
  }
  return banco;
};

export const juntar = (banco) => banco.semear(Espaco, { membros: [ANA, BIA] });

export const subir = async () => {
  const servidor = await new Promise((ok) => { const s = app.listen(0, '127.0.0.1', () => ok(s)); });
  const base = `http://127.0.0.1:${servidor.address().port}/api`;
  const pedir = async (quem, metodo, caminho, corpo) => {
    const token = quem && jwt.sign({ id: quem }, 'segredo-de-teste');
    const r = await fetch(`${base}${caminho}`, {
      method: metodo,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: corpo === undefined ? undefined : typeof corpo === 'string' ? corpo : JSON.stringify(corpo),
    });
    const texto = await r.text();
    return { status: r.status, body: JSON.parse(texto), texto };
  };
  return { base, pedir, fechar: () => new Promise((ok) => { servidor.close(ok); servidor.closeAllConnections(); }) };
};
