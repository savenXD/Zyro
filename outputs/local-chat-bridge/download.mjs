import { readFile } from 'node:fs/promises';
import { listFiles } from './site-files.mjs';

const baseFiles = [
  'README.md',
  'server.mjs',
  'download.mjs',
  'site-files.mjs',
  'frontend/package.json',
  'frontend/package-lock.json',
  'frontend/build.mjs',
  'frontend/next.config.mjs',
  'frontend/postcss.config.mjs',
];

const crcTable = Array.from({ length: 256 }, (_, byte) => {
  for (let bit = 0; bit < 8; bit++) {
    byte = (byte >>> 1) ^ (byte & 1 ? 0xedb88320 : 0);
  }
  return byte;
});

function checksum(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 0xff];
  return (crc ^ 0xffffffff) >>> 0;
}

// Build a ZIP with stored entries so an extracted copy can offer the same download.
export async function makeDownload() {
  const files = [
    ...baseFiles,
    ...await listFiles('Zyro Browser Extension'),
    ...await listFiles('web'),
    ...await listFiles('frontend/app'),
    ...await listFiles('frontend/public'),
  ];
  const contents = await Promise.all(files.map((file) => readFile(new URL(file, import.meta.url))));
  const entries = [];
  const directory = [];
  let offset = 0;
  for (const [index, file] of files.entries()) {
    const bytes = contents[index];
    const name = Buffer.from('local-chat-bridge/' + file);
    const crc = checksum(bytes);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x21, 12); // January 1, 1980 in DOS date format.
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(bytes.length, 18);
    local.writeUInt32LE(bytes.length, 22);
    local.writeUInt16LE(name.length, 26);
    entries.push(local, name, bytes);

    const record = Buffer.alloc(46);
    record.writeUInt32LE(0x02014b50, 0);
    record.writeUInt16LE(20, 4);
    record.writeUInt16LE(20, 6);
    record.writeUInt16LE(0x21, 14);
    record.writeUInt32LE(crc, 16);
    record.writeUInt32LE(bytes.length, 20);
    record.writeUInt32LE(bytes.length, 24);
    record.writeUInt16LE(name.length, 28);
    record.writeUInt32LE(offset, 42);
    directory.push(record, name);
    offset += local.length + name.length + bytes.length;
  }

  const central = Buffer.concat(directory);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(central.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...entries, central, end]);
}
