// Сохранённые люди: проверка записей, резервная копия и отдельная база в браузере.
// База отделена от данных книги, чтобы обновление книги или приложения её не задевало.
import {canonical, sha256, SIGNS} from './data-check.js';
import {parseDate} from './engine.js';

export const PEOPLE_KIND = 'love-cards-people';
export const PEOPLE_FORMAT = 1;
export const PEOPLE_MAX_BYTES = 5 * 1024 * 1024;
export const NAME_MAX = 80, NOTE_MAX = 2000, PEOPLE_MAX = 2000;
const PERSON_KEYS = ['id', 'name', 'date', 'time', 'sign', 'useAlt', 'dateSure', 'note', 'created', 'updated'];
const ISO_TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/;

const refuse = why => { throw Error('Копия не принята: ' + why); };
const only = (x, keys, where) => {
  if (!x || typeof x !== 'object' || Array.isArray(x)) refuse(where);
  const lost = keys.find(k => !Object.hasOwn(x, k)), extra = Object.keys(x).find(k => !keys.includes(k));
  if (lost) refuse(`${where}, не хватает «${lost}»`);
  if (extra) refuse(`${where}, лишнее поле «${extra}»`);
};
export function checkPerson(x, where = 'запись') {
  only(x, PERSON_KEYS, where);
  if (typeof x.id !== 'string' || !/^[\w-]{8,64}$/.test(x.id)) refuse(where + ', номер записи');
  if (typeof x.name !== 'string' || !x.name.trim() || x.name.length > NAME_MAX) refuse(where + ', имя');
  const d = typeof x.date === 'string' && x.date.match(/^(\d{4})-(\d\d)-(\d\d)$/);
  if (!d || parseDate(d[3], d[2], d[1]).error) refuse(where + ', дата рождения');
  if (typeof x.time !== 'string' || !/^(([01]\d|2[0-3]):[0-5]\d)?$/.test(x.time)) refuse(where + ', время');
  if (x.sign !== null && !SIGNS.includes(x.sign)) refuse(where + ', знак');
  if (typeof x.useAlt !== 'boolean' || typeof x.dateSure !== 'boolean') refuse(where + ', выбор даты');
  if (typeof x.note !== 'string' || x.note.length > NOTE_MAX) refuse(where + ', заметка');
  for (const k of ['created', 'updated']) if (typeof x[k] !== 'string' || !ISO_TIME.test(x[k]) || Number.isNaN(Date.parse(x[k]))) refuse(where + ', время изменения');
  return x;
}

export function newId() {
  return [...crypto.getRandomValues(new Uint8Array(16))].map(n => n.toString(16).padStart(2, '0')).join('');
}

export async function makeBackup(list, now = new Date()) {
  const payload = {people: list};
  return JSON.stringify({kind: PEOPLE_KIND, format: PEOPLE_FORMAT, created: now.toISOString(), sha256: await sha256(canonical(payload)), payload}, null, 1);
}
// Копия принимается целиком или не принимается вовсе
export async function parseBackup(text) {
  let x; try { x = JSON.parse(text); } catch { refuse('это не файл копии или он повреждён'); }
  if (x?.kind === 'love-cards-data') refuse('это файл данных книги, а не копия списка людей');
  if (x?.kind !== PEOPLE_KIND) refuse('это другой файл');
  only(x, ['kind', 'format', 'created', 'sha256', 'payload'], 'обёртка');
  if (x.format !== PEOPLE_FORMAT) refuse('формат копии новее или старее, чем понимает приложение');
  if (typeof x.created !== 'string' || !ISO_TIME.test(x.created) || Number.isNaN(Date.parse(x.created))) refuse('дата копии');
  only(x.payload, ['people'], 'содержимое');
  const list = x.payload.people;
  if (!Array.isArray(list) || list.length > PEOPLE_MAX) refuse('список людей');
  if (x.sha256 !== await sha256(canonical(x.payload))) refuse('контрольная сумма не сошлась, файл изменён или повреждён');
  list.forEach((p, i) => checkPerson(p, `запись ${i + 1}`));
  if (new Set(list.map(p => p.id)).size !== list.length) refuse('одна запись встречается дважды');
  return {created: x.created, people: list};
}
// Ничего не удаляет: новые записи добавляются, у общих остаётся более свежая
export function mergePeople(mine, theirs) {
  const out = {put: [], added: 0, updated: 0, same: 0, kept: 0};
  for (const p of theirs) {
    const old = mine.find(m => m.id === p.id);
    if (!old) { out.added++; out.put.push(p); }
    else if (canonical(old) === canonical(p)) out.same++;
    else if (p.updated > old.updated) { out.updated++; out.put.push(p); }
    else out.kept++;
  }
  return out;
}

// ---------- база ----------
const openPeople = () => new Promise((ok, no) => {
  const r = indexedDB.open('love-cards-people', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('people', {keyPath: 'id'});
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
async function withPeople(mode, work) {
  const d = await openPeople();
  try {
    return await new Promise((ok, no) => {
      const t = d.transaction('people', mode), r = work(t.objectStore('people'));
      t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error ?? Error('Не удалось сохранить'));
    });
  } finally { d.close(); }
}
export const listPeople = () => withPeople('readonly', s => s.getAll());
export const putPeople = list => withPeople('readwrite', s => { for (const p of list) s.put(p); });
export const deletePerson = id => withPeople('readwrite', s => { s.delete(id); });
