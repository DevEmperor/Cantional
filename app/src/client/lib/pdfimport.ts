// Chord charts from PDF files and photos, read in the browser: the text of a PDF with its place on the
// page (pdf.js), or for scans and photos text recognition (Tesseract), then readChart (@cantional/canti)
// puts the chords over the letters they stand above. Nothing leaves the device. Both libraries are
// loaded only when a PDF or picture is read; the text recognition files come from /ocr/ (vite.config.ts)
// and are kept by the service worker once used.
import { mendTitle, piecesFromOcr, piecesFromPdf, readChart, type ChartRead, type OcrWord, type PageText, type PdfTextItem } from '@cantional/canti';
import PdfWorker from './pdf-worker.ts?worker';

/** Where the reading of a file stands, for the progress shown while it runs. */
export interface ReadStep {
  /** Opening the PDF; loading the text recognition (once); recognising the text of a page. */
  phase: 'open' | 'load' | 'recognize';
  page: number;
  pages: number;
  /** 0 to 1 within the phase. */
  progress: number;
}

export interface FileRead {
  read: ChartRead;
  /** Read with text recognition (a scan or a photo): worth a careful look. */
  recognized: boolean;
}

const PICTURE = /\.(jpe?g|png|webp|gif|bmp)$/i;
export const isPdf = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
export const isPicture = (f: File) => f.type.startsWith('image/') || PICTURE.test(f.name);

// ---------- pdf.js ----------

type PdfJs = typeof import('pdfjs-dist/legacy/build/pdf.mjs');
let pdfjsLoaded: Promise<PdfJs> | null = null;
let pdfWorker: Worker | null = null;
async function pdfjs(): Promise<PdfJs> {
  pdfjsLoaded ??= import('./modern.ts').then(() => import('pdfjs-dist/legacy/build/pdf.mjs'));
  const lib = await pdfjsLoaded;
  if (!pdfWorker) {
    pdfWorker = new PdfWorker();
    lib.GlobalWorkerOptions.workerPort = pdfWorker;
  }
  return lib;
}

/** PDF files being read just now (another import may have begun while one ends). */
let pdfsOpen = 0;

/** Ends the PDF reader's worker when an import is done, so its memory is given back. */
export async function endPdf() {
  if (!pdfWorker || !pdfjsLoaded || pdfsOpen > 0) return;
  pdfWorker.terminate();
  pdfWorker = null;
  (await pdfjsLoaded).GlobalWorkerOptions.workerPort = null;
}

// ---------- Text recognition ----------

/** A browser that cannot run the text recognition (WebAssembly, under the app's security rules). */
export class NoPictureReading extends Error {
  constructor() {
    super('This browser cannot run the text recognition');
    this.name = 'NoPictureReading';
  }
}

/** Whether WebAssembly may run here: an empty module, compiled (Safari before 16 forbids it under the app's rules). */
function canRunWasm(): boolean {
  try {
    new WebAssembly.Module(new Uint8Array([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0]));
    return true;
  } catch {
    return false;
  }
}

/** The files of the text recognition, versioned with the library (see vite.config.ts). */
const OCR_BASE = `/ocr/${__OCR_VERSION__}`;
type Recognizer = Awaited<ReturnType<typeof import('tesseract.js').createWorker>>;

/**
 * Text recognition for one import: started when the first picture needs it (loading its files is the
 * slow part the first time), ended with the import, so its memory is given back.
 */
export class TextRecognition {
  private worker: Promise<Recognizer> | null = null;
  private report: ((s: { status: string; progress: number }) => void) | null = null;

  private start(): Promise<Recognizer> {
    this.worker ??= import('tesseract.js').then(({ createWorker }) =>
      createWorker(['eng', 'deu'], 1, {
        workerPath: `${OCR_BASE}/worker.min.js`,
        corePath: `${OCR_BASE}/core`,
        langPath: `${OCR_BASE}/lang`,
        workerBlobURL: false,
        gzip: true,
        // The service worker keeps the files; no second copy in the database.
        cacheMethod: 'none',
        logger: (m: { status: string; progress: number }) => this.report?.(m),
      }),
    );
    return this.worker;
  }

