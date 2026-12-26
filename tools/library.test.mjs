// The library's pages from a made-up sheet with everything a real cell can hold: node --test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { csv, pages } from './library.mjs';

const shell = fs.readFileSync(new URL('../public/libido-test/methodology.html', import.meta.url), 'utf8');
const sheet = () => ({
  Hubs: csv('Hub ID,Breadcrumb area,Breadcrumb group,Glossary term IDs\r\nH01,Rest & play,Sleep,"G001 to G003, G005"\r\n'),
  Challenges: csv(
    'Challenge ID,Challenge wording (exact),Hub ID,Page type,Headline lead-in (25),Headline topic (40),Intro (180),How it feels (220),Number fact IDs (3),"Symptoms (7, one per line, 70 each)","Feelings (8, from hub list)",Beliefs,"Root cause IDs (6 to 10, in page order)",Questions,Glossary lead-in topic (30),Search title (60),Search description (155)\n' +
      '7,I nap <too> much,H01,Own page,Start with,your naps,"You nap, a lot.",Sleepy.,F01,"You say ""one more""\nyawning at lunch\n","E02, E01",,R01,"When?\nWhere?",a short nap,,\n' +
      '8,I nap,H01,Duplicate,,,,,,,,,,,,,\n'
  ),
  Facts: csv(
    'Fact ID,Claim in plain words,Value shown,Label shown,Population,Source,Link\nF01,Half of us nap,50%,of nappers,100 nappers,"Doe, J. (2020). Naps · Text Library evidence E-C1-2",https://example.org/naps · Text Library evidence E-C1-2\n'
  ),
  'Root causes': csv('Cause ID,Wording on the page (90)\nR01,Late nights\n'),
  Lists: csv('Item ID,List,Wording\nE01,Feelings,Calm\nE02,Feelings,Guilt\n'),
  Glossary: csv(
    'Term ID,Term,Synonyms,One-line definition,Source,Hub IDs,Category,Sensitivity,Meaning,Examples,Myths,Realities,Related term IDs,Tags\n' +
      'G001,Nap (power nap),forty winks,A short sleep.,"Doe, J. 1970 · E-C09-34B Roe et al. 2016",H01,Rest,Low,First.\nSecond.,,,,,\n'.replace('First.\nSecond.', '"First.\nSecond."') +
      'G002,Dream,,,,H01,,,,,,,,\n' +
      'G003,Apnea/snoring,,Loud sleep.,,H01,,,,A snore,Only men snore.,Anyone can.,"G001, G002",#sleep\n' +
      'G005,Bed (B-D),,Where you sleep.,,H01,,,,,,,,\n'
  ),
});
const build = (book = sheet()) => new Map(pages(book, shell));

test('one page per challenge of its own and per defined term, plus the index', () => {
  assert.deepEqual([...build().keys()], ['/challenges/short-nap', '/glossary/nap', '/glossary/apnea-snoring', '/glossary/bed', '/glossary']);
});

test('a challenge page: the sheet’s words, its lists looked up in the row’s order, its own address', () => {
  const html = build().get('/challenges/short-nap');
  assert.ok(html.includes('<h1>Start with <span>your naps</span></h1>'));
  assert.ok(html.includes('I nap &lt;too&gt; much') && !html.includes('<too>'), 'escaped');
  assert.ok(html.includes('<li>You say &quot;one more&quot;</li><li>Yawning at lunch</li>'), 'a line is an item and starts with a capital');
  assert.ok(html.indexOf('<li>Guilt</li>') < html.indexOf('<li>Calm</li>'));
  assert.ok(!html.includes('Beliefs'), 'an empty list has no tab');
  assert.ok(html.includes('<a href="https://example.org/naps" rel="noopener">Doe, J. (2020). Naps</a>') && !html.includes('E-C1-2'), 'the source, without our own notes');
  assert.ok(html.includes('<title>Start with your naps · Applied Psychometrics</title>') && html.includes('content="You nap, a lot."'));
  assert.equal(html.split('https://appliedpsychometrics.org/challenges/short-nap"').length, 3, 'canonical and link preview');
  assert.ok(html.includes('content="noindex"') && !html.includes('How the Libido Blueprint works') && !html.includes('libido-methodology'));
  assert.deepEqual([...html.matchAll(/href="(\/glossary[^"]*)"/g)].map((m) => m[1]), ['/glossary/apnea-snoring', '/glossary/bed', '/glossary/nap', '/glossary'], 'its terms by letter');
});

test('a term page leaves out what its row leaves empty', () => {
  const [nap, snoring, bed] = ['nap', 'apnea-snoring', 'bed'].map((p) => build().get(`/glossary/${p}`));
  assert.ok(nap.includes('<p>First.</p><p>Second.</p>') && !nap.includes('Examples') && !nap.includes('Related Terms'));
  assert.ok(snoring.includes('Only men snore.') && snoring.includes('Anyone can.') && snoring.includes('<li>#sleep</li>'));
  assert.ok(snoring.includes('href="/glossary/nap"') && !snoring.includes('Dream'), 'no link to a term without a page');
  assert.ok(nap.includes('Source: Doe, J. 1970 · Roe et al. 2016<') && !snoring.includes('Source:'), 'the source, without our own notes');
  assert.ok(bed.includes('Where you sleep.') && !bed.includes('class="cols"'));
  assert.ok(bed.includes('<h1>Bed <span class="nb">(B-D)</span></h1>') && bed.includes('<title>Bed (B-D): what it means'), 'an abbreviation stays on one line');
});

test('a mistake in the sheet stops the run', () => {
  const unknown = sheet();
  unknown.Challenges[0].Feelings = 'E01, E99';
  assert.throws(() => build(unknown), /"Lists" has no E99/);
  const twice = sheet();
  twice.Glossary[3].Term = 'Nap';
  assert.throws(() => build(twice), /two pages at \/glossary\/nap/);
  const uneven = sheet();
  uneven.Glossary[2].Realities = '';
  assert.throws(() => build(uneven), /G003: 1 myths, 0 realities/);
  const nameless = sheet();
  nameless.Challenges[0]['Glossary lead-in topic'] = '';
  assert.throws(() => build(nameless), /no address for "Start with your naps/);
  assert.throws(() => pages(sheet(), shell.replaceAll('libido-methodology', 'x')), /no longer has/);
});
