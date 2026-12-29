// Экраны Лейна. Данные, расчёт и тексты только из книги Лейна; от Кэмпа берутся имя и дата.
import {createLein, LEIN_PLANETS} from './lein-engine.js';
import {parseLein, checkLein, LEIN_MAX_BYTES} from './lein-check.js';

export function createLeinScreens(ui) {
  const {h, note, block, chips, anchor, dateText, nameOf, people, parseDate, suited, spoken, glyph} = ui;
  let file = null, L = null, state = 'new', direction = 'ab';

  // ---------- хранение: своя база, база Кэмпа и сохранённые люди не затрагиваются ----------
  const openBase = () => new Promise((ok, no) => { const r = indexedDB.open('love-cards-lein', 1); r.onupgradeneeded = () => r.result.createObjectStore('book'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  async function keep(x) { const d = await openBase(); try { await new Promise((ok, no) => { const t = d.transaction('book', 'readwrite'); t.objectStore('book').put(x, 'data'); t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error ?? Error('Не удалось сохранить книгу Лейна')); }); } finally { d.close(); } }
  async function read() { const d = await openBase(); try { return await new Promise((ok, no) => { const r = d.transaction('book').objectStore('book').get('data'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); } finally { d.close(); } }
  function use(x) { file = x; L = createLein(x.payload); state = 'ready'; }
  async function load() {
    state = 'loading';
    try { const inside = document.getElementById('embedded-lein'); if (inside) use(await parseLein(inside.textContent)); else { const x = await read(); if (x) use(await checkLein(x)); else state = 'none'; } }
    catch (e) { console.error(e); state = 'none'; }
    ui.draw();
  }
  // Текст расшифрованной книги или файла: проверить, сохранить, включить
  async function accept(text) { const x = await parseLein(text); await keep(x).catch(e => console.warn(e)); use(x); }

  // ---------- мелочи ----------
  const PLANET = {MERCURY: 'Меркурий', VENUS: 'Венера', MARS: 'Марс', JUPITER: 'Юпитер', SATURN: 'Сатурн', URANUS: 'Уран', NEPTUNE: 'Нептун', PLUTO: 'Плутон', SUN: 'Солнце', MOON: 'Луна'};
  const planetName = p => PLANET[p.toUpperCase()] ?? p;
  const SIGN = {Aries: 'Овен', Taurus: 'Телец', Gemini: 'Близнецы', Cancer: 'Рак', Leo: 'Лев', Virgo: 'Дева', Libra: 'Весы', Scorpio: 'Скорпион', Sagittarius: 'Стрелец', Capricorn: 'Козерог', Aquarius: 'Водолей', Pisces: 'Рыбы'};
  const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
  const dayName = k => `${+k.slice(3)} ${ui.MONTH[+k.slice(0, 2) - 1]}`;
  const pages = p => { if (!p?.length) return null; const out = []; for (const n of p) { const last = out.at(-1); if (last && n === last[1] + 1) last[1] = n; else out.push([n, n]); } return h('span', {class: 'page'}, 'стр. ' + out.map(([a, b]) => a === b ? a : `${a}–${b}`).join(', ')); };
  const pc = (c, opt) => ui.playing(c, {...opt, to: '#/l/card/'});
  const born = c => h('div', {class: 'born'}, 'Рождённые: ', L.born[c].map((d, i) => [i > 0 && ', ', h('span', {class: 'nowrap'}, `${d.day} ${ui.MONTH_SHORT[d.month - 1]}`)]));
  const cardRow = (c, title, ...kids) => h('li', {}, pc(c), h('div', {}, title && h('strong', {}, title), title && ' ', h('span', {}, spoken(c)), kids));
  const paragraphs = s => [s.t.map(t => h('p', {}, t)), s.by && h('p', {class: 'small muted'}, typeof s.by === 'string' ? s.by : s.by.text ?? '')];
  const open = list => list.map(s => [h('h3', {class: 'field'}, s.h, ' ', pages(s.p)), paragraphs(s)]);
  const folded = list => h('div', {}, list.map(s => h('details', {}, h('summary', {}, s.h, ' ', pages(s.p)), h('div', {class: 'text'}, paragraphs(s)))));
  const fold = (title, list) => list?.length > 0 && h('details', {}, h('summary', {}, title), h('div', {class: 'text'}, open(list)));
  const common = (k, title) => fold(title ?? file.payload.common[k].title, file.payload.common[k].text);
  const openAll = () => h('p', {}, h('button', {type: 'button', onclick: e => { const list = [...e.target.closest('section').querySelectorAll('details')], shut = list.some(d => !d.open); for (const d of list) d.open = shut; e.target.textContent = shut ? 'Свернуть всё' : 'Открыть всё'; }}, 'Открыть всё'));
  const disclaimer = () => h('p', {class: 'disclaimer'}, file.payload.disclaimer);

  const person = k => { const r = parseDate(people[k].day, people[k].month, people[k].year); return r.error ? null : L.person(r.date); };

  // ---------- разбор человека ----------
  const ROLE = {main: 'Планета-управитель', second: 'Ещё один управитель', cusp: 'Управитель пограничной зоны', decan: 'Управитель деканата', decan2: 'Ещё один управитель деканата'};
  function rulerBlock(x) {
    const names = x.planets.map(planetName).join(' и ');
    return h('div', {class: 'field'}, h('h3', {}, `${ROLE[x.role]}: ${names}`),
      x.planetMaybe && h('p', {class: 'small muted'}, `Предположительно: ${planetName(x.planetMaybe)}.`),
      x.cards.length ? h('ul', {class: 'cards'}, x.cards.map(c => cardRow(c))) : h('p', {class: 'muted'}, x.cardText ? `В книге напечатано «${x.cardText}».` : 'Карта неизвестна: этой части страницы в скане нет.'),
      x.cardMaybe && [h('p', {class: 'small muted'}, 'Предположительно имелась в виду:'), h('ul', {class: 'cards'}, cardRow(x.cardMaybe))]);
  }
  function signBlock(r) {
    return [r.signs.map(s => h('p', {}, h('strong', {}, SIGN[s.key]), ` (${dayName(s.from)} – ${dayName(s.to)}), управитель: ${s.rulers.map(planetName).join(' и ')}. `, pages([s.page]))),
      r.decans.map(d => h('p', {}, `Деканат ${d.n}, ${SIGN[d.sign]}: ${d.rulers.map(planetName).join(' и ')}. `, pages([d.page]))),
      (r.signs.length > 1 || r.decans.length > 1) && note('Отрезки в таблице книги на эту дату пересекаются, поэтому показаны все варианты.'),
      r.decans.length === 0 && note('Деканат на эту дату в таблице книги не напечатан.'),
      r.cusp.map(c => h('p', {}, `Пограничная зона: в пять крайних дней знака ${SIGN[c.sign]} чувствуется и ${SIGN[c.neighbor]}. `, pages([16])))];
  }
  function dateList(d) {
    if (!d.dates.length) return h('p', {class: 'muted'}, 'Списка дат для этого дня в сохранившемся тексте нет.');
    const groups = new Map();
    for (const x of d.dates) { const m = typeof x === 'string' ? +x.slice(0, 2) : x.m; if (!groups.has(m)) groups.set(m, []); groups.get(m).push(x); }
    const one = x => typeof x === 'string' ? String(+x.slice(3))
      : x.bad === 'invalid' ? `${x.t} (напечатано, но такой даты нет)`
      : x.bad === 'unread' ? `«${x.t.replace('[UNKNOWN]', '?')}» (не читается${x.s ? `, возможно ${dayName(x.s)}` : ''})`
      : `${+x.d.slice(3)}${x.s ? ` (возможно, ${dayName(x.s)})` : ''}`;
    return h('ul', {class: 'datelist'}, [...groups].map(([m, list]) => h('li', {}, h('strong', {}, (m ? MONTHS[m - 1] : 'Месяц не читается') + ': '), list.map(one).join(', '))));
  }
  function screenPerson(k) {
    const r = person(k); if (!r) return null;
    const d = r.day, name = nameOf(k), both = !!person(k === 'a' ? 'b' : 'a');
    const sec = [['l-portrait', 'Портрет'], ['l-text', 'Текст'], ['l-infl', 'Влияния'], ['l-dates', 'Даты']];
    const calc = r.number === null ? L.dayNumber(r.date.day) : null;
    const num = r.number === null ? `число дня ${calc} (рассчитано)` : `число дня ${r.number}`;
    return [name, [ui.tabsFor(k), h('p', {class: 'row'}, both && h('a', {href: '#/l/pair'}, 'К разбору пары'), h('a', {href: '#/l'}, 'Изменить даты')), ui.authors(),
      h('h1', {tabindex: '-1', class: 'name'}, name),
      h('div', {class: 'hero'}, pc(r.card, {big: true}), h('div', {}, h('div', {class: 'muted'}, dateText(r.date)), h('h2', {}, spoken(r.card)), h('div', {class: 'muted'}, `${num[0].toUpperCase()}${num.slice(1)} · ${r.signs.map(s => SIGN[s.key]).join(' / ')}`), born(r.card))),
      h('div', {class: 'row field'}, ui.saveButton(k)), ui.noteOf(k), disclaimer(),
      d.notes.map(n => note(n)),
      r.joker && note('У Джокера нет своего Жизненного и годовых раскладов (стр. 322). Для приближённого разбора автор предлагает читать Туза червей и Короля пик вместе.'),
      h('nav', {class: 'jump', 'aria-label': 'По разбору'}, chips(sec)),
      anchor('l-portrait', block('Портрет', null, d.portrait.length ? [h('p', {class: 'small muted'}, 'Живой пересказ. Всё, что сказано в книге об этом дне, есть ниже в полном тексте.'), h('div', {class: 'text'}, open(d.portrait))]
        : note('Портрета этого дня нет: в скане книги нет нужных страниц. Есть только общий портрет карты.'), h('p', {}, h('a', {href: '#/l/card/' + r.card}, `О карте ${glyph(r.card)} подробнее`)))),
      anchor('l-text', block('Полный текст об этом дне', null, d.text.length ? [folded(d.text), openAll()] : h('p', {class: 'muted'}, 'Текста нет: страницы отсутствуют в скане.'), d.fragment && note(h('p', {}, 'Текст обрывается на словах: ', h('span', {lang: 'en'}, `«${d.fragment}»`))))),
      anchor('l-infl', block('Влияния', null, h('p', {}, h('strong', {}, 'Число дня: '), r.number === null ? [String(calc), h('span', {class: 'muted'}, ' (рассчитано по дате, в книге этой страницы нет)')] : String(r.number), /=.*=/.test(d.numText) && h('span', {class: 'muted'}, ` (в книге: ${d.numText})`)),
        h('p', {class: 'small muted'}, 'Знак и деканат взяты из таблицы книги по дате.'), signBlock(r), d.rulers.map(rulerBlock), common('PLANETARY_RULERS', 'Что такое планета-управитель и её карта'), common('ASTROLOGICAL_INFLUENCES', 'Знаки и деканаты в книге'))),
      anchor('l-dates', block('Даты, которые называет автор', null, h('p', {class: 'small muted'}, 'Список из описания этого дня, как он напечатан: эти дни рождения автор выделяет для отношений. Списки не всегда взаимные.'), dateList(d), pages(d.pages)))]];
  }

  // ---------- разбор пары ----------
  const WAY = {DIRECT: 'по горизонтали, прямой отсчёт', REVERSE: 'по горизонтали, обратный отсчёт', VERTICAL: 'по вертикали', DIAGONAL: 'по диагонали'};
  const SPREAD = {life: 'Жизненный расклад', perfect: 'Совершенный расклад'};
  function spreadTable(name, a, b) {
    const cell = c => h('td', {class: c === a ? 'from' : c === b ? 'to' : null}, c && suited(c), c === a && h('span', {class: 'sr'}, ', первая карта'), c === b && h('span', {class: 'sr'}, ', вторая карта'));
    return h('div', {class: 'scroll', tabindex: '0', role: 'group', 'aria-label': SPREAD[name]}, h('table', {class: 'spread'}, file.payload.spreads[name].map(row => h('tr', {}, row.map(cell)))));
  }
  const unsure = name => `${name}: по остальным направлениям связи нет, по горизонтали назад неизвестно.`;
  function links(rel, x, y, a, b, spread) {
    return [rel.links.length > 0 && h('ul', {class: 'links'}, rel.links.map(l => h('li', {}, h('h3', {}, h('span', {class: 'code'}, PLANET[l.planet]), WAY[l.way]),
        h('p', {class: 'roles'}, 'Карта ', suited(b), ' (', h('span', {class: 'name'}, y), ') стоит на месте планеты ', PLANET[l.planet], ', если считать от карты ', suited(a), ' (', h('span', {class: 'name'}, x), ').'),
        common('RELATION_' + l.planet)))),
      rel.unknown && note('По горизонтали в обратную сторону отсчёт уходит за верхний ряд. Как считать дальше, книга не показывает, поэтому здесь ответа нет.'),
      h('details', {}, h('summary', {}, `Показать на раскладе`), spreadTable(spread, a, b))];
  }
  function listedLine(l, x, y, own, other) {
    const name = t => h('span', {class: 'name'}, t), date = dayName(other);
    const pair = cap => [`${cap ? 'День' : 'день'} ${date} (`, name(y), ')'], list = [`в списке дня ${dayName(own)} (`, name(x), ')'];
    if (l.status === 'YES') return h('p', {}, pair(true), ' есть ', list, '.');
    if (l.status === 'NO') return h('p', {}, `В списке дня ${dayName(own)} (`, name(x), `) дня ${date}`, ' (', name(y), ') нет. Это не запрет и не плохой знак: автор не говорит, что список полный.');
    if (l.status === 'MAYBE') return note(h('p', {}, pair(true), ` возможно есть в списке дня ${dayName(own)}: запись напечатана спорно («${l.entry.t}»).`));
    return note(h('p', {}, 'Есть ли ', pair(false), ' ', list, l.why === 'MISSING' ? ', неизвестно: этот список сохранился не полностью или отсутствует.' : ', неизвестно: часть чисел этого месяца в книге не читается.'));
  }
  function screenPair() {
    const a = person('a'), b = person('b'); if (!a || !b) return null;
    const R = {a, b}, N = {a: nameOf('a'), b: nameOf('b')}, W = {ab: ['a', 'b'], ba: ['b', 'a']}, res = L.pair(a, b), title = `${N.a} и ${N.b}`;
    const head = k => h('div', {class: 'panel'}, pc(R[k].card), h('div', {}, h('h2', {class: 'name'}, N[k]), h('div', {class: 'small muted'}, dateText(R[k].date)), h('a', {href: '#/l/' + k}, 'Разбор человека'), h('div', {}, ui.saveButton(k, true))));
    const holder = h('div');
    const paint = () => {
      const [x, y] = W[direction], v = res[direction], from = R[x].card, to = R[y].card;
      const btn = d => h('button', {type: 'button', 'aria-pressed': String(direction === d), 'data-key': 'ldir' + d, onclick: () => { direction = d; paint(); holder.querySelector(`[data-key=ldir${d}]`).focus(); }}, `Взгляд: ${N[W[d][0]]}`);
      const relBlock = res.joker ? block('Связи по раскладам', 322, note('Один из людей Джокер. У Джокера нет своего расклада, поэтому связи по раскладам не считаются. Для приближённого разбора автор предлагает читать Туза червей и Короля пик вместе.'), h('ul', {class: 'cards'}, ['AH', 'KS'].map(c => cardRow(c))))
        : block('Место второй карты в раскладе', '22–24',
          h('p', {}, 'Считаем от карты ', suited(from), ' (', h('span', {class: 'name'}, N[x]), ') и ищем карту ', suited(to), ' (', h('span', {class: 'name'}, N[y]), ').'),
          v.same ? note(h('p', {}, 'Карты Рождения у них одинаковые: ', suited(from), '. Отсчитывать между ними в раскладе нечего.'))
            : [h('h3', {class: 'field'}, SPREAD.life), v.life.links.length === 0 && h('p', {}, v.life.unknown ? unsure(SPREAD.life) : 'В Жизненном раскладе прямой связи между этими картами нет.'), links(v.life, N[x], N[y], from, to, 'life'),
              v.perfect && [h('h3', {class: 'field'}, SPREAD.perfect), h('p', {class: 'small muted'}, 'Если в Жизненном раскладе связи нет, автор советует смотреть Совершенный (стр. 24).'), v.perfect.links.length === 0 && h('p', {}, v.perfect.unknown ? unsure(SPREAD.perfect) : 'В Совершенном раскладе связи тоже нет.'), links(v.perfect, N[x], N[y], from, to, 'perfect')]]);
      holder.replaceChildren(h('nav', {class: 'jump', 'aria-label': 'Чей взгляд'}, h('div', {class: 'dir', role: 'group', 'aria-label': 'Чей взгляд'}, btn('ab'), btn('ba'))),
        relBlock, block('Есть ли дата в списке автора', null, listedLine(v.listed, N[x], N[y], R[x].monthDay, R[y].monthDay)));
      ui.keepOpen();
    };
    paint();
    return [title, [h('p', {}, h('a', {href: '#/l'}, 'Изменить даты')), ui.authors(), h('h1', {tabindex: '-1', class: 'name'}, title), h('div', {class: 'heads'}, head('a'), head('b')), disclaimer(), holder,
      block('Как это читать', null, h('p', {}, 'Автор смотрит, на каком месте стоит карта одного человека, если отсчитывать от карты другого: вбок, вверх или по диагонали. Место называется именем планеты. Баллов и общего вывода о паре в книге нет, поэтому их нет и здесь.'),
        common('RELATION_PLANETS_INTRO'), common('RELATION_FIG3'), common('RELATION_CLOSING'))], true];
  }

  // ---------- карты ----------
  function screenCard(c) {
    if (c === 'JOKER') {
      const d = file.payload.days['12-31'];
      return ['Джокер', [h('p', {}, h('button', {type: 'button', class: 'link', onclick: ui.goBack}, 'Назад')), ui.authors(), h('div', {class: 'hero'}, pc(c, {big: true, link: false}), h('div', {}, h('h1', {tabindex: '-1'}, 'Джокер'), born(c))), disclaimer(),
        block('Портрет', null, h('div', {class: 'text'}, open(d.portrait))), block('Полный текст', null, folded(d.text), openAll()), block('Приближение', 322, h('p', {}, 'Своих раскладов у Джокера нет. Автор предлагает читать вместе две карты:'), h('ul', {class: 'cards'}, ['AH', 'KS'].map(x => cardRow(x))))]];
    }
    const t = file.payload.cards[c]; if (!t) return null;
    const rank = file.payload.ranks[c.slice(0, -1)], s = L.sequence(c);
    return [spoken(c), [h('p', {}, h('button', {type: 'button', class: 'link', onclick: ui.goBack}, 'Назад')), ui.authors(),
      h('div', {class: 'hero'}, pc(c, {big: true, link: false}), h('div', {}, h('h1', {tabindex: '-1'}, spoken(c)), born(c))), disclaimer(),
      block('Портрет карты', null, h('div', {class: 'text'}, open(t.portrait)), fold('Коротко из справочника автора', t.short), fold(`Общее для этого достоинства: ${rank.title}`, [...rank.short, ...rank.text])),
      block('Расклад этой карты', '323–324', h('p', {class: 'small muted'}, 'Семь карт, идущих за ней в Жизненном раскладе, по планетам.'), h('ul', {class: 'cards'}, s.planets.map(x => cardRow(x.card, PLANET[x.planet] + ':'))),
        h('h3', {class: 'field'}, 'Испытание и результат'), h('ul', {class: 'cards'}, cardRow(s.challenge, 'Испытание:'), cardRow(s.result, 'Результат:')), common('CHALLENGE_RESULT', 'Что это значит'),
        h('details', {}, h('summary', {}, 'Показать Жизненный расклад'), spreadTable('life', c))),
      block('Полный текст о карте', null, folded(t.text), openAll())]];
  }
  function screenCards() {
    return ['Карты', [h('h1', {tabindex: '-1'}, 'Карты по Лейну'), ui.authors(), [['H', 'Черви'], ['C', 'Трефы'], ['D', 'Бубны'], ['S', 'Пики']].map(([s, name]) => block(name, null, h('div', {class: 'deck'}, ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'].map(r => pc(r + s))))), block('Джокер', null, h('div', {class: 'deck'}, pc('JOKER')))]];
  }

  // ---------- пояснения ----------
  function screenHelp() {
    const g = file.payload.glossary;
    return ['Пояснения', [h('h1', {tabindex: '-1'}, 'Пояснения по Лейну'), ui.authors(),
      block('Откуда это', null, h('p', {}, `Книга: ${file.payload.book}. Портреты пересказывают ту же книгу живым языком, номера страниц даны по ней.`), disclaimer()),
      block('Чего здесь нет', null, h('ul', {}, h('li', {}, 'Стр. 78–79 отсутствуют в скане: от 2 и 4 марта остались обрывки, от 3 марта только карта.'), h('li', {}, 'Годовые прогнозы, периоды по 52 дня и циклы в эту версию не входят.'), h('li', {}, 'Где книга не даёт ответа или напечатана неразборчиво, так и написано, догадки не подставляются.'))),
      block('Словарь Лейна', null, h('dl', {}, g.map(x => [h('dt', {}, h('strong', {}, x.term), ' ', h('span', {class: 'muted small', lang: 'en'}, x.en)), h('dd', {}, x.text, ' ', h('span', {class: 'page'}, x.where))]))),
      block('Из общих глав', null, ['LANGUAGE_SUITS', 'LANGUAGE_NUMBERS', 'PERFECT_LIFE_TITLE', 'CHAPTER_TWO_SPREADS', 'ASTROLOGICAL_INFLUENCES', 'RELATION_PLANETS_INTRO', 'RELATION_FIG3', ...LEIN_PLANETS.map(p => 'RELATION_' + p), 'RELATION_CLOSING', 'PLANETARY_RULERS', 'CHALLENGE_RESULT'].map(k => common(k))),
      block('О данных', null, h('p', {}, `Версия данных Лейна: ${file.version}`), h('p', {class: 'small muted name'}, `SHA-256: ${file.sha256}`), h('p', {}, h('a', {href: '#/more'}, 'Версия приложения и вступления Кэмпа'))),
      !document.getElementById('embedded-lein') && block('Обновить книгу Лейна', null, fileForm())]];
  }

  // ---------- первое открытие ----------
  function fileForm() {
    const err = h('p', {class: 'err', role: 'alert'});
    return h('div', {}, h('label', {for: 'lein-file'}, 'Файл данных Лейна'), h('input', {id: 'lein-file', type: 'file', accept: '.json,application/json', onchange: async e => {
      const f = e.target.files[0]; if (!f) return; err.textContent = '';
      try { if (f.size > LEIN_MAX_BYTES) throw Error('Файл не принят: слишком большой'); await accept(await f.text()); ui.draw(); ui.say('Книга Лейна открыта'); }
      catch (x) { err.textContent = `${x.message}.`; e.target.value = ''; }
    }}), err);
  }
  function screenLocked() {
    return ['Лейн', [h('h1', {tabindex: '-1'}, 'Книга Лейна'), ui.authors(),
      h('p', {}, 'Это вторая книга, она хранится отдельно и открывается один раз тем же паролем. Нужен интернет, потом всё работает без него.'),
      ui.passwordForm(),
      h('details', {}, h('summary', {}, 'Открыть из файла'), h('p', {}, 'Запасной путь, если есть файл love-cards-lein-1.0.1.json.'), fileForm())]];
  }

  return {
    accept, person,
    reset: () => { direction = 'ab'; },
    direction: () => direction,
    route(page, arg) {
      if (state === 'new') load();
      if (state !== 'ready' && state !== 'none') return ['Лейн', [h('h1', {tabindex: '-1'}, 'Лейн'), h('p', {role: 'status'}, 'Открываю книгу…')]];
      if (page === '') return ui.home();
      if (state === 'none') return screenLocked();
      if (page === 'a' || page === 'b') return screenPerson(page);
      if (page === 'pair') return screenPair();
      if (page === 'card') return screenCard(arg);
      if (page === 'cards') return screenCards();
      if (page === 'help') return screenHelp();
      return null;
    },
  };
}
