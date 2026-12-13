export const AI_BOTS = [
  'GPTBot',
  'OAI-SearchBot',
  'ClaudeBot',
  'PerplexityBot',
  'Google-Extended',
  'Applebot-Extended',
];

/**
 * RFC 9309-compliant longest-path robots.txt rule evaluator.
 * Specific User-agent group overrides wildcard `*` group when present.
 */
export function evaluateRobotsForBot(robotsText, botName, targetPath = '/') {
  if (!robotsText || !robotsText.trim()) {
    return { allowed: true, matchedRule: null, group: null };
  }
  const lines = robotsText.split(/\r?\n/);
  const groups = [];
  let current = null;
  let sawRuleInCurrent = false;

  for (const rawLine of lines) {
    const line = rawLine.split('#')[0].trim();
    if (!line) continue;
    const colon = line.indexOf(':');
    if (colon === -1) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const val = line.slice(colon + 1).trim();

    if (key === 'user-agent') {
      if (!current || sawRuleInCurrent) {
        current = { agents: [], rules: [] };
        groups.push(current);
        sawRuleInCurrent = false;
      }
      current.agents.push(val.toLowerCase());
    } else if ((key === 'allow' || key === 'disallow') && current) {
      sawRuleInCurrent = true;
      current.rules.push({ type: key, pattern: val });
    }
  }

  const botLower = botName.toLowerCase();
  const specific = groups.filter((g) => g.agents.some((a) => a === botLower));
  const wildcard = groups.filter((g) => g.agents.includes('*'));
  const chosen = specific.length > 0 ? specific : wildcard;
  if (chosen.length === 0) {
    return { allowed: true, matchedRule: null, group: null };
  }

  const rules = chosen.flatMap((g) => g.rules);
  let best = null;
  for (const r of rules) {
    if (r.pattern === '') continue; // Empty Disallow means allow all
    if (robotsPatternMatches(r.pattern, targetPath)) {
      const score = r.pattern.length;
      if (
        !best ||
        score > best.score ||
        (score === best.score && r.type === 'allow' && best.type === 'disallow')
      ) {
        best = { ...r, score };
      }
    }
  }

  const groupLabel = specific.length > 0 ? botName : '*';
  if (!best) return { allowed: true, matchedRule: null, group: groupLabel };
  return {
    allowed: best.type === 'allow',
    matchedRule: `${best.type === 'allow' ? 'Allow' : 'Disallow'}: ${best.pattern}`,
    group: groupLabel,
  };
}

function robotsPatternMatches(pattern, targetPath) {
  let endAnchor = false;
  let p = pattern;
  if (p.endsWith('$')) {
    endAnchor = true;
    p = p.slice(0, -1);
  }
  const escaped = p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  const re = new RegExp(`^${escaped}${endAnchor ? '$' : ''}`);
  return re.test(targetPath);
}

function parseTagAttributes(tag) {
  const attrs = {};
  const attrRe = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  // Skip the opening tag name itself (<meta, <link, <script)
  const body = tag.replace(/^<\s*[a-zA-Z0-9_-]+\b/, '').replace(/\s*\/?>\s*$/, '');
  for (const m of body.matchAll(attrRe)) {
    const k = m[1].toLowerCase();
    const v = m[2] ?? m[3] ?? m[4] ?? '';
    attrs[k] = decodeBasicEntities(v.trim());
  }
  return attrs;
}

export function parseHtmlSeoSignals(html) {
  const safe = String(html || '');
  const titleMatch = safe.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? decodeBasicEntities(titleMatch[1].replace(/\s+/g, ' ').trim()) : '';

  let description = '';
  let robotsMeta = '';
  let ogTitle = '';
  let ogDescription = '';

  for (const m of safe.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = parseTagAttributes(m[0]);
    const name = (attrs.name || '').toLowerCase();
    const prop = (attrs.property || '').toLowerCase();
    const content = attrs.content || '';
    if (!description && name === 'description' && content) description = content;
    if (!robotsMeta && name === 'robots' && content) robotsMeta = content.toLowerCase();
    if (!ogTitle && prop === 'og:title' && content) ogTitle = content;
    if (!ogDescription && prop === 'og:description' && content) ogDescription = content;
  }

  let canonical = '';
  for (const m of safe.matchAll(/<link\b[^>]*>/gi)) {
    const attrs = parseTagAttributes(m[0]);
    const relTokens = (attrs.rel || '').toLowerCase().split(/\s+/);
    if (relTokens.includes('canonical') && attrs.href) {
      canonical = attrs.href;
      break;
    }
  }

  const h1Matches = [...safe.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) =>
    m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
  );

  const jsonLdTypes = [];
  for (const m of safe.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const attrs = parseTagAttributes(`<script ${m[1]}>`);
    if ((attrs.type || '').toLowerCase() !== 'application/ld+json') continue;
    try {
      const parsed = JSON.parse(m[2].trim());
      collectSchemaTypes(parsed, jsonLdTypes);
    } catch {
      // Ignore malformed JSON-LD blocks; noted via zero types if none valid
    }
  }

  return {
    title,
    titleLength: title.length,
    description,
    descriptionLength: description.length,
    canonical,
    robotsMeta,
    isNoindex: /\bnoindex\b/i.test(robotsMeta),
    h1Count: h1Matches.length,
    firstH1: h1Matches[0] || '',
    ogTitle,
    ogDescription,
    jsonLdTypes: [...new Set(jsonLdTypes)],
  };
}

