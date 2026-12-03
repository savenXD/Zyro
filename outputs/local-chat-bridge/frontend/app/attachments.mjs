export const maxFiles = 4;
export const maxFileBytes = 10 * 1024 * 1024;

export const fileTypes = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain',
  md: 'text/markdown',
  csv: 'text/csv',
  tsv: 'text/tab-separated-values',
};

export const inputExtensions = Object.keys(fileTypes).filter((extension) => extension !== 'webp');

export function fileType(name) {
  const extension = name.includes('.') ? name.split('.').at(-1).toLowerCase() : '';
  return Object.hasOwn(fileTypes, extension) ? fileTypes[extension] : undefined;
}
