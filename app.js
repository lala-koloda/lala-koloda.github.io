import {parseData, checkData, MAX_BYTES, CARDS} from './data-check.js';
import {createEngine, parseDate, countCard, PLANET_STEPS} from './engine.js';
import {shareText} from './share.js';
import {PASS_LENGTH, cleanPass, openBook, fetchBook, LEIN_FILE} from './unlock.js';
import {APP_VERSION} from './version.js';
import {createLeinScreens} from './lein-app.js';
import {NAME_MAX, NOTE_MAX, PEOPLE_MAX, PEOPLE_MAX_BYTES, newId, makeBackup, parseBackup, mergePeople, listPeople, putPeople, deletePerson} from './people.js';

const $main = document.getElementById('main'), $menu = document.querySelector('.menu'), $live = document.getElementById('live');
let file = null, engine = null, embedded = false;
const blank = () => ({id: null, name: '', day: '', month: '', year: '', time: '', sign: null, useAlt: false, dateSure: false});
const people = {a: blank(), b: blank()};

// ---------- мелочи ----------
// Весь текст попадает на страницу только как текст, без разбора HTML
function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'value') e.value = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(Infinity).filter(x => x !== null && x !== undefined && x !== false));
  return e;
}
const SUIT = {H: '♥', C: '♣', D: '♦', S: '♠'};
const SUIT_WORD = {H: 'червей', C: 'треф', D: 'бубен', S: 'пик'};
const RANK_WORD = {A: 'Туз', 2: 'Двойка', 3: 'Тройка', 4: 'Четвёрка', 5: 'Пятёрка', 6: 'Шестёрка', 7: 'Семёрка', 8: 'Восьмёрка', 9: 'Девятка', 10: 'Десятка', J: 'Валет', Q: 'Дама', K: 'Король'};
const glyph = c => c === 'JOKER' ? 'Джокер' : c.slice(0, -1) + SUIT[c.at(-1)];
const spoken = c => c === 'JOKER' ? 'Джокер' : `${RANK_WORD[c.slice(0, -1)] ?? c.slice(0, -1)} ${SUIT_WORD[c.at(-1)]}`;
const suited = c => c === 'JOKER' ? 'Джокер' : h('span', {class: 'HD'.includes(c.at(-1)) ? 'red-ink' : null}, c.slice(0, -1), h('span', {class: 'suit'}, SUIT[c.at(-1)]));
const signed = n => String(n).replace('-', '−');
const cap1 = s => s[0].toUpperCase() + s.slice(1);
const cap = s => s[0] + s.slice(1).toLowerCase();
const PLANET = {MOON: 'Луна', SUN: 'Солнце', MERCURY: 'Меркурий', VENUS: 'Венера', MARS: 'Марс', JUPITER: 'Юпитер', SATURN: 'Сатурн', URANUS: 'Уран', NEPTUNE: 'Нептун', PLUTO: 'Плутон', REWARD: 'Космическая Награда', LESSON: 'Космический Урок'};
const IDX = {attraction: 'Привлекательность', tension: 'Напряжённость', compatibility: 'Совместимость'};
const SOFT = {attraction: 'Привле\u00adкатель\u00adность', tension: 'Напря\u00adжённость', compatibility: 'Совмес\u00adтимость'};
const IDX_OF = {attraction: 'привлекательности', tension: 'напряжённости', compatibility: 'совместимости'};
const MONTH = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const MONTH_SHORT = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const MONTH_NAME = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const dateText = d => `${d.day} ${MONTH[d.month - 1]} ${d.year}`;
const nameOf = k => people[k].name.trim() || (k === 'a' ? 'Первый человек' : 'Второй человек');
const page = p => h('span', {class: 'page'}, `стр. ${p}`);
const note = (...kids) => h('div', {class: 'note'}, kids.map(k => typeof k === 'string' ? h('p', {}, k) : k));
const disclaimer = () => h('p', {class: 'disclaimer'}, file.payload.disclaimer);

function playing(c, {big, link = true, to = '#/card/'} = {}) {
  const cls = ['pc', big && 'big', c === 'JOKER' && 'joker', c !== 'JOKER' && 'HD'.includes(c.at(-1)) && 'red'].filter(Boolean).join(' ');
  const inner = c === 'JOKER' ? 'Джокер' : [h('span', {'aria-hidden': 'true'}, c.slice(0, -1)), h('span', {class: 'suit', 'aria-hidden': 'true'}, SUIT[c.at(-1)])];
  return link ? h('a', {class: cls, href: to + c, 'aria-label': `${spoken(c)}, открыть описание`}, inner) : h('span', {class: cls, role: 'img', 'aria-label': spoken(c)}, inner);
}
// ---------- пояснения терминов ----------
const $hint = document.getElementById('hint');
const entry = k => file.payload.glossary.find(g => g.key === k);
const term = (k, label) => h('button', {type: 'button', class: 'term', 'aria-haspopup': 'dialog', onclick: () => showTerm(k)}, label ?? entry(k).title);
const withTerms = s => s.split(/(\[\[[^\]]+\]\])/).map(x => { const m = x.match(/^\[\[(.+)\|(.+)\]\]$/); return m ? term(m[1], m[2]) : x; });
// В названии связи пояснение открывают место (Венера, Сатурн…) и набор, в котором оно находится
const PLACE = [['MOON', 'Карт[аы] Луны'], ['MERCURY', 'Карт[аы] Меркурия'], ['VENUS', 'Карт[аы] Венеры'], ['MARS', 'Карт[аы] Марса'], ['JUPITER', 'Карт[аы] Юпитера'], ['SATURN', 'Карт[аы] Сатурна'], ['URANUS', 'Карт[аы] Урана'], ['NEPTUNE', 'Карт[аы] Нептуна'], ['PLUTO', 'Карт[аы] Плутона'],
  ['REWARD', 'Космической Награды'], ['LESSON', 'Космического Урока'], ['spirit', 'Духовном Наборе'], ['life', 'Жизненном Наборе'], ['karmic', 'Кармические Карты'], ['relatives', 'Кармических Родственников'], ['prc', 'Карт(?:ой)? Планетного Управления']];
const PLACE_RE = new RegExp('(' + PLACE.map(x => x[1]).join('|') + ')');
const linkTitle = t => t.split(PLACE_RE).map((x, i) => i % 2 ? term(PLACE.find(p => new RegExp('^' + p[1] + '$').test(x))[0], x) : x);
function openDialog(...kids) {
  const fresh = !$hint.open;
  $hint.replaceChildren(h('div', {class: 'sheet'}, kids, h('div', {class: 'row field'}, h('button', {type: 'button', class: 'primary', onclick: () => $hint.close()}, 'Закрыть'))));
  if (fresh) $hint.showModal();
  $hint.scrollTop = 0; $hint.querySelector('h2').focus({preventScroll: true});
}
$hint.addEventListener('click', e => { if (e.target === $hint) $hint.close(); }); // нажатие мимо подсказки закрывает её
function showTerm(k) {
  const g = entry(k);
  openDialog(h('h2', {id: 'hint-title', tabindex: '-1'}, g.title), g.text.map(t => h('p', {}, withTerms(t))), h('p', {class: 'small muted'}, `По книге, стр. ${g.pages}. Пересказано простыми словами.`));
}

// «Рождённые: 5 янв, 3 фев…» по таблице на стр. 11
const born = c => h('div', {class: 'born'}, 'Рождённые: ', engine.born[c].map((d, i) => [i > 0 && ', ', h('span', {class: 'nowrap'}, `${d.day} ${MONTH_SHORT[d.month - 1]}`)]));
const cardRow = (c, title, ...kids) => h('li', {}, playing(c), h('div', {}, title && h('strong', {}, title), title && ' ', h('span', {}, spoken(c)), born(c), kids));
const blockOf = b => b.table
  ? h('div', {class: 'scroll', tabindex: '0', role: 'group', 'aria-label': 'Таблица'}, h('table', {}, b.table.map((r, i) => h('tr', {}, r.map(c => h(i ? 'td' : 'th', {}, c))))))
  : [b.lead && h('h4', {}, b.lead), h('p', {}, b.text)];
const sectionsOf = list => h('div', {class: 'text'}, list.map(s => [h('h3', {}, s.title, ' ', page(s.pages)), s.blocks.map(blockOf)]));
const brief = t => { const s = t.sections.find(x => x.title === 'Кратко'); return s && h('div', {class: 'text'}, s.blocks.map(b => h('p', {}, b.text)), page(s.pages)); };
function more(title, t, notes = []) {
  const list = t.sections.filter(s => s.title !== 'Кратко');
  // Длинный текст раскрывается по разделам книги, чтобы не вываливать всё сразу
  return h('details', {}, h('summary', {}, title), notes.map(n => note(n)), list.length === 1 ? sectionsOf(list)
    : list.map(s => h('details', {class: 'inner'}, h('summary', {}, s.title, ' ', page(s.pages)), h('div', {class: 'text'}, s.blocks.map(blockOf)))));
}

// ---------- расчёт по введённым людям ----------
const calc = k => analyse(people[k]);
function analyse(p) {
  const r = parseDate(p.day, p.month, p.year);
  if (r.error) return null;
  const input = {...r.date, time: p.time, sign: p.sign, dateSure: p.dateSure};
  const base = engine.person(input);
  if (!p.useAlt || !base.alternative) return base;
  return {...engine.person({...base.alternative.date, sign: p.sign}), hypothetical: base};
}
const isBlank = p => !p.name.trim() && !p.day && !p.month && !p.year && !p.time;

