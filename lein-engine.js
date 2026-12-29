// Расчёт по Лейну. Свой, с Кэмпом не смешивается: берутся только дата и таблицы книги Лейна.
export const LEIN_PLANETS = ['MERCURY', 'VENUS', 'MARS', 'JUPITER', 'SATURN', 'URANUS', 'NEPTUNE'];
const pad2 = n => String(n).padStart(2, '0');

export function createLein(data) {
  const {days, spreads, signs} = data;
  const grids = {};
  for (const [name, g] of Object.entries(spreads)) {
    const at = {}; g.forEach((row, r) => row.forEach((c, col) => { if (c) at[c] = [r, col]; }));
    // Порядок чтения: ряды справа налево, первым короткий верхний
    const ring = g.flatMap(row => row.filter(Boolean).reverse());
    grids[name] = {g, at, ring, index: Object.fromEntries(ring.map((c, i) => [c, i]))};
  }

  const born = {};
  for (const k of Object.keys(days).sort()) { const [month, day] = k.split('-').map(Number); (born[days[k].card] ??= []).push({day, month}); }

  // Число дня: сумма цифр до однозначного, 11 и 22 остаются (стр. 29, 75–76)
  const dayNumber = day => { let n = day; while (n > 9 && n !== 11 && n !== 22) n = String(n).split('').reduce((s, d) => s + +d, 0); return n; };

  const within = (k, from, to) => from <= to ? k >= from && k <= to : k >= from || k <= to;
  const YEAR = Object.keys(days).sort();
  const step = (k, n) => YEAR[(YEAR.indexOf(k) + n + YEAR.length) % YEAR.length];
  // Знак и деканаты по таблице стр. 17–18. Где отрезки книги пересекаются, показываются все
  function sign(monthDay) {
    const list = signs.filter(s => within(monthDay, s.from, s.to));
    const decans = signs.flatMap(s => s.decans.filter(d => within(monthDay, d.from, d.to)).map(d => ({sign: s.key, n: d.n, rulers: d.rulers, page: s.page})));
    // Пограничная зона: первые и последние пять дней знака (стр. 16)
    const cusp = list.flatMap(s => {
      const i = signs.indexOf(s), first = [0, 1, 2, 3, 4].some(n => step(s.from, n) === monthDay), last = [0, 1, 2, 3, 4].some(n => step(s.to, -n) === monthDay);
      return first ? [{sign: s.key, neighbor: signs[(i + 11) % 12].key}] : last ? [{sign: s.key, neighbor: signs[(i + 1) % 12].key}] : [];
    });
    return {signs: list, decans, cusp};
  }

  function person({day, month, year}) {
    const monthDay = `${pad2(month)}-${pad2(day)}`, d = days[monthDay];
    if (!d) throw Error('Нет такой даты: ' + monthDay);
    return {date: {day, month, year}, monthDay, card: d.card, joker: d.card === 'JOKER', day: d, number: d.num, ...sign(monthDay)};
  }

  // Семь карт влево от карты, затем Испытание и Результат (стр. 323–324, 507)
  function sequence(card, name = 'life') {
    const {ring, index} = grids[name];
    if (!(card in index)) return null;
    const next = Array.from({length: 9}, (_, i) => ring[(index[card] + i + 1) % 52]);
    return {planets: next.slice(0, 7).map((c, i) => ({planet: LEIN_PLANETS[i], card: c})), challenge: next[7], result: next[8]};
  }
  // Карта планеты-управителя по правилу стр. 508. Луна и Солнце заданы только для Рака и Льва
  function rulerCard(birth, planet) {
    if (planet === 'Moon') return '10C';
    if (planet === 'Sun') return '8D';
    const i = LEIN_PLANETS.indexOf(planet.toUpperCase());
    return i < 0 || birth === 'JOKER' ? null : sequence(birth).planets[i].card;
  }

  // Где стоит карта b, если считать от карты a (стр. 22–24, правила LEIN-R07…R09)
  function relation(a, b, name) {
    const {g, at, index} = grids[name], out = [];
    let unknown = false;
    if (a === b || !at[a] || !at[b]) return {links: out, unknown};
    const forward = (index[b] - index[a] + 52) % 52, back = (index[a] - index[b] + 52) % 52;
    if (forward <= 7) out.push({way: 'DIRECT', planet: LEIN_PLANETS[forward - 1]});
    if (back <= 7) {
      // Как считать вправо дальше верхнего ряда, книга не показывает
      if (index[b] > index[a]) unknown = true;
      else out.push({way: 'REVERSE', planet: LEIN_PLANETS[back - 1]});
    }
    const [r, c] = at[a], [rb, cb] = at[b];
    if (c === cb) {
      const rows = g.map((row, i) => row[c] ? i : null).filter(i => i !== null);
      const n = (rows.indexOf(r) - rows.indexOf(rb) + rows.length) % rows.length;
      if (n <= 7) out.push({way: 'VERTICAL', planet: LEIN_PLANETS[n - 1]});
    }
    const dr = rb - r, dc = cb - c;
    if (Math.abs(dr) === Math.abs(dc) && Math.abs(dr) <= 7) out.push({way: 'DIAGONAL', planet: LEIN_PLANETS[Math.abs(dr) - 1]});
    return {links: out, unknown};
  }

  // Есть ли дата b в напечатанном списке дня a
  function listed(a, b) {
    const d = days[a], month = +b.slice(0, 2);
    if (d.dates.includes(b) || d.dates.some(x => x.d === b && !x.s)) return {status: 'YES'};
    const maybe = d.dates.find(x => typeof x === 'object' && (x.s === b || x.d === b));
    if (maybe) return {status: 'MAYBE', entry: maybe};
    const unread = d.dates.filter(x => typeof x === 'object' && x.bad === 'unread' && (x.m === null || x.m === month));
    if (d.status !== 'ok' || !d.dates.length) return {status: 'UNKNOWN', why: 'MISSING'};
    return unread.length ? {status: 'UNKNOWN', why: 'UNREAD'} : {status: 'NO'};
  }

  // Взгляд a на b: сначала Жизненный расклад, если связи нет, Совершенный (стр. 24)
  function view(a, b) {
    const same = a.card === b.card, life = relation(a.card, b.card, 'life');
    const perfect = life.links.length ? null : relation(a.card, b.card, 'perfect');
    return {same, life, perfect, listed: listed(a.monthDay, b.monthDay)};
  }
  function pair(a, b) {
    const joker = a.joker || b.joker;
    return {joker, ab: joker ? {listed: listed(a.monthDay, b.monthDay)} : view(a, b), ba: joker ? {listed: listed(b.monthDay, a.monthDay)} : view(b, a)};
  }
  return {person, pair, sequence, relation, listed, sign, dayNumber, rulerCard, born, grids};
}
