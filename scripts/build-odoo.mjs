// Copies the calculator into the Odoo module, so the Odoo app always carries the same page as the website.
// Run from the project folder: node scripts/build-odoo.mjs
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const app = 'odoo/euronet_solar_calculator/static/app';
rmSync(app, { recursive: true, force: true });
mkdirSync(app + '/js', { recursive: true });
cpSync('css', app + '/css', { recursive: true });
cpSync('assets', app + '/assets', { recursive: true });
for (const f of ['data.js', 'catalog.js', 'engine.js', 'app.js']) cpSync('js/' + f, app + '/js/' + f);

let html = readFileSync('index.html', 'utf8');
const swap = (from, to) => { if (!html.includes(from)) throw new Error('index.html no longer contains: ' + from); html = html.replace(from, to); };
// the staff picker is not part of the Odoo app
swap(' <span aria-hidden="true">·</span> <a href="prefer.html">Staff: products shown first</a>', '');
// inside Odoo the page sits in a frame, so links to other sites open in a new tab
swap('</body>', '  <script>document.addEventListener("click", function (e) { var a = e.target.closest && e.target.closest(\'a[href^="http"]\'); if (a) a.target = "_blank"; }, true);</script>\n</body>');
writeFileSync(app + '/index.html', html);
console.log('Odoo module updated:', app);