// ---------- общие части ----------
function signPicker(k, prc, redraw) {
  const p = people[k];
  const set = s => { p.sign = s; remember(k); redraw(); $live.textContent = s ? 'Выбран знак ' + cap(s) : 'Показаны оба варианта'; };
  return h('div', {class: 'row', role: 'group', 'aria-label': 'Знак'},
    h('button', {type: 'button', 'aria-pressed': String(!p.sign), onclick: () => set(null), 'data-key': k + 'none'}, 'Точно не знаю'),
    prc.signs.map(s => h('button', {type: 'button', 'aria-pressed': String(p.sign === s), onclick: () => set(s), 'data-key': k + s}, cap(s))));
}
function boundaryNote(k, r, redraw) {
  if (!r.prc?.boundary) return null;
  return note(h('p', {}, h('strong', {}, 'Граница знаков. '), `В таблице напечатано «${r.prc.signPrinted}», карты «${r.prc.cardsPrinted}» (стр. ${r.prc.page}). `,
    r.prc.confirmedSign ? 'Знак выбран вручную.' : 'Пока знак не уточнён, показаны оба варианта. Автор советует узнать точный знак по гороскопу (стр. 13).'), signPicker(k, r.prc, redraw));
}
function midnightNote(k, r, redraw) {
  const base = r.hypothetical ?? r, p = people[k];
  if (!base.alternative) return null;
  const alt = base.alternative, flip = v => () => { p.useAlt = v; p.dateSure = !v; p.sign = null; remember(k); redraw(); };
  return note(h('p', {}, h('strong', {}, 'Рождение около полуночи. '), `По солнечному времени дата могла быть и ${dateText(alt.date)}, Карта Рождения тогда `, suited(alt.card), '. Дату решает истинное солнечное время (стр. 10), приложение его не вычисляет. ', r.dateUnsure && 'Пока дата не выбрана, показан разбор по дате из документа.'),
    h('div', {class: 'row', role: 'group', 'aria-label': 'Какую дату разбирать'},
      h('button', {type: 'button', 'aria-pressed': String(p.dateSure), onclick: flip(false), 'data-key': k + 'doc'}, dateText(base.date)),
      h('button', {type: 'button', 'aria-pressed': String(p.useAlt), onclick: flip(true), 'data-key': k + 'alt'}, dateText(alt.date))));
}
const cardLabel = c => c === 'JOKER' ? 'Джокер' : glyph(c);
function prcLine(r) {
  if (r.joker) return 'КПУ нет';
  if (r.prc.status === 'SAME_AS_BIRTH') return [term('prc', 'КПУ'), ' ', suited(r.birth.card), ', та же карта'];
  return [term('prc', 'КПУ'), ' ', r.prc.options.map((o, i) => [i > 0 && ' или ', o.cards.map((c, j) => [j > 0 && ' и ', suited(c.card)])])];
}

// Почему КПУ именно такая, если в таблице напечатано иначе или карт две
function prcNotes(r) {
  if (r.joker) return null;
  const s = r.prc, single = s.options[0].cards[0];
  return [s.options.some(o => o.cards.length > 1) && note(!s.boundary && /ИЛИ/.test(s.cardsPrinted)
    ? `В таблице КПУ между картами напечатано «ИЛИ»: ${s.cardsPrinted} (стр. ${s.page}). На стр. 13 автор пишет, что у Скорпиона два управителя, Марс и Плутон, и учитывать нужно обе карты.`
    : 'У Скорпиона два управителя, Марс и Плутон, поэтому карт две. Автор советует учитывать обе (стр. 13).'),
  single.printed !== single.card && note(h('p', {}, 'В таблице КПУ на этот день напечатано ', suited(single.printed), ` (стр. ${s.page}). Это расходится с Картой Меркурия в Жизненном Наборе и с другой строкой таблицы на той же странице: там `, suited(single.card), '. Похоже на опечатку, поэтому разбор идёт по ', suited(single.card), '.'))];
}
// Ограничения, общие для разбора человека и пары
const limits = (...kids) => block('Источники и ограничения', null, kids,
  h('p', {class: 'small muted'}, 'Расчёт идёт по дате из документа, и для большинства людей она подходит без уточнений. Разница возможна у тех, кто родился около полуночи: автор считает дни по истинному солнечному времени, а оно отличается от времени на часах (стр. 10), поэтому карта могла быть соседней.'),
  h('p', {class: 'small muted'}, 'Если человек родился между 23:00 и 03:00, нужно указать время рождения: приложение покажет обе возможные даты. Этот промежуток выбран приблизительно, в книге его нет. Само солнечное время приложение не вычисляет.'),
  h('p', {class: 'small muted'}, 'Личный Духовный Набор целиком приложение не строит: полного правила для него в книге не найдено. Связи по Духовному Набору взяты готовыми из таблиц книги.'));

// Быстрый переход по длинному разбору. Без адресов с «#»: они заняты переходами между экранами
function jumpTo(id) {
  const to = document.getElementById(id), bar = $main.querySelector('.jump'), head = to?.querySelector('h2');
  if (!to) return;
  const over = bar && getComputedStyle(bar).position === 'sticky' ? bar.offsetHeight : 0;
  scrollTo(0, to.getBoundingClientRect().top + scrollY - over);
  if (head) { head.tabIndex = -1; head.focus({preventScroll: true}); }
}
const chips = list => h('div', {class: 'chips'}, list.map(([id, t]) => h('button', {type: 'button', 'data-key': 'go-' + id, onclick: () => jumpTo(id)}, t)));
const anchor = (id, el) => { el.id = id; return el; };

// ---------- экран 1: быстрый анализ ----------
const errors = {a: null, b: null};
function screenHome() {
  const lein = mode === 'lein';
  const block = k => {
    const p = people[k], err = errors[k], id = s => `${k}-${s}`;
    const part = (f, label, max, ph) => h('div', {}, h('label', {for: id(f)}, label), h('input', {id: id(f), inputmode: 'numeric', autocomplete: 'off', maxlength: max, placeholder: ph, value: p[f],
      'aria-invalid': err?.field === f ? 'true' : null, 'aria-describedby': err ? id('err') : null,
      oninput: e => { p[f] = e.target.value; p.id = null; p.sign = null; p.useAlt = p.dateSure = false; }}));
    return h('fieldset', {}, h('legend', {}, k === 'a' ? 'Первый человек' : 'Второй человек', k === 'b' && h('span', {class: 'muted small'}, ' · если нужен разбор пары')),
      h('label', {for: id('name')}, 'Имя или метка ', h('span', {class: 'muted small'}, 'можно не заполнять')),
      h('input', {id: id('name'), autocomplete: 'off', maxlength: 80, value: p.name, oninput: e => { p.name = e.target.value; p.id = null; }}),
      h('div', {class: 'field', role: 'group', 'aria-label': 'Дата рождения'}, h('div', {class: 'date'}, part('day', 'День', 2, '14'), part('month', 'Месяц', 2, '6'), part('year', 'Год', 4, '1985'))),
      err && h('p', {class: 'err', id: id('err')}, err.error),
      !lein && h('details', {open: !!p.time}, h('summary', {}, 'Родился около полуночи?'), h('p', {class: 'small muted'}, 'Время важно, если человек родился между 23:00 и 03:00: карта могла быть соседней. Если время неизвестно, оставьте пустым.'),
        h('div', {class: 'time'}, h('label', {for: id('time')}, 'Время рождения'), h('input', {id: id('time'), type: 'time', value: p.time, oninput: e => { p.time = e.target.value; p.id = null; p.useAlt = p.dateSure = false; }}))));
  };
  const submit = () => {
    errors.a = errors.b = null;
    const check = k => { const r = parseDate(people[k].day, people[k].month, people[k].year); if (r.error) errors[k] = r; };
    check('a'); if (!isBlank(people.b)) check('b');
    const bad = errors.a ? 'a' : errors.b ? 'b' : null;
    if (!bad) { direction = 'ab'; scrolls.clear(); opened.clear(); Lein.reset(); go(at(isBlank(people.b) ? 'a' : 'pair')); return; }
    draw(); document.getElementById(`${bad}-${errors[bad].field}`).focus(); $live.textContent = errors[bad].error;
  };
  const clear = () => { people.a = blank(); people.b = blank(); errors.a = errors.b = null; draw(); document.getElementById('a-name').focus(); };
  const ready = ['a', 'b'].filter(calc);
  return ['Быстрый анализ', [authors(), h('h1', {tabindex: '-1'}, 'Быстрый анализ'), h('p', {class: 'muted'}, lein ? 'По книге Арне Лейна: портрет дня и связи между двумя людьми.' : 'Карты человека по дате рождения и связи между двумя людьми.'),
    savedBlock(),
    ready.length > 0 && h('p', {}, h('a', {href: at(ready.length > 1 ? 'pair' : ready[0])}, `Вернуться к разбору: ${ready.map(nameOf).join(' и ')}`)),
    // Не <form>: некоторые просмотрщики файлов молча запрещают отправку форм
    h('div', {role: 'form', 'aria-label': 'Даты для разбора', onkeydown: e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && !e.isComposing) { e.preventDefault(); submit(); } }}, block('a'), block('b'), h('div', {class: 'row field'}, h('button', {class: 'primary', type: 'button', onclick: submit}, 'Показать разбор'), h('button', {type: 'button', class: 'link', onclick: clear}, 'Очистить'))),
    h('p', {class: 'small muted'}, 'Имена и даты никуда не отправляются. Без сохранения они исчезнут после закрытия страницы. Людей, которые нужны часто, можно ', h('a', {href: '#/edit/new'}, 'сохранить на этом устройстве'), '.')]];
}

// ---------- экран 2: разбор человека ----------
const FRAME_NOTE = /рамк|Кармическ(?:ие|ими|их) Карт|прошлого воплощения/i, LIFE_NOTE = /Космическ(?:ая|ой) Наград|Карт(?:ой|а) (?:Венеры|Нептуна|Плутона)|Жизненного Набора/i;
const noteGroups = t => ({frame: t.notes.filter(n => FRAME_NOTE.test(n)), life: t.notes.filter(n => !FRAME_NOTE.test(n) && LIFE_NOTE.test(n)), text: t.notes.filter(n => !FRAME_NOTE.test(n) && !LIFE_NOTE.test(n))});
const T = () => file.payload.texts;
const block = (title, p, ...kids) => h('section', {class: 'block'}, h('div', {class: 'head'}, h('h2', {}, title), p && page(p)), kids);