function collectSchemaTypes(node, out) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) collectSchemaTypes(item, out);
    return;
  }
  if (typeof node['@type'] === 'string') out.push(node['@type']);
  else if (Array.isArray(node['@type'])) {
    for (const t of node['@type']) if (typeof t === 'string') out.push(t);
  }
  if (Array.isArray(node['@graph'])) collectSchemaTypes(node['@graph'], out);
}

function decodeBasicEntities(s) {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

export function scoreAudit({ pageStatus, pageError, seo, robotsExists, bots, llmsTxt, llmsFullTxt, sitemap }) {
  if (!pageStatus || pageStatus === 0) {
    return {
      score: 0,
      grade: 'ERR',
      allowedAiBots: 0,
      blockedAiBots: [],
      robotsExists: false,
      passes: [],
      issues: [`Network error fetching page: ${pageError || 'request failed'}`],
    };
  }
  let score = 0;
  const issues = [];
  const passes = [];

  if (pageStatus >= 200 && pageStatus < 300) {
    score += 15;
    passes.push(`Page returned HTTP ${pageStatus}`);
  } else {
    issues.push(`Page returned HTTP ${pageStatus}`);
  }

  if (seo.title && seo.titleLength >= 10 && seo.titleLength <= 70) {
    score += 10;
    passes.push(`Title present (${seo.titleLength} chars)`);
  } else if (seo.title) {
    score += 5;
    issues.push(`Title length suboptimal (${seo.titleLength} chars; aim for 10–70)`);
  } else {
    issues.push('Missing <title> tag');
  }

  if (seo.description && seo.descriptionLength >= 50 && seo.descriptionLength <= 170) {
    score += 10;
    passes.push(`Meta description present (${seo.descriptionLength} chars)`);
  } else if (seo.description) {
    score += 5;
    issues.push(`Meta description length suboptimal (${seo.descriptionLength} chars; aim for 50–170)`);
  } else {
    issues.push('Missing meta description');
  }

  if (seo.canonical) {
    score += 8;
    passes.push('Canonical URL set');
  } else {
    issues.push('Missing rel="canonical" link');
  }

  if (seo.h1Count === 1) {
    score += 7;
    passes.push('Single H1 heading present');
  } else if (seo.h1Count > 1) {
    score += 4;
    issues.push(`Multiple H1 tags found (${seo.h1Count})`);
  } else {
    issues.push('Missing H1 heading');
  }

  if (seo.jsonLdTypes.length > 0) {
    score += 10;
    passes.push(`JSON-LD structured data: ${seo.jsonLdTypes.slice(0, 5).join(', ')}`);
  } else {
    issues.push('No valid JSON-LD structured data found');
  }

  if (seo.ogTitle && seo.ogDescription) {
    score += 5;
    passes.push('Open Graph tags complete');
  } else {
    issues.push('Incomplete Open Graph tags (og:title / og:description)');
  }

  if (seo.isNoindex) {
    score = Math.max(0, score - 25);
    issues.push('CRITICAL: Page has meta robots noindex');
  }

  // AI Search / GEO Readiness (35 points)
  const allowedCount = Object.values(bots).filter((b) => b.allowed).length;
  const blockedBots = Object.entries(bots)
    .filter(([, b]) => !b.allowed)
    .map(([name]) => name);

  score += Math.round((allowedCount / AI_BOTS.length) * 18);
  if (blockedBots.length === 0) {
    passes.push(`All ${AI_BOTS.length}/6 AI search crawlers allowed in robots.txt`);
  } else {
    issues.push(`Blocked AI crawlers (${blockedBots.length}/6): ${blockedBots.join(', ')}`);
  }

  if (llmsTxt.exists) {
    score += 10;
    passes.push(`/llms.txt live (${llmsTxt.bytes} bytes)`);
  } else {
    issues.push('Missing /llms.txt (AI agent discovery file)');
  }

  if (sitemap.exists) {
    score += 5;
    passes.push(`/sitemap.xml live (${sitemap.bytes} bytes)`);
  } else {
    issues.push('Missing /sitemap.xml');
  }

  if (llmsFullTxt.exists) {
    score += 2;
    passes.push(`/llms-full.txt live (${llmsFullTxt.bytes} bytes)`);
  }

  const finalScore = Math.min(100, Math.max(0, score));
  const grade =
    finalScore >= 95 ? 'A+' :
    finalScore >= 88 ? 'A' :
    finalScore >= 80 ? 'B' :
    finalScore >= 70 ? 'C' :
    finalScore >= 60 ? 'D' : 'F';

  return {
    score: finalScore,
    grade,
    allowedAiBots: allowedCount,
    blockedAiBots: blockedBots,
    robotsExists,
    passes,
    issues,
  };
}

async function safeFetchText(url, fetchImpl, timeoutMs = 12000, accept = 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5') {
  try {
    const res = await fetchImpl(url, {
      redirect: 'follow',
      headers: {
        'User-Agent': 'llms-txt-geo-audit/1.0 (+https://github.com/clearstream-api/llms-txt-geo-audit)',
        Accept: accept,
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    const text = await res.text();
    return { ok: res.ok, status: res.status, contentType: ct, text, bytes: Buffer.byteLength(text, 'utf8'), finalUrl: res.url || url };
  } catch (err) {
    return { ok: false, status: 0, contentType: '', text: '', bytes: 0, error: String(err?.message || err), finalUrl: url };
  }
}

export async function auditUrl(rawUrl, options = {}) {
  const normalized = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
  const u = new URL(normalized);
  const origin = u.origin;
  const targetPath = u.pathname || '/';
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const timeoutMs = Number(options.timeoutMs ?? 12000);

  const [pageRes, robotsRes, llmsRes, llmsFullRes, sitemapRes] = await Promise.all([
    safeFetchText(u.toString(), fetchImpl, timeoutMs, 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5'),
    safeFetchText(`${origin}/robots.txt`, fetchImpl, timeoutMs, 'text/plain,*/*;q=0.5'),
    safeFetchText(`${origin}/llms.txt`, fetchImpl, timeoutMs, 'text/markdown,text/plain,*/*;q=0.5'),
    safeFetchText(`${origin}/llms-full.txt`, fetchImpl, timeoutMs, 'text/markdown,text/plain,*/*;q=0.5'),
    safeFetchText(`${origin}/sitemap.xml`, fetchImpl, timeoutMs, 'application/xml,text/xml,*/*;q=0.5'),
  ]);

  const isTextLike = (r) => r.ok && r.bytes > 0 && !r.contentType.includes('text/html') && !/^\s*<!doctype html/i.test(r.text.slice(0, 120));
  const isXmlOrText = (r) => r.ok && r.bytes > 0 && !r.contentType.includes('text/html');

  const robotsExists = isTextLike(robotsRes);
  const robotsText = robotsExists ? robotsRes.text : '';
  const bots = {};
  for (const bot of AI_BOTS) {
    bots[bot] = evaluateRobotsForBot(robotsText, bot, targetPath);
  }

  const llmsTxt = { exists: isTextLike(llmsRes), status: llmsRes.status, bytes: isTextLike(llmsRes) ? llmsRes.bytes : 0 };
  const llmsFullTxt = { exists: isTextLike(llmsFullRes), status: llmsFullRes.status, bytes: isTextLike(llmsFullRes) ? llmsFullRes.bytes : 0 };
  const sitemap = { exists: isXmlOrText(sitemapRes), status: sitemapRes.status, bytes: isXmlOrText(sitemapRes) ? sitemapRes.bytes : 0 };

  const seo = parseHtmlSeoSignals(pageRes.text);
  const summary = scoreAudit({
    pageStatus: pageRes.status,
    pageError: pageRes.error,
    seo,
    robotsExists,
    bots,
    llmsTxt,
    llmsFullTxt,
    sitemap,
  });

  return {
    url: u.toString(),
    finalUrl: pageRes.finalUrl,
    httpStatus: pageRes.status,
    ...summary,
    bots,
    domainFiles: { robotsTxt: { exists: robotsExists, status: robotsRes.status }, llmsTxt, llmsFullTxt, sitemap },
    seo,
  };
}
