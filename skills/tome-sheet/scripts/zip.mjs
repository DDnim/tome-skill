// A zip file, read: its entries by name, and an entry's bytes; and a zip
// written from entries, where an entry read from another zip and not changed
// is copied as it was (its packed bytes, not packed again). Only what an
// .xlsx needs: stored and deflated entries, Zip64 sizes when reading. No
// dependencies: Node 20+.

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
    const crc = buf.readUInt32LE(p + 16);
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
    if (!name.endsWith("/")) entries.set(name.replace(/^\/+/, "").toLowerCase(), { name, method, crc, packed, length, local });
    p = xEnd + commentLen;
  }

  const get = (name) => entries.get(String(name).replace(/^\/+/, "").toLowerCase());
  const packedOf = (name) => {
    const e = get(name);
    if (!e) throw new ZipError(`no ${name} in the zip`);
    if (e.local + 30 > buf.length || buf.readUInt32LE(e.local) !== LOCAL) throw new ZipError(`a broken entry: ${name}`);
    const start = e.local + 30 + buf.readUInt16LE(e.local + 26) + buf.readUInt16LE(e.local + 28);
    return { e, data: buf.subarray(start, start + e.packed) };
  };
  return {
    names: [...entries.values()].map((e) => e.name),
    has: (name) => get(name) !== undefined,
    /** An entry as it is packed, to be copied into another zip unchanged: {name, method, crc, length, data}. */
    raw(name) {
      const { e, data } = packedOf(name);
      return { name: e.name, method: e.method, crc: e.crc, length: e.length, data };
    },
    read(name) {
      const { e, data } = packedOf(name);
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

// ---- writing ----

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * A zip of these entries, in this order: {name, data} (Buffer or string:
 * deflated, but pictures and what does not get smaller are stored), or
 * {name, raw} where raw is what `openZip(...).raw(name)` gave (copied as it
 * is). The time in the headers is fixed, so the same entries make the same
 * bytes.
 */
export function writeZip(entries) {
  const parts = [];
  const central = [];
  let offset = 0;
  const time = 0;
  const date = (0 << 9) | (1 << 5) | 1;
  for (const e of entries) {
    const name = Buffer.from(e.name, "utf8");
    let method;
    let crc;
    let length;
    let body;
    if (e.raw) ({ method, crc, length, data: body } = e.raw);
    else {
      const data = Buffer.isBuffer(e.data) ? e.data : Buffer.from(e.data, "utf8");
      crc = crc32(data);
      length = data.length;
      const packed = /\.(png|jpe?g|gif|zip|bin)$/i.test(e.name) ? null : zlib.deflateRawSync(data, { level: 6 });
      if (packed && packed.length < data.length) (method = 8), (body = packed);
      else (method = 0), (body = data);
    }
    if (offset + 30 + name.length + body.length > 0xffffffff || body.length >= 0xffffffff || length >= 0xffffffff) throw new ZipError("the file would be too large (4 GB) for this writer");
    const local = Buffer.alloc(30);
    local.writeUInt32LE(LOCAL, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(length, 22);
    local.writeUInt16LE(name.length, 26);
    parts.push(local, name, body);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(CENTRAL, 0);
    c.writeUInt16LE(20, 4);
    c.writeUInt16LE(20, 6);
    c.writeUInt16LE(0x0800, 8);
    c.writeUInt16LE(method, 10);
    c.writeUInt16LE(time, 12);
    c.writeUInt16LE(date, 14);
    c.writeUInt32LE(crc, 16);
    c.writeUInt32LE(body.length, 20);
    c.writeUInt32LE(length, 24);
    c.writeUInt16LE(name.length, 28);
    c.writeUInt32LE(offset, 42);
    central.push(c, name);
    offset += local.length + name.length + body.length;
  }
  if (entries.length >= 0xffff) throw new ZipError("too many entries for this writer");
  const size = central.reduce((n, b) => n + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(EOCD, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(size, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, ...central, end]);
}