function frameBlock(card, frame, notes) {
  const misprint = x => x.printed !== x.card && h('div', {class: 'small'}, `В книге напечатано ${x.printed.replace(/S$/, '♠')}, предположительно `, suited(x.card), '.');
  const group = (t, about, list) => [h('h3', {class: 'field'}, t), about && h('p', {class: 'small muted'}, about), list.length ? h('ul', {class: 'cards'}, list.map(x => cardRow(x.card, null, misprint(x)))) : h('p', {class: 'muted'}, 'В книге напечатано «нет».')];
  const owed = [['Человек в долгу перед ними.', 'Карта показывает скрытые качества, в которых ему есть куда расти.'], ['Они в долгу перед человеком.', 'Карта показывает его врождённые способности и таланты.']];
  return block(term('karmic'), frame.page, notes.map(n => note(n)),
    frame.karmic.length === 6 ? [h('p', {class: 'muted small'}, 'Эта карта входит в ', term('special', 'особую группу из семи карт'), '. Все они связаны между собой, но кто кому должен, в книге не определено (стр. 14, 333).'), h('ul', {class: 'cards'}, frame.karmic.map(x => cardRow(x.card)))]
      : h('ul', {class: 'cards'}, frame.karmic.map((x, i) => cardRow(x.card, null, h('div', {class: 'small'}, h('strong', {}, owed[i][0]), ' ', owed[i][1], ' ', page(14))))),
    group(term('relatives'), null, frame.relatives), group(term('previous'), null, frame.previous));
}
function lifeBlock(life, notes) {
  const wrong = life.positions.filter(x => x.differs);
  const place = x => cardRow(x.card, [term(x.position, PLANET[x.position]), ':'], h('div', {class: 'small muted'}, cap1(entry(x.position).short)));
  return block(term('life'), life.page, wrong.map(x => h('div', {class: 'note differs'}, h('p', {}, h('strong', {}, PLANET[x.position] + '. '), 'По расчёту ', suited(x.card), ', в книге напечатано ', suited(x.printed), '.'))), notes.map(n => note(n)),
    h('h3', {class: 'field'}, 'Уроки и награда'), h('ul', {class: 'cards'}, ['LESSON', 'SATURN', 'REWARD'].map(k => place(life.positions.find(x => x.position === k)))),
    h('details', {}, h('summary', {}, 'Все 12 карт и их даты'), h('ul', {class: 'cards'}, life.positions.map(place))));
}
function cardText(card, groups) {
  const t = T().cards[card], rank = T().ranks[card.slice(0, -1)];
  return [groups.text.map(n => note(n)), brief(t), more('Полный текст карты', t), rank && more(`Общее для карт этого достоинства: ${rank.title}`, rank, rank.notes)];
}
function screenPerson(k) {
  const r = calc(k); if (!r) return null;
  const c = r.birth.card, t = T().cards[c], g = noteGroups(t), name = nameOf(k);
  const both = !!calc(k === 'a' ? 'b' : 'a');
  const out = [people[k].id && saved.length <= TABS && tabs(people[k].id), h('p', {class: 'row'}, both && h('a', {href: '#/pair'}, 'К разбору пары'), h('a', {href: '#/'}, 'Изменить даты')), authors(),
    h('h1', {tabindex: '-1', class: 'name'}, name),
    h('div', {class: 'hero'}, playing(c, {big: true}), h('div', {}, h('div', {class: 'muted'}, dateText(r.date), r.hypothetical && ', возможная дата'), h('h2', {}, t.title), born(c), h('div', {class: 'muted'}, prcLine(r)))),
    h('div', {class: 'row field'}, shareButton(k), saveButton(k)), noteOf(k), disclaimer(), midnightNote(k, r, draw),
    r.joker && note('У Джокера в книге нет Карты Планетного Управления, Жизненного Набора и таблицы связей (стр. 278). Поэтому здесь только его описание.'),
    !r.joker && h('nav', {class: 'jump', 'aria-label': 'По разбору'}, chips([['s-card', 'Карта'], ['s-prc', 'КПУ'], ['s-karma', 'Кармы'], ['s-life', 'Набор']])),
    anchor('s-card', block(term('birth'), r.birth.page, cardText(c, g)))];
  if (!r.joker) {
    const s = r.prc;
    const list = s.options.flatMap(o => o.cards.map(x => ({...x, sign: o.sign})));
    out.push(anchor('s-prc', block(term('prc'), s.page, boundaryNote(k, r, draw),
      prcNotes(r),
      list.some(x => x.sign === 'ЛЕВ') && note('У Льва Карта Планетного Управления совпадает с Картой Рождения. Автор считает, что качества карты от этого проявляются сильнее (стр. 12).'),
      list.map(x => h('div', {class: 'field'}, h('div', {class: 'who'}, playing(x.card), h('div', {}, h('h3', {}, spoken(x.card)), h('div', {class: 'muted'}, `${cap(x.sign)}, ${PLANET[x.planet]}`), born(x.card))), prcText(x.card))))));
    out.push(anchor('s-karma', frameBlock(c, r.frame, g.frame)), anchor('s-life', lifeBlock(r.life, g.life)));
  }
  out.push(limits());
  return [name, out];
}
const prcText = c => { const t = T().prc[c]; return [t.notes.map(n => note(n)), brief(t), more('Полный текст карты как КПУ', t)]; };

// ---------- «Поделиться»: обычный текст, понятный и тому, кто с темой не знаком ----------
const shareButton = what => h('button', {type: 'button', 'aria-haspopup': 'dialog', onclick: () => showShare(what)}, 'Поделиться');
function showShare(what) {
  const opt = {explain: true, dates: true}, box = h('textarea', {readonly: true, rows: 7, id: 'share-text', 'aria-label': 'Текст для отправки'}), said = h('p', {role: 'status', class: 'small'});
  const fill = () => { box.value = shareText(what === 'pair' ? {pair: engine.pair(calc('a'), calc('b')), a: calc('a'), b: calc('b')} : {person: calc(what)}, {...opt, names: what === 'pair' ? [nameOf('a'), nameOf('b')] : [nameOf(what)]}, file.payload, engine.born); };
  const check = (key, label) => h('label', {class: 'check'}, h('input', {type: 'checkbox', checked: true, onchange: e => { opt[key] = e.target.checked; fill(); }}), label);
  const copy = async () => {
    let ok = false;
    try { await navigator.clipboard.writeText(box.value); ok = true; } catch { box.focus(); box.select(); try { ok = document.execCommand('copy'); } catch { /* останется выделенным */ } }
    said.textContent = ok ? 'Текст скопирован. Его можно вставить в сообщение или письмо.' : 'Скопировать не получилось. Текст выделен, скопируйте его вручную.';
  };
  const send = async () => { try { await navigator.share({text: box.value}); } catch (e) { if (e.name !== 'AbortError') copy(); } };
  fill();
  openDialog(h('h2', {id: 'hint-title', tabindex: '-1'}, 'Поделиться разбором'), h('p', {class: 'small muted'}, 'Приложение само ничего не отправляет: текст уйдёт, только если отправить или вставить его вручную.'),
    check('explain', 'С пояснениями терминов'), check('dates', what === 'pair' ? 'Указать даты рождения' : 'Указать дату рождения'), box,
    h('div', {class: 'row field'}, navigator.share && h('button', {type: 'button', onclick: send}, 'Отправить'), h('button', {type: 'button', onclick: copy}, 'Скопировать')), said);
}

// ---------- описание одной карты ----------
function screenCard(c) {
  const t = T().cards[c]; if (!t) return null;
  const g = noteGroups(t), p = file.payload;
  const day = Object.keys(p.birth.days).find(d => p.birth.days[d] === c), [month, dd] = day.split('-').map(Number);
  const r = engine.person({day: dd, month, year: 2000});
  return [spoken(c), [h('p', {}, h('button', {type: 'button', class: 'link', onclick: goBack}, 'Назад')), authors(),
    h('div', {class: 'hero'}, playing(c, {big: true, link: false}), h('div', {}, h('h1', {tabindex: '-1'}, t.title), born(c))), disclaimer(),
    block('Как Карта Рождения', null, cardText(c, g)), c !== 'JOKER' && [block('Как Карта Планетного Управления', null, prcText(c)), frameBlock(c, r.frame, g.frame), lifeBlock(r.life, g.life)]]];
}

// ---------- экран 3: разбор пары ----------
let direction = 'ab';
const roleName = r => r === 'BC' ? 'Карта Рождения' : 'КПУ';
function indexList(list) {
  return h('ul', {class: 'idx'}, list.map(x => h('li', {}, h('b', {}, signed(x.value)), h('div', {}, h('p', {}, term(x.kind, IDX[x.kind])), h('p', {class: x.text ? null : 'muted'}, x.text ?? `В главе VI нет толкования для ${IDX_OF[x.kind]} ${signed(x.value)}.`), page(x.pages)))));
}
// Пометки «для такого-то числа толкования нет» стоят рядом с самими числами
const isIndexNote = n => /^Для .+ в главе VI .+ толкования нет/.test(n);
const linkMore = (t, common, shared) => h('details', {}, h('summary', {}, 'Подробнее о связи'), sectionsOf(t.sections.filter(s => s.title !== 'Кратко')),
  h('p', {class: 'small muted'}, `Собственные индексы связи: привлекательность ${signed(t.indexes[0])}, напряжённость ${signed(t.indexes[1])}, совместимость ${signed(t.indexes[2])} (стр. ${t.indexPage}).`),
  t.notes.filter(isIndexNote).map(n => h('p', {class: 'small muted'}, n.replace(/ -(\d)/g, ' −$1'))),
  t === T().links['КЛДН'] && note('В примере на стр. 24–25 для этой же связи напечатаны другие числа: 8, −4, 10. В книге есть оба варианта, здесь выше показаны числа из описания связи на стр. 293. На индексы пары это не влияет, они берутся из таблиц карт.'),
  shared && more(`Общий раздел: ${t.shared}`, common, common.notes));
