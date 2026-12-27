// Проверка файла данных. Неполный, лишний или повреждённый файл отклоняется целиком.
export const KIND = 'love-cards-data';
export const FORMAT = 2;
export const MAX_BYTES = 8 * 1024 * 1024;

export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const SUITS = ['H', 'C', 'D', 'S'];
export const CARDS = SUITS.flatMap(s => RANKS.map(r => r + s));
export const POSITIONS = ['MOON', 'SUN', 'MERCURY', 'VENUS', 'MARS', 'JUPITER', 'SATURN', 'URANUS', 'NEPTUNE', 'PLUTO', 'REWARD', 'LESSON'];
export const SIGNS = ['ОВЕН', 'ТЕЛЕЦ', 'БЛИЗНЕЦЫ', 'РАК', 'ЛЕВ', 'ДЕВА', 'ВЕСЫ', 'СКОРПИОН', 'СТРЕЛЕЦ', 'КОЗЕРОГ', 'ВОДОЛЕЙ', 'РЫБЫ'];
export const TERMS = ['birth', 'prc', 'karmic', 'special', 'relatives', 'previous', 'life', 'spirit', ...POSITIONS, 'link', 'roles', 'attraction', 'tension', 'compatibility'];
const PLANETS = POSITIONS.slice(0, 10);
const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const MONTH_DAYS = DAYS_IN_MONTH.flatMap((n, m) => Array.from({length: n}, (_, d) =>
  String(m + 1).padStart(2, '0') + '-' + String(d + 1).padStart(2, '0')));
// Коды, которые напечатаны в таблицах, но не имеют собственного толкования
export const CODES_WITHOUT_TEXT = ['', 'нет', 'ДНК', 'УВОДН', 'УВОЖН'];

export const canonical = v => Array.isArray(v) ? '[' + v.map(canonical).join(',') + ']'
  : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}'
  : JSON.stringify(v);

// crypto.subtle есть только на https, localhost и file://. Во встроенном просмотре на телефоне
// и по адресу в домашней сети его нет, тогда сумму считает sha256js.
export async function sha256(text) {
  const bytes = new TextEncoder().encode(text);
  if (!globalThis.crypto?.subtle) return sha256js(bytes);
  const d = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(d)].map(n => n.toString(16).padStart(2, '0')).join('');
}

// SHA-256 по FIPS 180-4
export function sha256js(bytes) {
  const primes = []; for (let n = 2; primes.length < 64; n++) if (primes.every(p => n % p)) primes.push(n);
  const frac = x => ((x - Math.floor(x)) * 2 ** 32) >>> 0;
  const K = primes.map(p => frac(Math.cbrt(p))), H = primes.slice(0, 8).map(p => frac(Math.sqrt(p)));
  const size = (Math.floor((bytes.length + 8) / 64) + 1) * 64, buf = new Uint8Array(size), view = new DataView(buf.buffer);
  buf.set(bytes); buf[bytes.length] = 0x80;
  view.setUint32(size - 8, Math.floor(bytes.length / 2 ** 29)); view.setUint32(size - 4, (bytes.length * 8) >>> 0);
  const w = new Uint32Array(64), rot = (x, n) => (x >>> n) | (x << (32 - n));
  for (let at = 0; at < size; at += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(at + i * 4);
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15], b = w[i - 2];
      w[i] = w[i - 16] + (rot(a, 7) ^ rot(a, 18) ^ (a >>> 3)) + w[i - 7] + (rot(b, 17) ^ rot(b, 19) ^ (b >>> 10));
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    [a, b, c, d, e, f, g, h].forEach((x, i) => { H[i] = (H[i] + x) >>> 0; });
  }
  return H.map(x => x.toString(16).padStart(8, '0')).join('');
}

const bad = where => { throw Error('Файл данных не принят: ' + where); };
const obj = (x, keys, where) => {
  if (!x || typeof x !== 'object' || Array.isArray(x)) bad(where);
  const have = Object.keys(x);
  for (const k of keys) if (!Object.hasOwn(x, k)) bad(`${where}: не хватает «${k}»`);
  if (have.length !== keys.length) bad(`${where}: лишнее поле «${have.find(k => !keys.includes(k))}»`);
};
const str = (x, where) => { if (typeof x !== 'string' || !x.trim()) bad(where + ': пустой текст'); };
const list = (x, where) => { if (!Array.isArray(x)) bad(where + ': не список'); };
const pageNo = (x, where) => { if (!Number.isInteger(x) || x < 1 || x > 400) bad(where + ': страница'); };
const card = (x, where) => { if (!CARDS.includes(x)) bad(`${where}: карта «${x}»`); };

