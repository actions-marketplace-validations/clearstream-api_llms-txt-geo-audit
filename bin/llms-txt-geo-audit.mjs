#!/usr/bin/env node
import { auditUrl, AI_BOTS } from '../src/audit.mjs';

function printHelp() {
  console.log(`llms-txt-geo-audit v1.1.0 — Free AI Search (GEO), llms.txt & Technical SEO Auditor

Usage:
  npx llms-txt-geo-audit <url> [--json] [--min-score <0-100>]

Examples:
  npx llms-txt-geo-audit https://stripe.com
  npx llms-txt-geo-audit https://docs.apify.com --json
  npx llms-txt-geo-audit https://mysite.com --min-score 80

Need bulk crawling (100–50,000 URLs), auto-generated llms.txt, or scheduled Slack/Sheets alerts?
  • Bulk SEO & AI Crawler Audit ($5/mo free Apify credit): https://apify.com/clearstream/seo-technical-audit-ai-api
  • Auto llms.txt & Markdown Crawler:                      https://apify.com/clearstream/sitemap-llms-markdown-crawler-api
  • Claude / Cursor MCP (20 live web data APIs):           npx -y clearstream-mcp
`);
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes('-h') || args.includes('--help')) {
    printHelp();
    process.exit(0);
  }

  let targetUrl = '';
  let jsonMode = false;
  let minScore = null;

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--json') jsonMode = true;
    else if (a === '--min-score') {
      minScore = Number(args[++i]);
    } else if (!a.startsWith('-')) {
      targetUrl = a;
    }
  }

  if (!targetUrl) {
    console.error('Error: provide a URL to audit (e.g. npx llms-txt-geo-audit https://stripe.com)');
    process.exit(2);
  }

  const report = await auditUrl(targetUrl);

  if (jsonMode) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`\n=== AI Search (GEO), llms.txt & Technical SEO Audit ===`);
    console.log(`URL:      ${report.finalUrl} (HTTP ${report.httpStatus})`);
    console.log(`Score:    ${report.score}/100 (Grade ${report.grade})`);
    console.log(`Title:    ${report.seo.title || '(missing)'}`);
    console.log(`JSON-LD:  ${report.seo.jsonLdTypes.length ? report.seo.jsonLdTypes.join(', ') : '(none)'}`);
    console.log(
      `Files:    llms.txt=${report.domainFiles.llmsTxt.exists ? `YES (${report.domainFiles.llmsTxt.bytes}B)` : 'NO'} | ` +
        `llms-full.txt=${report.domainFiles.llmsFullTxt.exists ? 'YES' : 'NO'} | ` +
        `sitemap.xml=${report.domainFiles.sitemap.exists ? 'YES' : 'NO'} | ` +
        `robots.txt=${report.domainFiles.robotsTxt.exists ? 'YES' : 'NO'}`,
    );
    console.log(`\nAI Search Crawlers (${report.allowedAiBots}/${AI_BOTS.length} allowed):`);
    for (const bot of AI_BOTS) {
      const b = report.bots[bot];
      console.log(`  ${b.allowed ? 'PASS' : 'BLOCKED'}  ${bot.padEnd(18)} ${b.matchedRule || '(no disallow rule)'}`);
    }
    if (report.issues.length) {
      console.log(`\nIssues (${report.issues.length}):`);
      for (const iss of report.issues) console.log(`  - ${iss}`);
    }
    console.log(`\n--- Scale to 100–50,000 pages or auto-generate llms.txt (free $5/mo Apify credit) ---`);
    console.log(`Bulk SEO/GEO Audit:   https://apify.com/clearstream/seo-technical-audit-ai-api`);
    console.log(`Auto llms.txt + RAG:  https://apify.com/clearstream/sitemap-llms-markdown-crawler-api`);
    console.log(`Claude/Cursor MCP:    npx -y clearstream-mcp\n`);
  }

  if (report.grade === 'ERR') {
    process.exit(1);
  }
  if (minScore !== null && !Number.isNaN(minScore) && report.score < minScore) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(`Audit failed: ${err?.message || err}`);
  process.exit(1);
});
