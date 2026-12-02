import type { CameraFrame } from './distance';

/** Pixel size from a JPEG header. Progressive frames are marked so the caller can skip a full decode. */
export function jpegDimensions(bytes: Uint8Array): { width: number; height: number; progressive: boolean } | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let pos = 2;
  while (pos + 3 < bytes.length) {
    const found = nextMarker(bytes, pos);
    if (!found) return null;
    pos = found.pos;
    if (found.marker === 0xd9) return null;
    if (found.marker >= 0xd0 && found.marker <= 0xd7) continue;
    if (pos + 2 > bytes.length) return null;
    const length = readUint16(bytes, pos);
    if (length < 2 || pos + length > bytes.length) return null;
    if (found.marker === 0xc0 || found.marker === 0xc1 || found.marker === 0xc2) {
      const height = readUint16(bytes, pos + 3);
      const width = readUint16(bytes, pos + 5);
      if (!width || !height) return null;
      return { width, height, progressive: found.marker === 0xc2 };
    }
    pos += length;
  }
  return null;
}

/**
 * Decodes a baseline JPEG at 1/8 resolution by keeping each block's DC coefficient.
 * A 12 megapixel still becomes a few hundred pixels on a side, which is enough for the ball tracker
 * and stays off the full-frame decode that freezes the capture loop.
 */
export function decodeJpegEighth(bytes: Uint8Array, timestampMs: number): CameraFrame | null {
  try {
    const scan = parseBaseline(bytes);
    if (!scan) return null;
    const outW = Math.max(1, Math.ceil(scan.width / 8));
    const outH = Math.max(1, Math.ceil(scan.height / 8));
    if (outW * outH > 2_000_000) return null;
    const count = outW * outH;
    const yPlane = new Uint8Array(count).fill(128);
    const cbPlane = new Uint8Array(count).fill(128);
    const crPlane = new Uint8Array(count).fill(128);
    const planes = { y: yPlane, cb: cbPlane, cr: crPlane };
    const preds = new Map<number, number>();
    const bits = new BitReader(bytes, scan.entropy);
    const total = scan.mcusPerLine * scan.mcusPerColumn;
    let restart = 0;
    for (let mcu = 0; mcu < total; mcu += 1) {
      if (scan.restartInterval > 0 && mcu > 0 && mcu % scan.restartInterval === 0) {
        const marker = bits.readMarker();
        if (marker !== 0xd0 + restart) return null;
        restart = (restart + 1) & 7;
        preds.clear();
      }
      const mx = mcu % scan.mcusPerLine;
      const my = (mcu - mx) / scan.mcusPerLine;
      for (const component of scan.components) {
        for (let by = 0; by < component.v; by += 1) {
          for (let bx = 0; bx < component.h; bx += 1) {
            const pred = preds.get(component.id) ?? 0;
            const dc = pred + readDifference(bits, component.dc);
            preds.set(component.id, dc);
            skipAc(bits, component.ac);
            const sample = clamp8(Math.round((dc * component.quant0) / 8) + 128);
            paintBlock(planes[component.role], outW, outH, mx, my, bx, by, scan.maxH, scan.maxV, component.h, component.v, sample);
          }
        }
      }
    }
    const rgba = new Uint8Array(count * 4);
    const color = scan.components.length >= 3;
    for (let i = 0; i < count; i += 1) {
      const y = yPlane[i] ?? 128;
      const offset = i * 4;
      if (!color) {
        rgba[offset] = y;
        rgba[offset + 1] = y;
        rgba[offset + 2] = y;
      } else {
        const cr = (crPlane[i] ?? 128) - 128;
        const cb = (cbPlane[i] ?? 128) - 128;
        rgba[offset] = clamp8(y + 1.402 * cr);
        rgba[offset + 1] = clamp8(y - 0.344136 * cb - 0.714136 * cr);
        rgba[offset + 2] = clamp8(y + 1.772 * cb);
      }
      rgba[offset + 3] = 255;
    }
    return { width: outW, height: outH, rgba, timestampMs };
  } catch {
    return null;
  }
}

interface Huff {
  maxCode: Int32Array;
  minCode: Int32Array;
  valPtr: Int32Array;
  symbols: Uint8Array;
}

interface ScanComponent {
  id: number;
  h: number;
  v: number;
  quant0: number;
  dc: Huff;
  ac: Huff;
  role: 'y' | 'cb' | 'cr';
}

interface BaselineScan {
  width: number;
  height: number;
  maxH: number;
  maxV: number;
  mcusPerLine: number;
  mcusPerColumn: number;
  restartInterval: number;
  components: ScanComponent[];
  entropy: number;
}

