/** Fichiers joints : stockés dans IndexedDB, sur l'appareil. */
const DB = 'agenda-files';
const STORE = 'files';
let dbp: Promise<IDBDatabase> | null = null;

function db() {
  if (!dbp) dbp = new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  return dbp;
}
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const r = fn(d.transaction(STORE, mode).objectStore(STORE));
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
export const putFile = (id: string, blob: Blob) => tx('readwrite', s => s.put(blob, id));
export const getFile = (id: string) => tx<Blob | undefined>('readonly', s => s.get(id));
export const deleteFile = (id: string) => tx('readwrite', s => s.delete(id));
export const clearFiles = () => tx('readwrite', s => s.clear());

export async function openFile(id: string, name: string) {
  const b = await getFile(id);
  if (!b) throw new Error('Fichier introuvable');
  const file = new File([b], name, { type: b.type });
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
  const url = URL.createObjectURL(file);
  const w = window.open(url, '_blank');
  if (!w) {
    if (nav.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
    else { const a = document.createElement('a'); a.href = url; a.download = name; a.click(); }
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function fmtSize(n: number) {
  if (n < 1024) return `${n} o`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} Ko`;
  return `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`;
}

export function fileIcon(mime: string, name: string) {
  const n = name.toLowerCase();
  if (mime.startsWith('image/')) return '🖼️';
  if (mime === 'application/pdf' || n.endsWith('.pdf')) return '📕';
  if (n.endsWith('.doc') || n.endsWith('.docx') || mime.includes('word')) return '📘';
  if (n.endsWith('.xls') || n.endsWith('.xlsx') || n.endsWith('.csv') || mime.includes('sheet') || mime.includes('excel')) return '📗';
  return '📄';
}

/** Partage ou téléchargement d'un fichier généré (ics, csv…). */
export async function shareOrDownload(name: string, content: string, mime: string) {
  const file = new File([content], name, { type: mime });
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