function linkItem(l, who, partner, short) {
  const alias = l.status === 'ALIAS', t = l.text && T().links[l.text];
  const slot = `Связь ${l.slot}`;
  if (l.status === 'BLANK') return h('li', {}, h('span', {class: 'muted'}, `${slot}: в таблице пусто.`));
  if (l.status === 'PRINTED_NO') return h('li', {}, h('span', {class: 'muted'}, `${slot}: в таблице напечатано «нет».`));
  if (!t) return h('li', {}, h('h3', {}, h('span', {class: 'code'}, l.printed), slot), note(`Такого сокращения нет в списке книги (стр. 23), поэтому толкования нет.${l.suggested ? ` Возможно, имелась в виду связь ${l.suggested}, но это предположение.` : ' Что имелось в виду, неизвестно.'}`),
    l.suggested && more(`Предположительно: ${l.suggested}, ${T().links[l.suggested].title}`, T().links[l.suggested]));
  const common = T().common[t.shared];
  const remarks = t.notes.filter(n => !(alias && /ДНК/.test(n)) && !isIndexNote(n)), title = linkTitle(t.title);
  return h('li', {class: 'fold'}, h('details', {class: 'one'},
    h('summary', {}, h('h3', {}, h('span', {class: 'code'}, l.printed), t.title), (alias || remarks.length > 0) && h('span', {class: 'flag'}, 'есть пометка о книге')),
    title.length > 1 && h('p', {class: 'small'}, title),
    h('p', {class: 'roles'}, `${slot}. Человек: `, h('span', {class: 'name'}, who), '. Партнёр: ', h('span', {class: 'name'}, partner), '.'),
    alias && note('В таблицах и на стр. 329 напечатано ДНК, а в списке сокращений на стр. 23 эта связь названа ДКН.'), remarks.map(n => note(n)), brief(t),
    linkMore(t, common, !short)));
}
// Одно сравнение через КПУ: две первые связи, под ними вся остальная строка таблицы
function comparison(c, who, partner) {
  const same = c.row.subject === c.row.partner && note(h('p', {}, 'Карты одинаковые: ', suited(c.row.subject), `. Строка на стр. ${c.row.page} описывает людей с одинаковой Картой Рождения, поэтому в ней стоит СКРЖ. Здесь совпали ${c.roles[0] === c.roles[1] ? 'КПУ, для этого в книге есть отдельная связь СКПУ' : 'Карта Рождения и КПУ, для этого в книге есть отдельная связь КРКПУ'}, она показана выше.`));
  return h('details', {}, h('summary', {}, comparisonTitle(c, who, partner), ': ', c.row.links.slice(0, 2).map(l => l.printed || 'пусто').join(', ')), h('p', {}, page(c.row.page)), c.why && same,
    h('ul', {class: 'links'}, c.row.links.slice(0, 2).map(l => linkItem(l, who, partner))),
    h('details', {}, h('summary', {}, 'Индексы и остальные связи этой строки'), indexList(c.row.indexes), c.row.otherPrint && note('На стр. 22 для этой пары карт последний индекс напечатан как 10.'), h('ul', {class: 'links'}, c.row.links.slice(2).map(l => linkItem(l, who, partner, true)))));
}
function comparisonTitle(c, who, partner) {
  const role = (name, r, x, card) => [h('span', {class: 'name'}, name), `, ${roleName(r)} `, suited(card), x && h('span', {class: 'muted'}, ` (${cap(x.sign)}, ${PLANET[x.planet]})`)];
  return [role(who, c.roles[0], c.prcA, c.row.subject), ' → ', role(partner, c.roles[1], c.prcB, c.row.partner)];
}
const NO_MEAN = {SAME_DAY: 'Дни рождения совпадают. КПУ у этих людей тоже одинаковые, но совпадение Карт Рождения сильнее, и автор в таком случае обычно разбирает только его (стр. 27).', DATE_UNSURE: 'Один из людей родился около полуночи. Сначала нужно выбрать дату в карточке человека вверху страницы.', SAME_BIRTH: 'Карты Рождения у этих людей одинаковые, а такого случая в книжном примере нет.', PRINT_CONFLICT: 'Для пары 10♣ и 9♣ в книге напечатаны разные числа (стр. 22 и стр. 24, 215), поэтому точного среднего нет.', BOUNDARY: 'Знак одного из людей не уточнён, карт больше, чем в книжном примере.', TWO_RULERS: 'У Скорпиона две Карты Планетного Управления, а такого случая в книжном примере нет.', SAME_AS_BIRTH: 'У Льва Карта Планетного Управления та же, что Карта Рождения, а такого случая в книжном примере нет.', COINCIDENCE: 'Одна из карт у этих людей совпадает, четырёх обычных сравнений не получается.'};

function screenPair() {
  const a = calc('a'), b = calc('b'); if (!a || !b) return null;
  const R = {a, b}, res = engine.pair(a, b), N = {a: nameOf('a'), b: nameOf('b')};
  const head = k => h('div', {class: 'panel'}, playing(R[k].birth.card), h('div', {}, h('h2', {class: 'name'}, N[k]), h('div', {class: 'small muted'}, dateText(R[k].date), R[k].hypothetical && ', возможная дата'), h('div', {class: 'small'}, prcLine(R[k])), h('a', {href: '#/' + k}, 'Разбор человека'), h('div', {}, saveButton(k, true))));
  const out = [h('p', {}, h('a', {href: '#/'}, 'Изменить даты')), authors(), h('h1', {tabindex: '-1', class: 'name'}, `${N.a} и ${N.b}`), h('div', {class: 'heads'}, head('a'), head('b')),
    ['a', 'b'].map(k => [midnightNote(k, R[k], draw), boundaryNote(k, R[k], draw), prcNotes(R[k])])];
  const title = `${N.a} и ${N.b}`;
  if (res.joker) return [title, [...out, disclaimer(), note('Один из людей Джокер. В книге у него нет таблицы связей и индексов, поэтому разбор пары по книге невозможен. Описания обоих людей доступны по ссылкам выше.'), limits()], true];

  const W = {ab: ['a', 'b'], ba: ['b', 'a']};
  // При каких именно знаках возникает совпадение
  const ifSign = s => {
    const by = s.code === 'СКПУ' ? [['a', s.prcA], ['b', s.prcB]] : [[s.prcOf, s.prc]];
    return by.filter(([, x]) => !x.sure).map(([k, x]) => `${N[k]}: нужен знак ${cap(x.sign)}, тогда КПУ ${glyph(x.card)} (${PLANET[x.planet]}).`).join(' ');
  };
  const special = res.special.map(s => {
    const t = T().links[s.code], common = T().common[t.shared];
    const text = s.code === 'СКПУ' ? ['КПУ обоих людей: ', suited(s.card), '.'] : [`Карта Рождения (${N[s.birthOf]}) и КПУ (${N[s.prcOf]}): `, suited(s.card), '.'];
    return h('li', {}, h('h3', {}, h('span', {class: 'code'}, s.code), linkTitle(t.title)), h('p', {class: 'name'}, text), s.secondary && note('Дни рождения совпадают, поэтому главная связь здесь СКРЖ, она ниже. Автор в таком случае обычно разбирает только её (стр. 27). Эта связь дана для справки.'), !s.sure && note(`Связь есть, только если подтвердится знак. ${ifSign(s)}`), t.notes.map(n => note(n)), brief(t),
      linkMore(t, common, true));
  });

  const summary = d => {
    const [x, y] = W[d], row = res[d].comparisons[0].row, first = row.links[0], ft = first.text && T().links[first.text];
    const tile = v => { const b = term(v.kind, SOFT[v.kind]); b.setAttribute('aria-label', IDX[v.kind]); return h('div', {}, h('b', {}, signed(v.value)), b); };
    return [h('h3', {class: 'name'}, `Как это переживает ${N[x]}`), h('p', {class: 'roles'}, 'Карта ', suited(row.subject), ' в отношениях с картой ', suited(row.partner), ', ', page(row.page)),
      h('div', {class: 'trio'}, row.indexes.map(tile)),
      row.indexes.filter(v => !v.text).map(v => h('p', {class: 'small muted'}, `В главе VI нет толкования для ${IDX_OF[v.kind]} ${signed(v.value)}.`)),
      row.otherPrint && note(`В примере на стр. ${row.otherPrint.page} для этой же пары напечатаны индексы ${row.otherPrint.indexes.map(signed).join(', ')}. На стр. 24 и в таблице на стр. ${row.page}: ${row.indexes.map(i => signed(i.value)).join(', ')}.`),
      ft && h('p', {}, h('strong', {}, 'Самая сильная связь: '), `${first.printed}. `, ft.sections[0].blocks.map(z => z.text).join(' ')),
      h('details', {}, h('summary', {}, 'Что означают три числа'), indexList(row.indexes))];
  };
  // В примере на стр. 27 КПУ Бубновых Семёрок названа иначе, чем в таблице
  const example = [a, b].every(r => r.birth.card === '7D' && r.prc.options.some(o => o.cards.some(c => c.card === '5S'))) && !res.ab.sameDay;
  if (example) special.unshift(h('li', {}, note('На стр. 27 автор приводит похожую пару, людей с днями рождения 10 июня и 4 сентября, и называет их КПУ 5♣. В таблице на стр. 164 для обеих дат напечатано 5♠, здесь взято это значение.')));
  const matches = special.length ? block('Совпадения карт', '23, 27', h('ul', {class: 'links'}, special)) : null;
  const around = () => block('Кто ещё родился под этими картами', 11, h('ul', {class: 'cards'}, ['a', 'b'].map(k => cardRow(R[k].birth.card, h('span', {class: 'name'}, N[k] + ':')))), h('p', {}, shareButton('pair')), disclaimer());

  const holder = h('div');
  const paint = () => {
    const [x, y] = W[direction], v = res[direction], main = v.comparisons[0], blanks = main.row.links.filter(l => ['BLANK', 'PRINTED_NO'].includes(l.status)).length;
    const btn = d => h('button', {type: 'button', 'aria-pressed': String(direction === d), 'data-key': 'dir' + d, onclick: () => { direction = d; paint(); holder.querySelector(`[data-key=dir${d}]`).focus(); }}, h('span', {class: 'cut'}, `Взгляд: ${N[W[d][0]]}`));
    const openAll = e => { const list = [...holder.querySelectorAll('#p-links details.one')], open = list.some(d => !d.open); for (const d of list) d.open = open; e.target.textContent = open ? 'Свернуть все связи' : 'Открыть все связи'; };
    holder.replaceChildren(...[h('nav', {class: 'jump', 'aria-label': 'Чей взгляд и переход по разбору'}, h('div', {class: 'dir', role: 'group', 'aria-label': 'Чей взгляд'}, btn('ab'), btn('ba')),
        chips([['p-sum', 'Суть'], ['p-links', 'Связи'], ['p-prc', 'КПУ'], ['p-mean', 'Среднее']])),
      anchor('p-sum', block('Сводка', null, summary(direction), h('p', {class: 'muted small'}, 'У каждого свой взгляд на отношения, поэтому в книге для пары две строки (стр. 22). Второй взгляд открывает кнопка сверху. Числа взяты из книги дословно, приложение их не усредняет.'))),
      around(), matches,
      anchor('p-links', block([term('link', 'Связи'), ' по ', term('birth', 'Картам Рождения')], main.row.page, h('p', {}, comparisonTitle(main, N[x], N[y])), h('p', {class: 'muted small'}, 'От самой сильной к самой слабой (стр. 22). ', term('roles', 'Кто здесь человек, а кто партнёр'), blanks > 0 && ' Связей меньше пяти: автор советует таким уделять больше внимания (стр. 24).'),
        h('ul', {class: 'links'}, main.row.links.map(l => linkItem(l, N[x], N[y]))), h('p', {}, h('button', {type: 'button', onclick: openAll}, 'Открыть все связи')))),
      anchor('p-prc', block([term('link', 'Связи'), ' через ', term('prc', 'КПУ')], '27, 28', h('p', {class: 'muted small'}, 'К связям по Картам Рождения автор добавляет две первые связи из каждого сравнения с Картами Планетного Управления.'),
        v.sameDay && note(NO_MEAN.SAME_DAY), v.comparisons.slice(1).map(c => comparison(c, N[x], N[y])),
        v.reference.length > 0 && h('details', {}, h('summary', {}, `Для справки: остальные строки таблиц (${v.reference.length})`), h('p', {class: 'muted small'}, 'Эти строки напечатаны в таблицах книги, но самостоятельным сравнением здесь не служат: ' + (v.sameDay ? 'дни рождения совпадают.' : 'в них повторяется карта, которая уже участвует в разборе.') + ' В среднее они не входят.'),
          v.reference.some(c => c.why === 'SAME_AS_BIRTH') && note('У Льва КПУ та же, что Карта Рождения, поэтому сравнения с ней повторяют сравнения с Картой Рождения.'),
          v.reference.map(c => comparison(c, N[x], N[y]))))),
      anchor('p-mean', block('Средние индексы четырёх сравнений', 28, v.mean ? [h('p', {class: 'muted small'}, 'Так считает автор в примере на стр. 28: складывает четыре строки и делит на четыре. ' + (v.printedMean ? 'Это та самая пара карт, поэтому ниже есть и числа, напечатанные в книге.' : 'Он советует округлить результат, но общего правила округления в книге нет, поэтому здесь точные числа.')),
        h('div', {class: 'scroll', tabindex: '0', role: 'group', 'aria-label': 'Расчёт среднего'}, h('table', {}, h('tr', {}, h('th', {}, 'Сравнение'), Object.values(IDX).map(t => h('th', {}, t))),
          v.comparisons.map(c => h('tr', {}, h('td', {}, suited(c.row.subject), ' → ', suited(c.row.partner)), c.row.indexes.map(i => h('td', {}, signed(i.value))))),
          h('tr', {}, h('th', {}, 'Среднее'), v.mean.map(m => h('td', {}, signed(m.exact).replace('.', ',')))), v.printedMean && h('tr', {}, h('th', {}, `В книге, стр. ${v.printedMean.page}`), v.printedMean.values.map(n => h('td', {}, signed(n)))))) ]
        : note('Среднее не считается. ' + NO_MEAN[v.noMean])))].filter(Boolean));
    keepOpen();
  };
  paint(); out.push(holder);
  out.push(limits(h('p', {class: 'small muted'}, 'Связи и индексы взяты из таблиц книги дословно. В таблицу автор поместил до пяти самых сильных связей, поэтому отсутствие связи в строке не значит, что её нет (стр. 22, 24). Как именно автор получал индексы, книга точно не объясняет, поэтому приложение их не пересчитывает.')));
  return [title, out, true];
}

