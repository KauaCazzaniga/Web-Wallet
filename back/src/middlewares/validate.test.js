import { describe, it, expect } from 'vitest';
import { schemas } from './validate';

const item = (extra = {}) => ({
    competencia: '2026-12', tipo: 'despesa', categoria: 'Outros',
    valor: 39.9, descricao: 'NETFLIX', data_hora: '2026-12-01', tags: [], ...extra,
});
const erroDe = (transacoes) => schemas.importacao.validate({ transacoes }).error?.details[0].message;

describe('importação de extrato — categorias', () => {
    it('aceita lote com assinatura entre outras transações', () => {
        expect(erroDe([item(), item({ categoria: 'Assinaturas Online' })])).toBeUndefined();
    });

    it('aceita categoria personalizada', () => {
        expect(erroDe([item({ categoria: 'Viagem' })])).toBeUndefined();
    });

    it('limita a importação a 200 transações', () => {
        expect(erroDe(Array(200).fill(item()))).toBeUndefined();
        expect(erroDe(Array(201).fill(item()))).toBe('Máximo de 200 transações por importação.');
    });
});

describe('nova transação — categorias', () => {
    it('aceita a categoria Assinaturas Online oferecida no formulário', () => {
        expect(schemas.transacao.validate(item({ categoria: 'Assinaturas Online' })).error).toBeUndefined();
    });

    it('criar, importar e editar aplicam a mesma regra à categoria', () => {
        const motivos = (categoria) => [
            schemas.transacao.validate(item({ categoria })).error?.message,
            erroDe([item({ categoria })]),
            schemas.editarTransacao.validate({ categoria }).error?.message,
        ];
        expect(motivos('Viagem')).toEqual([undefined, undefined, undefined]);
        expect(motivos('  ')).toEqual(Array(3).fill('categoria não pode estar vazia.'));
        expect(motivos('x'.repeat(61))).toEqual(Array(3).fill('categoria deve ter até 60 caracteres.'));
    });
});
