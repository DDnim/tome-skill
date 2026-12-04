// A zip file, read: its entries by name, and an entry's bytes. Only what an
// .xlsx needs (stored and deflated entries, Zip64 sizes); nothing is written.
// No dependencies: Node 20+.

import zlib from "node:zlib";

const EOCD = 0x06054b50;
const EOCD64 = 0x06064b50;
const LOCATOR64 = 0x07064b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;
/** The most an entry may hold once inflated. */
export const MAX_ENTRY = 512 * 1024 * 1024;

export class ZipError extends Error {}

function findEnd(buf) {
  const stop = Math.max(0, buf.length - 22 - 65535);
  for (let i = buf.length - 22; i >= stop; i--) if (buf.readUInt32LE(i) === EOCD) return i;
  throw new ZipError("not a zip file");
}

/** The entries of a zip in `buf`: {names, has(name), read(name), text(name)}. Names are matched without case. */
export function openZip(buf) {
  if (buf.length < 22) throw new ZipError("not a zip file");
  const end = findEnd(buf);
  let count = buf.readUInt16LE(end + 10);
  let size = buf.readUInt32LE(end + 12);
  let offset = buf.readUInt32LE(end + 16);
  if (count === 0xffff || size === 0xffffffff || offset === 0xffffffff) {
    const loc = end - 20;
    if (loc >= 0 && buf.readUInt32LE(loc) === LOCATOR64) {
      const at = Number(buf.readBigUInt64LE(loc + 8));
      if (buf.readUInt32LE(at) !== EOCD64) throw new ZipError("a broken zip64 end");
      count = Number(buf.readBigUInt64LE(at + 32));
      size = Number(buf.readBigUInt64LE(at + 40));
      offset = Number(buf.readBigUInt64LE(at + 48));
    }
  }
  const entries = new Map();
  let p = offset;
  for (let i = 0; i < count; i++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== CENTRAL) throw new ZipError("a broken zip directory");
    const method = buf.readUInt16LE(p + 10);
    let packed = buf.readUInt32LE(p + 20);
    let length = buf.readUInt32LE(p + 24);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    let local = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen);
    // Zip64: the sizes that do not fit are in the extra field, in this order.
    let x = p + 46 + nameLen;
    const xEnd = x + extraLen;
    while (x + 4 <= xEnd) {
      const id = buf.readUInt16LE(x);
      const len = buf.readUInt16LE(x + 2);
      if (id === 0x0001) {
        let q = x + 4;
        if (length === 0xffffffff) (length = Number(buf.readBigUInt64LE(q))), (q += 8);
        if (packed === 0xffffffff) (packed = Number(buf.readBigUInt64LE(q))), (q += 8);
        if (local === 0xffffffff) local = Number(buf.readBigUInt64LE(q));
      }
      x += 4 + len;
    }
    if (!name.endsWith("/")) entries.set(name.replace(/^\/+/, "").toLowerCase(), { name, method, packed, length, local });
    p = xEnd + commentLen;
  }

  const get = (name) => entries.get(String(name).replace(/^\/+/, "").toLowerCase());
  return {
    names: [...entries.values()].map((e) => e.name),
    has: (name) => get(name) !== undefined,
    read(name) {
      const e = get(name);
      if (!e) throw new ZipError(`no ${name} in the zip`);
      if (e.local + 30 > buf.length || buf.readUInt32LE(e.local) !== LOCAL) throw new ZipError(`a broken entry: ${name}`);
      const start = e.local + 30 + buf.readUInt16LE(e.local + 26) + buf.readUInt16LE(e.local + 28);
      const data = buf.subarray(start, start + e.packed);
      if (e.method === 0) return data;
      if (e.method !== 8) throw new ZipError(`${name}: a compression this reader does not know (${e.method})`);
      if (e.length > MAX_ENTRY) throw new ZipError(`${name} is too large`);
      return zlib.inflateRawSync(data, { maxOutputLength: MAX_ENTRY });
    },
    text(name) {
      return this.read(name).toString("utf8");
    },
  };
}
