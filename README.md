# `llms-txt-geo-audit`

Free, zero-dependency, **zero-API-key** CLI to audit any website's **AI Search (GEO / AEO) readiness**, `llms.txt`, `sitemap.xml`, JSON-LD schema, technical SEO, and `robots.txt` rules across **all 6 major AI crawlers** (`GPTBot`, `OAI-SearchBot`, `ClaudeBot`, `PerplexityBot`, `Google-Extended`, `Applebot-Extended`).

## Quick Start (Zero Install, Zero API Key)

```bash
npx llms-txt-geo-audit https://stripe.com
```

### JSON Output & GitHub Actions CI Gate

```bash
# Machine-readable JSON output
npx llms-txt-geo-audit https://docs.apify.com --json

# Fail CI if AI-search + SEO score drops below 80/100
npx llms-txt-geo-audit https://mysite.com --min-score 80
```

## What It Checks (100% Local, Pure HTTP)

- **6 AI Search Crawlers (RFC 9309 longest-match `robots.txt`):** `GPTBot`, `OAI-SearchBot`, `ClaudeBot`, `PerplexityBot`, `Google-Extended`, `Applebot-Extended`
- **AI Discovery Files:** `/llms.txt`, `/llms-full.txt`, `/sitemap.xml` (rejects HTML soft-404s)
- **Technical SEO & Schema:** `<title>`, `<meta name="description">`, `rel="canonical"`, `noindex` guard, `<h1>` structure, Open Graph tags, and valid JSON-LD `@type` / `@graph` extraction
- **0–100 Score & A+..F Grade** with exact actionable issues list

## Scaling to 100–50,000 Pages, Auto-Generating `llms.txt`, or Daily Slack/Sheets Alerts

This CLI is intentionally lightweight for single-URL checks and CI pipelines. When you need full-site audits, auto-generated `llms.txt` + `llms-full.txt` + RAG chunks, or automated daily Slack/Google Sheets alerts (every free Apify account includes **$5/mo free credit**, no credit card required):

- **Bulk 67+ Signal SEO & AI Crawler Checker:** [`clearstream/seo-technical-audit-ai-api`](https://apify.com/clearstream/seo-technical-audit-ai-api)
- **Auto `llms.txt`, Sitemap & LLM Markdown Crawler:** [`clearstream/sitemap-llms-markdown-crawler-api`](https://apify.com/clearstream/sitemap-llms-markdown-crawler-api)
- **Claude Code / Cursor MCP Server (20 Live Pure-HTTP Web Data Tools):** `npx -y clearstream-mcp` ([GitHub](https://github.com/clearstream-api/clearstream-mcp))
- **n8n Community Node (`usableAsTool: true`):** `n8n-nodes-clearstream` ([npm](https://www.npmjs.com/package/n8n-nodes-clearstream))

MIT Licensed · Maintained by [@clearstream](https://apify.com/clearstream).
