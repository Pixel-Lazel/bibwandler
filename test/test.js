// node test/test.js
const assert = require('assert'), fs = require('fs'), path = require('path');
const B = require('../src/parser.js');
const one = s => { const e = B.parse(s); assert.strictEqual(e.length, 1, `Eine Angabe erwartet: ${s}`); return e[0]; };
let n = 0;
const is = (src, type, fields) => {
  const e = one(src);
  assert.strictEqual(e.type, type, `${src}\n  Typ: ${e.type}`);
  for (const [k, v] of Object.entries(fields)) assert.strictEqual(e.fields[k], v, `${src}\n  ${k}: ${e.fields[k]}`);
  n++;
};

// Deutsche Geisteswissenschaften
is('Adorno, Theodor W.: Minima Moralia. Reflexionen aus dem beschädigten Leben. Frankfurt am Main: Suhrkamp 1951.', 'book', { author: 'Adorno, Theodor W.', title: 'Minima Moralia. Reflexionen aus dem beschädigten Leben', address: 'Frankfurt am Main', publisher: 'Suhrkamp', year: '1951' });
is('Müller, Hans: Der Körper im Text. In: Schmidt, Eva/Meier, Karl (Hg.): Körperkulturen. Bielefeld: transcript 2010, S. 12–34.', 'incollection', { editor: 'Schmidt, Eva and Meier, Karl', booktitle: 'Körperkulturen', publisher: 'transcript', pages: '12--34' });
is('Weber, Anna: Zur Kritik der Städte. In: Zeitschrift für Kulturwissenschaften 12 (2015), H. 2, S. 45–67.', 'article', { journal: 'Zeitschrift für Kulturwissenschaften', volume: '12', number: '2', year: '2015' });
is('Kant, Immanuel (1785): Grundlegung zur Metaphysik der Sitten. Hamburg: Meiner 1999.', 'book', { year: '1999', origdate: '1785', publisher: 'Meiner' });
is('Schulz, Peter: Die neue Stadt. In: Die Zeit, 12.03.2010, S. 5.', 'article', { journal: 'Die Zeit', year: '2010', month: '3', day: '12' });
is('Meyer, Lena: Pflege und Würde. Diss., Universität Köln 2012.', 'phdthesis', { school: 'Universität Köln', year: '2012' });
is('Bourdieu, Pierre: Die feinen Unterschiede. Kritik der gesellschaftlichen Urteilskraft, übersetzt von Bernd Schwibs, Frankfurt a.M. 1982.', 'book', { translator: 'Schwibs, Bernd', address: 'Frankfurt a.M.' });
is('Kaiser, Mario, Die Zukunft der Pflege, Berlin 2015.', 'book', { author: 'Kaiser, Mario', title: 'Die Zukunft der Pflege' });
// APA, Harvard
is('Smith, N. (1979). Toward a theory of gentrification: A back to the city movement by capital, not people. Journal of the American Planning Association, 45(4), 538–548. https://doi.org/10.1080/01944367908977002', 'article', { journal: 'Journal of the American Planning Association', volume: '45', number: '4', pages: '538--548', doi: '10.1080/01944367908977002' });
is('Beauchamp, T. L., & Childress, J. F. (2019). Principles of biomedical ethics (8th ed.). Oxford University Press.', 'book', { author: 'Beauchamp, T. L. and Childress, J. F.', edition: '8', publisher: 'Oxford University Press' });
is('Statistisches Bundesamt (2023): Pflegestatistik 2021. Online unter: https://www.destatis.de/DE/pflege.html (Zugriff: 12.03.2024).', 'online', { author: '{Statistisches Bundesamt}', title: 'Pflegestatistik 2021', urldate: '2024-03-12', url: 'https://www.destatis.de/DE/pflege.html' });
// Chicago, MLA, IEEE, Vancouver
is('Orwell, George. 1984. London: Secker & Warburg, 1949.', 'book', { title: '1984', year: '1949' });
is('Foucault, Michel. "The Subject and Power." Critical Inquiry 8, no. 4 (1982): 777–795.', 'article', { journal: 'Critical Inquiry', volume: '8', number: '4', pages: '777--795' });
is('[7] A. Turing, "Computing machinery and intelligence," Mind, vol. 59, no. 236, pp. 433–460, 1950.', 'article', { author: 'Turing, A.', journal: 'Mind', volume: '59' });
is('Vaswani A, Shazeer N, Parmar N. Attention is all you need. Adv Neural Inf Process Syst. 2017;30(1):5998-6008.', 'article', { author: 'Vaswani, A. and Shazeer, N. and Parmar, N.', year: '2017', pages: '5998--6008' });

// Ders. übernimmt den vorigen Autor
assert.strictEqual(B.parse('Holm, Andrej: Wir bleiben alle. Münster: Unrast 2010.\nDers.: Mietenwahnsinn. München: Knaur 2014.')[1].fields.author, 'Holm, Andrej');

// Harte Umbrüche und Trennungen aus PDFs
const pdf = B.parse(`Literaturverzeichnis

Conradi, E. (2001): Take Care. Grundlagen einer Ethik der Acht-
samkeit. Frankfurt am Main, New York: Campus.
Körtner, Ulrich H. J. (2017): Grundkurs Pflegeethik. 3., vollständig
überarbeitete Auflage. Wien: facultas.
Rabe, Marianne (2009): Ethik in der Pflegeausbildung. Beiträge zur
Theorie und Didaktik. Bern: Verlag Hans Huber.`);
assert.strictEqual(pdf.length, 3);
assert.match(pdf[0].fields.title, /Achtsamkeit$/);
assert.strictEqual(pdf[1].fields.edition, '3');

// BibTeX: Sonderzeichen, eindeutige Schlüssel, ausgeglichene Klammern
const two = B.parse('Müller, H. (2011). Kosten & Nutzen: 50% {mehr. Bern: Huber.\nMüller, H. (2011). Kosten & Nutzen: 50% weniger. Bern: Huber.');
const bib = B.toBib(two);
assert.match(bib, /Kosten \\& Nutzen: 50\\%/);
assert.notStrictEqual(two[0].key, two[1].key);
assert.ok(two.every(e => /^[a-z0-9]+$/.test(e.key)));

// LaTeX-Befehle aus fremdem Text dürfen nicht in der Datei landen
assert.ok(!/\\(input|write18)/.test(B.toBib(B.parse('Müller, H. (2011). Titel \\input{x}. Bern: Huber. https://a.de/\\write18{x}'))));

// Unlesbares geht nicht verloren, sondern wird gemeldet
assert.ok(B.check(one('Hier steht einfach irgendein Text ohne Quelle')).length > 0);
assert.deepStrictEqual(B.parse(''), []);

// Lange oder kaputte Eingaben dürfen nicht hängen bleiben
for (const junk of ['A. '.repeat(1500), 'Müller, '.repeat(800), 'Aa '.repeat(1500), '('.repeat(3000) + ' ab', 'In: Ab (Hg.) '.repeat(300), 'Hg. von Aa B. '.repeat(300), '1 (2) '.repeat(800) + 'ab', '„Ab '.repeat(800), 'A.B-'.repeat(900) + 'x yz']) {
  const t = Date.now(); B.toBib(B.parse(junk)); const ms = Date.now() - t;
  assert.ok(ms < 3000, `Zu langsam (${ms} ms): ${junk.slice(0, 20)}`);
}

// index.html muss zum Stand in src/ passen
assert.strictEqual(fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8'), require('../build.js')(), 'index.html ist veraltet: node build.js');
console.log(`Alle Tests bestanden (${n} Zitierbeispiele).`);
