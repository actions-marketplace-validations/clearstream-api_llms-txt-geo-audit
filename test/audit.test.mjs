import assert from 'node:assert/strict';
import test from 'node:test';
import { auditUrl, evaluateRobotsForBot, parseHtmlSeoSignals } from '../src/audit.mjs';

test('RFC 9309 robots.txt longest-match and specific User-agent override', () => {
  const robots = `
User-agent: *
Allow: /

User-agent: GPTBot
Disallow: /

User-agent: ClaudeBot
Disallow: /private/
Allow: /private/public-doc
`;
  assert.equal(evaluateRobotsForBot(robots, 'GPTBot', '/').allowed, false);
  assert.equal(evaluateRobotsForBot(robots, 'PerplexityBot', '/').allowed, true);
  assert.equal(evaluateRobotsForBot(robots, 'ClaudeBot', '/private/secret').allowed, false);
  assert.equal(evaluateRobotsForBot(robots, 'ClaudeBot', '/private/public-doc').allowed, true);
});

test('parseHtmlSeoSignals extracts title, description, canonical, H1, OG, and JSON-LD @graph types', () => {
  const html = `<!doctype html><html><head>
    <title>Example AI Platform — Fast Data APIs</title>
    <meta name="description" content="Fast pure-HTTP web data extraction and AI search readiness auditing for developers and agents.">
    <link rel="canonical" href="https://example.com/">
    <meta property="og:title" content="Example AI">
    <meta property="og:description" content="Fast APIs">
    <script type="application/ld+json">{"@graph":[{"@type":"Organization"},{"@type":"WebSite"}]}</script>
  </head><body><h1>Example AI</h1></body></html>`;

  const seo = parseHtmlSeoSignals(html);
  assert.equal(seo.title, 'Example AI Platform — Fast Data APIs');
  assert.equal(seo.canonical, 'https://example.com/');
  assert.equal(seo.h1Count, 1);
  assert.deepEqual(seo.jsonLdTypes.sort(), ['Organization', 'WebSite']);
  assert.equal(seo.isNoindex, false);
});

test('auditUrl computes A+ score when all signals + llms.txt + 6 AI bots pass', async () => {
  const mockFetch = async (url) => {
    const u = String(url);
    if (u.endsWith('/robots.txt')) return { ok: true, status: 200, url: u, headers: new Headers({ 'content-type': 'text/plain' }), text: async () => 'User-agent: *\nAllow: /\n' };
    if (u.endsWith('/llms.txt')) return { ok: true, status: 200, url: u, headers: new Headers({ 'content-type': 'text/plain' }), text: async () => '# Example\n> Docs\n' };
    if (u.endsWith('/llms-full.txt')) return { ok: true, status: 200, url: u, headers: new Headers({ 'content-type': 'text/plain' }), text: async () => '# Full docs\n' };
    if (u.endsWith('/sitemap.xml')) return { ok: true, status: 200, url: u, headers: new Headers({ 'content-type': 'application/xml' }), text: async () => '<urlset></urlset>' };
    return {
      ok: true,
      status: 200,
      url: u,
      headers: new Headers({ 'content-type': 'text/html' }),
      text: async () => `<!doctype html><html><head>
        <title>Example AI Platform — Fast Data APIs</title>
        <meta name="description" content="Fast pure-HTTP web data extraction and AI search readiness auditing for developers and agents.">
        <link rel="canonical" href="https://example.com/">
        <meta property="og:title" content="Example">
        <meta property="og:description" content="Docs">
        <script type="application/ld+json">{"@type":"SoftwareApplication"}</script>
      </head><body><h1>Example</h1></body></html>`,
    };
  };

  const res = await auditUrl('https://example.com', { fetchImpl: mockFetch });
  assert.equal(res.score, 100);
  assert.equal(res.grade, 'A+');
  assert.equal(res.allowedAiBots, 6);
  assert.equal(res.domainFiles.llmsTxt.exists, true);
  assert.equal(res.issues.length, 0);
});

test('auditUrl rejects HTML 200 soft-404 pages masquerading as /llms.txt', async () => {
  const mockFetch = async (url) => {
    const u = String(url);
    if (u.endsWith('/llms.txt')) {
      return { ok: true, status: 200, url: u, headers: new Headers({ 'content-type': 'text/html; charset=utf-8' }), text: async () => '<!doctype html><html><body>Not Found</body></html>' };
    }
    return { ok: true, status: 200, url: u, headers: new Headers({ 'content-type': 'text/html' }), text: async () => '<html><head><title>Short</title></head><body></body></html>' };
  };
  const res = await auditUrl('https://example.com', { fetchImpl: mockFetch });
  assert.equal(res.domainFiles.llmsTxt.exists, false);
});

test('auditUrl fails closed with score 0 and grade ERR on network error', async () => {
  const failingFetch = async () => {
    throw new Error('ECONNREFUSED');
  };
  const res = await auditUrl('https://offline.invalid', { fetchImpl: failingFetch });
  assert.equal(res.score, 0);
  assert.equal(res.grade, 'ERR');
  assert.ok(res.issues[0].includes('ECONNREFUSED'));
});

test('parseHtmlSeoSignals parses minified unquoted HTML attributes (Docusaurus/Next.js)', () => {
  const html = `<!doctype html><html><head>
    <title data-rh=true>Apify Documentation</title>
    <meta data-rh=true name=description content="Build reliable web scrapers and AI agents on Apify Cloud with zero infrastructure overhead."/>
    <meta data-rh=true property=og:title content="Apify Documentation"/>
    <meta data-rh=true property=og:description content="Apify platform docs"/>
    <link data-rh=true rel=canonical href=https://docs.apify.com/ />
    <script type=application/ld+json>{"@type":"TechArticle"}</script>
  </head><body><h1 class=hero>Apify Documentation</h1></body></html>`;
  const seo = parseHtmlSeoSignals(html);
  assert.equal(seo.title, 'Apify Documentation');
  assert.equal(seo.description, 'Build reliable web scrapers and AI agents on Apify Cloud with zero infrastructure overhead.');
  assert.equal(seo.ogTitle, 'Apify Documentation');
  assert.equal(seo.ogDescription, 'Apify platform docs');
  assert.equal(seo.canonical, 'https://docs.apify.com/');
  assert.deepEqual(seo.jsonLdTypes, ['TechArticle']);
  assert.equal(seo.h1Count, 1);
});