// ---------- экран «Даты»: таблицы и счёт вручную ----------
const count = {day: 10, month: 10};
const PLANET_GEN = {MOON: 'Луны', SUN: 'Солнца', MERCURY: 'Меркурия', VENUS: 'Венеры', MARS: 'Марса', JUPITER: 'Юпитера', SATURN: 'Сатурна', URANUS: 'Урана', NEPTUNE: 'Нептуна', PLUTO: 'Плутона'};
function spread(from, targets) {
  const cell = c => h('td', {class: c === from ? 'from' : targets.includes(c) ? 'to' : null}, c && suited(c), c === from && h('span', {class: 'sr'}, ', Карта Рождения'), targets.includes(c) && h('span', {class: 'sr'}, ', искомая карта'));
  const rows = Array.from({length: 7}, (_, i) => engine.ring.slice(i * 7, i * 7 + 7).reverse()), top = engine.ring.slice(49).reverse();
  return h('div', {class: 'scroll', tabindex: '0', role: 'group', 'aria-label': 'Расклад Жизненного Набора'}, h('table', {class: 'spread'}, [['', '', ...top, '', ''], ...rows].map(r => h('tr', {}, r.map(cell)))));
}
function countSteps() {
  const {day, month} = count, k = `${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  if (!file.payload.birth.days[k]) return note(`В этом месяце нет ${day}-го числа.`);
  const r = countCard(day, month), step = (t, ...kids) => h('li', {}, h('strong', {}, t), ' ', kids);
  const place = (r.number - 1) % 13 + 1, base = r.number - place, suit = r.card.at(-1);
  const steps = [step('Удвоить месяц.', `${month} × 2 = ${r.doubled}`), step('Прибавить день.', `${r.doubled} + ${day} = ${r.sum}`), step('Отнять от 55.', `55 − ${r.sum} = ${r.number}`)];
  if (r.card === 'JOKER') steps.push(step('Ноль.', 'Это Джокер, у него нет ни масти, ни КПУ.'));
  else {
    steps.push(step('Найти масть.', `Черви 1–13, трефы 14–26, бубны 27–39, пики 40–52. Число ${r.number} попадает в ${{H: 'черви', C: 'трефы', D: 'бубны', S: 'пики'}[suit]}.`),
      step('Найти карту.', base ? `${r.number} − ${base} = ${place}. ` : '', `Туз 1, числа как есть, Валет 11, Дама 12, Король 13. Получается ${spoken(r.card)}, `, suited(r.card), '.'));
  }
  const p = file.payload.prc[k], cards = p ? p.options.flatMap(o => o.cards.map(c => ({...c, sign: o.sign}))) : [];
  return [h('div', {class: 'hero'}, playing(r.card, {big: true}), h('div', {}, h('div', {class: 'muted'}, `${day} ${MONTH[month - 1]}`), h('h3', {}, spoken(r.card)), born(r.card))),
    h('ol', {class: 'steps'}, steps),
    h('p', {class: 'small muted'}, 'Этого счёта в книге нет: автор даёт только готовую таблицу и пишет, что чёткой системы в ней не видно (стр. 10, 11). Правило проверено по этой таблице и совпало во всех 366 днях.'),
    p && [h('h3', {class: 'field'}, 'Как найти КПУ'), h('ol', {class: 'steps'},
      step('Знак.', p.options.length > 1 ? `На эту дату в книге два знака: ${p.options.map(o => cap(o.sign)).join(' или ')}. Точный знак даёт гороскоп (стр. 13).` : `${cap(p.options[0].sign)}, таблица на стр. ${p.page}.`),
      step('Планета знака.', cards.map(c => `${cap(c.sign)}: ${PLANET[c.planet]}`).filter((x, i, a) => a.indexOf(x) === i).join(', ') + ' (стр. 12).'),
      step('Отсчёт в раскладе.', cards.map(c => c.planet === 'SUN' ? ['Карта Солнца и есть Карта Рождения, ', suited(c.card), '. ']
        : c.planet === 'MOON' ? ['Карта Луны стоит на одну раньше Карты Рождения: ', suited(c.card), '. '] : [`Карта ${PLANET_GEN[c.planet]} стоит ${PLANET_STEPS[c.planet]}-й после Карты Рождения: `, suited(c.card), '. ']))),
      h('p', {class: 'small muted'}, 'Считать справа налево. После левого края перейти на правый край следующего ряда, после нижнего ряда на верхний короткий, потом снова на первый длинный.'),
      spread(r.card, cards.map(c => c.card)),
      h('p', {class: 'small muted'}, 'Расклад со стр. 357. Там в верхнем ряду справа напечатана Q♣, хотя она уже есть в следующем ряду, а 10♣ пропущена. Здесь на этом месте 10♣: так получается по таблицам самих карт.'),
      cards.some(c => c.printed !== c.card) && note('На этот день в книге напечатана другая КПУ. Подробности в разборе человека.')]];
}
function screenDates() {
  const box = h('div', {'aria-live': 'polite'}, countSteps());
  const redo = () => { box.replaceChildren(...[countSteps()].flat(Infinity).filter(Boolean)); };
  const pick = (id, label, values, now, set) => h('div', {}, h('label', {for: id}, label), h('select', {id, onchange: e => { set(+e.target.value); redo(); }}, values.map(([v, t]) => h('option', {value: v, selected: v === now}, t))));
  const days = engine.born;
  return ['Даты и карты', [h('h1', {tabindex: '-1'}, 'Даты и карты'), h('p', {class: 'muted'}, 'Введённые люди остаются, пока страница открыта: к ним можно вернуться через «Анализ».'),
    block('Кто под какой картой', 11, [['H', 'Черви'], ['C', 'Трефы'], ['D', 'Бубны'], ['S', 'Пики']].map(([s, t]) => h('details', {}, h('summary', {}, h('span', {class: 'suit'}, SUIT[s]), ' ', t), h('ul', {class: 'cards'}, CARDS.filter(c => c.at(-1) === s).map(c => cardRow(c))))),
      h('details', {}, h('summary', {}, 'Джокер'), h('ul', {class: 'cards'}, cardRow('JOKER')))),
    block('Посчитать самостоятельно', null, h('div', {class: 'date two'}, pick('c-day', 'День', Array.from({length: 31}, (_, i) => [i + 1, String(i + 1)]), count.day, v => { count.day = v; }), pick('c-month', 'Месяц', MONTH_NAME.map((t, i) => [i + 1, t]), count.month, v => { count.month = v; })), box),
    block('Какая карта у даты', 11, MONTH_NAME.map((t, m) => h('details', {}, h('summary', {}, t), h('ul', {class: 'days'}, Object.keys(file.payload.birth.days).filter(k => +k.slice(0, 2) === m + 1).sort().map(k => { const c = file.payload.birth.days[k]; return h('li', {}, h('a', {href: '#/card/' + c, 'aria-label': `${+k.slice(3)} ${MONTH[m]}, ${spoken(c)}`}, h('span', {class: 'muted'}, +k.slice(3)), ' ', suited(c))); })))))]];
}

// ---------- ещё: файл данных и версия ----------
async function importFile(f) {
  if (f.size > MAX_BYTES) throw Error('Файл данных не принят: слишком большой');
  const x = await parseData(await f.text());
  await store(x); use(x);
  navigator.storage?.persist?.().catch(() => {}); // просьба не стирать данные при нехватке места
}
function dataForm(onDone) {
  const err = h('p', {class: 'err', role: 'alert'});
  return h('div', {}, h('label', {for: 'data-file'}, 'Файл данных'), h('input', {id: 'data-file', type: 'file', accept: '.json,application/json', onchange: async e => {
    const f = e.target.files[0]; if (!f) return; err.textContent = '';
    try { await importFile(f); onDone(); } catch (x) { err.textContent = `${x.message}.${file ? ' Прежние данные остались на месте.' : ''}`; e.target.value = ''; }
  }}), err);
}
// Два вступления автора не привязаны к отдельной связи, поэтому открываются отсюда и из разбора пары
const INTROS = ['Введение к главе V — типы взаимоотношений', 'Глава VI. Значение индексов'];
function screenMore() {
  return ['Ещё', [h('h1', {tabindex: '-1'}, 'Ещё'),
    block('О приложении', null, h('p', {}, `Версия приложения: ${APP_VERSION}`), h('p', {}, `Версия данных: ${file.version}`), h('p', {class: 'small muted name'}, `SHA-256 данных: ${file.sha256}`), h('p', {}, `Источник: ${file.payload.book}.`), h('p', {}, file.payload.disclaimer)),
    block('Вступления из книги', null, INTROS.map(k => more(k, T().common[k], T().common[k].notes))),
    block('Словарь терминов', null, h('ul', {class: 'terms'}, file.payload.glossary.map(g => h('li', {}, term(g.key))))),
    embedded ? null : block('Обновить данные', null, dataForm(() => { draw(); $live.textContent = 'Данные обновлены'; }))]];
}
// Первый вход: пароль один раз, дальше книга лежит в этом браузере
async function unlock(pass) {
  const x = await parseData(await openBook(await fetchBook(), pass));
  await store(x); use(x);
  // Тем же паролем сразу открывается и Лейн. Если не вышло, приложение спросит ещё раз при открытии Лейна
  try { await unlockLein(pass); } catch (e) { console.info('Лейн не открыт:', e.message); }
  navigator.storage?.persist?.().catch(() => {});
}
async function unlockLein(pass) { await Lein.accept(await openBook(await fetchBook(LEIN_FILE), pass)); }
const onApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const asApp = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
function passwordForm(open) {
  const err = h('p', {class: 'err', id: 'pass-err', role: 'alert'}), button = h('button', {type: 'button', class: 'primary', onclick: () => enter()}, 'Открыть');
  const input = h('input', {id: 'pass', type: 'text', autocomplete: 'off', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'go', maxlength: 60, 'aria-describedby': 'pass-err pass-help', onkeydown: e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); enter(); } }});
  const fail = t => { err.textContent = t; input.setAttribute('aria-invalid', 'true'); input.focus(); };
  async function enter() {
    if (button.disabled) return;
    const pass = cleanPass(input.value); err.textContent = ''; input.removeAttribute('aria-invalid');
    if (!pass) return fail('Нужен пароль.');
    if (/[^a-z0-9]/.test(pass)) return fail('В пароле только латинские буквы и цифры. Возможно, включена русская клавиатура.');
    if (pass.length !== PASS_LENGTH) return fail(`В пароле ${PASS_LENGTH} букв и цифр, сейчас введено ${pass.length}.`);
    button.disabled = true; button.textContent = 'Открываю книгу…'; $live.textContent = 'Открываю книгу';
    try { await open(pass); draw(); $main.querySelector('h1')?.focus({preventScroll: true}); scrollTo(0, 0); $live.textContent = 'Готово'; }
    catch (e) { console.warn(e); button.disabled = false; button.textContent = 'Открыть'; fail(`${e.message}.`); }
  }
  if (!(isSecureContext && crypto.subtle)) return h('p', {}, 'Вход по паролю работает только по адресу, который начинается с https.');
  return h('div', {}, h('div', {class: 'field'}, h('label', {for: 'pass'}, 'Пароль'), input), h('p', {class: 'small muted', id: 'pass-help'}, 'Дефисы и большие буквы не важны.'), err, h('p', {}, button));
}
function screenNoData() {
  const locked = isSecureContext && crypto.subtle;
  return ['Вход', [h('h1', {tabindex: '-1'}, 'Карты любви'),
    onApple && !asApp && note(h('p', {}, h('strong', {}, 'На iPhone сначала нужен значок. '), 'В Safari: «Поделиться», затем «На экран „Домой“». Пароль лучше вводить уже там: у значка своё отдельное хранилище, и введённое здесь туда не попадёт.')),
    locked && h('p', {}, 'Пароль нужен один раз на этом устройстве. Потом приложение открывается сразу, даже без интернета.'),
    passwordForm(unlock),
    h('details', {open: !locked}, h('summary', {}, 'Открыть из файла'), h('p', {}, 'Запасной путь, если есть файл love-cards-data-1.1.0.json.'), dataForm(() => draw()))]];
}

// ---------- хранение ----------
const db = () => new Promise((ok, no) => { const r = indexedDB.open('love-cards', 1); r.onupgradeneeded = () => r.result.createObjectStore('book'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function store(x) { const d = await db(); await new Promise((ok, no) => { const t = d.transaction('book', 'readwrite'); t.objectStore('book').put(x, 'data'); t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error ?? Error('Не удалось сохранить данные')); }); d.close(); }
async function load() { const d = await db(); const x = await new Promise((ok, no) => { const r = d.transaction('book').objectStore('book').get('data'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); d.close(); return x; }
function use(x) { file = x; engine = createEngine(x.payload); }

// Раскрытые разделы остаются раскрытыми, когда возвращаешься на экран
const opened = new Set();
const openKey = d => [...$main.querySelectorAll('details')].indexOf(d) + '|' + path() + '|' + (path() === '#/pair' ? direction : path() === '#/l/pair' ? Lein.direction() : '');
function keepOpen() { for (const d of $main.querySelectorAll('details')) if (opened.has(openKey(d))) d.open = true; }
document.addEventListener('toggle', e => { const k = openKey(e.target); if (e.target.open) opened.add(k); else if (e.target.isConnected) opened.delete(k); }, true);

// ---------- сохранённые люди ----------
const TABS = 6; // столько имён помещается над разбором, дальше удобнее список
let saved = [], stored = true, draft = null;
const byName = (x, y) => x.name.localeCompare(y.name, 'ru') || x.created.localeCompare(y.created);
const dateOf = p => { const [year, month, day] = p.date.split('-').map(Number); return {year, month, day}; };
const cardOf = p => file.payload.birth.days[p.date.slice(5)];
async function loadSaved() { try { saved = (await listPeople()).sort(byName); stored = true; } catch { stored = false; } }
// Сначала база, потом экран: если записать не удалось, на экране не будет обещано лишнее
async function keepPeople(list) {
  if (stored) await putPeople(list);
  for (const p of list) saved = saved.filter(x => x.id !== p.id).concat(p);
  saved.sort(byName);
  if (stored) navigator.storage?.persist?.().catch(() => {});
}
function slotOf(p) {
  const d = dateOf(p), s = {id: p.id, name: p.name, day: String(d.day), month: String(d.month), year: String(d.year), time: p.time, sign: p.sign, useAlt: p.useAlt, dateSure: p.dateSure};
  try { analyse(s); } catch { s.sign = null; } // знак из копии не подходит к дате: выбрать его нужно заново
  return s;
}
function openSaved(first, second) {
  people.a = slotOf(first); people.b = second ? slotOf(second) : blank();
  errors.a = errors.b = null; direction = 'ab'; Lein.reset(); scrolls.clear(); opened.clear(); go(at(second ? 'pair' : 'a'));
}
// Выбранный знак или дата около полуночи запоминаются вместе с человеком
function remember(k) {
  const s = people[k], p = saved.find(x => x.id === s.id); if (!p) return;
  keepPeople([{...p, sign: s.sign, useAlt: s.useAlt, dateSure: s.dateSure, updated: new Date().toISOString()}]).catch(failed);
}
const tabs = current => h('div', {class: 'tabs', role: 'group', 'aria-label': 'Сохранённые люди'}, saved.map(p => h('button', {type: 'button', class: 'tab', 'aria-pressed': current ? String(p.id === current) : null, 'data-key': 'tab' + p.id, onclick: () => openSaved(p)},
  h('span', {class: 'cut'}, p.name), h('span', {class: 'small'}, suited(cardOf(p))))));
const viewerNote = () => !stored && note('В этом просмотре браузер не разрешает хранить записи: после закрытия страницы список людей исчезнет. Чтобы он остался, нужно открыть приложение на сайте или скачать файл и открыть его в браузере.');
function savedBlock() {
  if (!saved.length) return null;
  const few = saved.length <= TABS, pick = {a: saved[0].id, b: saved[1]?.id}, get = id => saved.find(p => p.id === id);
  const choose = (k, label) => h('div', {}, h('label', {for: 'pair-' + k}, label), h('select', {id: 'pair-' + k, onchange: e => { pick[k] = e.target.value; }}, saved.map(p => h('option', {value: p.id, selected: p.id === pick[k]}, p.name))));
  return block('Сохранённые люди', null, few ? tabs() : h('p', {}, h('a', {href: '#/people'}, `Открыть список: ${saved.length}`)),
    saved.length === 2 && h('p', {}, h('button', {type: 'button', onclick: () => openSaved(...saved)}, h('span', {class: 'name'}, `Разбор пары: ${saved[0].name} и ${saved[1].name}`))),
    saved.length > 2 && h('details', {}, h('summary', {}, 'Разбор пары из списка'), h('div', {class: 'date two'}, choose('a', 'Первый'), choose('b', 'Второй')),
      h('p', {}, h('button', {type: 'button', onclick: () => { if (pick.a === pick.b) { $live.textContent = 'Нужны два разных человека'; document.getElementById('pair-b').focus(); return; } openSaved(get(pick.a), get(pick.b)); }}, 'Показать пару'))));
}
function saveButton(k, small) {
  const s = people[k];
  if (s.id) return h('a', {class: 'btn', href: '#/edit/' + s.id}, 'Изменить запись');
  return h('button', {type: 'button', class: small ? 'link' : null, onclick: () => go('#/edit/' + k)}, small ? 'Сохранить' : 'Сохранить человека');
}
const noteOf = k => { const p = saved.find(x => x.id === people[k].id); return p?.note && note(h('p', {}, h('strong', {}, 'Личная заметка. '), h('span', {class: 'name pre'}, p.note))); };

function screenEdit(key) {
  const slot = key === 'a' || key === 'b' ? people[key] : null, old = saved.find(p => p.id === key);
  if (!old && !slot && key !== 'new') return null;
  if (!draft) {
    const s = slot ?? (old ? slotOf(old) : blank());
    draft = {name: s.name, day: s.day, month: s.month, year: s.year, time: s.time, note: old?.note ?? '', err: null, sure: false};
  }
  const f = draft, bad = name => ({'aria-invalid': f.err?.field === name ? 'true' : null, 'aria-describedby': f.err ? 'e-err' : null});
  const input = (name, attrs) => h('input', {id: 'e-' + name, autocomplete: 'off', value: f[name], oninput: e => { f[name] = e.target.value; }, ...bad(name), ...attrs});
  const part = (name, label, max, ph) => h('div', {}, h('label', {for: 'e-' + name}, label), input(name, {inputmode: 'numeric', maxlength: max, placeholder: ph}));
  const fail = err => { f.err = err; draw(); document.getElementById('e-' + err.field)?.focus(); $live.textContent = err.error; };
  const save = async () => {
    f.err = null; const r = parseDate(f.day, f.month, f.year);
    if (!f.name.trim()) return fail({field: 'name', error: 'Нужно имя или метка, чтобы найти человека в списке.'});
    if (r.error) return fail(r);
    if (!old && saved.length >= PEOPLE_MAX) return fail({field: 'name', error: `В списке уже ${PEOPLE_MAX} человек, больше не поместится.`});
    const two = n => String(n).padStart(2, '0'), date = `${r.date.year}-${two(r.date.month)}-${two(r.date.day)}`, now = new Date().toISOString();
    // Выбор знака и даты относится к прежней дате и времени: если они изменились, выбирать нужно заново
    const from = old ?? (slot && {date: `${slot.year}-${two(+slot.month)}-${two(+slot.day)}`, time: slot.time, sign: slot.sign, useAlt: slot.useAlt, dateSure: slot.dateSure});
    const kept = from && from.date === date && from.time === f.time ? from : {sign: null, useAlt: false, dateSure: false};
    const p = {id: old?.id ?? newId(), name: f.name.trim(), date, time: f.time, sign: kept.sign, useAlt: kept.useAlt, dateSure: kept.dateSure, note: f.note.trim(), created: old?.created ?? now, updated: now};
    try { await keepPeople([p]); } catch (e) { console.error(e); return fail({field: 'name', error: 'Записать не получилось: браузер не дал места. Запись не сохранена.'}); }
    for (const k of ['a', 'b']) if (people[k].id === p.id) people[k] = slotOf(p);
    if (slot) people[key] = slotOf(p);
    go(!slot ? '#/people' : at(calc('a') && calc('b') ? 'pair' : key)); $live.textContent = 'Сохранено: ' + p.name;
  };
  const remove = async () => {
    try { if (stored) await deletePerson(old.id); } catch (e) { return failed(e); }
    saved = saved.filter(p => p.id !== old.id); for (const k of ['a', 'b']) if (people[k].id === old.id) people[k] = blank();
    go('#/people'); $live.textContent = 'Удалено: ' + old.name;
  };
  return [old ? 'Изменить запись' : 'Новый человек', [h('h1', {tabindex: '-1'}, old ? 'Изменить запись' : 'Новый человек'), viewerNote(),
    h('div', {role: 'form', 'aria-label': 'Запись о человеке', onkeydown: e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && !e.isComposing) { e.preventDefault(); save(); } }},
      h('div', {class: 'field'}, h('label', {for: 'e-name'}, 'Имя или метка'), input('name', {maxlength: NAME_MAX})),
      h('div', {class: 'field', role: 'group', 'aria-label': 'Дата рождения'}, h('div', {class: 'date'}, part('day', 'День', 2, '14'), part('month', 'Месяц', 2, '6'), part('year', 'Год', 4, '1985'))),
      f.err && h('p', {class: 'err', id: 'e-err'}, f.err.error),
      h('div', {class: 'field time'}, h('label', {for: 'e-time'}, 'Время рождения'), input('time', {type: 'time'})), h('p', {class: 'small muted'}, 'Нужно, только если человек родился между 23:00 и 03:00.'),
      h('div', {class: 'field'}, h('label', {for: 'e-note'}, 'Личная заметка ', h('span', {class: 'muted small'}, 'можно не заполнять')), h('textarea', {id: 'e-note', rows: 3, maxlength: NOTE_MAX, value: f.note, oninput: e => { f.note = e.target.value; }})),
      h('div', {class: 'row field'}, h('button', {type: 'button', class: 'primary', onclick: save}, 'Сохранить'), h('button', {type: 'button', class: 'link', onclick: goBack}, 'Отмена'))),
    old && block('Удаление', null, f.sure ? [h('p', {}, 'Запись и заметка исчезнут с этого устройства. Вернуть их можно будет только из резервной копии.'), h('div', {class: 'row'}, h('button', {type: 'button', class: 'danger', 'data-key': 'del', onclick: remove}, 'Удалить навсегда'), h('button', {type: 'button', onclick: () => { f.sure = false; draw(); }}, 'Оставить'))]
      : h('button', {type: 'button', 'data-key': 'del', onclick: () => { f.sure = true; draw(); }}, 'Удалить запись'))]];
}

const many = (n, one, few, lots) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? one : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? few : lots}`;
const records = n => many(n, 'запись', 'записи', 'записей');
let query = '';
function backupBlock() {
  const box = h('div', {'aria-live': 'polite'}), say = (...kids) => box.replaceChildren(...kids.flat(Infinity).filter(Boolean));
  if (!stored) return null;
  const download = async () => {
    const url = URL.createObjectURL(new Blob([await makeBackup(saved)], {type: 'application/json'}));
    const d = new Date(), two = n => String(n).padStart(2, '0');
    h('a', {href: url, download: `love-cards-people-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}.json`}).click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    say(h('p', {}, `Файл копии передан браузеру, в нём ${records(saved.length)}. Обычно он попадает в папку «Загрузки».`));
  };
  const restore = async e => {
    const f = e.target.files[0]; if (!f) return; e.target.value = '';
    try {
      if (f.size > PEOPLE_MAX_BYTES) throw Error('Копия не принята: файл слишком большой');
      const x = await parseBackup(await f.text()), m = mergePeople(saved, x.people), d = new Date(x.created);
      if (saved.length + m.added > PEOPLE_MAX) throw Error('Копия не принята: вместе с ней записей станет слишком много');
      const facts = [m.added && `Добавится: ${m.added}.`, m.updated && `Заменится более свежей: ${m.updated}.`, m.kept && `Здесь запись новее, она останется: ${m.kept}.`, m.same && `Уже есть без изменений: ${m.same}.`].filter(Boolean).join(' ');
      const about = h('p', {}, `Копия от ${d.getDate()} ${MONTH[d.getMonth()]} ${d.getFullYear()}, в ней ${records(x.people.length)}. ${facts}`);
      if (!m.put.length) return say(about, h('p', {}, 'Менять нечего.'));
      const apply = async () => {
        try { await keepPeople(m.put); } catch (err) { console.error(err); return say(h('p', {class: 'err'}, 'Записать не получилось. Прежний список остался на месте.')); }
        for (const k of ['a', 'b']) { const p = saved.find(q => q.id === people[k].id); if (p) people[k] = slotOf(p); }
        draw(); $live.textContent = `Готово, в списке ${records(saved.length)}`;
      };
      say(about, h('p', {class: 'small muted'}, 'Никто из списка не удалится.'), h('div', {class: 'row'}, h('button', {type: 'button', class: 'primary', onclick: apply}, 'Восстановить'), h('button', {type: 'button', onclick: () => say()}, 'Отмена')));
    } catch (err) { say(h('p', {class: 'err'}, `${err.message}. Прежний список остался на месте.`)); }
  };
  const state = h('p', {class: 'small muted'});
  Promise.resolve(navigator.storage?.persisted?.()).then(yes => { state.textContent = yes ? 'Браузер обещал не удалять записи сам.' : 'Браузер не обещал хранить записи всегда: при нехватке места или очистке данных они могут пропасть. Поэтому нужна копия.'; }).catch(() => {});
  return block('Резервная копия', null, h('p', {}, 'Список хранится только на этом устройстве. Копия нужна, чтобы не потерять его и чтобы перенести на другое.'), state,
    saved.length > 0 && [h('p', {}, h('button', {type: 'button', onclick: () => download().catch(failed)}, 'Сохранить копию')), h('p', {class: 'small muted'}, 'В файле имена, даты рождения и заметки без шифрования. Его лучше не пересылать посторонним.')],
    h('div', {class: 'field'}, h('label', {for: 'people-file'}, 'Восстановить из копии'), h('input', {id: 'people-file', type: 'file', accept: '.json,application/json', onchange: restore})), box);
}
function screenPeople() {
  const list = h('ul', {class: 'cards people'}), text = p => { const d = dateOf(p), two = n => String(n).padStart(2, '0'); return [p.name, dateText(d), `${two(d.day)}.${two(d.month)}.${d.year}`, spoken(cardOf(p)), glyph(cardOf(p)), p.note].join(' ').toLowerCase(); };
  const fill = () => {
    const hits = saved.filter(p => text(p).includes(query.trim().toLowerCase()));
    list.replaceChildren(...(hits.length ? hits.map(p => h('li', {}, playing(cardOf(p), {link: false}), h('div', {}, h('strong', {class: 'name'}, p.name), h('div', {class: 'muted'}, dateText(dateOf(p))), p.note && h('div', {class: 'small muted cut2'}, p.note),
      h('div', {class: 'row'}, h('button', {type: 'button', class: 'link', 'aria-label': 'Разбор: ' + p.name, onclick: () => openSaved(p)}, 'Разбор'), h('a', {href: '#/edit/' + p.id, 'aria-label': 'Изменить: ' + p.name}, 'Изменить'))))) : [h('li', {}, 'Никого не нашлось.')]));
  };
  fill();
  return ['Люди', [h('h1', {tabindex: '-1'}, 'Люди'), viewerNote(), saved.length ? null : h('p', {class: 'muted'}, 'Здесь появятся сохранённые люди. Дату достаточно ввести один раз, потом разбор открывается одним нажатием.'),
    h('p', {}, h('a', {class: 'btn', href: '#/edit/new'}, 'Добавить человека')),
    saved.length > TABS && h('div', {class: 'field'}, h('label', {for: 'people-find'}, 'Найти по имени, дате или карте'), h('input', {id: 'people-find', type: 'search', autocomplete: 'off', value: query, oninput: e => { query = e.target.value; fill(); }})),
    saved.length > 0 && list, backupBlock()]];
}
// Список мог измениться в другом окне
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || !file || !stored) return;
  const was = JSON.stringify(saved); await loadSaved();
  if (JSON.stringify(saved) !== was && ['', '#/', '#/people'].includes(path())) draw();
});