  /**
   * The words of a picture with their letters, reporting loading and recognising as it goes. Fails when
   * the recognition stops reporting for long (a browser that cannot run it), so the file is named as
   * unreadable instead of waiting for ever.
   */
  async words(image: HTMLCanvasElement, onStep: (phase: 'load' | 'recognize', progress: number) => void): Promise<OcrWord[]> {
    if (typeof WebAssembly === 'undefined' || !canRunWasm()) throw new NoPictureReading();
    let heard = Date.now();
    this.report = (m) => {
      heard = Date.now();
      onStep(m.status === 'recognizing text' ? 'recognize' : 'load', m.progress ?? 0);
    };
    let watch: ReturnType<typeof setInterval> | undefined;
    const stuck = new Promise<never>((_, reject) => {
      watch = setInterval(() => Date.now() - heard > STALL_MS && reject(new Error('Text recognition stopped answering')), 2000);
    });
    try {
      const worker = await Promise.race([this.start(), stuck]);
      // Straightened first: a photo taken at a slant would run its lines into each other.
      const { data } = await Promise.race([worker.recognize(image, { rotateAuto: true }, { blocks: true, text: false }), stuck]);
      const blocks = (data.blocks ?? []) as Array<{
        paragraphs: Array<{ lines: Array<{ words: OcrWord[] }> }>;
      }>;
      return blocks.flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words)));
    } catch (e) {
      // The next picture starts afresh.
      this.end();
      throw e;
    } finally {
      clearInterval(watch);
      this.report = null;
    }
  }

  /** Ends the recognition (not waiting for one that never started up). */
  end() {
    const w = this.worker;
    this.worker = null;
    void w?.then((x) => x.terminate()).catch(() => undefined);
  }
}

/** No word from the text recognition for this long: it is stuck. Loading its files on a slow line reports now and then. */
const STALL_MS = 120_000;

// ---------- Reading ----------

/** Fewer letters than this on a page: it is a picture (a scan), read by text recognition. */
const TEXT_LETTERS = 20;
/** Pictures are recognised at about 200 dots per inch: sharp enough, and fast. */
const OCR_WIDTH = 1700;

async function pageFromPicture(canvas: HTMLCanvasElement, ocr: TextRecognition, onStep: (phase: 'load' | 'recognize', p: number) => void): Promise<PageText> {
  const words = await ocr.words(canvas, onStep);
  return {
    width: canvas.width,
    height: canvas.height,
    pieces: piecesFromOcr(words),
  };
}

/** A PDF: its text where it has some, its pages as pictures where not. */
async function readPdf(file: File, ocr: TextRecognition, onStep: (s: ReadStep) => void, signal?: AbortSignal): Promise<FileRead> {
  pdfsOpen++;
  let task: ReturnType<PdfJs['getDocument']> | null = null;
  try {
    const lib = await pdfjs();
    // The image decoders for scans (JBIG2, fax, JPEG 2000) come from the reading files (vite.config.ts).
    task = lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), wasmUrl: `${OCR_BASE}/pdf/` });
    const doc = await task.promise;
    const pages: PageText[] = [];
    let pictures = 0;
    for (let n = 1; n <= doc.numPages; n++) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      onStep({ phase: 'open', page: n, pages: doc.numPages, progress: 0 });
      const page = await doc.getPage(n);
      const vp = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const pieces = piecesFromPdf(
        content.items.filter((i): i is PdfTextItem & (typeof content.items)[number] => 'str' in i),
        vp.height,
        content.styles,
      );
      const letters = pieces.reduce((a, p) => a + (p.text.match(/\p{L}/gu)?.length ?? 0), 0);
      if (letters >= TEXT_LETTERS) {
        pages.push({ width: vp.width, height: vp.height, pieces });
        continue;
      }
      // A scanned page: drawn as a picture and read.
      pictures++;
      const scale = Math.min(3, OCR_WIDTH / vp.width);
      const view = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(view.width);
      canvas.height = Math.round(view.height);
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, canvas, viewport: view }).promise;
      pages.push(await pageFromPicture(canvas, ocr, (phase, progress) => onStep({ phase, page: n, pages: doc.numPages, progress })));
      canvas.width = canvas.height = 0;
    }
    return {
      read: readChart(pages, { ocr: pictures > 0 }),
      recognized: pictures > 0,
    };
  } finally {
    pdfsOpen--;
    await task?.destroy();
  }
}

/** A photo or a picture of a chart. */
async function readPicture(file: File, ocr: TextRecognition, onStep: (s: ReadStep) => void): Promise<FileRead> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    // Photos are large: about 200 dots per inch of a page is enough (the turn of the camera is applied).
    const scale = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const page = await pageFromPicture(canvas, ocr, (phase, progress) => onStep({ phase, page: 1, pages: 1, progress }));
    canvas.width = canvas.height = 0;
    return { read: readChart([page], { ocr: true }), recognized: true };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Read a PDF file or a picture of a chord chart. */
export async function readChartFile(file: File, ocr: TextRecognition, onStep: (s: ReadStep) => void, signal?: AbortSignal): Promise<FileRead> {
  const result = isPdf(file) ? await readPdf(file, ocr, onStep, signal) : await readPicture(file, ocr, onStep);
  // A title read from a picture gets the spaces of the file's name where it has the same words.
  const { read } = result;
  if (result.recognized && read.title) {
    const title = mendTitle(read.title, file.name);
    if (title !== read.title)
      result.read = {
        ...read,
        title,
        text: read.text.replace(/^\{title: .*\}$/m, `{title: ${title}}`),
      };
  }
  return result;
}
