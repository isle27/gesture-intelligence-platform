export function readLocal<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem('kinetic:' + key) ?? 'null') ?? fallback; }
  catch { return fallback; }
}
export function writeLocal<T>(key: string, value: T) {
  try { localStorage.setItem('kinetic:' + key, JSON.stringify(value)); return true; }
  catch { return false; }
}
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
let database: Promise<IDBDatabase> | undefined;
function openDatabase() {
  return database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('kinetic-interface', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('workspace');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { database = undefined; reject(request.error); };
  });
}
export async function loadRecord<T>(key: string): Promise<T | undefined> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const req = db.transaction('workspace').objectStore('workspace').get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
export async function saveRecord<T>(key: string, value: T) {
  const db = await openDatabase();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction('workspace', 'readwrite');
    tx.objectStore('workspace').put(value, key);
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}
