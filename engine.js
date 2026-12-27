// Расчёт: дата → карты, две карты → связи. Только поиск по таблицам книги, без новых формул.
import {CARDS} from './data-check.js';

const pad = n => String(n).padStart(2, '0');
export const MIN_YEAR = 1583; // первый полный год григорианского календаря
export const isLeap = y => y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
export const daysIn = (m, y) => [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
const MONTHS = ['январе', 'феврале', 'марте', 'апреле', 'мае', 'июне', 'июле', 'августе', 'сентябре', 'октябре', 'ноябре', 'декабре'];

// Возвращает {date} или {error, field}
export function parseDate(day, month, year, today = new Date()) {
  const v = [day, month, year].map(x => String(x ?? '').trim());
  const names = ['день', 'месяц', 'год'], fields = ['day', 'month', 'year'];
  const miss = v.findIndex(x => !x);
  if (miss >= 0) return {field: fields[miss], error: `Укажите ${v.map((x, i) => x ? '' : names[i]).filter(Boolean).join(' и ')}.`};
  const nan = v.findIndex(x => !/^\d+$/.test(x));
  if (nan >= 0) return {field: fields[nan], error: `В поле «${names[nan]}» должны быть только цифры.`};
  const [d, m, y] = v.map(Number);
  if (m < 1 || m > 12) return {field: 'month', error: 'Месяц должен быть от 1 до 12.'};
  if (v[2].length !== 4) return {field: 'year', error: 'Год нужен полностью, четырьмя цифрами.'};
  if (y < MIN_YEAR) return {field: 'year', error: `Год должен быть не раньше ${MIN_YEAR}.`};
  if (d < 1 || d > daysIn(m, y)) return {field: 'day', error: m === 2 && d === 29
    ? `${y} год не високосный, 29 февраля в нём не было.` : `В ${MONTHS[m - 1]} ${y} года ${daysIn(m, y)} ${daysIn(m, y) === 31 ? 'день' : 'дней'}.`};
  if (new Date(y, m - 1, d) > today) return {field: 'year', error: 'Эта дата ещё не наступила.'};
  return {date: {day: d, month: m, year: y}};
}

export function shiftDate({day, month, year}, step) {
  day += step;
  if (day < 1) { month--; if (month < 1) { month = 12; year--; } day = daysIn(month, year); }
  else if (day > daysIn(month, year)) { day = 1; month++; if (month > 12) { month = 1; year++; } }
  return {day, month, year};
}

// Время "ЧЧ:ММ" или пусто. 23:00–23:59: возможен следующий день, 00:00–03:00: предыдущий.
export function nearMidnight(time) {
  if (!time) return 0;
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!m) throw Error('Время нужно в виде ЧЧ:ММ');
  const min = +m[1] * 60 + +m[2];
  return min >= 23 * 60 ? 1 : min <= 180 ? -1 : 0;
}

// Счёт карты вручную. В книге этого правила нет: оно подобрано по таблице на стр. 11 и совпадает во всех 366 днях.
export function countCard(day, month) {
  const number = 55 - (month * 2 + day);
  return {doubled: month * 2, sum: month * 2 + day, number, card: number ? CARDS[number - 1] : 'JOKER'};
}
// На сколько карт отойти от Карты Рождения, чтобы найти карту планеты
export const PLANET_STEPS = {MOON: -1, SUN: 0, MERCURY: 1, VENUS: 2, MARS: 3, JUPITER: 4, SATURN: 5, URANUS: 6, NEPTUNE: 7, PLUTO: 8, REWARD: 9, LESSON: 10};

