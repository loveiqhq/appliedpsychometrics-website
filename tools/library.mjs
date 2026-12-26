// The challenge pages (/challenges/…) and the glossary (/glossary, /glossary/…), written from the
// Challenge Library, Sanjin's Google Sheet. A row is a page; most of its lists are IDs from the other tabs.
//
//   node library.mjs <folder>     # each tab as its own file: File > Download > Comma-separated values
//
// Head, header and footer are the methodology page's, its noindex included. An empty cell leaves its part
// of the page out, a term without a definition has no page, and an ID that isn't in the sheet stops the run.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PUBLIC = fileURLToPath(new URL('../public', import.meta.url));

/** One page of each kind, for the checks. None until the pages have been written. */
export const SAMPLES = ['challenges/*', 'glossary/*', 'glossary']
  .flatMap((kind) => fs.globSync(`${kind}.html`, { cwd: PUBLIC }).toSorted().slice(0, 1))
  .map((file) => `/${file.slice(0, -5)}`);

/** A tab's rows, keyed by its column heads without their notes: "Intro (180)" is "Intro". */
export const csv = (text) => {
  const rows = [[]];
  for (const [, quoted, plain, end] of text.matchAll(/(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r?\n|$)/g)) {
    rows.at(-1).push((quoted?.replaceAll('""', '"') ?? plain).trim());
    if (end !== ',') rows.push([]);
  }
  const [heads, ...body] = rows.filter((r) => r.some(Boolean));
  return body.map((r) => Object.fromEntries(heads.map((h, i) => [h.replace(/ \(.*/s, ''), r[i] ?? ''])));
};

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/** One item a line. The sheet's items often go on from the one before, so each gets its capital here. */
const lines = (cell = '') => cell.split('\n').map((s) => s.trim()).filter(Boolean).map((s) => s[0].toUpperCase() + s.slice(1));
/** "G001, G003 to G005" */
const ids = (cell = '') =>
  [...cell.matchAll(/([A-Z])(\d+)(?: to \1(\d+))?/g)].flatMap(([, kind, from, to = from]) =>
    Array.from({ length: to - from + 1 }, (_, i) => kind + String(Number(from) + i).padStart(from.length, '0'))
  );
const slug = (name) => name.toLowerCase().replace(/\(.*?\)|^(an?|the) /g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** A term's name; its abbreviation, "(FSDS-R)", stays on one line. */
const name = (t) => esc(t.Term).replace(/\(\S+\)/, '<span class="nb">$&</span>');
const list = (items, tag = 'ul') => `<${tag}>${items.map((i) => `<li>${esc(i)}</li>`).join('')}</${tag}>`;
/** A source without the sheet's own notes on it: "· Text Library evidence E-C09-49", "E-C09-1 Dove 2000". */
const source = (cell = '') => esc(cell.replace(/( · Text Library evidence )?E-C\d+-\w+ ?/g, ''));

const icon = (size, body, stroke = 'currentColor', width = 2) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const SEARCH = icon(18, '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>', 'currentColor', 1.8);
const BACK = icon(12, '<path d="m15 18-6-6 6-6"/>');
const SHIELD = icon(12, '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/><path d="m9 12 2 2 4-4"/>');
const WARN = icon(20, '<circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/>');
const CROSS = icon(10, '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>', '#e11d48', 3);
const DOWN = icon(16, '<path d="m6 9 6 6 6-6"/>');
const BOOK =
  '<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="#fe6839" stroke-width="1.25" aria-hidden="true"><path d="M3.334 6.667c0-2.357 0-3.536.733-4.268C4.798 1.667 5.977 1.667 8.334 1.667h3.333c2.357 0 3.536 0 4.268.732.732.732.732 1.911.732 4.268v6.666c0 2.357 0 3.536-.732 4.268-.732.732-1.911.732-4.268.732H8.334c-2.357 0-3.536 0-4.267-.732-.733-.732-.733-1.911-.733-4.268V6.667"/><path d="M16.582 13.333h-10c-.775 0-1.163 0-1.481.085a2.5 2.5 0 0 0-1.767 1.768"/><path d="M6.666 5.833h6.667M6.666 8.75h4.167M16.249 15.833H6.666" stroke-linecap="round"/></svg>';
const STAR =
  '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#fe6839" aria-hidden="true"><path d="M6.103 3.606C6.947 2.091 7.369 1.333 8 1.333s1.054.758 1.899 2.273l.218.392c.24.43.36.646.547.788.187.142.42.195.887.3l.424.096c1.64.371 2.459.557 2.654 1.184.195.627-.364 1.281-1.482 2.588l-.29.338c-.317.371-.476.557-.548.787-.071.23-.047.478 0 .973l.045.451c.168 1.745.253 2.617-.258 3.005-.51.387-1.278.034-2.813-.673l-.398-.183c-.436-.201-.654-.301-.885-.301-.232 0-.45.1-.886.301l-.397.183c-1.535.707-2.303 1.06-2.813.673-.511-.388-.427-1.26-.258-3.005l.044-.45c.048-.497.072-.745 0-.974-.07-.23-.23-.416-.547-.787l-.29-.338C1.737 7.646 1.178 6.992 1.372 6.365c.195-.627 1.015-.813 2.655-1.184l.424-.096c.466-.105.699-.158.886-.3.188-.142.307-.358.547-.788l.219-.391"/></svg>';

const start = (place) =>
  `<a class="liq-btn liq-btn-gradient liq-btn-md" href="/libido-blueprint" data-ph-capture-attribute-place="${place}"><span>Start the test</span><svg class="liq-icon liq-btn-arrow" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" stroke="currentColor" stroke-width="2.8"></path></svg></a>`;

/** Every page as [address, HTML]. `book` holds the tabs by name, `shell` is the methodology page. */
export function pages(book, shell) {
  const find = (tab, head) => (id) => {
    const row = book[tab].find((r) => r[head] === id);
    if (!row) throw new Error(`"${tab}" has no ${id}`);
    return row;
  };
  const [hub, fact, cause, item, term] = [['Hubs', 'Hub ID'], ['Facts', 'Fact ID'], ['Root causes', 'Cause ID'], ['Lists', 'Item ID'], ['Glossary', 'Term ID']].map((tab) => find(...tab));
  const defined = (terms) => terms.filter((t) => t['One-line definition']);
  const termPath = (t) => `/glossary/${slug(t.Term)}`;

  const [, title] = shell.match(/<title>(.*?)<\/title>/);
  const [, description] = shell.match(/<meta name="description" content="(.*?)">/);
  const page = (address, heading, text, main) => {
    if (address.endsWith('/')) throw new Error(`The sheet gives no address for "${heading}"`);
    let html = shell.replace(/<main id="main">.*<\/main>/s, () => main);
    for (const [from, to] of [
      [title, esc(heading)],
      [description, esc(text)],
      ['/libido-test/methodology"', `${address}"`],
      ['/libido-test/methodology.css">', '/libido-test/methodology.css">\n<link rel="stylesheet" href="/library.css">'],
      ['class="lt method"', 'class="lt method lib"'],
      ['libido-methodology', address.split('/')[1]],
    ]) {
      if (!html.includes(from)) throw new Error(`The methodology page no longer has: ${from}`);
      html = html.replaceAll(from, () => to);
    }
    return [address, html];
  };

  const letters = (terms) => `
<label class="find">${SEARCH}<span class="sr">Search the glossary</span><input type="search" placeholder="Search the glossary, e.g. responsive desire"></label>
<div class="box letters">
${Object.entries(Object.groupBy(terms.toSorted((a, b) => a.Term.localeCompare(b.Term, 'en')), (t) => t.Term[0].toUpperCase()))
  .map(([letter, group]) => `<div><span aria-hidden="true">${letter}</span><ul>${group.map((t) => `<li${t.Synonyms && ` data-also="${esc(t.Synonyms)}"`}><a href="${termPath(t)}"><span>${name(t)}</span></a></li>`).join('')}</ul></div>`)
  .join('\n')}
<p role="status"></p>
</div>`;

  const challenge = (row) => {
    const { 'Breadcrumb area': area, 'Breadcrumb group': group, 'Glossary term IDs': words } = hub(row['Hub ID']);
    const [lead, headline, topic] = [row['Headline lead-in'], row['Headline topic'], esc(row['Glossary lead-in topic'])];
    const picked = (cell) => ids(cell).map((id) => item(id).Wording);
    const typical = ['How it feels', 'When it shows up', 'Who it affects'].filter((h) => row[h]);
    const facts = ids(row['Number fact IDs']).map(fact);
    const groups = [
      ['Symptoms', 'What you notice', lines(row.Symptoms)],
      ['Feelings & emotions', 'What sits underneath', picked(row.Feelings)],
      ['Behaviour', 'What you tend to do', lines(row.Behaviour)],
      ['Thoughts', 'What runs through your head', lines(row.Thoughts)],
      ['Beliefs', 'Rules you may live by', lines(row.Beliefs)],
      ['Traits & constructs', 'What we measure', picked(row['What we measure'])],
      ['Needs', 'What may be missing', picked(row.Needs)],
      ['Life situations', 'Moments that can trigger it', picked(row['Life situations'])],
      ['Common root causes', 'Working hypotheses from research', ids(row['Root cause IDs']).map((id) => cause(id)['Wording on the page'])],
    ].filter(([, , items]) => items.length);
    const terms = defined(ids(words).map(term));
    const origin = (f) => {
      const [text, url] = [source(f.Source), f.Link.match(/https?:[^\s·]+/)?.[0]];
      return `<li>${esc(`${f['Value shown']} ${f['Label shown']}: ${f['Claim in plain words']}. ${f.Population}.`)} ${url ? `<a href="${esc(url)}" rel="noopener">${text}</a>` : text}</li>`;
    };
    return page(
      `/challenges/${slug(row['Glossary lead-in topic'])}`,
      row['Search title'] || `${lead} ${headline} · Applied Psychometrics`,
      row['Search description'] || row.Intro,
      `<main id="main">
<nav class="crumbs" aria-label="Breadcrumb"><ol><li><a href="/#challenges">Challenges</a></li><li>${esc(area)}</li><li>${esc(group)}</li><li aria-current="page">${esc(row['Challenge wording'])}</li></ol></nav>
<section class="ch-hero">
<h1>${esc(lead)} <span>${esc(headline)}</span></h1>
<p>${esc(row.Intro)}</p>
${start('hero')}
</section>

<section>
<h2>Typical for ${topic}</h2>
<div class="box rows">
${typical
  .map((h, i) => `<div><h3>${h}</h3><div><p>${esc(row[h])}</p>${i < typical.length - 1 || !facts.length ? '' : `
<div class="facts">${facts.map((f) => `<p><b>${esc(f['Value shown'])}</b> ${esc(f['Label shown'])}</p>`).join('')}</div>
<details><summary>Where these numbers come from</summary><ul>${facts.map(origin).join('')}</ul></details>`}</div></div>`)
  .join('\n')}
</div>
<fieldset class="box why">
<legend class="sr">What’s behind it</legend>
${groups
  .map(([label, line, items], i) => `<label><input class="sr" type="radio" name="why"${i ? '' : ' checked'}><span>${esc(label)} <i>${line}</i></span><b>${items.length}</b></label>
<div${/^(Thoughts|Beliefs)$/.test(label) ? ' class="said"' : ''}><h3>${esc(label)}</h3>${list(items)}</div>`)
  .join('\n')}
</fieldset>
</section>

<section class="ch-start">
<div><h2>Start your libido test now</h2>
<p>10 minutes. Get your personal report.</p></div>
${start('band')}
</section>
${row.Questions && `
<section>
<h2>Questions worth asking yourself</h2>
<div class="box ask">
${list(lines(row.Questions), 'ol')}
<a href="/libido-blueprint" data-ph-capture-attribute-place="questions">Answer it in the assessment <span aria-hidden="true">→</span></a>
</div>
</section>
`}${terms.length ? `
<section id="glossary" class="gloss">
<h2>Glossary</h2>
<p>The key words around <b>${topic}</b>, explained in plain language.</p>${letters(terms)}
<a href="/glossary">View the full glossary <span aria-hidden="true">→</span></a>
</section>
` : ''}</main>`
    );
  };

  const definition = (t) => {
    const [meaning, examples, myths, realities, tags] = ['Meaning', 'Examples', 'Myths', 'Realities', 'Tags'].map((h) => lines(t[h]));
    if (myths.length !== realities.length) throw new Error(`${t['Term ID']}: ${myths.length} myths, ${realities.length} realities`);
    const related = defined(ids(t['Related term IDs']).map(term));
    const pills = [['kind', t.Category], ['hub', hub(ids(t['Hub IDs'])[0])['Breadcrumb group']], ['care', t.Sensitivity]];
    return page(
      termPath(t),
      `${t.Term}: what it means · Applied Psychometrics`,
      t['One-line definition'],
      `<main id="main" class="term">
<a class="back" href="/glossary">${BACK}Back to Glossary</a>
<h1>${name(t)}</h1>
<ul class="pills">${pills.map(([kind, text]) => text && `<li class="${kind}">${kind === 'care' ? SHIELD : ''}${esc(text)}</li>`).join('')}</ul>
<p class="def">${esc(t['One-line definition'])}</p>${t.Source && `
<p class="src">Source: ${source(t.Source)}</p>`}${[meaning, examples, myths, related, tags].some((part) => part.length) ? `
<div class="cols">
<div>${meaning.length ? `
<section>
<h2>${BOOK}What This Really Means</h2>
<div>${meaning.map((p) => `<p>${esc(p)}</p>`).join('')}</div>
</section>` : ''}${examples.length ? `
<section>
<h2>Examples</h2>
<ul class="eg">${examples.map((e) => `<li>${STAR}<span>${esc(e)}</span></li>`).join('')}</ul>
</section>` : ''}${myths.length ? `
<section class="myths">
<h2>${WARN}Common Misunderstandings</h2>
<p>Tap each myth to reveal the reality</p>
<div>${myths
  .map((m, i) => `
<details${i ? '' : ' open'}><summary><span aria-hidden="true">${CROSS}</span><b><span>Myth:</span> ${esc(m)}</b>${DOWN}</summary><p><b>Reality:</b> ${esc(realities[i])}</p></details>`)
  .join('')}
</div>
</section>` : ''}
</div>
<div class="side">${related.length ? `
<h2>Related Terms</h2>
<ul class="rel">${related.map((r) => `<li><a href="${termPath(r)}">${name(r)}</a></li>`).join('')}</ul>` : ''}${tags.length ? `
<h2>Tags</h2>
<ul class="tags">${tags.map((g) => `<li>${esc(g)}</li>`).join('')}</ul>` : ''}
</div>
</div>` : ''}
<div class="end">
<p>“You don’t need to label yourself. These terms help describe patterns, not define you.”</p>
<a href="/glossary">Return to Glossary Index</a>
</div>
</main>`
    );
  };

  const all = defined(book.Glossary);
  const intro = 'The key words around desire and sex, explained in plain language.';
  const built = [
    ...book.Challenges.filter((c) => c['Page type'] === 'Own page').map(challenge),
    ...book.Glossary.filter((t) => all.includes(t)).map(definition),
    page('/glossary', 'Glossary of desire and sex · Applied Psychometrics', 'What the key words around desire and sex mean: short definitions in plain language, with examples, common misunderstandings and related terms.', `<main id="main">
<section class="gloss">
<h1>Glossary</h1>
<p>${intro}</p>${letters(all)}
</section>
</main>`),
  ];
  const twice = built.find(([address], i) => built.findIndex(([a]) => a === address) !== i);
  if (twice) throw new Error(`The sheet makes two pages at ${twice[0]}`);
  return built;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [folder] = process.argv.slice(2);
  const files = fs.readdirSync(folder);
  const read = (tab) => csv(fs.readFileSync(path.join(folder, files.find((f) => f.endsWith(`${tab}.csv`)) ?? `${tab}.csv`), 'utf8'));
  const book = Object.fromEntries(['Hubs', 'Challenges', 'Facts', 'Root causes', 'Lists', 'Glossary'].map((tab) => [tab, read(tab)]));
  const built = pages(book, fs.readFileSync(path.join(PUBLIC, 'libido-test/methodology.html'), 'utf8'));
  for (const dir of ['challenges', 'glossary']) {
    fs.rmSync(path.join(PUBLIC, dir), { recursive: true, force: true });
    fs.mkdirSync(path.join(PUBLIC, dir));
  }
  for (const [address, html] of built) fs.writeFileSync(path.join(PUBLIC, `${address}.html`), html);
  console.log(`${built.length} pages: ${built.map(([address]) => address).join(' ')}`);
}
