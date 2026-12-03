import { readdir } from 'node:fs/promises';

export async function listFiles(directory) {
  const entries = await readdir(new URL(directory + '/', import.meta.url), { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));
  const children = await Promise.all(entries.map((entry) => {
    const path = directory + '/' + entry.name;
    if (entry.isDirectory()) return listFiles(path);
    return entry.isFile() ? [path] : [];
  }));
  return children.flat();
}