function textRecord(t, where, extra = []) {
  obj(t, ['title', 'notes', 'sections', ...extra], where);
  str(t.title, where); list(t.notes, where); t.notes.forEach(n => str(n, where));
  list(t.sections, where); if (!t.sections.length) bad(where + ': нет разделов');
  for (const s of t.sections) {
    obj(s, ['title', 'pages', 'blocks'], where); str(s.title, where);
    if (!/^\d+(?:[,–-]\s*\d+)*$/.test(s.pages)) bad(`${where}: страницы «${s.pages}»`);
    list(s.blocks, where); if (!s.blocks.length) bad(where + ': пустой раздел');
    for (const b of s.blocks) {
      if (b?.table) { obj(b, ['table'], where); list(b.table, where); b.table.forEach(r => { list(r, where); r.forEach(c => str(c, where)); }); continue; }
      obj(b, b && Object.hasOwn(b, 'lead') ? ['lead', 'text'] : ['text'], where);
      str(b.text, where); if (Object.hasOwn(b, 'lead')) str(b.lead, where);
    }
  }
}

export async function checkData(file) {
  obj(file, ['kind', 'format', 'version', 'sha256', 'payload'], 'файл');
  if (file.kind !== KIND) bad('это файл другого типа');
  if (file.format !== FORMAT) bad('формат этой версии приложению незнаком');
  if (!/^\d+\.\d+\.\d+$/.test(file.version)) bad('номер версии');
  const p = file.payload;
  if (await sha256(canonical(p)) !== file.sha256) bad('контрольная сумма не совпала, файл повреждён или изменён');

  obj(p, ['book', 'disclaimer', 'sources', 'birth', 'prc', 'frames', 'life', 'pairs', 'texts', 'glossary'], 'данные');
  str(p.book, 'книга'); str(p.disclaimer, 'оговорка'); list(p.sources, 'источники');
  for (const s of p.sources) { obj(s, ['file', 'sha256'], 'источники'); str(s.file, 'источники'); str(s.sha256, 'источники'); }

  obj(p.birth, ['page', 'days'], 'календарь'); pageNo(p.birth.page, 'календарь');
  obj(p.birth.days, MONTH_DAYS, 'календарь');
  for (const d of MONTH_DAYS) if (d === '12-31') { if (p.birth.days[d] !== 'JOKER') bad('31 декабря'); } else card(p.birth.days[d], d);

  const prcDays = MONTH_DAYS.filter(d => d !== '12-31'); obj(p.prc, prcDays, 'таблица КПУ');
  for (const d of prcDays) {
    const r = p.prc[d]; obj(r, ['page', 'signPrinted', 'cardsPrinted', 'options'], 'КПУ ' + d);
    pageNo(r.page, 'КПУ ' + d); str(r.signPrinted, d); str(r.cardsPrinted, d); list(r.options, d);
    if (r.options.length < 1 || r.options.length > 2) bad('КПУ ' + d);
    for (const o of r.options) {
      obj(o, ['sign', 'cards'], 'КПУ ' + d); if (!SIGNS.includes(o.sign)) bad('знак ' + d);
      list(o.cards, d); if (o.cards.length !== (o.sign === 'СКОРПИОН' ? 2 : 1)) bad('КПУ ' + d);
      for (const c of o.cards) { obj(c, ['planet', 'printed', 'card'], 'КПУ ' + d); if (!PLANETS.includes(c.planet)) bad('планета ' + d); card(c.printed, d); card(c.card, d); }
    }
  }

  for (const [key, name] of [['frames', 'рамки'], ['life', 'Жизненный Набор'], ['pairs', 'связи']]) obj(p[key], CARDS, name);
  for (const c of CARDS) {
    const f = p.frames[c]; obj(f, ['page', 'karmic', 'relatives', 'previous', 'suggested'], 'рамка ' + c); pageNo(f.page, 'рамка ' + c);
    if (!f.suggested || typeof f.suggested !== 'object' || Array.isArray(f.suggested)) bad('рамка ' + c);
    Object.values(f.suggested).forEach(x => card(x, 'рамка ' + c));
    for (const k of ['karmic', 'relatives', 'previous']) { list(f[k], 'рамка ' + c); f[k].forEach(x => { if (!f.suggested[x]) card(x, 'рамка ' + c); }); }
    if (![2, 6].includes(f.karmic.length)) bad('Кармические Карты ' + c);
    const l = p.life[c]; obj(l, ['page', 'printed', 'calculated'], 'Жизненный Набор ' + c); pageNo(l.page, c);
    for (const k of ['printed', 'calculated']) { obj(l[k], POSITIONS, 'Жизненный Набор ' + c); POSITIONS.forEach(x => card(l[k][x], c)); }
    const t = p.pairs[c]; obj(t, ['page', 'rows'], 'связи ' + c); pageNo(t.page, 'связи ' + c); obj(t.rows, CARDS, 'связи ' + c);
    for (const c2 of CARDS) {
      const r = t.rows[c2], w = `связь ${c} и ${c2}`; list(r, w); if (r.length !== 2) bad(w); list(r[0], w); list(r[1], w);
      if (r[0].length !== 5 || r[1].length !== 3) bad(w);
      r[0].forEach(x => { if (typeof x !== 'string' || !(CODES_WITHOUT_TEXT.includes(x) || Object.hasOwn(p.texts?.links ?? {}, x))) bad(`${w}: код «${x}»`); });
      r[1].forEach(x => { if (!Number.isInteger(x) || x < -10 || x > 10) bad(w + ': индекс'); });
    }
  }

  const t = p.texts; obj(t, ['cards', 'prc', 'ranks', 'links', 'common', 'indexes'], 'тексты');
  obj(t.cards, [...CARDS, 'JOKER'], 'тексты карт'); obj(t.prc, CARDS, 'тексты КПУ'); obj(t.ranks, RANKS, 'вступления');
  for (const k of ['cards', 'prc', 'ranks', 'common']) for (const [c, x] of Object.entries(t[k])) textRecord(x, `текст ${k} ${c}`);
  if (Object.keys(t.links).length !== 56) bad('толкований связей должно быть 56');
  for (const [c, x] of Object.entries(t.links)) {
    textRecord(x, 'связь ' + c, ['indexes', 'indexPage', 'shared']); pageNo(x.indexPage, 'связь ' + c);
    if (!Array.isArray(x.indexes) || x.indexes.length !== 3 || !x.indexes.every(Number.isInteger)) bad('индексы связи ' + c);
    if (!Object.hasOwn(t.common, x.shared)) bad('общий раздел связи ' + c);
  }
  obj(t.indexes, ['attraction', 'tension', 'compatibility'], 'толкования индексов');
  for (const [k, x] of Object.entries(t.indexes)) {
    obj(x, ['pages', 'values'], 'индекс ' + k); str(x.pages, k);
    if (!Object.keys(x.values).length) bad('индекс ' + k);
    for (const [v, s] of Object.entries(x.values)) { if (!/^-?\d+$/.test(v)) bad('индекс ' + k); str(s, 'индекс ' + k); }
  }
  // Пояснения терминов: ссылка внутри текста пишется как [[ключ|слово]]
  list(p.glossary, 'словарь'); const keys = p.glossary.map(g => g?.key);
  if (keys.length !== TERMS.length || TERMS.some(k => !keys.includes(k))) bad('словарь: набор терминов');
  for (const g of p.glossary) {
    const w = 'словарь ' + g.key; obj(g, ['key', 'title', 'pages', 'text', ...(POSITIONS.includes(g.key) ? ['short'] : [])], w);
    str(g.title, w); str(g.pages, w); if (POSITIONS.includes(g.key)) str(g.short, w);
    list(g.text, w); if (!g.text.length) bad(w);
    for (const t of g.text) { str(t, w); for (const m of t.matchAll(/\[\[([^|\]]+)\|[^\]]+\]\]/g)) if (!TERMS.includes(m[1])) bad(`${w}: ссылка «${m[1]}»`); }
  }
  return file;
}

export function parseData(text) {
  if (typeof text !== 'string' || new TextEncoder().encode(text).length > MAX_BYTES) bad('слишком большой');
  let x; try { x = JSON.parse(text); } catch { bad('это не JSON или файл обрезан'); }
  return checkData(x);
}
