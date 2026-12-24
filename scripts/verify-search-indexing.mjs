import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const base = new URL(process.argv[2] || 'http://localhost:3000');
const origin = 'https://sheiqpro.com';
const publicPaths = ['/privacy-policy', '/terms-of-service', '/refund-policy'];

async function get(path) {
  return fetch(new URL(path, base), { redirect: 'manual', signal: AbortSignal.timeout(30_000) });
}

const favicon = await get('/favicon.ico');
assert.equal(favicon.status, 200, 'The reported favicon URL must serve an image');
assert.match(favicon.headers.get('content-type') || '', /^image\//);
const icon = Buffer.from(await favicon.arrayBuffer());
assert.equal(icon.readUInt16LE(2), 1, 'The response must be an ICO, not an HTML error page');
assert.equal(icon.readUInt16LE(4), 4);

const home = await get('/');
assert.equal(home.status, 200);
const homeDocument = new JSDOM(await home.text()).window.document;
assert.ok(homeDocument.querySelector('link[rel="icon"][href="/favicon.ico"]'));
assert.ok(homeDocument.querySelector('link[rel="icon"][href="/sheiqpro-logo.png?v=official-2"]'));

const robots = await get('/robots.txt');
assert.equal(robots.status, 200);
assert.match(robots.headers.get('content-type') || '', /^text\/plain/);
const rules = await robots.text();
assert.match(rules, /^User-Agent: \*$/im);
assert.match(rules, /^Allow: \/$/im);
assert.match(rules, /^Disallow: \/api\/$/im);
assert.match(rules, /^Sitemap: https:\/\/sheiqpro\.com\/sitemap\.xml$/im);

const sitemap = await get('/sitemap.xml');
assert.equal(sitemap.status, 200);
assert.match(sitemap.headers.get('content-type') || '', /^(application|text)\/xml/);
const xml = new JSDOM(await sitemap.text(), { contentType: 'application/xml' }).window.document;
assert.equal(xml.documentElement.namespaceURI, 'http://www.sitemaps.org/schemas/sitemap/0.9');
const urls = [...xml.querySelectorAll('loc')].map(node => node.textContent);
assert.deepEqual(urls.sort(), publicPaths.map(path => `${origin}${path}`).sort(),
  'Only real public pages belong in the sitemap; exclude authentication and workspace records');

for (const path of publicPaths) {
  const response = await get(path);
  assert.equal(response.status, 200, `${path} must be reachable without authentication`);
  const document = new JSDOM(await response.text()).window.document;
  assert.equal(document.querySelector('link[rel="canonical"]')?.getAttribute('href'), `${origin}${path}`);
  assert.doesNotMatch(document.querySelector('meta[name="robots"]')?.getAttribute('content') || '', /noindex/i);
  assert.ok(document.querySelector('h1')?.textContent.trim(), `${path} must contain its actual page content`);
}

for (const [source, target] of [
  ['/login', '/sign-in'], ['/signup', '/sign-up'], ['/terms', '/terms-of-service'],
  ['/privacy', '/privacy-policy'], ['/refund', '/refund-policy'],
]) {
  const query = '?next=%2Fjoin%3Ftoken%3DTEST_ONLY';
  const response = await get(`${source}${query}`);
  assert.equal(response.status, 308, `${source} must redirect permanently`);
  const destination = new URL(response.headers.get('location'), base);
  assert.equal(destination.pathname, target);
  assert.equal(destination.search, query, 'Redirects must preserve invitation and return-path parameters');
  assert.equal((await get(target)).status, 200, 'Redirects must end at an existing page');
}

assert.equal((await get('/TEST-ONLY-missing-page')).status, 404,
  'Unknown URLs must keep a genuine 404 instead of redirecting to an unrelated page');

console.log('Search indexing checks passed: favicon, robots, sitemap, public canonicals, five permanent redirects and genuine 404 handling.');
