// Direct employer job boards.
//
// Most smaller companies publish their openings through a hosted applicant
// tracking system, and each of the common ones exposes a public JSON feed per
// company. Reading those feeds finds roles at source: before they reach the
// aggregators, and with the employer's own apply link rather than a recruiter.
//
// The companies to watch live in ../watchlist.json (gitignored), each entry
// naming its ATS and board slug: { "company": "...", "ats": "greenhouse", "slug": "..." }

import { readFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const WATCHLIST_PATH = join(__dirname, '..', 'watchlist.json');

const REQUEST_TIMEOUT_MS = 15000;

async function getJson(url) {
  const response = await fetch(url, {
    headers: { 'Accept': 'application/json', 'User-Agent': 'Mozilla/5.0 (job-watch)' },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  });
  if (!response.ok) throw new Error(`HTTP ${response.status} from ${url}`);
  return response.json();
}

function stripHtml(html = '') {
  return html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
}

// Each adapter fetches one company's board and returns jobs in a common shape:
// { title, company, location, posted, url, description, source }

const adapters = {
  async greenhouse(slug, company) {
    const data = await getJson(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=true`);
    return (data.jobs || []).map(job => ({
      title: job.title,
      company,
      location: job.location?.name || '',
      posted: (job.updated_at || '').slice(0, 10),
      url: job.absolute_url,
      description: stripHtml(decodeEntities(job.content || '')),
      source: 'greenhouse'
    }));
  },

  async lever(slug, company) {
    const data = await getJson(`https://api.lever.co/v0/postings/${slug}?mode=json`);
    return (data || []).map(job => ({
      title: job.text,
      company,
      location: [job.categories?.location, job.workplaceType].filter(Boolean).join(' · '),
      posted: job.createdAt ? new Date(job.createdAt).toISOString().slice(0, 10) : '',
      url: job.hostedUrl,
      description: job.descriptionPlain || stripHtml(job.description),
      source: 'lever'
    }));
  },

  async ashby(slug, company) {
    const data = await getJson(`https://api.ashbyhq.com/posting-api/job-board/${slug}`);
    return (data.jobs || []).filter(job => job.isListed !== false).map(job => ({
      title: job.title,
      company,
      location: [job.location, job.isRemote ? 'Remote' : '', ...(job.secondaryLocations || []).map(l => l.location)]
        .filter(Boolean).join(' · '),
      posted: (job.publishedAt || '').slice(0, 10),
      url: job.jobUrl,
      description: job.descriptionPlain || stripHtml(job.descriptionHtml),
      source: 'ashby'
    }));
  },

  async workable(slug, company) {
    const data = await getJson(`https://apply.workable.com/api/v1/widget/accounts/${slug}?details=true`);
    return (data.jobs || []).map(job => ({
      title: job.title,
      company,
      location: [job.city, job.country, job.telecommuting ? 'Remote' : ''].filter(Boolean).join(', '),
      posted: job.published_on || job.created_at || '',
      url: job.url || job.shortlink,
      description: stripHtml(job.description),
      source: 'workable'
    }));
  },

  async teamtailor(slug, company) {
    // Teamtailor boards publish an RSS feed rather than JSON.
    const response = await fetch(`https://${slug}.teamtailor.com/jobs.rss`, {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });
    if (!response.ok) throw new Error(`HTTP ${response.status} from teamtailor ${slug}`);
    const xml = await response.text();
    return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, item]) => {
      const field = name => (item.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`)) || [])[1] || '';
      const unwrap = text => text.replace(/^<!\[CDATA\[|\]\]>$/g, '').trim();
      return {
        title: unwrap(field('title')),
        company,
        location: [field('tt:city'), field('tt:country')].map(unwrap).filter(Boolean).join(', ')
          || unwrap(field('location')),
        posted: field('pubDate') ? new Date(field('pubDate')).toISOString().slice(0, 10) : '',
        url: unwrap(field('link')),
        description: stripHtml(decodeEntities(unwrap(field('description')))),
        source: 'teamtailor'
      };
    });
  }
};

export function decodeEntities(text) {
  return text
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
}

// UK or UK-reachable remote. Remote tied to another country ("Remote - US") is out,
// matching the rule cvs/ingest-search-results.js enforces downstream.
const UK_PLACE = /\b(uk|united kingdom|england|scotland|wales|london|leeds|manchester|bradford|halifax|huddersfield|wakefield|(?<!new )york|sheffield|yorkshire|newcastle|birmingham|bristol|edinburgh|glasgow|cardiff|cambridge|oxford|nottingham|liverpool|emea|europe)\b/i;
const FOREIGN_REMOTE = /remote\s*[-–(,]\s*(us|usa|united states|canada|india|apac|latam|germany|spain|france|portugal|poland|singapore)\b/i;

export function isUkReachable(location = '') {
  if (FOREIGN_REMOTE.test(location)) return false;
  if (UK_PLACE.test(location)) return true;
  return /^\s*(remote|anywhere|global|worldwide)\s*$/i.test(location);
}

const STOPWORDS = new Set(['of', 'and', 'the', 'a', 'an', 'in', 'for', 'to', '&']);

// Titles spell these out as often as they abbreviate them.
const TITLE_ALIASES = {
  'cto': ['chief technology officer', 'chief technical officer'],
  'vp': ['vice president'],
  'em': ['engineering manager']
};

function phrasePattern(phrase) {
  return phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
}

// "cto, head of engineering" → [/\b(cto|chief technology officer|...)\b/i, /\bhead of engineering\b/i].
// Without commas each word stands alone, minus stopwords.
export function termMatchers(keywords = '') {
  const phrases = keywords.includes(',') ? keywords.split(',') : keywords.split(/\s+/);
  return phrases
    .map(p => p.trim().toLowerCase())
    .filter(p => p && !STOPWORDS.has(p))
    .map(p => {
      const forms = [p, ...(TITLE_ALIASES[p] || [])].map(phrasePattern);
      return new RegExp(`\\b(${forms.join('|')})\\b`, 'i');
    });
}

function loadWatchlist() {
  if (!existsSync(WATCHLIST_PATH)) return [];
  return JSON.parse(readFileSync(WATCHLIST_PATH, 'utf-8')).companies || [];
}

// Runs async work over items with a fixed number in flight, so a long watchlist
// does not open dozens of connections at once.
async function mapLimited(items, limit, worker) {
  const results = [];
  let next = 0;
  async function lane() {
    while (next < items.length) {
      const index = next++;
      results[index] = await worker(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, lane));
  return results;
}

/**
 * Search every watched company's board.
 * @param {string} keywords  Title terms; a job matches if its title holds any of them as whole words.
 *                           Use commas to keep phrases together: "cto, head of engineering, stablecoin".
 * @param {object} options   { ukOnly = true, includeDescription = false }
 */
export async function searchAtsBoards(keywords = '', { ukOnly = true, includeDescription = false } = {}) {
  const matchers = termMatchers(keywords);
  const watchlist = loadWatchlist();
  const failures = [];

  const perCompany = await mapLimited(watchlist, 6, async entry => {
    const adapter = adapters[entry.ats];
    if (!adapter) { failures.push(`${entry.company}: unknown ATS "${entry.ats}"`); return []; }
    try {
      return await adapter(entry.slug, entry.company);
    } catch (err) {
      failures.push(`${entry.company}: ${err.message}`);
      return [];
    }
  });

  const jobs = perCompany.flat().filter(job => {
    if (matchers.length && !matchers.some(re => re.test(job.title || ''))) return false;
    if (ukOnly && !isUkReachable(job.location)) return false;
    return true;
  });

  return {
    companies_checked: watchlist.length,
    failures,
    jobs: jobs.map(job => includeDescription ? job : { ...job, description: undefined })
  };
}

/**
 * Find which ATS hosts a company's board by trying each platform with the given slugs.
 * Returns the first that answers with at least one job, or null.
 */
export async function probeBoard(company, slugs) {
  for (const slug of slugs) {
    for (const [ats, adapter] of Object.entries(adapters)) {
      try {
        const jobs = await adapter(slug, company);
        if (jobs.length) return { company, ats, slug, open_jobs: jobs.length };
      } catch { /* not on this platform */ }
    }
  }
  return null;
}
