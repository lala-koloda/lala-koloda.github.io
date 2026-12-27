// Собирает разбор обычным текстом для сообщения или письма. Ничего не отправляет.
const S_SUIT = {H: '♥', C: '♣', D: '♦', S: '♠'}, S_WORD = {H: 'червей', C: 'треф', D: 'бубен', S: 'пик'};
const S_RANK = {A: 'Туз', 2: 'Двойка', 3: 'Тройка', 4: 'Четвёрка', 5: 'Пятёрка', 6: 'Шестёрка', 7: 'Семёрка', 8: 'Восьмёрка', 9: 'Девятка', 10: 'Десятка', J: 'Валет', Q: 'Дама', K: 'Король'};
const S_MONTH = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const full = c => c === 'JOKER' ? 'Джокер' : `${S_RANK[c.slice(0, -1)]} ${S_WORD[c.at(-1)]} (${c.slice(0, -1)}${S_SUIT[c.at(-1)]})`;
const minus = n => String(n).replace('-', '−');
// Ссылки [[ключ|слово]] в отправленном тексте становятся просто словами
export const plain = t => t.replace(/\[\[[^|\]]+\|([^\]]+)\]\]/g, '$1');

export function shareText({person, pair, a, b}, {explain, dates, names}, data, born) {
  const out = [], T = data.texts, G = k => data.glossary.find(g => g.key === k), told = new Set();
  const put = (...x) => out.push(...x), gap = () => put('');
  const head = t => { gap(); put(t.toUpperCase()); };
  const about = (k, lead = 'Что это значит') => { if (explain && !told.has(k)) { told.add(k); put(lead + '. ' + G(k).text.map(plain).join('\n')); gap(); } };
  const brief = t => t.sections.find(s => s.title === 'Кратко').blocks.map(x => x.text).join('\n');
  const days = c => 'родились ' + born[c].map(d => `${d.day} ${S_MONTH[d.month - 1]}`).join(', ');
  const date = r => `${r.date.day} ${S_MONTH[r.date.month - 1]} ${r.date.year}`;
  const line = (c, what) => put(`• ${what ? what + ': ' : ''}${full(c)}. Под этой картой ${days(c)}.`);
  const unsure = r => { if (r.hypothetical) put('Человек родился около полуночи, поэтому это разбор возможной, а не точной даты.'); else if (r.dateUnsure) put(`Человек родился около полуночи. Возможно, его карта ${full(r.alternative.card)}: это зависит от точного солнечного времени.`); };
  const sign = s => s[0] + s.slice(1).toLowerCase();
  const ruling = r => {
    if (r.prc.status === 'BOUNDARY') put('День на границе двух знаков Зодиака, поэтому возможны разные карты. Точный знак покажет гороскоп.');
    const single = r.prc.options[0].cards[0];
    if (single.printed !== single.card) put(`В таблице книги на этот день напечатано ${full(single.printed)}, похоже на опечатку. Разбор идёт по карте ${full(single.card)}.`);
    if (/ИЛИ/.test(r.prc.cardsPrinted) && r.prc.status === 'TWO_RULERS') put('В таблице между двумя картами напечатано «ИЛИ», но у Скорпиона два управителя, и автор советует учитывать обе карты.');
    for (const o of r.prc.options) for (const c of o.cards) put(`${full(c.card)}${r.prc.options.length > 1 ? `, если знак ${sign(o.sign)}` : ''}. ${brief(T.prc[c.card])}`);
  };
  const source = `По книге Роберта Кэмпа «Карты любви». ${data.disclaimer}`;

  if (person) {
    const r = person, c = r.birth.card;
    put(names[0] + (dates ? `, ${date(r)}` : ''), source); unsure(r);
    head('Карта Рождения'); about('birth'); put(`${full(c)}. ${brief(T.cards[c])}`);
    if (r.joker) { gap(); put('У Джокера в книге нет других карт и таблиц, поэтому на этом разбор заканчивается.'); return out.join('\n'); }
    head('Карта Планетного Управления (КПУ)'); about('prc'); ruling(r);
    head('Кармические Карты');
    if (r.frame.karmic.length === 2) { about('karmic'); line(r.frame.karmic[0].card, 'Человек в долгу перед ними'); line(r.frame.karmic[1].card, 'Они в долгу перед человеком'); }
    else { about('special'); r.frame.karmic.forEach(x => line(x.card)); }
    for (const [k, list] of [['relatives', r.frame.relatives], ['previous', r.frame.previous]]) { head(G(k).title); if (list.length) { about(k); list.forEach(x => line(x.card)); } else put('В книге для этой карты напечатано «нет».'); }
    head('Жизненный Набор'); about('life');
    for (const x of r.life.positions) put(`• ${G(x.position).title}${explain ? ` (${G(x.position).short})` : ''}: ${full(x.card)}.${x.differs ? ` В книге напечатано ${full(x.printed)}, похоже на опечатку.` : ''}`);
    return out.join('\n');
  }

  put(names.join(' и '), source);
  head('Карты этих людей'); about('birth', G('birth').title); about('prc', G('prc').title);
  [a, b].forEach((r, i) => { if (i) gap(); put(names[i] + (dates ? `, ${date(r)}` : '')); unsure(r); put(`Карта Рождения: ${full(r.birth.card)}. ${brief(T.cards[r.birth.card])}`); put('Карта Планетного Управления:'); ruling(r); });
  if (pair.special.length) { head('Совпадения карт'); for (const s of pair.special) put(`• ${T.links[s.code].title}: ${full(s.card)}.${s.sure ? '' : ' Только если подтвердится знак Зодиака.'}${s.secondary ? ' Для справки: дни рождения совпадают, и главная связь здесь совпадение Карт Рождения.' : ''} ${brief(T.links[s.code])}`); }
  head('Как читать разбор пары');
  if (explain) { for (const k of ['roles', 'link', 'attraction', 'tension', 'compatibility']) about(k, G(k).title); out.pop(); }
  else put('У каждого свой взгляд на отношения, поэтому разбора два.');
  for (const [d, x, y] of [['ab', 0, 1], ['ba', 1, 0]]) {
    const row = pair[d].comparisons[0].row;
    head(`Как это переживает ${names[x]}`); put(`Здесь человек: ${names[x]}, партнёр: ${names[y]}.`);
    for (const i of row.indexes) put(`${G(i.kind).title}: ${minus(i.value)}. ${i.text ?? 'Толкования этого числа в книге нет.'}`);
    gap(); put('Связи от самой сильной к самой слабой:');
    row.links.filter(l => l.printed && l.status !== 'PRINTED_NO').forEach((l, n) => { const t = l.text && T.links[l.text]; put(`${n + 1}. ${t ? `${l.printed}. ${t.title}. ${brief(t)}` : `${l.printed}. Такого сокращения нет в списке книги, поэтому толкования нет.`}`); });
  }
  if (explain) {
    const used = ['ab', 'ba'].flatMap(d => pair[d].comparisons[0].row.links).map(l => l.text && T.links[l.text].title).filter(Boolean).join(' ');
    const words = [['life', 'Жизненном Наборе'], ['spirit', 'Духовном Наборе'], ['MOON', ' Луны'], ['MERCURY', ' Меркурия'], ['VENUS', ' Венеры'], ['MARS', ' Марса'], ['JUPITER', ' Юпитера'], ['SATURN', ' Сатурна'], ['URANUS', ' Урана'], ['NEPTUNE', ' Нептуна'], ['PLUTO', ' Плутона'], ['REWARD', 'Космической Награды'], ['LESSON', 'Космического Урока'], ['karmic', 'Кармические Карты'], ['relatives', 'Кармических Родственников']];
    const need = words.filter(([, w]) => used.includes(w)).map(([k]) => k);
    if (need.length) { head('Что значат слова в названиях связей'); for (const k of need) if (!G(k).short) about(k, G(k).title); const places = need.filter(k => G(k).short); if (places.length) put('За что отвечают места в наборах:', ...places.map(k => `• ${G(k).title}: ${G(k).short}.`)); else out.pop(); }
  }
  gap(); put('Это основные связи пары. Дополнительные, через Карту Планетного Управления, и подробные тексты есть в самом приложении.');
  return out.join('\n');
}
