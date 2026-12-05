// A frame of pixels ({w, h, data}: red, green, blue, alpha a pixel) as a PNG file's bytes.
// Only Node's zlib is used.
import zlib from "node:zlib";

const TABLE = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc(buf) {
  let c = -1;
  for (const b of buf) c = TABLE[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "latin1");
  data.copy(out, 8);
  out.writeUInt32BE(crc(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

/** The PNG of a frame, each pixel `scale` pixels a side. */
export function encodePng(frame, scale = 1) {
  const s = Math.max(1, Math.floor(scale));
  const [w, h] = [frame.w * s, frame.h * s];
  const raw = Buffer.alloc(h * (1 + w * 4));
  for (let y = 0; y < h; y++) {
    const row = y * (1 + w * 4);
    const sy = Math.floor(y / s) * frame.w * 4;
    for (let x = 0; x < w; x++) {
      const from = sy + Math.floor(x / s) * 4;
      const to = row + 1 + x * 4;
      raw[to] = frame.data[from];
      raw[to + 1] = frame.data[from + 1];
      raw[to + 2] = frame.data[from + 2];
      raw[to + 3] = frame.data[from + 3];
    }
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

/** A PNG's size: [w, h], or null when the bytes are not a PNG. */
export function pngSize(buf) {
  if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47 || buf.toString("latin1", 12, 16) !== "IHDR") return null;
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
}
