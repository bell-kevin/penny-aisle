import wasm from 'zxing-wasm/reader/zxing_reader.wasm?url';

interface Detector {
  detect(source: CanvasImageSource): Promise<{ rawValue: string }[]>;
}
const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];
let detector: Promise<Detector> | undefined;

/** The phone's own barcode reader where there is one; otherwise a small one that this site brings along. */
async function make(): Promise<Detector> {
  const native = (globalThis as { BarcodeDetector?: { new (o: object): Detector; getSupportedFormats(): Promise<string[]> } }).BarcodeDetector;
  if (native) {
    try {
      if ((await native.getSupportedFormats()).includes('upc_a')) return new native({ formats: FORMATS });
    } catch {
      /* it says it can, but can't */
    }
  }
  const { BarcodeDetector, prepareZXingModule } = await import('barcode-detector/ponyfill');
  prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasm : prefix + path) } });
  return new BarcodeDetector({ formats: FORMATS as never }) as Detector;
}

export async function readCodes(source: CanvasImageSource): Promise<string[]> {
  detector ??= make();
  return (await (await detector).detect(source)).map((c) => c.rawValue);
}
