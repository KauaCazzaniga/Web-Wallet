import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf';

const PDF_WORKER_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
const LINE_Y_TOLERANCE = 2.5;
const PAGE_BATCH_SIZE = 3;
// Alguns PDFs (ex.: Extrato Consolidado do Santander) emitem um fragmento de texto
// por glifo. Juntar fragmentos sempre com espaco quebra "01/09" em "01 / 09" e
// "19,96-" em "19 , 96 -", deixando o extrato ilegivel para o parser. Em vez disso,
// decidimos o espaco pelo gap horizontal entre fragmentos: dentro de uma palavra o
// gap e ~0, entre palavras e >= ~0.2em. O limiar e relativo ao tamanho da fonte.
const SPACE_GAP_RATIO = 0.1;
const DEFAULT_FONT_SIZE = 8;

pdfjsLib.GlobalWorkerOptions.workerSrc = PDF_WORKER_CDN;

const normalizarFragmento = (item) => {
  const transform = item?.transform || [];

  return {
    texto: String(item?.str || '').trim(),
    x: Number(transform[4] || 0),
    y: Number(transform[5] || 0),
    largura: Number(item?.width || 0),
    tamanhoFonte:
      Math.hypot(Number(transform[0]) || 0, Number(transform[1]) || 0) || DEFAULT_FONT_SIZE,
  };
};

const agruparItensPorLinha = (items = []) => {
  const normalizados = items
    .map(normalizarFragmento)
    .filter((item) => item.texto)
    .sort((a, b) => {
      if (Math.abs(a.y - b.y) > LINE_Y_TOLERANCE) {
        return b.y - a.y;
      }

      return a.x - b.x;
    });

  return normalizados.reduce((linhas, item) => {
    const ultimaLinha = linhas[linhas.length - 1];

    if (!ultimaLinha || Math.abs(ultimaLinha.y - item.y) > LINE_Y_TOLERANCE) {
      linhas.push({ y: item.y, itens: [item] });
      return linhas;
    }

    ultimaLinha.itens.push(item);
    return linhas;
  }, []);
};

const montarTextoDaLinha = (itens = []) => {
  const ordenados = [...itens].sort((a, b) => a.x - b.x);

  let texto = '';
  let fimAnterior = null;

  ordenados.forEach((item) => {
    if (!item.texto) return;

    if (fimAnterior !== null) {
      const gap = item.x - fimAnterior;
      const limiar = (item.tamanhoFonte || DEFAULT_FONT_SIZE) * SPACE_GAP_RATIO;
      if (gap > limiar && !/\s$/.test(texto)) {
        texto += ' ';
      }
    }

    texto += item.texto;
    fimAnterior = item.x + item.largura;
  });

  return texto.replace(/\s+/g, ' ').trim();
};

export const montarTextoDaPagina = (items = []) =>
  agruparItensPorLinha(items)
    .map((linha) => montarTextoDaLinha(linha.itens))
    .filter(Boolean)
    .join('\n')
    .trim();

const extrairPagina = async (pdf, pageNumber) => {
  const page = await pdf.getPage(pageNumber);
  const content = await page.getTextContent({ normalizeWhitespace: true });
  return montarTextoDaPagina(content.items);
};

const extrairPaginas = async (pdf) => {
  const paginas = [];

  for (let inicio = 1; inicio <= pdf.numPages; inicio += PAGE_BATCH_SIZE) {
    const numeros = Array.from(
      { length: Math.min(PAGE_BATCH_SIZE, pdf.numPages - inicio + 1) },
      (_, index) => inicio + index,
    );

    const textos = await Promise.all(numeros.map((numero) => extrairPagina(pdf, numero)));
    paginas.push(...textos);
  }

  return paginas;
};

export const extractTextFromPdf = async (file) => {
  try {
    const data = await file.arrayBuffer();
    // Esta versão do leitor pode executar código embutido em um PDF malicioso (CVE-2024-4367).
    const loadingTask = pdfjsLib.getDocument({ data, isEvalSupported: false });
    const pdf = await loadingTask.promise;
    const paginas = await extrairPaginas(pdf);

    const texto = paginas.filter(Boolean).join('\n\n').trim();

    if (!texto) {
      throw new Error('Nao foi possivel ler este arquivo. Tente um extrato em formato texto.');
    }

    return texto;
  } catch (error) {
    console.error('[extractTextFromPdf]', error);
    throw new Error('Nao foi possivel ler este arquivo. Tente um extrato em formato texto.');
  }
};
