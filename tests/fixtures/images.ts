/** Minimal PNG bytes with the given dimensions (image-size only reads the IHDR header). */
export function pngHeader(w: number, h: number): Uint8Array {
  const buf = Buffer.alloc(33)
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0)
  buf.writeUInt32BE(13, 8)
  buf.write('IHDR', 12, 'ascii')
  buf.writeUInt32BE(w, 16)
  buf.writeUInt32BE(h, 20)
  buf.writeUInt8(8, 24) // bit depth
  buf.writeUInt8(6, 25) // RGBA
  return new Uint8Array(buf)
}
