// Drives the built app (dist/) in a simulated browser: fill in the cut sheet, build the blank program, choose exercises, confirm, send, then do a workout as the client.
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
const html = readFileSync('dist/index.html', 'utf8').replace('<script src="./app.js"></script>', '');
const dom = new JSDOM(html, { runScripts: 'outside-only', pretendToBeVisual: true, url: 'https://example.test/' });
const { window } = dom;
const errors = []; window.addEventListener('error', (e) => errors.push(String(e.error?.stack ?? e.message).slice(0, 700))); const origErr = window.console.error; window.console.error = (...a) => { errors.push(a.map(String).join(' ').slice(0, 700)); };
window.fetch = async () => ({ ok: true, status: 200, json: async () => JSON.parse(readFileSync('dist/exercises.json', 'utf8')) });
window.scrollTo = () => {}; window.TextEncoder = TextEncoder; window.TextDecoder = TextDecoder; // real browsers have these; the simulated one does not
let saved = null;
window.claude = { use: async (n) => (n === 'downloads' ? { save: async (a) => { saved = a; } } : null) };
window.eval(readFileSync('dist/app.js', 'utf8'));
const wait = (ms = 60) => new Promise((r) => setTimeout(r, ms));
const text = () => window.document.body.textContent;
const expect = (s) => { if (!text().includes(s)) throw new Error(`expected "${s}" on screen. Saw: ${text().slice(0, 300)}\nPage errors: ${errors.slice(0, 2).join('\n')}`); };
const click = async (label) => { const b = [...window.document.querySelectorAll('button')].find((x) => x.textContent.trim().startsWith(label)); if (!b) throw new Error(`no button "${label}". Buttons: ${[...window.document.querySelectorAll('button')].map((x) => x.textContent.trim()).slice(0, 30).join(' | ')}`); if (b.disabled) throw new Error(`button "${label}" is disabled`); b.click(); await wait(); };
const type = async (label, value) => { const el = [...window.document.querySelectorAll('input')].find((i) => i.getAttribute('aria-label') === label || i.closest('label')?.querySelector('span')?.textContent === label); if (!el) throw new Error(`no field "${label}"`); Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(el, value); el.dispatchEvent(new window.Event('input', { bubbles: true })); await wait(); };
const disabled = (label) => { const b = [...window.document.querySelectorAll('button')].find((x) => x.textContent.trim().startsWith(label)); if (!b) throw new Error(`no button "${label}"`); return b.disabled; };
await wait(400); expect('No programs yet');
// Part 1: the cut sheet. A new program cannot go on until the sheet is filled in.
await click('New program'); expect('Program cut sheet'); expect('Give the program a name.'); if (!disabled('Build the blank program')) throw new Error('blank program could be built from an empty cut sheet');
await type('Program name', 'Blank test'); await click('Mon'); expect('1 workout a week'); expect('Intensity is'); if (disabled('Build the blank program')) throw new Error(`cut sheet still blocked: ${text().slice(-400)}`);
// The blank program and its blank Excel file.
await click('Build the blank program'); expect('Choose the exercises'); expect('The blank program is built.'); expect('0 of 4 exercises chosen'); if (!disabled('Review the program')) throw new Error('a blank program could be reviewed');
await click('Download blank Excel file'); await wait(1500); if (!saved || saved.filename !== 'Blank test (blank).xlsx' || saved.data.size < 15000) throw new Error(`blank Excel was not saved: ${saved?.filename}`); expect('Saved Blank test (blank).xlsx');
const blankSize = saved.data.size; saved = null;
// Part 2: choose an exercise, and the count moves.
await type('Exercise 1', 'full squat'); await click('Barbell Full Squat'); expect('1 of 4 exercises chosen'); expect('Download Excel file so far');
// The cut sheet still drives the workout: one exercise fewer drops an empty line, not the chosen one.
await click('Back to the cut sheet'); expect('Program cut sheet'); await type('Exercises', '3'); await click('Build the blank program'); expect('1 of 3 exercises chosen');
// The example, to finish quickly.
await click('Back to the cut sheet'); await click('Fill in an example'); expect('9 of 9 weeks used'); await click('Build the blank program'); expect('12 of 12 exercises chosen');
// Part 3: the confirmation, then the final program.
await click('Review the program'); expect('Confirm the program'); expect('from the cut sheet'); expect('Barbell Full Squat'); expect('Nothing is final');
await click('Confirm the program'); expect('Linear Strength is ready'); expect('File ID'); expect('Week 1');
await click('Download Excel file to print'); await wait(1500); if (!saved || saved.filename !== 'Linear Strength.xlsx' || saved.data.size < 20000) throw new Error('Excel was not handed to the downloads capability'); expect('Saved Linear Strength.xlsx');
await click('Send to the client app'); expect('Start workout'); expect('Squat + bench');
await click('Start workout'); expect('Set 1 of 5'); expect('235 lb');
await click('Set done. Start rest'); expect('Rest'); expect('Up next'); await click('Skip rest'); expect('Set 2 of 5');
for (let i = 0; i < 40 && !text().includes('Workout done'); i += 1) { const b = [...window.document.querySelectorAll('button')].find((x) => /^(Set done|Skip rest|Rest is over)/.test(x.textContent.trim())); if (!b) break; b.click(); await wait(20); }
expect('Workout done'); expect('lb lifted today'); await click('Save workout'); expect('Deadlift + press');
await click('Progress'); expect('Week 1 · Squat + bench'); await click('Program'); expect('1 of 3 done');
await click('You'); await click('light'); if (window.document.documentElement.style.getPropertyValue('--bg') !== '#FFFFFF') throw new Error('theme did not switch');
// The client runs a copy: a coach edit after sending does not reach the client until it is confirmed and sent again.
await click('Coach'); await click('Edit'); expect('Program cut sheet'); await type('Program name', 'Changed after sending'); await click('Save and close'); expect('Changed after sending'); expect('Draft · cut sheet');
await click('Client'); await click('Program'); expect('Linear Strength');
const stored = JSON.parse(window.localStorage.getItem('fa-test-build-v1'));
console.log(`e2e passed: cut sheet, blank Excel ${blankSize} bytes, exercises, confirmation, final Excel ${saved.data.size} bytes, workout logged ${stored.logs[0].tonnage.toLocaleString('en-US')} lb over ${stored.logs[0].sets.length} sets, theme switched, client keeps its own copy`);
window.close();
