// Apoio de teste: bancoFalso
// Responsabilidade: banco em memória para os models, com o recorte de Mongo que o backend usa.
//   Existe porque idempotência, trava e edição concorrente são regras sobre o estado gravado:
//   conferir só os argumentos de um mock não provaria nenhuma delas.
// Depende de: vitest
//
// Os documentos passam pelo schema real, então default, enum e coerência de direção valem aqui.

import { vi } from 'vitest';
import mongoose from 'mongoose';
import Espaco from '../models/Espaco';
import ConviteEspaco from '../models/ConviteEspaco';
import CredencialPluggy from '../models/CredencialPluggy';
import ItemPluggy from '../models/ItemPluggy';
import RegraCategoria from '../models/RegraCategoria';

/** Consultados por quase toda rota: entram vazios quando o teste não os declara. */
const SEMPRE = [
  { Model: Espaco, unico: ['membros'] }, { Model: ConviteEspaco, unico: ['tokenHash'] },
  { Model: CredencialPluggy, unico: ['_id'] }, { Model: ItemPluggy, unico: ['_id'] },
  { Model: RegraCategoria, unico: ['usuario_id', 'chave', 'tipo'] },
];

const norm = (v) => {
  if (v instanceof Date) return v.getTime();
  if (v == null) return null;
  return v instanceof mongoose.Types.ObjectId ? String(v) : v;
};
/** Como no Mongo, `lista.campo` lê o campo de cada elemento. */
const ler = (doc, caminho) => caminho.split('.').reduce((o, k) => (
  o == null ? undefined : Array.isArray(o) ? o.map((e) => e?.[k]) : o[k]), doc);

const OPERADORES = {
  $ne: (a, b) => (Array.isArray(a) ? !a.map(norm).includes(norm(b)) : a !== norm(b)),
  $in: (a, b) => b.map(norm).includes(a),
  $nin: (a, b) => !b.map(norm).includes(a),
  $lt: (a, b) => a != null && a < norm(b),
  $lte: (a, b) => a != null && a <= norm(b),
  $gt: (a, b) => a != null && a > norm(b),
};

const casa = (doc, filtro) => Object.entries(filtro).every(([campo, cond]) => {
  if (campo === '$or') return cond.some((f) => casa(doc, f));
  const valor = norm(ler(doc, campo));
  const ehOperador = cond && typeof cond === 'object' && !(cond instanceof Date) && Object.keys(cond).some((k) => k[0] === '$');
  // Como no Mongo, igualdade contra um campo lista procura dentro dela.
  if (!ehOperador) return Array.isArray(valor) ? valor.map(norm).includes(norm(cond)) : valor === norm(cond);
  return Object.entries(cond).every(([op, arg]) => {
    if (!OPERADORES[op]) throw new Error(`bancoFalso: operador ${op} não suportado`);
    return OPERADORES[op](valor, arg);
  });
});

/** Índice sobre lista: basta um elemento em comum para colidir. */
const colide = (a, b) => (Array.isArray(a) ? a.some((x) => [].concat(b).map(norm).includes(norm(x))) : norm(a) === norm(b));

const duplicado = () => Object.assign(new Error('E11000 duplicate key'), { code: 11000 });

/**
 * Instala o banco nos models e devolve acesso direto às coleções.
 * @param {Array<{ Model: object, unico?: string[] }>} definicoes - `unico`: campos do índice único
 */
