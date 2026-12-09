/*
 * Pulls free stock from Odoo over its API into _data/odoo-stock.json (private, never committed),
 * in the shape scripts/build-stock.mjs reads. Read-only: it only calls search_read.
 *
 *   ODOO_URL=https://your-odoo ODOO_DB=db ODOO_USER=login ODOO_API_KEY=key node scripts/pull-odoo.mjs
 *
 * The key is an Odoo API key (Preferences, Account security, New API key) for a user who can read
 * Inventory in the three selling companies. In GitHub it lives in the repository's Actions secrets.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { ODOO_URL, ODOO_DB, ODOO_USER, ODOO_API_KEY } = process.env;
for (const [k, v] of Object.entries({ ODOO_URL, ODOO_DB, ODOO_USER, ODOO_API_KEY })) {
  if (!v) { console.error('Missing ' + k); process.exit(1); }
}
// EURONET NIGERIA, EURONET UAE, EURONET KSA: the same ids build-stock.mjs maps to countries
const COMPANIES = [7, 8, 14];

let seq = 0;
async function rpc(service, method, args) {
  const res = await fetch(ODOO_URL.replace(/\/+$/, '') + '/jsonrpc', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', method: 'call', id: ++seq, params: { service, method, args } })
  });
  if (!res.ok) throw new Error('Odoo answered HTTP ' + res.status);
  const body = await res.json();
  if (body.error) throw new Error('Odoo error: ' + (body.error.data && body.error.data.message || body.error.message));
  return body.result;
}

const uid = await rpc('common', 'authenticate', [ODOO_DB, ODOO_USER, ODOO_API_KEY, {}]);
if (!uid) { console.error('Odoo refused the login. Check ODOO_DB, ODOO_USER and ODOO_API_KEY.'); process.exit(1); }
const call = (model, domain, fields) => rpc('object', 'execute_kw', [ODOO_DB, uid, ODOO_API_KEY, model, 'search_read', [domain],
  { fields, context: { allowed_company_ids: COMPANIES, active_test: false, lang: 'en_US' } }]);

const quantRows = await call('stock.quant', [['location_id.usage', '=', 'internal'], ['company_id', 'in', COMPANIES]],
  ['product_id', 'location_id', 'company_id', 'quantity', 'reserved_quantity']);
if (!quantRows.length) { console.error('Odoo returned no stock at all, so the stock file is left as it is.'); process.exit(1); }

const ids = [...new Set(quantRows.map((q) => q.product_id[0]))];
const productRows = [];
for (let i = 0; i < ids.length; i += 500) productRows.push(...await call('product.product', [['id', 'in', ids.slice(i, i + 500)]], ['name', 'active']));

const out = {
  pulledAt: new Date().toISOString(),
  source: new URL(ODOO_URL).host + ' read through the API',
  productFields: ['id', 'code', 'name', 'categId', 'categ', 'companyId', 'active', 'storable', 'saleOk'],
  quantFields: ['productId', 'location', 'companyId', 'qty', 'reserved'],
  // build-stock.mjs reads the id, the name and the active flag
  products: productRows.map((p) => [p.id, '', p.name, null, '', null, p.active ? 1 : 0, 1, 1]),
  quants: quantRows.map((q) => [q.product_id[0], q.location_id[1], q.company_id[0], q.quantity, q.reserved_quantity])
};
fs.mkdirSync(path.join(root, '_data'), { recursive: true });
fs.writeFileSync(path.join(root, '_data/odoo-stock.json'), JSON.stringify(out));
console.log(`Pulled ${out.quants.length} stock lines for ${out.products.length} products from ${new URL(ODOO_URL).host}`);
