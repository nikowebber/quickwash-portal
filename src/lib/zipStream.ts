import "server-only";
import { crc32 } from "node:zlib";

/**
 * Writes a .zip as a stream, one file at a time, without holding the whole archive in memory.
 * Files are "stored" (not compressed) since JPEGs don't shrink further. Used for the photo download,
 * which can be far bigger than Vercel's 4.5 MB limit for normal (non-streamed) responses.
 */
export function zipStream(files: AsyncIterable<{ name: string; data: Buffer }>) {
  const now = new Date();
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  return new ReadableStream<Uint8Array>({
    async start(ctrl) {
      const central: Buffer[] = [];
      let offset = 0;
      let count = 0;
      try {
        for await (const f of files) {
          const name = Buffer.from(f.name, "utf8");
          const crc = crc32(f.data) >>> 0;
          const h = Buffer.alloc(30);
          h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(0, 8);
          h.writeUInt16LE(dosTime, 10); h.writeUInt16LE(dosDate, 12); h.writeUInt32LE(crc, 14);
          h.writeUInt32LE(f.data.length, 18); h.writeUInt32LE(f.data.length, 22); h.writeUInt16LE(name.length, 26);
          ctrl.enqueue(new Uint8Array(Buffer.concat([h, name])));
          ctrl.enqueue(new Uint8Array(f.data));
          const c = Buffer.alloc(46);
          c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(0, 10);
          c.writeUInt16LE(dosTime, 12); c.writeUInt16LE(dosDate, 14); c.writeUInt32LE(crc, 16);
          c.writeUInt32LE(f.data.length, 20); c.writeUInt32LE(f.data.length, 24); c.writeUInt16LE(name.length, 28);
          c.writeUInt32LE(offset, 42);
          central.push(c, name);
          offset += h.length + name.length + f.data.length;
          count++;
        }
        const cd = Buffer.concat(central);
        const end = Buffer.alloc(22);
        end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(count, 8); end.writeUInt16LE(count, 10);
        end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
        ctrl.enqueue(new Uint8Array(Buffer.concat([cd, end])));
        ctrl.close();
      } catch (e) { ctrl.error(e); }
    },
  });
}