function parseBaseline(bytes: Uint8Array): BaselineScan | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  const quant: number[][] = [];
  const dcTables: Huff[] = [];
  const acTables: Huff[] = [];
  let width = 0;
  let height = 0;
  let frame: { id: number; h: number; v: number; q: number }[] | null = null;
  let restartInterval = 0;
  let pos = 2;
  while (pos + 1 < bytes.length) {
    const found = nextMarker(bytes, pos);
    if (!found) return null;
    pos = found.pos;
    if (found.marker === 0xd8) continue;
    if (found.marker === 0xd9) return null;
    if (found.marker >= 0xd0 && found.marker <= 0xd7) continue;
    if (pos + 1 >= bytes.length) return null;
    if (found.marker === 0xda) {
      if (!frame || !width || !height) return null;
      const length = readUint16(bytes, pos);
      if (length < 8 || pos + length > bytes.length) return null;
      const count = bytes[pos + 2] ?? 0;
      if (count < 1 || count > 4) return null;
      let cursor = pos + 3;
      const selected: { id: number; dcId: number; acId: number }[] = [];
      for (let i = 0; i < count; i += 1) {
        const id = bytes[cursor] ?? 0;
        const tables = bytes[cursor + 1] ?? 0;
        selected.push({ id, dcId: tables >> 4, acId: tables & 15 });
        cursor += 2;
      }
      const maxH = frame.reduce((max, component) => Math.max(max, component.h), 1);
      const maxV = frame.reduce((max, component) => Math.max(max, component.v), 1);
      if (maxH < 1 || maxV < 1 || maxH > 4 || maxV > 4) return null;
      const components: ScanComponent[] = [];
      for (const item of selected) {
        const spec = frame.find((component) => component.id === item.id);
        const quantTable = quant[spec?.q ?? -1];
        const dc = dcTables[item.dcId];
        const ac = acTables[item.acId];
        if (!spec || !quantTable || !dc || !ac) return null;
        if (spec.h < 1 || spec.v < 1 || maxH % spec.h !== 0 || maxV % spec.v !== 0) return null;
        const index = frame.findIndex((component) => component.id === item.id);
        components.push({
          id: item.id,
          h: spec.h,
          v: spec.v,
          quant0: quantTable[0] ?? 1,
          dc,
          ac,
          role: index <= 0 ? 'y' : index === 1 ? 'cb' : 'cr',
        });
      }
      return {
        width,
        height,
        maxH,
        maxV,
        mcusPerLine: Math.ceil(width / (8 * maxH)),
        mcusPerColumn: Math.ceil(height / (8 * maxV)),
        restartInterval,
        components,
        entropy: pos + length,
      };
    }
    const length = readUint16(bytes, pos);
    if (length < 2 || pos + length > bytes.length) return null;
    const segment = bytes.subarray(pos + 2, pos + length);
    if (found.marker === 0xdb) {
      if (!readQuantTables(segment, quant)) return null;
    } else if (found.marker === 0xc4) {
      if (!readHuffmanTables(segment, dcTables, acTables)) return null;
    } else if (found.marker === 0xc0 || found.marker === 0xc1) {
      const parsed = readFrame(segment);
      if (!parsed) return null;
      width = parsed.width;
      height = parsed.height;
      frame = parsed.components;
    } else if (found.marker === 0xc2) {
      return null;
    } else if (found.marker === 0xdd && segment.length >= 2) {
      restartInterval = readUint16(segment, 0);
    }
    pos += length;
  }
  return null;
}

function readFrame(segment: Uint8Array): { width: number; height: number; components: { id: number; h: number; v: number; q: number }[] } | null {
  if (segment.length < 6 || segment[0] !== 8) return null;
  const height = readUint16(segment, 1);
  const width = readUint16(segment, 3);
  const count = segment[5] ?? 0;
  if (!width || !height || count < 1 || count > 4 || segment.length < 6 + count * 3) return null;
  const components = [];
  for (let i = 0; i < count; i += 1) {
    const offset = 6 + i * 3;
    const hv = segment[offset + 1] ?? 0;
    components.push({
      id: segment[offset] ?? 0,
      h: hv >> 4,
      v: hv & 15,
      q: segment[offset + 2] ?? 0,
    });
  }
  return { width, height, components };
}

function readQuantTables(segment: Uint8Array, tables: number[][]): boolean {
  let pos = 0;
  while (pos < segment.length) {
    const info = segment[pos++] ?? 0;
    const precision = info >> 4;
    const id = info & 15;
    if (id > 3) return false;
    const values = new Array<number>(64);
    if (precision === 0) {
      if (pos + 64 > segment.length) return false;
      for (let i = 0; i < 64; i += 1) values[i] = segment[pos++] ?? 1;
    } else if (precision === 1) {
      if (pos + 128 > segment.length) return false;
      for (let i = 0; i < 64; i += 1) {
        values[i] = readUint16(segment, pos);
        pos += 2;
      }
    } else {
      return false;
    }
    tables[id] = values;
  }
  return true;
}

function readHuffmanTables(segment: Uint8Array, dcTables: Huff[], acTables: Huff[]): boolean {
  let pos = 0;
  while (pos < segment.length) {
    const info = segment[pos++] ?? 0;
    const cls = info >> 4;
    const id = info & 15;
    if ((cls !== 0 && cls !== 1) || id > 3 || pos + 16 > segment.length) return false;
    const counts = segment.subarray(pos, pos + 16);
    pos += 16;
    let total = 0;
    for (let i = 0; i < 16; i += 1) total += counts[i] ?? 0;
    if (pos + total > segment.length) return false;
    const symbols = segment.subarray(pos, pos + total);
    pos += total;
    const table = buildHuffman(counts, symbols);
    if (cls === 0) dcTables[id] = table;
    else acTables[id] = table;
  }
  return true;
}

