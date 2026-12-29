// Файл данных Лейна: отдельный от Кэмпа. Неполный, лишний или повреждённый файл отклоняется целиком.
import {canonical, sha256, CARDS, MONTH_DAYS} from './data-check.js';

export const LEIN_KIND = 'love-cards-lein';
export const LEIN_FORMAT = 1;
export const LEIN_MAX_BYTES = 8 * 1024 * 1024;

const must = ok => { if (!ok) throw Error('Файл книги Лейна не принят: он неполный или изменён'); };
const keys = (x, list) => must(x && typeof x === 'object' && !Array.isArray(x) && Object.keys(x).sort().join() === [...list].sort().join());

export async function checkLein(x) {
  keys(x, ['kind', 'format', 'version', 'sha256', 'payload']);
  must(x.kind === LEIN_KIND && x.format === LEIN_FORMAT && typeof x.version === 'string');
  must(x.sha256 === await sha256(canonical(x.payload)));
  const p = x.payload;
  keys(p, ['book', 'disclaimer', 'spreads', 'signs', 'days', 'cards', 'ranks', 'common', 'glossary']);
  must(Object.keys(p.days).sort().join() === MONTH_DAYS.join());
  must(Object.keys(p.cards).sort().join() === [...CARDS].sort().join());
  for (const k of ['life', 'perfect']) must(p.spreads[k].flat().filter(Boolean).sort().join() === [...CARDS].sort().join());
  must(p.signs.length === 12);
  return x;
}
export async function parseLein(text) {
  let x; try { x = JSON.parse(text); } catch { throw Error('Это не файл книги Лейна или он повреждён'); }
  return checkLein(x);
}