// ---------- авторы ----------
// Кэмп и Лейн не смешиваются: у каждого свои экраны, переключатель ведёт на такой же экран другого автора
let mode = 'camp';
try { if (localStorage.getItem('love-cards-mode') === 'lein') mode = 'lein'; } catch { /* просмотр без хранилища */ }
function setMode(m) { mode = m; try { localStorage.setItem('love-cards-mode', m); } catch { /* не запомнится */ } }
const at = page => (mode === 'lein' ? '#/l/' : '#/') + page;
const CAMP_PAGES = ['', 'a', 'b', 'pair', 'card', 'dates'];
function authors() {
  const [, first, ...rest] = path().split('/'), here = first === 'l' ? rest : [first ?? '', ...rest];
  const to = m => {
    let [page = '', arg] = here;
    if (m === 'lein') { if (page === 'dates') page = 'cards'; if (page === 'more') page = 'help'; return '#/l' + (page ? '/' + page : '') + (arg ? '/' + arg : ''); }
    if (page === 'cards') page = 'dates'; if (page === 'help') page = 'more'; return '#/' + page + (arg ? '/' + arg : '');
  };
  return h('div', {class: 'authors', role: 'group', 'aria-label': 'Чья книга'}, [['camp', 'Кэмп'], ['lein', 'Лейн']].map(([m, t]) =>
    h('button', {type: 'button', 'aria-pressed': String(mode === m), 'data-key': 'author-' + m, onclick: () => { if (mode !== m) { const next = to(m); setMode(m); go(next); $live.textContent = 'Книга: ' + t; } }}, t)));
}
const Lein = createLeinScreens({h, note, block, chips, anchor, dateText, nameOf, people, parseDate, suited, spoken, glyph, playing, MONTH, MONTH_SHORT,
  authors, saveButton, noteOf, keepOpen, goBack, draw: () => draw(), home: () => screenHome(), say: t => { $live.textContent = t; },
  tabsFor: k => people[k].id && saved.length <= TABS && tabs(people[k].id),
  passwordForm: () => passwordForm(unlockLein)});

