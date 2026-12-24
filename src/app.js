/* Oberfläche. Nutzt Bibwandler aus parser.js. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const { LABELS, TYPES, ORDER } = Bibwandler;
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

  const EXAMPLE = `Conradi, Elisabeth (2001): Take Care. Grundlagen einer Ethik der Achtsamkeit. Frankfurt am Main: Campus.
Benjamin, Walter: Das Kunstwerk im Zeitalter seiner technischen Reproduzierbarkeit. In: Ders.: Gesammelte Schriften. Bd. 1. Frankfurt/M.: Suhrkamp 1974, S. 431–469.
Smith, N. (1979). Toward a theory of gentrification: A back to the city movement by capital, not people. Journal of the American Planning Association, 45(4), 538–548. https://doi.org/10.1080/01944367908977002
Foucault, Michel. "The Subject and Power." Critical Inquiry 8, no. 4 (1982): 777–795.
Snowden, Edward: Permanent Record. Meine Geschichte. S. Fischer, Frankfurt am Main 2019.
[Autor unbekannt]: Pflegealltag früher und heute.`;

  const KIND = { author: 'person', editor: 'person', translator: 'person', bookauthor: 'person', year: 'year', title: 'title', journal: 'in', booktitle: 'in', organization: 'in', series: 'in', publisher: 'pub', address: 'pub', school: 'pub', volume: 'num', volumes: 'num', number: 'num', pages: 'num', edition: 'num', doi: 'num', isbn: 'num', issn: 'num', url: 'num', origdate: 'year' };
  const SHOW = {
    book: ['author', 'editor', 'title', 'year', 'publisher', 'address', 'edition'],
    article: ['author', 'title', 'journal', 'year', 'volume', 'number', 'pages'],
    incollection: ['author', 'title', 'booktitle', 'editor', 'year', 'publisher', 'address', 'pages'],
    inproceedings: ['author', 'title', 'booktitle', 'year', 'pages'],
    phdthesis: ['author', 'title', 'school', 'year'], mastersthesis: ['author', 'title', 'school', 'year'],
    online: ['author', 'title', 'organization', 'year', 'url', 'urldate'], misc: ['author', 'title', 'year', 'url']
  };
  const WIDE = new Set(['author', 'title', 'booktitle', 'url']);

  let entries = [], view = 'list';
  const edits = new Map(); // Originaltext -> von Hand geänderter Eintrag

  // ---------- Markierungen im Originaltext ----------
  const rx = s => s.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&');
  function spans(entry) {
    const raw = entry.raw, f = entry.fields, taken = [];
    const put = (i, len, key) => {
      if (i < 0 || !len || taken.some(t => i < t.end && i + len > t.start)) return false;
      taken.push({ start: i, end: i + len, key }); return true;
    };
    const find = (re, key, from = 0) => {
      const g = new RegExp(re, 'gu'); g.lastIndex = from; let m;
      while ((m = g.exec(raw))) { if (!m[0]) break; if (put(m.index, m[0].length, key)) return m.index + m[0].length; }
      return -1;
    };
    const loose = s => rx(s).replace(/\s+/g, '\\s+');
    const after = {};
    for (const k of ['url', 'doi', 'title', 'booktitle', 'journal', 'school', 'series', 'organization', 'publisher', 'address']) {
      if (f[k]) after[k] = find(loose(f[k]), k, ['title', 'url', 'doi'].includes(k) ? 0 : Math.max(0, after.title || 0));
    }
    for (const k of ['author', 'editor', 'translator', 'bookauthor']) {
      for (const n of (f[k] || '').split(' and ')) {
        const name = n.replace(/[{}]/g, ''); if (!name || name === 'others') continue;
        const [fam, given = ''] = name.split(', ');
        const g = loose(given).replace(/\\\./g, '\\.?').replace(/\\s\+/g, '\\s*');
        if (given && (find(`${loose(fam)},?\\s+${g}`, k) > 0 || find(`${g}\\s+${loose(fam)}`, k) > 0)) continue;
        find(`${loose(fam)}(?!\\p{L})`, k);
      }
    }
    if (f.year) find(`(?<!\\d)${rx(f.year)}(?!\\d)`, 'year');
    if (f.origdate) find(`(?<!\\d)${rx(f.origdate)}(?!\\d)`, 'origdate');
    if (f.pages) find(`(?<!\\d)${rx(f.pages).replace(/-+/g, '\\s*[-–—]+\\s*')}(?!\\d)`, 'pages', Math.max(0, after.title || 0));
    const base = Math.max(0, after.journal || 0, after.title || 0);
    for (const k of ['isbn', 'issn', 'edition', 'volume', 'volumes', 'number']) if (f[k]) find(`(?<!\\d)${rx(f[k])}(?!\\d)`, k, base);
    return taken.sort((a, b) => a.start - b.start);
  }
  function paint(p, entry) {
    p.textContent = ''; let at = 0;
    for (const s of spans(entry)) {
      p.append(entry.raw.slice(at, s.start), Object.assign(el('mark', { className: 'm-' + KIND[s.key], title: `${LABELS[s.key]} – zum Bearbeiten klicken`, textContent: entry.raw.slice(s.start, s.end) }), { _key: s.key }));
      at = s.end;
    }
    p.append(entry.raw.slice(at));
  }

  // ---------- Eine Zeile ----------
  function row(entry) {
    const li = el('li', { className: 'item' }), ref = el('p', { className: 'ref' }), issue = el('span', { className: 'issue' });
    const type = el('select', { ariaLabel: 'Art der Quelle' }, ...Object.entries(TYPES).map(([v, t]) => el('option', { value: v, textContent: t })));
    const edit = el('button', { type: 'button', className: 'quiet', textContent: 'Bearbeiten', ariaExpanded: 'false' });
        const guess = el('button', { type: 'button', className: 'quiet' });
    let panel = null;
    const refresh = () => {
      paint(ref, entry); type.value = entry.type;
      const i = Bibwandler.check(entry); issue.textContent = i.join('. '); li.classList.toggle('bad', !!i.length);
      const g = Bibwandler.guessAuthor(entry); guess.hidden = !g;
      if (g) guess.textContent = `Autor: ${g.author}?`;
    };
    const changed = () => {
      edits.set(entry.raw, entry); Bibwandler.assignKeys(entries);
      if (panel && document.activeElement !== panel._key) panel._key.value = entry.key;
      refresh(); summary();
    };
    const field = (k, extra) => {
      const input = el('input', { value: entry.fields[k] || '', spellcheck: false, autocomplete: 'off' });
      input.dataset.k = k;
      if (k === 'author' || k === 'editor') input.placeholder = 'Nachname, Vorname and Nachname, Vorname';
      input.addEventListener('input', () => { const v = input.value.trim(); if (v) entry.fields[k] = v; else delete entry.fields[k]; changed(); });
      return el('label', { className: 'field' + (WIDE.has(k) ? ' wide' : '') }, el('span', { textContent: LABELS[k] }), input);
    };
    const build = () => {
      const keys = ORDER.filter(k => SHOW[entry.type].includes(k) || entry.fields[k]);
      const keyIn = el('input', { value: entry.key, spellcheck: false });
      keyIn.addEventListener('input', () => { entry.customKey = keyIn.value.trim() || undefined; changed(); });
      const more = el('select', { ariaLabel: 'Feld hinzufügen' }, el('option', { value: '', textContent: 'Feld hinzufügen …' }), ...ORDER.filter(k => !keys.includes(k)).map(k => el('option', { value: k, textContent: LABELS[k] })));
      const drop = el('button', { type: 'button', className: 'quiet', textContent: 'Diese Angabe weglassen' });
      const foot = el('div', { className: 'foot' }, more, drop);
      more.addEventListener('change', () => { if (!more.value) return; const n = field(more.value); panel.insertBefore(n, foot); more.selectedOptions[0].remove(); more.value = ''; n.querySelector('input').focus(); });
      drop.addEventListener('click', () => { entry.dropped = true; edits.set(entry.raw, entry); entries = entries.filter(e => e !== entry); Bibwandler.assignKeys(entries); li.remove(); summary(); say('Angabe weggelassen.'); });
      const fresh = el('div', { className: 'fields' }, ...keys.map(k => field(k)), el('label', { className: 'field' }, el('span', { textContent: 'Zitierschlüssel' }), keyIn), foot);
      fresh._key = keyIn;
      if (panel) panel.replaceWith(fresh); else li.append(fresh);
      panel = fresh; edit.ariaExpanded = 'true'; edit.textContent = 'Schließen';
    };
    edit.addEventListener('click', () => { if (panel) { panel.remove(); panel = null; edit.ariaExpanded = 'false'; edit.textContent = 'Bearbeiten'; } else build(); });
        guess.addEventListener('click', () => { Object.assign(entry.fields, Bibwandler.guessAuthor(entry)); changed(); if (panel) build(); });
    type.addEventListener('change', () => {
      const from = entry.type, to = entry.type = type.value, f = entry.fields;
      // Titel des Ganzen beim Wechsel mitnehmen (Zeitschrift <-> Sammelband <-> Website)
      const slot = { article: 'journal', incollection: 'booktitle', inproceedings: 'booktitle', online: 'organization' };
      if (slot[from] && slot[to] && slot[from] !== slot[to] && f[slot[from]] && !f[slot[to]]) { f[slot[to]] = f[slot[from]]; delete f[slot[from]]; }
      changed(); if (panel) build();
    });
    ref.addEventListener('click', e => {
      if (!e.target._key || String(getSelection())) return;
      const k = e.target._key; if (!panel) build();
      const i = panel.querySelector(`[data-k="${k}"]`); if (i) i.focus();
    });
    li.append(ref, el('div', { className: 'meta' }, type, issue, guess, edit));
    refresh();
    return li;
  }

  // ---------- Gesamtansicht ----------
  const bibText = () => Bibwandler.toBib(entries);
  let sayTimer;
  function say(t) { $('status').textContent = t; clearTimeout(sayTimer); sayTimer = setTimeout(() => { $('status').textContent = ''; }, 5000); }
  function summary() {
    const n = entries.length, bad = entries.filter(e => Bibwandler.check(e).length).length, any = $('text').value.trim() !== '';
    $('h-result').textContent = !any ? 'Ergebnis' : n === 0 ? 'Keine Angaben gefunden' : `${n} ${n === 1 ? 'Angabe' : 'Angaben'}, ${bad ? `${bad} zum Prüfen` : 'alles zugeordnet'}`;
    $('empty').hidden = n > 0; $('views').hidden = $('actions').hidden = n === 0;
    $('legend').hidden = n === 0 || view !== 'list'; $('list').hidden = n === 0 || view !== 'list'; $('bib').hidden = n === 0 || view !== 'bib';
    $('clear').hidden = !any; $('example').hidden = any;
    if (view === 'bib') $('bib').textContent = bibText();
  }
  function filter() { for (const li of $('list').children) li.hidden = $('only').checked && !li.classList.contains('bad'); }
  function convert() {
    entries = Bibwandler.parse($('text').value).map(e => edits.get(e.raw) || e).filter(e => !e.dropped);
    entries = [...new Set(entries)]; // wörtlich doppelte Angaben mit Änderungen nur einmal
    Bibwandler.assignKeys(entries);
    $('list').replaceChildren(...entries.map(row)); filter(); summary();
  }

  let timer;
  $('text').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(convert, 180); });
  $('example').addEventListener('click', () => { $('text').value = EXAMPLE; convert(); });
  $('clear').addEventListener('click', () => { $('text').value = ''; edits.clear(); $('only').checked = false; convert(); $('text').focus(); });
  $('only').addEventListener('change', filter);
  $('views').addEventListener('click', e => {
    const b = e.target.closest('[data-view]'); if (!b) return; view = b.dataset.view;
    for (const x of $('views').children) x.setAttribute('aria-pressed', x === b); summary();
  });
  $('save').addEventListener('click', () => {
    const a = el('a', { href: URL.createObjectURL(new Blob([bibText()], { type: 'application/x-bibtex;charset=utf-8' })), download: 'literatur.bib' });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    say('literatur.bib gespeichert.');
  });
  $('copy').addEventListener('click', async () => {
    const t = bibText();
    try { await navigator.clipboard.writeText(t); say('In die Zwischenablage kopiert.'); }
    catch {
      const ta = el('textarea', { value: t }); document.body.append(ta); ta.select();
      const ok = document.execCommand('copy'); ta.remove(); $('copy').focus();
      say(ok ? 'In die Zwischenablage kopiert.' : 'Kopieren ist hier gesperrt. Öffne „.bib-Text“ und markiere den Text von Hand.');
    }
  });
  addEventListener('beforeunload', e => { if (edits.size) e.preventDefault(); });
  if ($('text').value) convert(); // Browser stellen Text nach dem Neuladen wieder her

  // Installierbar und offline, wenn die Seite über https läuft (z. B. GitHub Pages)
  if (isSecureContext && /^https?:$/.test(location.protocol) && 'serviceWorker' in navigator && window === top) {
    document.head.append(el('link', { rel: 'manifest', href: 'manifest.webmanifest' }), el('link', { rel: 'icon', href: 'icon.svg' }));
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