export const instalarBanco = (definicoes) => {
  const colecoes = new Map();

  const declarados = new Set(definicoes.map((d) => d.Model.modelName));
  for (const { Model, unico } of [...definicoes, ...SEMPRE.filter((d) => !declarados.has(d.Model.modelName))]) {
    const docs = [];
    colecoes.set(Model.modelName, docs);

    const conferirUnico = (novo, ignorar) => {
      if (!unico || unico.some((c) => norm(novo[c]) === null)) return;
      if (docs.some((d) => d !== ignorar && unico.every((c) => colide(d[c], novo[c])))) throw duplicado();
    };
    const inserir = (dados) => {
      const doc = new Model(dados);
      const erro = doc.validateSync();
      if (erro) throw erro;
      const plano = doc.toObject({ flattenMaps: true });
      conferirUnico(plano);
      docs.push(plano);
      return plano;
    };
    const documento = (plano) => {
      if (!plano) return null;
      const vista = { ...plano };
      Object.defineProperties(vista, {
        toObject: { value() { return { ...this }; } },
        save: { value: async function save() {
          const erro = new Model({ ...this }).validateSync();
          if (erro) throw erro;
          Object.assign(plano, this);
          return this;
        } },
      });
      return vista;
    };
    const atualizar = (filtro, update, { upsert } = {}) => {
      const achado = docs.find((d) => casa(d, filtro));
      if (achado) {
        const novo = { ...achado, ...(update.$set || {}) };
        for (const [c, n] of Object.entries(update.$inc || {})) novo[c] = (achado[c] || 0) + n;
        for (const [c, item] of Object.entries(update.$push || {})) novo[c] = [...(achado[c] || []), item];
        for (const [c, filtroDoItem] of Object.entries(update.$pull || {})) novo[c] = (achado[c] || []).filter((e) => !casa(e, filtroDoItem));
        conferirUnico(novo, achado);
        return Object.assign(achado, novo);
      }
      if (!upsert) return null;
      const iguais = Object.fromEntries(Object.entries(filtro).filter(([k]) => k[0] !== '$'));
      return inserir({ ...iguais, ...(update.$setOnInsert || {}), ...(update.$set || {}) });
    };
    const consulta = (executar, um) => {
      let lean = false;
      let ordem = null;
      const q = {
        sort: (o) => { ordem = o; return q; },
        select: () => q,
        lean: () => { lean = true; return q; },
        then: (ok, falha) => Promise.resolve().then(() => {
          let achados = executar();
          if (ordem) {
            achados = [...achados].sort((a, b) => {
              for (const [campo, sentido] of Object.entries(ordem)) {
                const [x, y] = [norm(a[campo]), norm(b[campo])];
                if (x !== y) return (x < y ? -1 : 1) * sentido;
              }
              return 0;
            });
          }
          const saida = achados.map((d) => (lean ? { ...d } : documento(d)));
          return um ? saida[0] ?? null : saida;
        }).then(ok, falha),
      };
      return q;
    };

    const espiar = (metodo, impl) => vi.spyOn(Model, metodo).mockImplementation(impl);
    espiar('find', (filtro = {}) => consulta(() => docs.filter((d) => casa(d, filtro))));
    espiar('findOne', (filtro = {}) => consulta(() => docs.filter((d) => casa(d, filtro)), true));
    espiar('findById', (id) => consulta(() => docs.filter((d) => casa(d, { _id: id })), true));
    espiar('distinct', async (campo, filtro) => [...new Set(docs.filter((d) => casa(d, filtro)).map((d) => d[campo]))]);
    espiar('create', async (dados) => documento(inserir(dados)));
    espiar('insertMany', async (lista) => lista.map((d) => documento(inserir(d))));
    espiar('updateOne', async (f, u, o) => atualizar(f, u, o));
    espiar('updateMany', async (f, u) => { docs.filter((d) => casa(d, f)).forEach((d) => Object.assign(d, u.$set)); });
    espiar('findOneAndUpdate', async (f, u, o) => { const d = atualizar(f, u, o); return d && { ...d }; });
    const apagar = (filtro, limite) => {
      const alvos = docs.filter((d) => casa(d, filtro)).slice(0, limite);
      alvos.forEach((d) => docs.splice(docs.indexOf(d), 1));
      return { deletedCount: alvos.length };
    };
    espiar('deleteOne', async (f) => apagar(f, 1));
    espiar('deleteMany', async (f) => apagar(f));
    espiar('createIndexes', async () => {});
    espiar('bulkWrite', async (operacoes) => {
      const falhas = [];
      for (const { updateOne: o } of operacoes) {
        try { atualizar(o.filter, o.update, o); } catch (e) { if (e.code !== 11000) throw e; falhas.push(e); }
      }
      if (falhas.length) throw Object.assign(duplicado(), { writeErrors: falhas });
    });
  }

  return {
    docs: (Model) => colecoes.get(Model.modelName),
    /** Insere direto, sem passar por regra nenhuma. */
    semear: (Model, dados) => {
      const plano = new Model(dados).toObject({ flattenMaps: true });
      colecoes.get(Model.modelName).push(plano);
      return plano;
    },
  };
};

/** RP-0: métodos de escrita que nunca podem ser chamados no arquivo antigo. */
export const ESCRITAS = ['create', 'insertMany', 'updateOne', 'updateMany', 'findOneAndUpdate', 'bulkWrite', 'deleteOne', 'deleteMany'];

/** Curto-circuita connectDB, que devolve cedo se já houver conexão em cache. */
export const semConexao = () => {
  if (!global.mongoose) global.mongoose = { conn: null, promise: null };
  global.mongoose.conn = global.mongoose.conn || {};
};

export const makeRes = () => {
  const res = { _status: 200, _body: null };
  res.status = (c) => { res._status = c; return res; };
  res.json = (b) => { res._body = b; return res; };
  return res;
};