// ---------- переходы ----------
function route() {
  if (!file) return screenNoData();
  const [, a, b, c] = path().split('/');
  if (a === 'l') { if (mode !== 'lein') setMode('lein'); return Lein.route(b ?? '', decodeURIComponent(c ?? '')); }
  if (CAMP_PAGES.includes(a ?? '') && mode !== 'camp') setMode('camp');
  if (a === 'more') return screenMore();
  if (a === 'people') return screenPeople();
  if (a === 'edit') return screenEdit(b);
  if (a === 'dates') return screenDates();
  if (a === 'a' || a === 'b') return screenPerson(a);
  if (a === 'pair') return screenPair();
  if (a === 'card') return screenCard(decodeURIComponent(b ?? ''));
  return screenHome();
}
function draw() {
  if ($hint.open) $hint.close();
  const key = document.activeElement?.dataset?.key;
  const r = route(); if (!r) { goHome(); return; }
  const [title, kids, wide] = r;
  document.title = `${title} · Карты любви`; $main.className = wide ? 'wide' : '';
  $main.replaceChildren(...[kids].flat(Infinity).filter(Boolean)); keepOpen();
  const where = /^#\/(more|l\/help)/.test(path()) ? 'more' : /^#\/(people|edit)/.test(path()) ? 'people' : /^#\/(dates|l\/card)/.test(path()) ? 'dates' : 'home';
  const lein = mode === 'lein', menu = [['home', lein ? '#/l' : '#/', 'Анализ'], ['people', '#/people', 'Люди'], lein ? ['dates', '#/l/cards', 'Карты'] : ['dates', '#/dates', 'Даты'], lein ? ['more', '#/l/help', 'Пояснения'] : ['more', '#/more', 'Ещё']];
  $menu.replaceChildren(...(file ? menu : []).map(([k, href, t]) => h('a', {href, 'aria-current': k === where ? 'page' : null}, t)));
  if (key) document.querySelector(`[data-key="${key}"]`)?.focus({preventScroll: true});
}
// Обычно адрес экрана живёт в адресной строке. Во встроенном просмотре файла (на телефоне или
// в окне внутри другой страницы) переходы по адресам ненадёжны, поэтому там путь хранится в памяти.
const memory = !!document.getElementById('embedded-data') && (!isSecureContext || window.self !== window.top);
let trail = ['#/'];
const path = () => memory ? trail.at(-1) : location.hash;
function go(to) { if (memory) { trail.push(to); arrive(false); } else if (location.hash === to) arrive(false); else location.hash = to; }
function goBack() {
  if (memory) { if (trail.length > 1) trail.pop(); arrive(true); } else if (history.length > 1) history.back(); else location.hash = '#/';
}
function goHome() { if (memory) { trail = ['#/']; draw(); } else location.replace('#/'); }

