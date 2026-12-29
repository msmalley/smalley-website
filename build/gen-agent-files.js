#!/usr/bin/env node
/**
 * Machine-readable versions of the site, for agents and AI search tools.
 *
 *   /cv.json      Structured profile, a public subset of data/profile.json
 *   /llms.txt     Site map in the llms.txt format (https://llmstxt.org/)
 *   index.html    schema.org Person data between the agent-profile markers
 *   /.well-known/ai-catalog.json   Points agents at the MCP server's card
 *   mcp/profile/data/proofs.json   Public CV proof points for match_role
 *
 * Everything is generated from data/*.json, so the files never drift from the
 * pages. Moddable figures are resolved from the live stats endpoint at build
 * time, falling back to the inline values when it cannot be reached.
 *
 * Only what the site already publishes goes out: no phone number, no
 * referees, no application history.
 */
const fs = require('fs');
const path = require('path');
const live = require('../js/sm-live.js');
const { getProofPoints } = require('../cvs/parse-cv-proofs');

const ROOT = path.resolve(__dirname, '..');
const DOMAIN = 'https://smalley.my';
const MCP_ORIGIN = 'https://mcp.smalley.my';

function readData(name) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'data', name + '.json'), 'utf8'));
}

const profile = readData('profile');
const portfolio = readData('portfolio');
const opensource = readData('opensource');
const speaking = readData('speaking');
const thoughts = readData('thoughts');

// Antler is deliberately never highlighted, so it stays out of the agent files.
const OMIT = /antler/i;

async function fetchStats() {
  try {
    const response = await fetch(live.API_URL, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return live.normalise(await response.json());
  } catch (error) {
    console.warn(`Stats endpoint unreachable (${error.message}); using inline fallbacks`);
    return {};
  }
}

/** Swap {{stat:key|fallback}} tokens for live values, recursively. */
function resolveTokens(value, stats) {
  if (typeof value === 'string') {
    return value.replace(new RegExp(live.TOKEN.source, 'g'), (match, key, fallback) =>
      stats[key] != null ? Number(stats[key]).toLocaleString('en-GB') : (fallback || ''));
  }
  if (Array.isArray(value)) return value.map(item => resolveTokens(item, stats));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [key, item] of Object.entries(value)) out[key] = resolveTokens(item, stats);
    return out;
  }
  return value;
}

function sameAs(contact) {
  return [
    `https://github.com/${contact.github}`,
    `https://www.linkedin.com/in/${contact.linkedin}/`,
    `https://x.com/${contact.twitter}`
  ];
}

// ── cv.json ──
function buildCV(stats) {
  const p = resolveTokens(profile, stats);
  const cv = {
    name: p.name,
    headline: p.headline,
    url: `${DOMAIN}/`,
    generated: new Date().toISOString().split('T')[0],
    availability: {
      status: p.availability.status,
      seeking: p.availability.text,
      based: p.availability.based,
      regions: p.availability.regions
    },
    contact: {
      email: p.contact.email,
      website: `${DOMAIN}/`,
      profiles: sameAs(p.contact)
    },
    skills: p.skills,
    experience: p.work_history.map(job => ({
      title: job.title,
      company: job.company,
      location: job.location,
      dates: job.dates,
      current: Boolean(job.active),
      summary: job.summary,
      highlights: job.proof_points,
      technologies: job.tech,
      outcome: job.outcome
    })),
    protocols: p.protocols,
    achievements: p.achievements.filter(item => !OMIT.test(item)),
    speaking: p.speaking,
    recognition: p.media_recognition,
    links: {
      mcp: `${MCP_ORIGIN}/mcp`,
      mcp_server_card: `${MCP_ORIGIN}/mcp/server-card`,
      llms: `${DOMAIN}/llms.txt`,
      portfolio: `${DOMAIN}/portfolio/`,
      writing: `${DOMAIN}/thoughts/`,
      feed: `${DOMAIN}/feed.xml`
    }
  };

  fs.writeFileSync(path.join(ROOT, 'cv.json'), JSON.stringify(cv, null, 2) + '\n');
  console.log(`Generated cv.json (${cv.experience.length} roles)`);
  return cv;
}

