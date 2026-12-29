// Файл книги на сайте зашифрован. Ключ получается из пароля прямо в браузере, пароль нигде не хранится и никуда не отправляется.
// Формат: «LCB1», число повторов (4 байта), соль (16), IV (12), затем AES-256-GCM. Заголовок входит в проверку подлинности.
export const BOOK_FILE = 'book.bin';
// Книга Лейна: отдельный файл, тот же пароль и формат, но перед шифрованием сжат (gzip)
export const LEIN_FILE = 'lein.bin';
export const BOOK_HEAD = 36;
const BOOK_MAX = 9 * 1024 * 1024;
export const PASS_LENGTH = 16;
// Пробелы, дефисы и большие буквы при вводе не важны
export const cleanPass = s => s.toLowerCase().replace(/[\s\-‐-―−]/g, '');

export async function bookKey(pass, salt, iterations, use) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(cleanPass(pass)), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({name: 'PBKDF2', hash: 'SHA-256', salt, iterations}, base, {name: 'AES-GCM', length: 256}, false, [use]);
}
export async function openBook(bytes, pass) {
  const broken = () => Error('Файл книги на сайте повреждён или загрузился не полностью. Попробуйте ещё раз позже');
  if (bytes.length <= BOOK_HEAD + 16 || bytes.length > BOOK_MAX || String.fromCharCode(...bytes.subarray(0, 4)) !== 'LCB1') throw broken();
  const n = new DataView(bytes.buffer, bytes.byteOffset).getUint32(4); if (n < 100000 || n > 5000000) throw broken();
  const key = await bookKey(pass, bytes.slice(8, 24), n, 'decrypt');
  let raw; try { raw = await crypto.subtle.decrypt({name: 'AES-GCM', iv: bytes.slice(24, 36), additionalData: bytes.slice(0, BOOK_HEAD)}, key, bytes.slice(BOOK_HEAD)); }
  catch { throw Error('Пароль не подошёл. Проверьте буквы и цифры'); }
  const out = new Uint8Array(raw);
  if (out[0] !== 0x1f || out[1] !== 0x8b) return new TextDecoder().decode(out);
  if (!globalThis.DecompressionStream) throw Error('Этот браузер слишком старый для книги Лейна. Обновите его или откройте приложение из файла');
  return new Response(new Blob([out]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}
export async function fetchBook(name = BOOK_FILE) {
  let r; try { r = await fetch(name, {cache: 'no-cache'}); if (r.ok) return new Uint8Array(await r.arrayBuffer()); } catch { throw Error('Не получилось загрузить книгу. Для первого входа нужен интернет'); }
  throw Error('Файла книги сейчас нет на сайте. Можно открыть приложение из файла');
}