// «Назад» возвращает на то же место страницы
const scrolls = new Map(); let here = path(), goingBack = false, clicked = false;
function arrive(back) {
  here = path(); draft = null; draw();
  $main.querySelector('h1')?.focus({preventScroll: true}); scrollTo(0, back ? scrolls.get(here) ?? 0 : 0);
}
addEventListener('scroll', () => scrolls.set(here, scrollY), {passive: true});
addEventListener('click', e => {
  const a = e.target.closest?.('a'); clicked = !!a; if (a) scrolls.set(here, scrollY);
  if (!memory || !a) return;
  e.preventDefault(); const to = a.getAttribute('href'); if (to === '#main') $main.focus(); else go(to);
}, true);
if (!memory) {
  history.scrollRestoration = 'manual';
  addEventListener('popstate', () => { goingBack = scrolls.has(location.hash) && location.hash !== here; });
  addEventListener('hashchange', () => {
    if (location.hash === '#main') { history.replaceState(null, '', here || '#/'); $main.focus(); return; }
    const back = goingBack && !clicked; clicked = goingBack = false; arrive(back);
  });
}

// Сбой не должен выглядеть как молчание
function failed(e) {
  console.error(e); document.getElementById('failure')?.remove();
  $main.prepend(h('div', {class: 'note differs', id: 'failure', role: 'alert'}, h('p', {}, h('strong', {}, 'Не получилось выполнить действие. '), 'Попробуйте обновить страницу или открыть файл в Chrome или Edge. Текст ошибки для разработчика: ', h('span', {class: 'name'}, String(e?.message ?? e)))));
  scrollTo(0, 0);
}
addEventListener('error', e => { if (e.error) failed(e.error); });
addEventListener('unhandledrejection', e => failed(e.reason));

(async () => {
  const inside = document.getElementById('embedded-data');
  if (inside) { use(await parseData(inside.textContent)); embedded = true; }
  else { try { const x = await load(); if (x) use(await checkData(x)); } catch (e) { console.error(e); } }
  await loadSaved();
  // Приложение открывают со значка: возвращаемся к той книге, которую читали в прошлый раз
  if (mode === 'lein' && !memory && !location.hash) history.replaceState(null, '', '#/l');
  if (mode === 'lein' && memory) trail = ['#/l'];
  here = path(); draw();
  if (!inside && 'serviceWorker' in navigator) await navigator.serviceWorker.register('sw.js');
})().catch(e => { $main.replaceChildren(h('h1', {}, 'Приложение не запустилось'), h('p', {class: 'err'}, e.message)); });
