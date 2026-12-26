// Testes: pdfExtractor — o PDF importado nunca pode executar código no navegador
import { describe, it, expect, vi } from 'vitest';

const { getDocument } = vi.hoisted(() => ({ getDocument: vi.fn() }));
vi.mock('pdfjs-dist/legacy/build/pdf', () => ({ getDocument, GlobalWorkerOptions: {} }));

import { extractTextFromPdf } from './pdfExtractor';

describe('extractTextFromPdf', () => {
  it('abre o PDF com a execução de código desligada', async () => {
    const pagina = { getTextContent: async () => ({ items: [{ str: 'Extrato', transform: [8, 0, 0, 8, 0, 0], width: 20 }] }) };
    getDocument.mockReturnValue({ promise: Promise.resolve({ numPages: 1, getPage: async () => pagina }) });

    await expect(extractTextFromPdf({ arrayBuffer: async () => new ArrayBuffer(1) })).resolves.toBe('Extrato');
    expect(getDocument).toHaveBeenCalledWith(expect.objectContaining({ isEvalSupported: false }));
  });
});