function buildHuffman(counts: Uint8Array, symbols: Uint8Array): Huff {
  const maxCode = new Int32Array(17).fill(-1);
  const minCode = new Int32Array(17);
  const valPtr = new Int32Array(17);
  let code = 0;
  let index = 0;
  for (let length = 1; length <= 16; length += 1) {
    const count = counts[length - 1] ?? 0;
    if (count > 0) {
      valPtr[length] = index;
      minCode[length] = code;
      maxCode[length] = code + count - 1;
    }
    code = (code + count) << 1;
    index += count;
  }
  return { maxCode, minCode, valPtr, symbols };
}

class BitReader {
  private bitPos = 8;
  private current = 0;

  constructor(
    private readonly data: Uint8Array,
    private pos: number,
  ) {}

  readBit(): number {
    if (this.bitPos >= 8) {
      this.current = this.takeByte();
      this.bitPos = 0;
    }
    const bit = (this.current >> (7 - this.bitPos)) & 1;
    this.bitPos += 1;
    return bit;
  }

  readBits(count: number): number {
    let value = 0;
    for (let i = 0; i < count; i += 1) value = (value << 1) | this.readBit();
    return value;
  }

  align(): void {
    this.bitPos = 8;
  }

  readMarker(): number | null {
    this.align();
    if (this.pos >= this.data.length || this.data[this.pos] !== 0xff) return null;
    while (this.pos < this.data.length && this.data[this.pos] === 0xff) {
      const next = this.data[this.pos + 1];
      if (next === 0xff) {
        this.pos += 1;
        continue;
      }
      if (next == null) return null;
      this.pos += 2;
      return next;
    }
    return null;
  }

  private takeByte(): number {
    if (this.pos >= this.data.length) throw new Error('eof');
    const value = this.data[this.pos++] ?? 0;
    if (value !== 0xff) return value;
    const stuffed = this.data[this.pos++] ?? 0;
    if (stuffed === 0x00) return 0xff;
    this.pos -= 2;
    throw new Error('marker');
  }
}

function readSymbol(bits: BitReader, table: Huff): number {
  let code = 0;
  for (let length = 1; length <= 16; length += 1) {
    code = (code << 1) | bits.readBit();
    const maxCode = table.maxCode[length] ?? -1;
    if (maxCode >= 0 && code <= maxCode) {
      const minCode = table.minCode[length] ?? 0;
      const index = (table.valPtr[length] ?? 0) + (code - minCode);
      return table.symbols[index] ?? 0;
    }
  }
  throw new Error('huffman');
}

function readDifference(bits: BitReader, table: Huff): number {
  const category = readSymbol(bits, table);
  if (category === 0) return 0;
  if (category > 11) throw new Error('dc');
  const magnitude = bits.readBits(category);
  const threshold = 1 << (category - 1);
  if (magnitude < threshold) return magnitude - ((1 << category) - 1);
  return magnitude;
}

function skipAc(bits: BitReader, table: Huff): void {
  let k = 1;
  while (k < 64) {
    const symbol = readSymbol(bits, table);
    if (symbol === 0) return;
    const run = symbol >> 4;
    const size = symbol & 15;
    if (size === 0) {
      if (run !== 15) throw new Error('ac');
      k += 16;
      continue;
    }
    k += run + 1;
    bits.readBits(size);
  }
}

function paintBlock(
  plane: Uint8Array,
  outW: number,
  outH: number,
  mx: number,
  my: number,
  bx: number,
  by: number,
  maxH: number,
  maxV: number,
  h: number,
  v: number,
  sample: number,
): void {
  const x0 = mx * maxH + bx * (maxH / h);
  const y0 = my * maxV + by * (maxV / v);
  const x1 = Math.min(outW, x0 + maxH / h);
  const y1 = Math.min(outH, y0 + maxV / v);
  for (let y = y0; y < y1; y += 1) {
    const row = y * outW;
    for (let x = x0; x < x1; x += 1) plane[row + x] = sample;
  }
}

function nextMarker(bytes: Uint8Array, pos: number): { marker: number; pos: number } | null {
  if (pos >= bytes.length || bytes[pos] !== 0xff) return null;
  while (pos < bytes.length && bytes[pos] === 0xff) pos += 1;
  if (pos >= bytes.length) return null;
  return { marker: bytes[pos] ?? 0, pos: pos + 1 };
}

function readUint16(bytes: Uint8Array, pos: number): number {
  return ((bytes[pos] ?? 0) << 8) | (bytes[pos + 1] ?? 0);
}

function clamp8(value: number): number {
  if (value < 0) return 0;
  if (value > 255) return 255;
  return Math.round(value);
}
