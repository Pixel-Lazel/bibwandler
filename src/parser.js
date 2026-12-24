/* Bibwandler-Parser: Literaturverzeichnis (Text) -> Einträge -> BibTeX.
   Reine Funktionen ohne DOM, damit sie sich mit Node testen lassen. */
const Bibwandler = (() => {
  'use strict';

  // ---------- Wortlisten ----------
  const PARTICLES = new Set(['von', 'van', 'vom', 'de', 'der', 'den', 'du', 'la', 'le', 'zu', 'zur', 'di', 'da', 'dos', 'das', 'del', 'della', 'bin', 'ibn', 'al', 'ten', 'ter', 'af', 'av', 'und']);
   const VORNAMEN = new Set(['Karl', 'Lisa', 'Hans', 'Bernd', 'Sascha']);
  const CITIES = new Set(('Berlin München Hamburg Frankfurt Köln Stuttgart Leipzig Dresden Wien Zürich Bern Basel Göttingen Tübingen Heidelberg ' +
    'Freiburg Bielefeld Münster Wiesbaden Weinheim Opladen Darmstadt Paderborn Würzburg Marburg Konstanz Reinbek Bonn Düsseldorf Hannover ' +
    'Mainz Weimar Jena Halle Essen Bochum Dortmund Bremen Kiel Gießen Kassel Augsburg Regensburg Nürnberg Erlangen Mannheim Karlsruhe ' +
    'Graz Salzburg Innsbruck Linz Luzern Genf Lausanne Potsdam Rostock Trier Saarbrücken Baden-Baden Ditzingen Neuwied Hildesheim ' +
    'London Oxford Cambridge Edinburgh Manchester Bristol Paris Lyon Brüssel Amsterdam Rotterdam Leiden Dordrecht Boston Chicago Princeton Stanford ' +
    'Berkeley Washington Philadelphia Baltimore Ithaca Durham Minneapolis Toronto Montreal Sydney Melbourne Rom Milano Mailand Turin Madrid ' +
    'Barcelona Kopenhagen Stockholm Oslo Helsinki Prag Warschau Budapest Moskau Tokyo Singapore Singapur Cham Hoboken Thousand\u0020Oaks').split(' '));
  ['New York', 'New Haven', 'Thousand Oaks', 'Los Angeles', 'San Francisco', 'Frankfurt am Main', 'Frankfurt a. M.', 'Frankfurt a.M.', 'Frankfurt/Main', 'Frankfurt/M.', 'Den Haag', 'The Hague', 'Bad Homburg', 'Reinbek bei Hamburg', 'Freiburg im Breisgau', 'Freiburg i. Br.', 'Upper Saddle River', 'Cambridge, MA', 'Cambridge, Mass.'].forEach(c => CITIES.add(c));
  const CORPORATE = /(ministerium|bundesamt|landesamt|amt\b|institut|universit|hochschule|verband|gesellschaft|stiftung|organi[sz]ation|association|verein|kommission|commission|zentrum|\bcent(?:er|re)\b|behörde|foundation|society|committee|agency|agentur|redaktion|[a-zäöü]{3}rat\b|\binternational\b|^(?:deutsche[rs]?|statistische[rs]?|europäische[rs]?|österreichische[rs]?|schweizerische[rs]?) [a-zäöü]|\bGmbH\b|\bAG\b|\be\. ?V\.|\bInc\b|\bfür\b|\bof\b|\bfor\b|\bthe\b)/i;
  const PUBLISHER = /(verlag|press\b|\bpub|books?\b|suhrkamp|springer|routledge|reclam|fischer|rowohlt|hanser|beck\b|transcript|campus|gruyter|metzler|meiner|klett|beltz|piper|wiley|elsevier|sage\b|penguin|vandenhoeck|mohr|utb|juventa|nomos|kohlhammer|hogrefe|huber|thieme|elsevier|insel|dtv|ullstein|passagen|merve|matthes|wallstein|brill|palgrave|macmillan|norton|vintage|harper|duncker|budrich|velbrück|lit\b|lang\b|fink\b|schöningh|böhlau|wagenbach|aufbau|edition\b)/i;
  const MONTHS = { jan: 1, feb: 2, mar: 3, mär: 3, mrz: 3, apr: 4, may: 5, mai: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, okt: 10, nov: 11, dec: 12, dez: 12 };
  const MON = '(?:Jan(?:uary|uar)?|Jänner|Feb(?:ruary|ruar)?|M(?:arch|ärz|ar|är|rz)|Apr(?:il)?|Ma[iy]|June?|Juni?|July?|Juli?|Aug(?:ust)?|Sept?(?:ember)?|O[ck]t(?:ober)?|Nov(?:ember)?|De[cz](?:ember)?)\\.?';
  const DATE = `(?:\\d{4}-\\d{2}-\\d{2}|\\d{1,2}\\.\\s?\\d{1,2}\\.\\s?(?:\\d{4}|\\d{2}\\b)|\\d{1,2}\\.?\\s?${MON}\\s?\\d{4}|${MON}\\s\\d{1,2},?\\s\\d{4})`;
  const YEAR = '(?:1[4-9]\\d\\d|20\\d\\d)';
  const ROLE = '(?:Hgg?|Hrsg|Hg|Eds?|Herausgeber(?:in|innen)?|Editors?)\\.?';
  const DOT = '\u0001'; // Platzhalter für Punkte, die keinen Satz beenden

  // ---------- Kleine Helfer ----------
  const tidy = s => (s.includes('(') ? s : s.replace(/\)/g, '')).replace(/\(\s*[,;.]*\s*\)|\[\s*\]/g, ' ').replace(/\s+/g, ' ').replace(/\s+([,.;:)])/g, '$1').replace(/,(?:\s*,)+/g, ',').replace(/([,;:])\./g, '.').replace(/\.(?:\s*\.)+/g, '.').replace(/\.\s+,/g, '.').trim();
  const trimEnds = s => s.replace(/^[\s,.;:–—-]+/, '').replace(/[\s,;:–—-]+$/, '').replace(/([^.])\.$/, '$1').trim();
  const deburr = s => s.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue').replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const words = s => s.trim().split(/\s+/).filter(Boolean);

  function isoDate(s) {
    let m;
    const pad = n => String(n).padStart(2, '0');
    const ok = (y, mo, d) => mo >= 1 && mo <= 12 && d >= 1 && d <= 31 ? `${y}-${pad(mo)}-${pad(d)}` : '';
    if ((m = s.match(/(\d{4})-(\d{2})-(\d{2})/))) return ok(m[1], +m[2], +m[3]);
    if ((m = s.match(/(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4}|\d{2})/))) return ok(m[3].length === 2 ? '20' + m[3] : m[3], +m[2], +m[1]);
    const mon = s.match(/\p{L}{3,}/u);
    const n = mon && MONTHS[mon[0].slice(0, 3).toLowerCase()] || (mon && /^jän/i.test(mon[0]) ? 1 : 0);
    if (n && (m = s.match(/(\d{1,2})\D+(\d{4})/))) return ok(m[2], n, +m[1]);
    return '';
  }

  function protect(s) {
    return s
      .replace(/\b(a|i|d|z|u|o|v|e|s)\. ?(M|Br|B|a|d|h|O|J|V|N)\.(?=[\s:,;)]|$)/g, m => m.replace(/\./g, DOT))
      .replace(/(^|[\s(\-./\u0001])(\p{Lu})\./gu, `$1$2${DOT}`)
      .replace(/(^|[\s(\-.\u0001])(\p{Lu})\./gu, `$1$2${DOT}`)
      .replace(/\b(St|Dr|Prof|Bd|Bde|Hg|Hrsg|Eds?|Aufl|Nr|No|Vol|vs|Mass|Univ|Diss|bzw|ca|vgl|Jg|Jr|erw|überarb|akt|aktual|korr|verb|durchges|neubearb|vollst|unveränd|rev|engl|Engl|franz|Franz|ital|Ital|Übers|übers|Verl|Chr|Th|Ph|ed|eds|hg|hrsg|no|vol|pp|ff|Proc|Conf|Int|Heft|H|Sr|et al)\./g, `$1${DOT}`)
      .replace(/(\d)\.(?=\s*(?:,|(?:\p{L}+[\u0001.]?[\s,]+(?:und\s+)?){0,5}(?:Aufl|Ausg|Jg|Jahrg|Bd|Band|Jahrhundert|Jh)))/gu, `$1${DOT}`)
      .replace(/(\/M)\./g, `$1${DOT}`);
  }
  const unprotect = s => s.replace(/\u0001/g, '.');
  const sentences = s => protect(s).split(/(?<=[.?!])\s+(?=[\p{Lu}\d„"“»«‚'(\[]|transcript|edition|btb|dtv|merve|suhrkamp|utb)/u).map(unprotect).map(x => x.trim()).filter(Boolean);

  function isPlace(s) {
    s = s.trim();
    if (CITIES.has(s)) return true;
    if (PUBLISHER.test(s) || CORPORATE.test(s)) return false;
    const parts = s.split(/\s*(?:[\/,;–&]|\bund\b|\band\b|\s-\s|u\. ?a\.)\s*/).filter(Boolean);
    return parts.length > 0 && parts.filter(p => CITIES.has(p) || CITIES.has(p.split(' ')[0])).length * 2 >= parts.length && words(s).length <= 8;
  }
  function placeShaped(s) {
    const w = words(s.replace(/[\/,;–&()]/g, ' '));
    return w.length > 0 && w.length <= 7 && !/\d/.test(s) && /^\p{Lu}/u.test(w[0]) && w.every(x => /^\p{Lu}/u.test(x) || /^(am|an|der|a\.M\.|a\.|i\.|im|in|bei|on|upon|und|and|u\.a\.|u\.|ob|la|de)$/.test(x));
  }

  // ---------- Namen ----------
  const isInitials = t => /^(?:\p{Lu}\p{Ll}{0,2}\.[\s-]*|\p{Lu}[\s-]+)*(?:\p{Lu}\p{Ll}{0,2}\.|\p{Lu})(?:\s+(?:von|van|de|der|den|zu|du|la))*(?:,?\s*(?:Jr|Sr|II|III)\.?)?$/u.test(t);
  const literal = s => ({ literal: s });

  function natural(t) {
    const w = words(t);
    if (w.length === 1) return { family: w[0], given: '' };
    let i = w.length - 1;
    for (let k = 1; k < w.length - 1; k++) if (PARTICLES.has(w[k])) { i = k; break; }
    return { family: w.slice(i).join(' '), given: w.slice(0, i).join(' ') };
  }

  function parseNames(input) {
    let s = input.replace(new RegExp(`[\\(\\[]\\s*${ROLE}(?:\\s*(?:&|und|and)\\s*(?:Übers|Trans)\\.?)?\\s*[\\)\\]]`, 'gi'), '').replace(new RegExp(`,\\s*(?:Hgg?|Hrsg|eds?)\\.?\\s*$`, 'i'), '');
    let others = false;
    s = s.replace(/[,;\s]*(?:\bet al\b\.?|\bu\. ?a\.|\bund andere\b|\band others\b|\betc\.)\s*/gi, () => { others = true; return ' '; });
    s = s.replace(/[,…\s]*\.{3}\s*|…\s*/g, ', ').replace(/^[\s,;:]+|[\s,;:]+$/g, '');
    const names = [];
    if (!s) return { names, others };
    if (CORPORATE.test(s) && !/;/.test(s) && !/\p{L},\s*\p{Lu}\./u.test(s)) return { names: [literal(trimEnds(s))], others };
    for (const block of s.split(/\s*;\s*|\s*\/\s*/)) {
      for (const chunk of block.split(/\s*,?\s*(?:&|\bund\b|\band\b)\s+/i)) {
        const t = chunk.split(/\s*,\s*/).map(x => x.trim()).filter(Boolean);
        for (let i = 0; i < t.length; i++) {
          const cur = t[i], next = t[i + 1];
          let m;
          if (/^(Jr|Sr|II|III)\.?$/.test(cur) && names.length) { names[names.length - 1].given += ` ${cur}`; continue; }
          if (/^(?:\p{Lu}\p{Ll}?\.[\s-]*)+(?:(?:von|van|de|der|den|du|la|di)\s+)*\p{Lu}[\p{L}'’-]+/u.test(cur) && !isInitials(cur)) {
            m = cur.match(/^((?:\p{Lu}\p{Ll}?\.[\s-]*)+)(.+)$/u);
            const rest = natural('X ' + m[2]);
            const g = rest.given.replace(/^X ?/, '');
            names.push({ family: rest.family, given: (m[1].trim() + (g ? ' ' + g : '')) });
            continue;
          }
          if (next && isInitials(next)) { names.push({ family: cur, given: next }); i++; continue; }
          if ((m = cur.match(/^(\p{Lu}[\p{L}'’\s-]*\p{Ll}) (\p{Lu}{1,3})$/u))) { names.push({ family: m[1], given: m[2].split('').map(c => c + '.').join(' ') }); continue; }
          if (!next) { names.push(words(cur).length > 1 ? natural(cur) : { family: cur, given: '' }); continue; }
          const multi = words(cur).length > 1 && !PARTICLES.has(words(cur)[0].toLowerCase());
          const nextMulti = words(next).length > 1 && !words(next).some(w => PARTICLES.has(w)) && !/\p{Lu}\.$/u.test(next);
          if (multi && nextMulti) { names.push(natural(cur)); continue; }
          names.push({ family: cur, given: next }); i++;
        }
      }
    }
    return { names, others };
  }

  function looksLikeAuthors(p, strict) {
    p = p.trim();
    if (!p || p.length > 500 || /["„“”»«?!]/.test(p) || /\d/.test(p)) return false;
    if (/\p{Ll}{2}\.\s+\p{Lu}/u.test(protect(p))) return false; // Satzgrenze mitten im Namen
    const bare = p.replace(new RegExp(`[\\(\\[]\\s*${ROLE}\\s*[\\)\\]]`, 'gi'), '').trim();
    if (CORPORATE.test(bare) && !/,\s*\p{Lu}\./u.test(bare)) return !strict && words(bare).length <= 12 && /^\p{Lu}/u.test(bare) && !/:/.test(bare);
    if (/:/.test(bare)) return false;
    const { names } = parseNames(bare);
    return names.length > 0 && names.every(n => {
      const all = words(`${n.family} ${n.given}`);
      return words(n.family).length <= 4 && words(n.given).length <= 5 &&
        all.every(w => /^[\p{Lu}'’]/u.test(w) || PARTICLES.has(w) || /^(d'|al-|de')/.test(w)) && (!strict || n.given);
    });
  }

  // ---------- Text in einzelne Angaben zerlegen ----------
  const HEADING = /^(?:\d+\.?\d*\.?\s*)?(?:Literatur(?:verzeichnis|angaben|liste)?|Bibliogra(?:ph|f)(?:ie|y)|References|Works Cited|Quellen(?:verzeichnis|angaben)?|Primär(?:literatur|quellen)|Sekundärliteratur|Internet(?:quellen|verzeichnis)|Online-?quellen|Weiterführende Literatur|Literatur- und Quellenverzeichnis|Monogra(?:ph|f)ien|Aufsätze|Zeitschriften(?:artikel|aufsätze)?|Sammelbände|[A-ZÄÖÜ])\s*:?$/i;
  const NUMBERED = /^\s*(?:\[\d{1,4}\]|\(\d{1,3}\)|\d{1,3}[.)])\s+(?=\S)/;
  const REPEAT = /^(?:[-–—_]{2,}|[–—]|Ders\.|Dies\.|Derselbe|Dieselben?|Idem|Id\.)\s*(?=[\s.,:;(])/;
  const START = /^(?:\p{Lu}[\p{L}'’.-]+(?:\s[\p{L}'’.-]+){0,3},\s*\p{Lu}|\p{Lu}\.\s?(?:\p{Lu}\.\s?)*\p{Lu}\p{Ll}|[^.]{2,80}\(\d{4}|(?:Ders|Dies)\.|[–—_]{2,}|(?:von|van|de)\s\p{Lu})/u;

  function splitEntries(text) {
    const lines = text.replace(/\r\n?/g, '\n').replace(/[\u200b\u200c\ufeff\u00ad]/g, '').replace(/[\u00a0\u2000-\u200a\u202f\t]/g, ' ').normalize('NFC').split('\n').map(l => l.trim());
    const content = lines.filter(l => l && !HEADING.test(l));
    if (!content.length) return [];
    const hasEvidence = l => new RegExp(`\\b${YEAR}|https?:|o\\. ?J\\.|n\\.d\\.`).test(l);
    const numbered = content.filter(l => NUMBERED.test(l)).length >= Math.max(1, content.length * 0.2);
    const maxLen = Math.max(...content.map(l => l.length));
    // Aus PDFs kopierter Text hat harte Umbrüche mitten in der Angabe.
    const wrapped = content.length > 1 && maxLen < 130 && content.filter(hasEvidence).length / content.length < 0.8;
    const out = [];
    let cur = '';
    const flush = () => { if (cur.trim()) out.push(cur.trim()); cur = ''; };
    const add = l => {
      if (/\p{L}-$/u.test(cur) && /^\p{Ll}/u.test(l) && !/^(und|oder|bzw|and)\b/.test(l)) cur = cur.slice(0, -1) + l;
      else if (/https?:\S*[\/\-_=.]$/.test(cur) && /^[\w%?=&\-\/]+/.test(l) && !/^\(/.test(l)) cur += l;
      else cur += (cur ? ' ' : '') + l;
    };
    for (const l of lines) {
      if (!l) { flush(); continue; }
      if (HEADING.test(l)) { flush(); continue; }
      const particle = /^(?:von|van|vom|de|der|den|du|la|di|da|zu|zur)\s[^.:]{2,30},\s\p{Lu}/u.test(l);
      const continuation = !particle && (/^(?:\p{Ll}|https?:|doi|\(?(?:Zugriff|Abgerufen|Accessed|Letzter|Zuletzt))/iu.test(l) && !/^\p{Lu}/u.test(l) || /^(?:https?:|doi:?\s|\(?(?:Zugriff|Abgerufen|Accessed|Letzter Zugriff|Zuletzt))/i.test(l));
      if (NUMBERED.test(l) && numbered) flush();
      else if (numbered) { /* gehört zur laufenden Nummer */ }
      else if (cur && !wrapped && !continuation) flush();
      else if (cur && wrapped && !continuation && (START.test(l) || REPEAT.test(l)) && hasEvidence(cur) && /[.\d)\/\w]$/.test(cur) && !/[,:;&–-]$|\b(?:und|and|In|der|die|das|of|the)$/.test(cur)) flush();
      add(l);
    }
    flush();
    return out.map(e => e.replace(/\s+/g, ' ')).filter(e => /\p{L}{2}/u.test(e));
  }

  // ---------- Bestandteile, die überall stehen können ----------
  function takeCommon(s, f) {
    let m;
    const cut = (re, fn) => { const x = s.match(re); if (x) { fn(x); s = s.slice(0, x.index) + ' ' + s.slice(x.index + x[0].length); } return x; };
    cut(/(?:https?:\/\/(?:dx\.)?doi\.org\/|\bdoi:?\s*)?\b(10\.\d{4,9}\/[^\s"<>]+)/i, x => {
      f.doi = x[1].replace(/[.,;]+$/, '');
      if (f.doi.endsWith(')') && !f.doi.includes('(')) f.doi = f.doi.slice(0, -1);
    });
    cut(new RegExp(`[\\(\\[]?\\s*(?:(?:zuletzt|letzter|letztmals|last|Datum des)\\s+)?(?:Zugriff|Zugegriffen|abgerufen|Abruf|aufgerufen|Aufruf|eingesehen|geprüft|besucht|gesehen|accessed|retrieved|visited|Stand)s?\\s*(?:am|on|vom)?\\s*:?\\s*(${DATE})(?:,?\\s*(?:um\\s*)?\\d{1,2}[:.]\\d{2}(?:\\s*Uhr)?)?\\s*[\\)\\]]?`, 'i'), x => { f.urldate = isoDate(x[1]); });
    cut(/<?\b((?:https?:\/\/|www\.)[^\s<>"]+)>?/i, x => {
      let u = x[1].replace(/[.,;:]+$/, '');
      if (/[)\]]$/.test(u) && !/[(\[]/.test(u)) u = u.replace(/[)\]]+$/, '');
      f.url = /^www/i.test(u) ? 'https://' + u : u;
    });
    if (f.url && !f.urldate) cut(new RegExp(`[\\(\\[]\\s*(${DATE})\\s*[\\)\\]]\\s*\\.?\\s*$`, 'i'), x => { f.urldate = isoDate(x[1]); });
    if (f.url || f.doi) s = s.replace(/[\[(]?\b(?:URL|Online(?: verfügbar)?(?: unter|(?=\s*:))|Verfügbar (?:unter|auf|bei)|Abrufbar unter|Available (?:at|from)|Abgerufen von|Retrieved from|Internet|DOI)\b\s*:?[\])]?\s*(?=[\s,.;)]*(?:$|von|from))/gi, ' ').replace(/[,.]?\s*\b(?:von|from|unter|at)\s*[.:,]?\s*$/i, '.');
    s = s.replace(/\[(?:Online|Internet|Elektronische Ressource|E-?Book)\]/gi, ' ');
    cut(/\bISBN(?:-1[03])?:?\s*([\d][\d\s–-]{8,16}[\dXx])/, x => { f.isbn = x[1].replace(/[\s–]/g, '-'); });
    cut(/\be?ISSN:?\s*(\d{4}-\d{3}[\dXx])/, x => { f.issn = x[1]; });
    cut(/[\(\[](?:Original(?:arbeit|ausgabe|werk)?\s*(?:erschienen|veröffentlicht|publiziert|work published|published)?|Orig\.|Erstausgabe|zuerst)\s*:?\s*(\d{4})[\)\]]/i, x => { f.origdate = x[1]; });
    // Gesamtseitenzahl ("245 S.") ist keine Seitenangabe
    cut(/[,.]?\s*\b(\d{2,4})\s(?:S\.|Seiten|pages|pp\.)(?=\s*(?:$|[.,;(]))/, x => { f.pagetotal = x[1]; });
    const P = '[A-Za-z]?\\d+[a-z]?';
    cut(new RegExp(`[,;:]?\\s*[\\(\\[]?(?:hier\\s+)?\\b(?:S\\.|Seiten?|pp?\\.|pages?)\\s*(${P}(?:\\s*[-–—]{1,2}\\s*${P}|\\s*ff?\\.?)?|[ivxlc]+\\s*[-–—]\\s*[ivxlc]+)(?![\\d])\\s*[\\)\\]]?`), x => { f.pages = x[1].replace(/\s*[-–—]+\s*/, '--').replace(/\.$/, '').trim(); });
    return tidy(s);
  }

  function takeEdition(s, f) {
    const re = /[\(,]?\s*(\d{1,2})(?:\.,?|st|nd|rd|th|te)\s*(?:,\s*)?((?:[\p{L}]+\.?,?\s+){0,5}?)(?:Aufl(?:age|\.)?|Ausg(?:abe|\.)|[Ee]d(?:ition|n)?\b\.?)(?=[\s,.;:)]|$)\s*\)?/u;
    const m = s.match(re);
    if (!m) return s;
    f.edition = m[1];
    return s.slice(0, m.index) + (m.index ? '. ' : '') + s.slice(m.index + m[0].length).replace(/^[\s.,;:]+/, '');
  }

  function takePeople(s, f) {
    const NAME = "(\\p{Lu}[^,.;:()]*?(?:\\p{Lu}\\.[^,.;:()]*?)*)";
    s = s.replace(new RegExp(`[\\(,.]?\\s*(?:Aus dem [\\p{L}\\s.]+? (?:übersetzt )?von|[Üü]bers(?:etzt|\\.)?\\s*(?:v\\.|von|und eingeleitet von)|[Tt]rans(?:lated|\\.)\\s*(?:by)?)\\s+${NAME}(?=[.,;)]|$)\\)?`, 'u'), (all, n) => { f.translator = parseNames(n).names; return all.trim()[0] === ',' ? ', ' : '. '; });
    s = s.replace(/[\(]([^()]{3,60}),\s*(?:Übers|Trans)\.?\)/, (_, n) => { f.translator = parseNames(n).names; return ''; });
    s = s.replace(new RegExp(`[\\(,.]?\\s*(?:[Hh](?:g|rsg)\\.|[Hh]erausgegeben|[Ee]dited|[Ee]ds?\\.)\\s*(?:v\\.|von|by)?\\s+${NAME}(?=[.,;)]|$)\\)?`, 'u'), (all, n) => {
      if (f.editor && f.editor.length || !looksLikeAuthors(n)) return all;
      f.editor = parseNames(n).names; return all.trim()[0] === ',' ? ', ' : '. ';
    });
    return tidy(s);
  }

  // "(= edition suhrkamp 1722)". Läuft vor takeYear, sonst gilt die Reihennummer als Jahr.
  function takeSeries(s, f) {
    return s.replace(/[\(\[]\s*(?:=\s*([^()\[\]]+)|((?:edition|suhrkamp|stw|utb|rororo|dtv|reclam|universal-bibliothek|schriftenreihe)\b[^()\[\]]*\s\d+))\s*[\)\]](\.?)/i, (_, a, b, dot) => {
      const x = a || b;
      const m = x.match(/^(.*?)[\s,;:]*(?:Bd\.|Band|Vol\.|Nr\.)?\s*(\d+)\s*$/);
      f.series = trimEnds(m ? m[1] : x);
      if (m) f.number = m[2];
      return dot;
    });
  }

  // "2 Bde.", "in drei Bänden" ist der Umfang, nicht Teil von Titel oder Verlag.
  // Nur nach Satzzeichen, damit "Roman in vier Bänden" und "Zwei Bände Lyrik" heil bleiben.
  const COUNT = { zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, two: 2, three: 3, four: 4 };
  function takeVolumes(s, f) {
    return s.replace(/(?:[,.]\s*\(?|\()\s*(?:in\s+)?(\d{1,2}|zwei|drei|vier|fünf|sechs|two|three|four)\s+(?:Teil)?(?:Bde\b\.?|Bänden?\b|vols\b\.?|volumes\b)\)?(?=\s*(?:$|[.,;:(]|\p{L}))/iu, (all, n) => {
      f.volumes = String(COUNT[n.toLowerCase()] || n);
      return all.trim()[0] === ',' ? ',' : '.';
    });
  }

  // "Titel. Untertitel. Ort: Verlag" -> Titel + Verlagsangaben
  function splitBook(s, f, { authorDate = false, titleKey = 'title', quoted = false } = {}) {
    s = takeVolumes(takePeople(takeEdition(s, f), f), f);
    s = s.replace(/[,.]?\s*\b(?:Bd|Band|Vol|Volume)\.?\s*(\d+|[IVX]+)\b/, (_, v) => { f.volume = v; return ''; });
    s = trimEnds(tidy(s).replace(/([^.])\.\s*$/, '$1'));
    let segs = sentences(s), m;
    const setPub = p => { p = trimEnds(p); if (p) f.publisher = p; };
    const take = () => {
      if (!segs.length) return;
      const last = segs[segs.length - 1].replace(/^\((.*)\)$/, '$1');
      const only = segs.length === 1 && !quoted;
      if (!only && (m = last.match(/^([^:]{2,80}):\s*(.+)$/)) && placeShaped(m[1]) && (isPlace(m[1]) || PUBLISHER.test(m[2]) || words(m[2]).length <= 5)) { f.address = trimEnds(m[1]); setPub(m[2]); segs.pop(); return; }
      if ((m = last.match(/^(.*?)[,.(]\s*([^,:]{2,60}(?:,\s*[A-Z]{2}(?:, USA)?)?):\s*([^:]+?)\)?$/)) && placeShaped(m[2]) && isPlace(m[2])) { f.address = m[2].trim(); setPub(m[3]); segs[segs.length - 1] = m[1]; return; }
      if ((m = last.match(/^(?:(.*),\s*)?([^,]{2,60}),\s*([^,]{2,60})$/)) && isPlace(m[3]) && (!only || m[1]) && (PUBLISHER.test(m[2]) || words(m[2]).length <= 3 && !/(?:^|\s)(?:der|die|das|des|und|of|the|and|in|zur|zum)\s/i.test(m[2]))) { f.address = m[3].trim(); setPub(m[2]); if (m[1]) segs[segs.length - 1] = m[1]; else segs.pop(); return; }
      if (!only && isPlace(last) && isPlace(last.split(',')[0])) { f.address = last; segs.pop(); return; }
      if ((m = last.match(/^(.+),\s*([^,]{2,60})$/)) && (isPlace(m[2]) || (PUBLISHER.test(m[2]) && words(m[2]).length <= 6))) {
        if (isPlace(m[2])) f.address = m[2]; else setPub(m[2]);
        const rest = m[1];
        if (!only && PUBLISHER.test(rest) && !f.publisher && words(rest).length <= 6) { setPub(rest); segs.pop(); } else segs[segs.length - 1] = rest;
        return;
      }
      if (!only && words(last).length <= 7 && (PUBLISHER.test(last) || authorDate && words(last).length <= 5)) { setPub(last); segs.pop(); }
    };
    take();
    f[titleKey] = trimEnds(segs.join(' ').replace(/\s*[\[(](?:Buch|Book|Film|Video|Blog(?:post|beitrag)?)[\])]/i, ''));
  }

  function takeQuoted(s) {
    const pairs = [['„', '[“”"]'], ['“', '”'], ['»', '«'], ['«', '»'], ['"', '"'], ['‚', '[‘’]'], ['‘', '’'], ["'", "'"]];
    for (const [o, c] of pairs) {
      if (!s.startsWith(o)) continue;
      const m = s.match(new RegExp(`^${o}(.+?[.,?!]?)${c}(?=\\s*(?:[.,:;(]|\\p{Lu}|in\\b|$))\\s*[.,:;]?\\s*`, 'u'));
      if (m) return { title: m[1].replace(/[.,]$/, '').trim(), rest: s.slice(m[0].length) };
    }
    return null;
  }

  // Zeitschriftenteil: Name, Band, Heft, Seiten
  function parseJournal(s, f) {
    const g = {}; let idx = -1, m;
    const at = x => { if (idx < 0 || x.index < idx) idx = x.index; };
    const N = '\\d+(?:\\s?[\\/–-]\\s?\\d+)?';
    if ((m = s.match(new RegExp(`(${YEAR})[^;]{0,8};\\s*(\\d+)(?:\\(([^)]+)\\))?(?::\\s*([\\w]+(?:[-–]\\w+)?))?`)))) { at(m); f.year = f.year || m[1]; g.volume = m[2]; if (m[3]) g.number = m[3]; if (m[4]) g.pages = m[4]; }
    else {
      if ((m = s.match(/\b(?:Jg|Jahrg|Jahrgang|vol|Vol|Volume|Bd|Band)\.?\s*(\d+|[IVXLC]+)\b/)) || (m = s.match(/\b(\d+)\.?\s*(?:Jg|Jahrgang)\b\.?/))) { at(m); g.volume = m[1]; }
      if (!g.volume && (m = s.match(/\s(\d{1,4}),?\s*(?=(?:no|No|Nr|H|Heft|issue|Issue)\b\.?\s*\d)/))) { at(m); g.volume = m[1]; }
      if ((m = s.match(new RegExp(`\\b(?:Nr|No|no|H|Heft|Hft|Issue|issue|Ausgabe|Iss|iss)\\.?\\s*(${N})`)))) { at(m); g.number = m[1]; }
      if ((m = s.match(/(\d+)\s*\((\d{1,3}(?:\s?[\/–-]\s?\d+)?|[^()\d]{0,12}\d{1,3})\)/))) { at(m); g.volume = g.volume || m[1]; g.number = g.number || m[2]; }
      else if ((m = s.match(new RegExp(`(?:^|[\\s,])(\\d{1,3})(?:[.\\/,]\\s?(\\d{1,2}(?:[–-]\\d+)?))?\\s*[,.]?\\s*\\(${YEAR}\\)`)))) { at(m); g.volume = g.volume || m[1]; if (m[2]) g.number = g.number || m[2]; }
      else if (!g.volume && (m = s.match(new RegExp(`(?:^|[\\s,])(\\d{1,2})\\s?[\\/.]\\s?(${YEAR})\\b`)))) { at(m); g.number = g.number || m[1]; f.year = f.year || m[2]; }
      else if (!g.volume && (m = s.match(/[\p{L}.)],?\s(\d{1,4})\s*(?:[,:.]|$)/u)) && !new RegExp(`^${YEAR}$`).test(m[1])) { m.index += 1; at(m); g.volume = m[1]; }
    }
    if (idx < 0) return null;
    if (!f.pages && !g.pages && (m = s.slice(idx).match(/[,:]\s*(e?\d+\s*[-–—]\s*e?\d+|e\d+)\b/))) g.pages = m[1];
    if (!f.pages && !g.pages && (m = s.slice(idx).match(/(?:\)|\d)\s*[,:]\s*(\d{1,5})\s*\.?$/)) && m[1] !== g.volume && m[1] !== f.year) g.pages = m[1];
    g.name = trimEnds(s.slice(0, idx).replace(/[(\s,]+$/, ''));
    if (g.pages) g.pages = g.pages.replace(/\s*[-–—]\s*/, '--');
    if (g.number) g.number = g.number.replace(/\s/g, '');
    return g;
  }
  function applyJournal(g, f) { for (const k of ['volume', 'number', 'pages']) if (g[k]) f[k] = f[k] || g[k]; }

  function takeYear(s, f) {
    if (f.year) return s;
    const re = new RegExp(`[\\(\\[]?\\b(${YEAR})(?:[a-z]\\b)?(?:\\/\\d{2,4})?\\b[\\)\\]]?`, 'g');
    const all = [...s.matchAll(re)].filter(m => !/[-–]\s*$/.test(s.slice(0, m.index)) && !/^\s*[-–]\s*\d/.test(s.slice(m.index + m[0].length)));
    if (!all.length) return s;
    const m = all[all.length - 1];
    if (all.length === 1 && m.index < 3 && s.length > 12) return s; // Titel wie "1984"
    f.year = m[1];
    return tidy(s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length));
  }

  // "Pflegeberufegesetz vom 17. Juli 2017 (BGBl. I S. 2581), zuletzt geändert ..."
  function parseLaw(raw) {
    const s = raw.replace(NUMBERED, '').trim();
    const m = /\bR?GBl\b|\bBGBl\b|\bGVBl\b/.test(s) && s.match(new RegExp(`^([^:]{3,250}?),?\\s+((?:in der Fassung[^,(]*?\\s)?vom\\s+(${DATE}).*)$`, 'i'));
    const iso = m && isoDate(m[3]);
    if (!iso) return null;
    return { type: 'misc', fields: { title: m[1], year: iso.slice(0, 4), month: String(+iso.slice(5, 7)), day: String(+iso.slice(8)), note: trimEnds(m[2]) }, raw };
  }

  // ---------- Eine Angabe ----------
  function parseEntry(raw, prev) {
    const law = parseLaw(raw);
    if (law) return law;
    const f = {}; let type = '', m, authorDate = false;
    let s = raw.replace(/\s+/g, ' ').replace(NUMBERED, '').replace(/^[•▪◦*·]\s*|^[-–]\s+(?=\p{Lu})/u, '').trim();
    s = tidy(takeSeries(takeCommon(s, f), f));
    // APA nennt Rollen vor dem Jahr: "Brown, B. (Host). (2020)"
    s = s.replace(/\s*\((?:Hosts?|Moderation|Regie|Regisseur(?:in)?|(?:Executive )?Producers?|Directors?|Writers?)\)\.?(?=\s*\()/i, '');

    // Wer?
    let who = null, rest = s;
    if ((m = s.match(REPEAT)) && prev && prev.length) {
      who = ''; f.author = prev; rest = s.slice(m[0].length).trim();
      rest = rest.replace(new RegExp(`^[\\(\\[]${ROLE}[\\)\\]]`, 'i'), () => { f.editor = f.author; delete f.author; return ''; }).trim();
      if ((m = rest.match(new RegExp(`^[.,:]?\\s*\\(?(${YEAR})[a-z]?\\)?\\s*[.:,]\\s*(.+)$`)))) { f.year = m[1]; rest = m[2]; authorDate = true; }
      rest = rest.replace(/^[.,:;\s]+/, '');
    } else {
      // "Benjamin, Walter 2010 [1935]: ..." und "(2010 [1935])" – Ausgabe und Ersterscheinung
      if ((m = s.match(new RegExp(`^([^"„“»:]{2,300}?)[,.]?\\s+\\(?(${YEAR})[a-z]?\\s*\\[(${YEAR})\\]\\)?\\s*[.:,]\\s*(.+)$`))) && looksLikeAuthors(m[1])) {
        who = m[1]; f.year = m[2]; f.origdate = m[3]; rest = m[4]; authorDate = true;
      } else if ((m = s.match(new RegExp(`^(.{2,500}?)[\\s,.]*[\\(\\[](${YEAR}|o\\. ?J\\.|n\\.d\\.|im Druck|in press)([a-z])?(?:\\s*[\\/,\\[][^)]*)?[\\)\\]]\\s*[.:,]?\\s*(.*)$`))) && m[4] && (looksLikeAuthors(m[1]) || words(m[1]).length <= 6 && !/["„“»:.]/.test(m[1]) && !/^\s*$/.test(m[4]) && !/^[:,]?\s*(?:S\.|pp|\d)/.test(m[4]))) {
        who = m[1]; rest = m[4]; authorDate = true;
        if (/^\d/.test(m[2])) f.year = m[2];
        const d = s.slice(m[1].length).match(new RegExp(`\\(${YEAR},\\s*(${MON})`));
        if (d) f.month = MONTHS[d[1].slice(0, 3).toLowerCase()];
      } else if ((m = s.match(new RegExp(`^([^"„“»:]{2,300}?)[,.]?\\s+(${YEAR})[a-z]?\\s*[.:,]\\s+(.*)$`))) && /\p{L}{3}/u.test(m[3]) && !(new RegExp(`${YEAR}\\W*$`).test(m[3]) && sentences(m[3]).length < 2) && looksLikeAuthors(m[1])) {
        who = m[1]; f.year = m[2]; rest = m[3]; authorDate = true;
      } else if ((m = s.match(/^([^:"„“»]{2,400}?)\s*:\s+(.+)$/)) && looksLikeAuthors(m[1])) {
        who = m[1]; rest = m[2];
      } else if ((m = s.match(/^([^"„“»:]{3,400}?)[,.:]?\s+(["„“»'‘].+)$/)) && looksLikeAuthors(m[1])) {
        who = m[1]; rest = m[2];
      } else {
        // "Nachname, Vorname. Titel." – erster Punkt, der nicht zu einem Initial gehört
        const seg = protect(s).match(/^(.{3,400}?)\.\s+(?=[\p{Lu}\d„"“»])(.+)$/u);
        const a = seg && unprotect(seg[1]);
        const vanc = s.match(/^((?:\p{Lu}[\p{L}'’ -]*\p{Ll} \p{Lu}{1,3})(?:, (?:\p{Lu}[\p{L}'’ -]*\p{Ll} \p{Lu}{1,3}|et al))*)\.\s+(.+)$/u);
        const mid = s.match(/^(\p{Lu}[^,.:"„“»]{1,40}, (?:\p{Lu}\p{Ll}[\p{L}-]* )*(?:\p{Lu}\.[ -]?)+) (\p{Lu}\p{L}+.*|\p{Lu} \p{L}.*)$/u) || s.match(/^(\p{Lu}[^,.:"„“»]{1,40}, (?:\p{Lu}\p{Ll}[\p{L}-]* )*(?:\p{Lu}\. ?)+)(\p{Lu}\p{L}+ ?.*)$/u);
        if (vanc) { who = vanc[1]; rest = vanc[2]; }
        else if (mid && looksLikeAuthors(mid[1])) { who = mid[1]; rest = mid[2]; }
        else if (seg && (/,/.test(a) || /\s\p{Lu}{1,3}$/u.test(a) || CORPORATE.test(a)) && looksLikeAuthors(a)) { who = a; rest = unprotect(seg[2]); }
        else if ((m = s.match(/^((?:\p{Lu}\p{Ll}?\.[\s-]?)+[\p{L}'’ -]+?(?:(?:,| und| and| &)\s+(?:and |und |& )?(?:\p{Lu}\p{Ll}?\.[\s-]?)+[\p{L}'’-]+)*),\s+(.+)$/u)) && looksLikeAuthors(m[1])) { who = m[1]; rest = m[2]; }
        else if ((m = s.match(/^(\p{Lu}[\p{L}'’-]+, (?:\p{Lu}[\p{L}-]*\.?\s?){1,3}), (\p{Lu}[^,]*\p{Ll}.+)$/u)) && looksLikeAuthors(m[1])) { who = m[1]; rest = m[2]; }
        else if ((m = protect(s).match(/^(\p{Lu}[^,.:"„“»]{1,40},\s(?:\p{Lu}[\p{L}-]*\u0001?[\s-]?)+)\s+(\p{Lu}\p{Ll}.+)$/u)) && /\u0001\s*$/.test(m[1]) && looksLikeAuthors(unprotect(m[1]))) { who = unprotect(m[1]); rest = unprotect(m[2]); }
      }
            if (!who && (m = s.match(/^(\p{Lu}\p{L}+) (\p{Lu}\p{L}+), (.+)$/u)) && VORNAMEN.has(m[1])) { who = m[1] + ' ' + m[2]; rest = m[3]; }
      if (who) {
        const { names, others } = parseNames(who);
        if (others) names.push({ literal: 'others', others: true });
        if (new RegExp(`[\\(\\[,]\\s*${ROLE}\\s*(?:[\\)\\]]|$)`, 'i').test(who)) f.editor = names; else f.author = names;
      }
    }
    rest = rest.replace(new RegExp(`^[\\(\\[]${ROLE}[\\)\\]]\\s*[.:,]?\\s*`, 'i'), () => { if (f.author) { f.editor = f.author; delete f.author; } return ''; });

    // "o. O.", "o. O. u. J.", "o. O., o. J." – ohne Ort, ohne Jahr
    rest = tidy(rest.replace(/(^|[\s,(\[])o\. ?O\.(?:,?\s*(?:u\.|und)?\s*(?:o\. ?)?J\.)?[)\]]?/g, '$1'));

    // Hochschulschrift?
    const thesis = rest.match(/[\s,.(\[](Dissertation|Diss\.?|Doktorarbeit|Doctoral (?:dissertation|thesis)|Ph\.?D\.?(?: thesis| dissertation)?|Habilitation(?:sschrift)?|Master(?:arbeit|thesis|'s thesis|’s thesis)|Bachelor(?:arbeit|thesis)|Diplomarbeit|Magisterarbeit)(?=[\s,.:;)\]]|$)/);
    const quoted = takeQuoted(rest);

    // In: ...
    let head, box = null;
    const inRe = /(?:^|[.?!:,;)“”"«]\s*|\s[–-]\s)(?:In:|in:|In(?=\s+\p{Lu}))\s*(.+)$/u;
    if (quoted) {
      head = quoted.title; box = quoted.rest.replace(/^(?:In|in):?\s+/, '');
      f._in = /^(?:In|in)\b/.test(quoted.rest);
    } else if ((m = rest.match(inRe)) && m.index > 0) {
      const keep = rest[m.index];
      head = rest.slice(0, m.index) + (/[?!)“”"«]/.test(keep) ? keep : ''); box = m[1]; f._in = true;
    }

    if (thesis && thesis.index > 0) {
      type = /^(?:Master|Bachelor|Diplom|Magister)/.test(thesis[1]) ? 'mastersthesis' : 'phdthesis';
      let tail = rest.slice(thesis.index + thesis[0].length);
      const before = quoted ? quoted.title : rest.slice(0, thesis.index);
      tail = trimEnds(takeYear(tail, f).replace(/^[\s\])(,.:;]+/, '').replace(/[\])(]/g, ''));
      const place = tail.match(/^(.*?),\s*([^,]+)$/);
      if (place && isPlace(place[2])) { f.school = place[1]; f.address = place[2]; } else if (tail) f.school = tail;
      f.title = trimEnds(before.replace(/[\s(\[]*(?:Unveröffentlichte|Unpublished|Unveröff\.)?$/i, ''));
      if (type === 'mastersthesis' && !/^Master/.test(thesis[1])) f.type = thesis[1];
    } else if (box !== null && (box || quoted)) {
      f.title = trimEnds(head);
      parseContainer(box);
    } else {
      // Kein "In": Zeitschriftenartikel ohne Einleitung (APA, Vancouver) oder Buch
      const g = parseJournal(rest, f);
      const strong = g && (new RegExp(`\\d\\s*\\([^)]*\\d+\\)|;\\s*\\d+[(:]|(?:Jg|Vol|vol|Nr|No|no|Heft|H)\\b`).test(rest) || g.pages || f.pages);
      const seg = g && strong ? sentences(g.name) : [];
      if (seg.length > 1 && !(authorDate && PUBLISHER.test(seg[seg.length - 1]) && !g.number)) {
        type = 'article'; f.journal = trimEnds(seg.pop().replace(/\s*\.$/, '')); f.title = trimEnds(seg.join(' ')); applyJournal(g, f); takeYear(rest.slice(g.name.length), f);
      } else {
        const d = !authorDate && rest.match(new RegExp(`[,.]?\\s*\\(?(${DATE})\\)?`, 'i'));
        if (d && isoDate(d[1])) { const iso = isoDate(d[1]); f.year = iso.slice(0, 4); f.month = +iso.slice(5, 7); rest = rest.replace(d[0], ' '); }
        rest = takeYear(rest, f);
        if (f.url && !/[^.:]{2,60}:\s*[^:]+$/.test(sentences(rest).pop() || '')) {
          const segs = sentences(rest);
          if (segs.length > 1 && words(segs[segs.length - 1]).length <= 6 && !PUBLISHER.test(segs[segs.length - 1])) f.organization = trimEnds(segs.pop());
          f.title = trimEnds(segs.join(' '));
          if (!f.organization && PUBLISHER.test(f.title)) splitBook(f.title, f, { authorDate });
        } else splitBook(rest, f, { authorDate });
        type = f.publisher || f.address || f.edition || f.isbn ? 'book' : f.url ? 'online' : (f.editor || f.author && f.year) ? 'book' : 'misc';
        if (type === 'online' && f.doi && !f.url) type = 'misc';
      }
    }

    function parseContainer(c) {
      const conf = /\b(Proceedings|Proc|Tagungsband|Konferenz|Conference|Symposium|Workshop)\b/i.test(c);
      let mm, own = false;
      const ed = c.match(new RegExp(`^(.{2,300}?)\\s*[\\(\\[]\\s*${ROLE}\\s*[\\)\\]]\\s*[:,.]?\\s*(.+)$`, 'i')) || c.match(/^(.{2,300}?),\s*(?:Hgg?|Hrsg|eds?)\.?\s*[:,]\s*(.+)$/i);
      if (ed && looksLikeAuthors(ed[1])) { own = true; if (f.editor && !f.author) f.author = f.editor; const e = parseNames(ed[1]); f.editor = e.names; if (e.others) f.editor.push({ literal: 'others', others: true }); c = ed[2]; }
      else if (/^(?:Ders|Dies)\.\s*(?:\([^)]*\))?\s*[:,]/i.test(c)) { if (/^\S+\s*\(/.test(c)) f.editor = f.author; else f.bookauthor = f.author; c = c.replace(/^(?:Ders|Dies)\.\s*(?:\([^)]*\))?\s*[:,]\s*/i, ''); }
      else if ((mm = c.match(/^([^:]{3,120}?):\s+(.+)$/)) && /,/.test(mm[1]) && looksLikeAuthors(mm[1], true) && !isPlace(mm[1])) { f.bookauthor = parseNames(mm[1]).names; c = mm[2]; }
      const byline = /\b(?:edited by|hg\. v|hrsg\. v|herausgegeben von)/i.test(c);
      const dated = c.match(new RegExp(`[,.]?\\s*\\(?(?:Nr\\.\\s*(\\d+)[^,]*,\\s*)?(?:vom\\s+)?(${DATE})\\)?`, 'i'));
      if (!own && !byline && !conf && dated && isoDate(dated[2])) {
        const iso = isoDate(dated[2]);
        f.year = iso.slice(0, 4); f.month = +iso.slice(5, 7); f.day = +iso.slice(8);
        if (dated[1]) f.number = dated[1];
        type = 'article'; f.journal = trimEnds(c.slice(0, dated.index)); return;
      }
      const g = !own && !byline && !f.bookauthor ? parseJournal(c, f) : null;
      const placePub = sentences(c).some((x, i) => i > 0 && (mm = x.match(/^([^:]{2,60}):\s*(.+)$/)) && isPlace(mm[1]));
      if (g && g.name && !placePub && !conf && sentences(g.name).length <= 2 && !PUBLISHER.test(g.name)) {
        type = 'article'; f.journal = g.name; applyJournal(g, f); takeYear(c.slice(g.name.length), f); return;
      }
      if (!g && !f.editor && !byline && !conf && !placePub && !f._in && f.url) {
        c = takeYear(c, f); type = 'online'; f.organization = trimEnds(c.replace(/[()]/g, '')); return;
      }
      if (!f.pages) c = c.replace(/[,:]\s*((?:\d+|[ivxlc]+)\s*[–-]\s*(?:\d+|[ivxlc]+))(?=\s*(?:[.,]|$))/, (_, x) => { f.pages = x.replace(/\s*[–-]\s*/, '--'); return ''; });
      c = takeYear(c, f);
      if (quoted && !f._in && !byline && !conf && !f.pages && !f.editor) {
        const segs = trimEnds(c);
        if (!segs) { type = f.url ? 'online' : 'misc'; return; }
        splitBook(segs, f, { authorDate: true, titleKey: '_t', quoted: true });
        if (f._t) f.organization = f._t; type = f.publisher || f.address ? 'book' : f.url ? 'online' : 'misc'; return;
      }
      splitBook(c, f, { authorDate, titleKey: 'booktitle' });
      if (!f.publisher && !f.address && !f.editor && !conf && !f.bookauthor && !f.translator && (f.pages || quoted) && words(f.booktitle).length <= 7) {
        if (f.url && !f.pages) { type = 'online'; f.organization = f.booktitle; delete f.booktitle; return; }
        type = 'article'; f.journal = f.booktitle; delete f.booktitle; return; }
      type = conf ? 'inproceedings' : 'incollection';
    }

    // "Kant (1785): … Hamburg: Meiner 1999" – zitierte Ausgabe und Erstausgabe
    for (const k of ['publisher', 'address']) if (f[k] && f.year && (m = f[k].match(new RegExp(`^(.+?),?\\s+(${YEAR})$`)))) {
      f[k] = m[1]; if (+m[2] > +f.year) { f.origdate = f.origdate || f.year; f.year = m[2]; }
    }
    if (f.address) f.address = f.address.replace(/(a\. ?M|\/M|i\. ?Br|Mass)$/, '$1.');
    if (type === 'phdthesis' && f.publisher) delete f.publisher;
    for (const k of Object.keys(f)) if (k[0] === '_' || f[k] === '' || f[k] == null || Array.isArray(f[k]) && !f[k].length) delete f[k];
    for (const k of ['title', 'booktitle', 'journal']) if (f[k]) {
      const q = takeQuoted(f[k]); // ganz in Anführungszeichen
      if (q && !q.rest) f[k] = q.title;
    }
    const entry = { type: type || 'misc', fields: {}, raw };
    for (const [k, v] of Object.entries(f)) entry.fields[k] = Array.isArray(v) ? formatNames(v) : String(v);
    entry._people = f.author || f.editor || null;
    return entry;
  }

  function formatNames(list) {
    list = list.map(n => n.given ? { ...n, given: n.given.replace(/(^|[\s.-])(\p{Lu})$/u, '$1$2.') } : n);
    return list.map(n => n.others ? 'others' : n.literal ? `{${n.literal}}` : n.given ? `${n.family}, ${n.given}` : /\s/.test(n.family) ? `{${n.family}}` : n.family).join(' and ');
  }

  // ---------- Prüfen ----------
  const REQUIRED = {
    article: [['author', 'editor'], ['title'], ['journal'], ['year']], book: [['author', 'editor'], ['title'], ['year'], ['publisher', 'address']],
    incollection: [['author'], ['title'], ['booktitle'], ['year']], inproceedings: [['author'], ['title'], ['booktitle'], ['year']],
    phdthesis: [['author'], ['title'], ['school'], ['year']], mastersthesis: [['author'], ['title'], ['school'], ['year']],
    online: [['title'], ['url']], misc: [['title'], ['year']]
  };
  const LABELS = { author: 'Autor', editor: 'Herausgeber', title: 'Titel', booktitle: 'Buchtitel', journal: 'Zeitschrift', year: 'Jahr', month: 'Monat', day: 'Tag', volume: 'Band', volumes: 'Anzahl Bände', number: 'Heft/Nummer', pages: 'Seiten', publisher: 'Verlag', address: 'Ort', edition: 'Auflage', series: 'Reihe', school: 'Hochschule', organization: 'Website/Organisation', translator: 'Übersetzer', bookauthor: 'Autor des Buchs', origdate: 'Ersterscheinung', type: 'Art der Arbeit', pagetotal: 'Seitenzahl gesamt', doi: 'DOI', isbn: 'ISBN', issn: 'ISSN', url: 'URL', urldate: 'Abgerufen am', note: 'Notiz' };
  const TYPES = { book: 'Buch', article: 'Artikel', incollection: 'Beitrag im Sammelband', inproceedings: 'Tagungsbeitrag', phdthesis: 'Dissertation', mastersthesis: 'Abschlussarbeit', online: 'Website', misc: 'Sonstiges' };
  const NOISE = new Set(('hrsg herausgegeben edited editor editors verlag auflage aufl seiten band heft jahrgang nummer pages online verfügbar unter abgerufen zugriff zuletzt letzter zugegriffen accessed retrieved available from  übers trans masterarbeit bachelorarbeit diplomarbeit masterthesis französischen englischen amerikanischen italienischen spanischen deutschen ' +
    'aufgerufen eingesehen abrufbar https http doi isbn issn ders dies edition isuue volume issue original erschienen work published aus dem übersetzt translated engl franz und and dissertation diss januar februar märz april juni juli august september oktober november dezember january february march june july october december erweiterte überarbeitete aktualisierte durchgesehene unveränderte neubearbeitete vollständig ergänzte korrigierte bände bänden teilbände teilbänden vols volumes zwei drei vier fünf sechs three four host hosts moderation regie producer director').split(' '));

  function check(entry) {
    const issues = [], f = entry.fields;
    for (const alt of REQUIRED[entry.type] || []) if (!alt.some(k => f[k])) issues.push(`${alt.map(k => LABELS[k]).join(' oder ')} fehlt`);
    if (entry.raw) {
      const hay = Object.values(f).join(' ').toLowerCase();
      const src = entry.raw.replace(/https?:\S+|www\.\S+|10\.\d{4,}\/\S+/g, ' ');
      const lost = [...new Set(src.match(/\p{L}{4,}/gu) || [])].filter(w => !NOISE.has(w.toLowerCase()) && !/^(überarb|erw|aktual|durchges|unveränd|neubearb|vollst)/i.test(w) && !hay.includes(w.toLowerCase()));
      if (lost.length) issues.push(`Nicht zugeordnet: ${lost.slice(0, 5).join(', ')}${lost.length > 5 ? ' …' : ''}`);
    }
    // Jahreszahlen oder halbe Klammern gehören hier nie hin: Dann wurde etwas falsch getrennt.
    for (const k of ['author', 'editor', 'publisher', 'address']) if (f[k] && (/\d{4}/.test(f[k]) || f[k].split('(').length !== f[k].split(')').length)) issues.push(`${LABELS[k]} prüfen`);
    if (f.title && f.title.length > 260) issues.push('Titel ungewöhnlich lang');
    return issues;
  }
  // Vorschlag für "Vorname Nachname, Titel": wird erst per Klick übernommen
  function guessAuthor(entry) {
    const f = entry.fields;
    if (f.author || f.editor || !f.title) return null;
    const m = f.title.match(/^(\p{Lu}\p{L}+) (\p{Lu}\p{L}+), (.+)$/u);
    return m ? { author: m[2] + ', ' + m[1], title: m[3] } : null;
  }
  // ---------- BibTeX ----------
  const ORDER = Object.keys(LABELS);
  function escapeTex(v, k) {
    if (['url', 'doi', 'isbn', 'issn', 'urldate'].includes(k)) return v.replace(/[{}\\]/g, c => encodeURIComponent(c));
    const names = ['author', 'editor', 'translator', 'bookauthor'].includes(k);
    v = v.replace(/\\/g, '\u0002').replace(/([&%$#_])/g, '\\$1');
    // Klammern bleiben nur stehen, wenn sie paarig sind – sonst wäre die Datei defekt.
    let depth = 0, ok = true;
    for (const c of v) { if (c === '{') depth++; if (c === '}' && --depth < 0) ok = false; }
    if (!ok || depth) v = v.replace(/[{}]/g, names ? '' : '\\$&');
    return v.replace(/~/g, '\\textasciitilde{}').replace(/\^/g, '\\textasciicircum{}').replace(/\u0002/g, '\\textbackslash{}');
  }
  function makeKey(e) {
    const f = e.fields, who = (f.author || f.editor || '').split(' and ')[0].replace(/[{}]/g, '').replace(/^(?:The|Der|Die|Das) (?=\S+ )/, '');
    const fam = who.includes(',') ? who.split(',')[0] : words(who)[0] || '';
    const word = words(f.title || '').map(w => deburr(w).replace(/[^A-Za-z0-9]/g, '')).find(w => w.length > 3 && !/^(eine[rnms]?|the|from|with|ueber|oder|zur|zum|einfuehrung|this|that|what)$/i.test(w)) || '';
    const name = deburr(fam).replace(/[^A-Za-z0-9]/g, '');
    return (name ? name + (f.year || '') + word : (word || 'eintrag') + (f.year || '')).toLowerCase();
  }
  function assignKeys(entries) {
    const seen = new Set();
    for (const e of entries) {
      const base = (e.customKey || makeKey(e)).replace(/[\s{},"#%\\~'()=]/g, '') || 'eintrag';
      let k = base, n = 1;
      while (seen.has(k.toLowerCase())) k = base + (n <= 25 ? String.fromCharCode(97 + n++) : n++);
      seen.add(k.toLowerCase()); e.key = k;
    }
    return entries;
  }
  function toBib(entries) {
    return entries.map(e => {
      const rows = ORDER.filter(k => e.fields[k]).map(k => `  ${k.padEnd(12)} = {${escapeTex(e.fields[k], k)}}`);
      return `@${e.type}{${e.key},\n${rows.join(',\n')}\n}`;
    }).join('\n\n') + (entries.length ? '\n' : '');
  }

  function parse(text) {
    let prev = null;
    return assignKeys(splitEntries(text).map(r => { const e = parseEntry(r, prev); if (e._people) prev = e._people; delete e._people; return e; }));
  }

  return { guessAuthor, parse, parseEntry, splitEntries, parseNames, check, toBib, assignKeys, LABELS, TYPES, ORDER };
})();
if (typeof module !== 'undefined') module.exports = Bibwandler;