export function createEngine(data) {
  const {birth, prc, frames, life, pairs, texts} = data;

  // Дни рождения каждой карты, по порядку месяцев
  const born = {};
  for (const d of Object.keys(birth.days).sort()) { const [month, day] = d.split('-').map(Number); (born[birth.days[d]] ??= []).push({day, month}); }

  // Расклад Жизненного Набора (стр. 357) по порядку счёта: ряды справа налево, последним верхний ряд
  const ring = ['3H']; while (ring.length < 52) ring.push(life[ring.at(-1)].calculated.MERCURY);

  // person: {day, month, year, time?, sign?, dateSure?}; dateSure: дату около полуночи подтвердили вручную
  function person(input) {
    const monthDay = `${pad(input.month)}-${pad(input.day)}`;
    const card = birth.days[monthDay];
    if (!card) throw Error('Нет такой даты: ' + monthDay);
    const step = nearMidnight(input.time);
    const alternative = step ? shiftDate(input, step) : null;
    const out = {
      date: {day: input.day, month: input.month, year: input.year}, monthDay, time: input.time || null,
      birth: {card, page: birth.page},
      alternative: alternative && {date: alternative, card: birth.days[`${pad(alternative.month)}-${pad(alternative.day)}`], why: step > 0 ? 'after23' : 'before3'},
      dateUnsure: !!step && !input.dateSure,
    };
    if (card === 'JOKER') return {...out, joker: true, prc: null, frame: null, life: null};
    const r = prc[monthDay];
    const boundary = r.options.length > 1;
    if (input.sign && !r.options.some(o => o.sign === input.sign)) throw Error('Знак не подходит к этой дате: ' + input.sign);
    const options = input.sign ? r.options.filter(o => o.sign === input.sign) : r.options;
    out.prc = {
      page: r.page, signPrinted: r.signPrinted, cardsPrinted: r.cardsPrinted, boundary,
      signs: r.options.map(o => o.sign), confirmedSign: boundary ? input.sign || null : null,
      status: options.length > 1 ? 'BOUNDARY' : options[0].cards.length > 1 ? 'TWO_RULERS' : options[0].sign === 'ЛЕВ' ? 'SAME_AS_BIRTH' : 'SINGLE',
      options,
    };
    const f = frames[card];
    const fix = c => f.suggested[c] ? {printed: c, card: f.suggested[c]} : {printed: c, card: c};
    out.frame = {page: f.page, karmic: f.karmic.map(fix), relatives: f.relatives.map(fix), previous: f.previous.map(fix)};
    const l = life[card];
    out.life = {page: l.page, positions: Object.keys(l.printed).map(k => ({position: k, printed: l.printed[k], card: l.calculated[k], differs: l.printed[k] !== l.calculated[k]}))};
    return out;
  }

  // Строка таблицы: взгляд subject на partner
  function row(subject, partner) {
    if (!CARDS.includes(subject) || !CARDS.includes(partner)) throw Error('Нет такой карты');
    const t = pairs[subject], [codes, indexes] = t.rows[partner];
    const links = codes.map((code, i) => {
      const x = {slot: i + 1, printed: code};
      if (code === '') return {...x, status: 'BLANK', text: null};
      if (code === 'нет') return {...x, status: 'PRINTED_NO', text: null};
      if (code === 'ДНК') return {...x, status: 'ALIAS', text: 'ДКН'};
      if (code === 'УВОЖН') return {...x, status: 'UNKNOWN_CODE', text: null, suggested: 'КВОЖН'};
      if (!texts.links[code]) return {...x, status: 'UNKNOWN_CODE', text: null};
      return {...x, status: 'OK', text: code};
    });
    const other = subject === '10C' && partner === '9C' ? {page: 22, indexes: [8, -2, 10]} : null;
    return {subject, partner, page: t.page, links, indexes: describe(indexes), otherPrint: other};
  }
  function describe(indexes) {
    return ['attraction', 'tension', 'compatibility'].map((kind, i) => ({kind, value: indexes[i], text: texts.indexes[kind].values[String(indexes[i])] ?? null, pages: texts.indexes[kind].pages}));
  }

  const flat = p => p.prc ? p.prc.options.flatMap(o => o.cards.map(c => ({card: c.card, planet: c.planet, sign: o.sign, sure: p.prc.status !== 'BOUNDARY'}))) : [];
  const samePrc = (a, b) => JSON.stringify(flat(a)) === JSON.stringify(flat(b));

  // Взгляд a («человек») на b («партнёр»)
  function view(a, b) {
    const sameDay = a.monthDay === b.monthDay && samePrc(a, b);
    const pa = flat(a), pb = flat(b);
    const comparisons = [{roles: ['BC', 'BC'], limit: 5, row: row(a.birth.card, b.birth.card)}];
    const reference = []; // строки из таблиц, показанные для справки: в среднее не входят
    const add = (roles, x, y, subject, partner) => {
      const c = {roles, limit: 2, prcA: x, prcB: y, row: row(subject, partner)};
      const why = sameDay ? 'SAME_DAY' : (x && a.prc.status === 'SAME_AS_BIRTH') || (y && b.prc.status === 'SAME_AS_BIRTH') ? 'SAME_AS_BIRTH' : subject === partner ? 'COINCIDENCE' : null;
      if (why) reference.push({...c, why}); else comparisons.push(c);
    };
    for (const y of pb) add(['BC', 'PRC'], null, y, a.birth.card, y.card);
    for (const x of pa) add(['PRC', 'BC'], x, null, x.card, b.birth.card);
    for (const x of pa) for (const y of pb) add(['PRC', 'PRC'], x, y, x.card, y.card);

    let mean = null, noMean = null;
    // Среднее в книге показано на одном примере (стр. 28). Там, где пример не подходит, числа нет, есть причина
    if ([a, b].some(p => p.dateUnsure)) noMean = 'DATE_UNSURE';
    else if (sameDay) noMean = 'SAME_DAY';
    else if ([a, b].some(p => p.prc.status === 'BOUNDARY')) noMean = 'BOUNDARY';
    else if ([a, b].some(p => p.prc.status === 'TWO_RULERS')) noMean = 'TWO_RULERS';
    else if ([a, b].some(p => p.prc.status === 'SAME_AS_BIRTH')) noMean = 'SAME_AS_BIRTH';
    else if (a.birth.card === b.birth.card) noMean = 'SAME_BIRTH';
    else if (comparisons.some(c => c.row.otherPrint)) noMean = 'PRINT_CONFLICT';
    else if (comparisons.length !== 4) noMean = 'COINCIDENCE';
    else {
      const sums = [0, 1, 2].map(i => comparisons.reduce((s, c) => s + c.row.indexes[i].value, 0));
      mean = sums.map(s => ({sum: s, exact: s / 4}));
    }
    // Общего правила округления в книге нет: напечатанные целые числа есть только у её примера
    const example = mean && [a.birth.card, pa[0].card, b.birth.card, pb[0].card].join() === '2C,KC,8H,6S';
    return {comparisons, reference, mean, printedMean: example ? {page: 28, values: [3, 3, 0]} : null, noMean, sameDay};
  }

  function pair(a, b) {
    if (a.joker || b.joker) return {joker: true, ab: null, ba: null, special: []};
    const ab = view(a, b), ba = view(b, a), special = [];
    // Держатель общей Карты Рождения и держатель такой же КПУ
    for (const y of flat(b)) if (y.card === a.birth.card) special.push({code: 'КРКПУ', card: y.card, birthOf: 'a', prcOf: 'b', prc: y, sure: y.sure});
    for (const x of flat(a)) if (x.card === b.birth.card) special.push({code: 'КРКПУ', card: x.card, birthOf: 'b', prcOf: 'a', prc: x, sure: x.sure});
    for (const x of flat(a)) for (const y of flat(b)) if (x.card === y.card) special.push({code: 'СКПУ', card: x.card, prcA: x, prcB: y, sure: x.sure && y.sure});
    return {joker: false, ab, ba, special: special.map(s => ({...s, secondary: ab.sameDay}))};
  }
  return {person, row, pair, describe, born, ring};
}