// ── llms.txt ──
function buildLlmsTxt(cv, stats) {
  const line = (title, url, notes) => `- [${title}](${url})${notes ? ': ' + notes : ''}`;
  const sections = [];

  sections.push([
    '## Profile',
    line('Structured CV (JSON)', `${DOMAIN}/cv.json`, 'roles, skills, protocols and achievements in one document'),
    line('MCP server', `${MCP_ORIGIN}/`, `ask about availability and experience, score a job description, or request an intro; connect to ${MCP_ORIGIN}/mcp (streamable HTTP, no key needed)`),
    line('CVs', `${DOMAIN}/cvs/`, 'CTO, RegTech and DevRel versions with PDF downloads'),
    line('Workflow', `${DOMAIN}/workflow/`, 'how the work gets built, agents included'),
    line('RegTech', `${DOMAIN}/regtech/`, 'regulatory technology background')
  ].join('\n'));

  sections.push(['## Writing',
    ...thoughts.filter(t => !t.draft).map(t =>
      line(t.title, `${DOMAIN}/thoughts/${t.slug}/`, resolveTokens(t.excerpt, stats)))
  ].join('\n'));

  sections.push(['## Portfolio',
    ...portfolio.filter(item => item.slug).map(item =>
      line(item.title, `${DOMAIN}/portfolio/${item.slug}/`, resolveTokens(item.summary, stats)))
  ].join('\n'));

  sections.push(['## Open source',
    ...opensource.filter(item => item.slug).map(item =>
      line(item.title, `${DOMAIN}/open-source/${item.slug}/`, resolveTokens(item.description, stats)))
  ].join('\n'));

  const seen = new Set();
  const talks = speaking.filter(s => s.slug && !seen.has(s.slug) && seen.add(s.slug));
  sections.push(['## Optional',
    ...talks.map(s => line(s.title, `${DOMAIN}/speaking/${s.slug}/`, resolveTokens(s.description, stats))),
    line('RSS feed', `${DOMAIN}/feed.xml`)
  ].join('\n'));

  const text = [
    `# ${cv.name}`,
    `> ${cv.headline}. ${cv.availability.seeking}. Based in ${cv.availability.based}.`,
    `Contact: ${cv.contact.email}. Profiles: ${cv.contact.profiles.join(', ')}.`,
    ...sections
  ].join('\n\n') + '\n';

  fs.writeFileSync(path.join(ROOT, 'llms.txt'), text);
  console.log(`Generated llms.txt (${text.split('\n').filter(l => l.startsWith('- [')).length} links)`);
}

// ── schema.org Person in index.html ──
// JSON-LD is data, not code, and crawlers only read it when it is in the
// served HTML, so it is the one inline <script> the site allows. It is
// generated here and never edited by hand.
const START = '<!-- agent-profile:start -->';
const END = '<!-- agent-profile:end -->';

function buildPersonJsonLd(cv) {
  const [locality, region] = cv.availability.based.replace(/\s*\(.*\)\s*$/, '').split(',').map(s => s.trim());
  const current = cv.experience.find(job => job.current);
  const knowsAbout = [...new Set(Object.values(cv.skills).flat())];

  const person = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: cv.name,
    url: cv.url,
    email: `mailto:${cv.contact.email}`,
    jobTitle: 'Engineering Leader',
    description: `${cv.headline}. ${cv.availability.seeking}.`,
    address: { '@type': 'PostalAddress', addressLocality: locality, addressRegion: region, addressCountry: 'GB' },
    sameAs: cv.contact.profiles,
    knowsAbout,
    seeks: { '@type': 'Demand', description: cv.availability.seeking, areaServed: cv.availability.regions.join(', ') },
    ...(current ? { worksFor: { '@type': 'Organization', name: current.company } } : {}),
    subjectOf: { '@type': 'DigitalDocument', encodingFormat: 'application/json', url: `${DOMAIN}/cv.json` }
  };

  // Escape "<" so no value can close the script element early.
  const json = JSON.stringify(person, null, 2).replace(/</g, '\\u003c');
  const block = [
    START,
    '<link rel="alternate" type="application/json" href="/cv.json" title="Structured CV">',
    '<link rel="alternate" type="text/plain" href="/llms.txt" title="llms.txt">',
    '<link rel="alternate" type="application/ai-catalog+json" href="/.well-known/ai-catalog.json" title="AI Catalog (MCP server)">',
    '<script type="application/ld+json">',
    json,
    '</script>',
    END
  ].join('\n');

  const indexPath = path.join(ROOT, 'index.html');
  const html = fs.readFileSync(indexPath, 'utf8');
  let updated;
  if (html.includes(START) && html.includes(END)) {
    updated = html.slice(0, html.indexOf(START)) + block + html.slice(html.indexOf(END) + END.length);
  } else {
    updated = html.replace('</head>', block + '\n</head>');
  }
  fs.writeFileSync(indexPath, updated);
  console.log(`Updated index.html Person data (${knowsAbout.length} skills)`);
}

// ── MCP server discovery and data ──
// The AI Catalog is how an agent finds the MCP server from the domain alone
// (MCP server card discovery, docs/discovery.md in experimental-ext-server-card).
function buildAiCatalog() {
  const catalog = {
    specVersion: '1.0',
    entries: [{
      identifier: 'urn:air:smalley.my:mcp:mark',
      type: 'application/mcp-server-card+json',
      url: `${MCP_ORIGIN}/mcp/server-card`
    }]
  };
  fs.mkdirSync(path.join(ROOT, '.well-known'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, '.well-known/ai-catalog.json'), JSON.stringify(catalog, null, 2) + '\n');
  console.log('Generated .well-known/ai-catalog.json');
}

// match_role runs in the Worker against the same proof points the CLI reads
// from the three public CV pages.
function buildProofs() {
  const proofs = {};
  for (const variant of ['cto', 'regtech', 'devrel']) proofs[variant] = getProofPoints(variant);
  fs.writeFileSync(path.join(ROOT, 'mcp/profile/data/proofs.json'), JSON.stringify(proofs, null, 2) + '\n');
  console.log(`Generated mcp/profile/data/proofs.json (${Object.values(proofs).flat().length} proof points)`);
}

(async () => {
  const stats = await fetchStats();
  const cv = buildCV(stats);
  buildLlmsTxt(cv, stats);
  buildPersonJsonLd(cv);
  buildAiCatalog();
  buildProofs();
})();
