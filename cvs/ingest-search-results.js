const fs = require('fs');
const path = require('path');
const { classifyAll, fetchAndEnrich, requiresClearance } = require('./enrich-jobs.js');
const { matchJob } = require('./match-job.js');
const { sweepTerminal } = require('./job-archive.js');
const { syncDashboard } = require('./dashboard-sync.js');

const jobsPath = path.resolve(__dirname, 'jobs.json');

function loadJobs() {
  return JSON.parse(fs.readFileSync(jobsPath, 'utf-8'));
}

function saveJobs(data) {
  sweepTerminal(data);
  fs.writeFileSync(jobsPath, JSON.stringify(data, null, 2) + '\n');
  syncDashboard();
}

function generateId(company, role) {
  const slug = `${company}-${role}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);
  return `${slug}-${Date.now().toString(36)}`;
}

const COMPANY_ALIASES = {
  'tether operations limited': 'tether',
  'cow dao (cow swap)': 'cow dao',
  'cow protocol (cow swap)': 'cow dao',
  'cow dao': 'cow dao',
};

function normCompany(s) {
  const lower = (s || '').toLowerCase().trim();
  return COMPANY_ALIASES[lower] || lower.replace(/[^a-z0-9]/g, '');
}

function normRole(s) {
  return (s || '').toLowerCase()
    .replace(/\(100%\s*remote.*?\)/g, '')
    .replace(/\(remote.*?\)/g, '')
    .replace(/worldwide/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function isDuplicate(existing, candidate) {
  const candCompany = normCompany(candidate.company);
  const candRole = normRole(candidate.title);

  for (const job of existing) {
    const jobLid = job.linkedin_job_id || (job.channel && job.channel.linkedin_job_id);
    if (jobLid && candidate.job_id && String(jobLid) === String(candidate.job_id)) return true;
    const cMatch = normCompany(job.company) === candCompany;
    const rMatch = normRole(job.role) === candRole;
    if (cMatch && rMatch && candCompany) return true;
  }
  return false;
}

function loadArchive() {
  const archivePath = path.resolve(__dirname, 'jobs-archive.json');
  if (!fs.existsSync(archivePath)) return [];
  const data = JSON.parse(fs.readFileSync(archivePath, 'utf-8'));
  return data.jobs || [];
}

const REJECT_COMPANIES = [
  'tether', 'tether operations limited',
  // Declined sources
  'jack & jill', 'jack and jill',
  // Haystack and its Haysto brand: avoided in general (2026-12-15)
  'haysto',
];

// Exact-name blocks, for names too short to substring-match safely ("dex" is
// inside "Index" and "Dexcom").
const REJECT_COMPANIES_EXACT = ['dex', 'actai', 'haystack'];

const REJECT_TITLES = [
  // Sales / BD / marketing
  'business development', 'sales director', 'sales manager', 'account executive',
  'account manager', 'country manager', 'marketing lead', 'marketing manager',
  'marketing strategy', 'growth manager', 'head of sales', 'director of marketing',
  'head of marketing', 'chief growth', 'head of growth', 'communications',
  'site development', 'program management',
  // Content / social / design
  'content creator', 'social media', 'social account manager', 'graphic design',
  'ui/ux designer', 'ux researcher', 'copywriter',
  // HR / legal / finance / ops
  'recruiter', 'talent acquisition', 'people technology',
  'legal counsel', 'legal lead', 'legal operations', 'corporate counsel', 'litigator', 'paralegal',
  'accountant', 'bookkeeper', 'payroll', 'attorney', 'finance lead', 'finance manager', 'head of finance', 'finance director',
  'customer support', 'customer success',
  // Junior / intern
  'intern', 'junior developer', 'junior engineer', 'junior front-end',
  'junior social', 'junior ip',
  // IC roles outside Mark's target stacks. Senior, staff and principal software,
  // backend, full-stack and blockchain engineering roles are wanted since the
  // standard-template CVs started aiming below leadership titles.
  'rust developer', 'rust engineer', 'solidity developer', 'smart contract engineer',
  'solana developer',
  'qa engineer', 'quality engineer', 'test engineer', 'sdet', 'security engineer',
  'data scientist', 'data analyst', 'data engineer', 'ml engineer', 'machine learning engineer',
  'mobile engineer', 'android developer', 'ios developer',
  'devops engineer', 'sre', 'site reliability',
  'frontend developer', 'integrations engineer',
  // Analyst-level roles
  'governance analyst', 'compliance analyst', 'compliance case analyst',
  'research analyst', 'risk analyst',
  // Compliance-officer leadership (MLRO-track); RegTech targets technology roles
  'head of compliance',
  // Customer-embedded engineering, repeatedly declined
  'forward deployed'
];

const REJECT_PATTERNS = [
  /^(senior|staff|principal)\s+(data|frontend|smart contract|mobile)\s+engineer/i,
  /^(junior|graduate|associate)\s+.*(engineer|developer)/i,
  /early career/i,
  /product owner/i,
  // Legal practice roles, not legal-tech product or engineering roles
  /\blegal\b(?!.*\b(product|engineer|developer|ai|tech))/i,
  /co-?founder/i,
  // AWS partner/specialist roles (vendor certification track)
  /\baws\b/i,
  // Compliance, financial crime and counsel roles of any seniority. Only
  // engineering roles that build compliance systems get through.
  /^(?!.*\b(engineer|developer|architect)\b).*(complian|\bmlro\b|financial crime|\bcounsel\b)/i,
  // Physical and civil engineering: a regional search ("Engineering Manager,
  // Leeds") returns plant, rail and building roles alongside software ones
  /\b(maintenance|shift manager|maritime|flood|nuclear|rail|smart buildings|automation engineering|mechanical|electrical|civil|structural)\b/i,
  // Single-vendor platform specialisms outside the stack
  /\b(salesforce|gis|databricks|servicenow|dynamics 365|sap)\b/i,
  // Internal IT management rather than software or product engineering
  /^head of (information technology|it)\b/i
];

function isIrrelevantRole(title, company) {
  if (company && REJECT_COMPANIES.some(r => company.toLowerCase().includes(r))) return true;
  if (company && REJECT_COMPANIES_EXACT.includes(company.toLowerCase().trim())) return true;
  if (!title) return false;
  const t = title.toLowerCase();
  if (REJECT_TITLES.some(r => t.includes(r))) return true;
  if (REJECT_PATTERNS.some(rx => rx.test(title))) return true;
  return false;
}

// Mark is UK-based and is focusing on UK roles. A remote listing only counts
// when it is UK-remote or names nowhere at all: "Remote (San Francisco, CA)",
// "Spain - Remote" and "NY / SF / Remote" are someone else's remote.
const UK_LOCATIONS = [
  'united kingdom', 'great britain', 'england', 'scotland', 'wales',
  'northern ireland', 'london', 'edinburgh', 'glasgow', 'cardiff', 'belfast',
  'manchester', 'birmingham', 'leeds', 'bristol', 'liverpool', 'sheffield',
  'newcastle', 'nottingham', 'cambridge', 'oxford', 'brighton', 'reading',
  'plymouth', 'leicester', 'coventry', 'southampton', 'aberdeen', 'halifax',
  'bradford', 'huddersfield', 'wakefield', 'yorkshire'
];

function isUkPlace(loc) {
  // A bare "uk" token, without matching "ukraine".
  if (/\buk\b/.test(loc)) return true;
  // "york" on its own, never "new york".
  if (/(^|[^a-z])york\b/.test(loc) && !/new york/.test(loc)) return true;
  return UK_LOCATIONS.some(uk => loc.includes(uk));
}

function isIrrelevantLocation(location) {
  // No stated location is not evidence of a bad one; keep it for review.
  const loc = (location || '').toLowerCase().trim();
  if (!loc) return false;
  if (isUkPlace(loc)) return false;

  // Remote with nothing else named stays; remote tied to another place goes.
  const rest = loc.replace(/\b(fully |100% )?remote\b|\bworldwide\b|\banywhere\b|[^a-z]+/g, '');
  return rest.length > 0;
}

function ingest(searchResults) {
  const data = loadJobs();
  const existing = data.jobs;
  const archived = loadArchive();
  const allKnown = existing.concat(archived);
  let added = 0;
  let skipped = 0;
  const newIds = [];

  const candidates = Array.isArray(searchResults) ? searchResults : (searchResults.jobs || []);

  let filtered = 0;
  for (const c of candidates) {
    if (isDuplicate(allKnown, c)) {
      skipped++;
      continue;
    }

    // A listing with no employer named cannot be judged or applied to; the
    // crypto.jobs feed sends these with only a title and an aggregator link.
    if (!(c.company || '').trim()) {
      filtered++;
      continue;
    }

    if (isIrrelevantRole(c.title, c.company)) {
      filtered++;
      continue;
    }

    if (isIrrelevantLocation(c.location)) {
      filtered++;
      continue;
    }

    const id = generateId(c.company || 'unknown', c.title || 'unknown');

    // Score immediately if description available from API (web3.career, etc)
    let scored = null;
    if (c.description && c.description.length > 50) {
      scored = matchJob(c.description);
    }

    const job = {
      id,
      added: new Date().toISOString().split('T')[0],
      status: scored ? (scored.score >= 50 ? 'new' : 'low_match') : 'discovered',
      company: c.company || '',
      role: c.title || '',
      location: c.location || '',
      variant: scored ? scored.variant : null,
      score: scored ? scored.score : null,
      scores: scored ? scored.scores : null,
      confidence: scored ? scored.confidence : null,
      requirements_found: scored ? scored.requirements_found : null,
      matched: scored ? scored.matched : null,
      gaps: scored ? scored.gaps : [],
      proof_points: scored ? scored.proof_points : [],
      // SC/DV clearance is out of reach (needs 5 years UK residency); the flag
      // keeps the job off the actionable list until someone rejects it.
      ...(requiresClearance(`${c.description || ''} ${c.snippet || ''}`) ? { clearance_required: true } : {}),
      source_url: (c.url || '').replace(/^(https?:\/\/)uk\.linkedin\.com/, '$1www.linkedin.com')
        || (c.job_id ? `https://www.linkedin.com/jobs/view/${c.job_id}/` : ''),
      source: c.source || 'unknown',
      // Only LinkedIn listings carry a LinkedIn id. Greenhouse and Reed ids are numeric
      // too, and treating them as LinkedIn ids sends the description fetch to the wrong job.
      linkedin_job_id: isLinkedInListing(c)
        ? c.job_id || ((c.url || '').match(/(\d{10,})/) || [])[1] || null
        : null,
      cover_letter: null,
      notes: `Auto-discovered ${new Date().toISOString().split('T')[0]}. Posted: ${c.posted || 'unknown'}.`
    };

    existing.push(job);
    allKnown.push(job); // so a listing repeated within one batch is caught too
    newIds.push(id);
    added++;
  }

  saveJobs(data);
  classifyAll(true);

  return { added, skipped, filtered, total: existing.length, newIds: newIds };
}

function isLinkedInListing(candidate) {
  if (/linkedin\.com/i.test(candidate.url || '')) return true;
  return !candidate.url && /^linkedin/i.test(candidate.source || '');
}

// Copy a match result onto a job, flagging short ads as low confidence.
function applyScore(job, result, description) {
  job.score = result.score;
  job.scores = result.scores;
  job.confidence = result.confidence;
  job.variant = result.variant;
  job.requirements_found = result.requirements_found;
  job.matched = result.matched;
  job.gaps = result.gaps;
  job.proof_points = result.proof_points;
  if (requiresClearance(description)) job.clearance_required = true;
  if (result.requirements_found < MIN_SCORABLE) { job.status = 'needs_jd'; return; }
  if (result.requirements_found < MIN_REQUIREMENTS) { job.thin_jd = true; job.confidence = 'low'; } else delete job.thin_jd;
  job.status = result.score >= 50 ? 'new' : 'low_match';
}

async function fetchAndScore(newIds) {
  if (!newIds || newIds.length === 0) return { fetched: 0, scored: 0 };

  let load;
  try {
    ({ load } = await import('cheerio'));
  } catch {
    const cheerioPath = path.resolve(__dirname, '../mcp/social/node_modules/cheerio/dist/commonjs/index.js');
    ({ load } = require(cheerioPath));
  }

  const data = loadJobs();
  const targetJobs = data.jobs.filter(j => newIds.includes(j.id) && j.linkedin_job_id);
  let fetched = 0;
  let scored = 0;

  // Employer-board jobs (Greenhouse, Lever, Ashby, Workable, Teamtailor) have
  // no LinkedIn page, but the boards publish full descriptions. The MCP search
  // drops them to keep responses small, so read the boards again here.
  const ATS_SOURCES = ['greenhouse', 'lever', 'ashby', 'workable', 'teamtailor'];
  const boardJobs = data.jobs.filter(j => newIds.includes(j.id) && !j.linkedin_job_id && ATS_SOURCES.includes(j.source));
  if (boardJobs.length) {
    try {
      const { searchAtsBoards } = await import('../mcp/social/providers/ats-boards.js');
      const { jobs: live } = await searchAtsBoards('', { ukOnly: false, includeDescription: true });
      const byUrl = new Map(live.map(l => [l.url, l.description || '']));
      for (const job of boardJobs) {
        const description = byUrl.get(job.source_url);
        if (!description || description.length <= 50) continue;
        fetched++;
        applyScore(job, matchJob(description), description);
        scored++;
        console.log(`  ✓ ${job.company}: ${job.role} (${job.score}, ${job.variant}${job.thin_jd ? ', thin' : ''})`);
      }
    } catch (e) {
      console.log(`  Employer boards: ${e.message}`);
    }
  }

  for (const job of targetJobs) {
    try {
      const url = `https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/${job.linkedin_job_id}`;
      const response = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
          'Accept': 'text/html',
          'Accept-Language': 'en-US,en;q=0.9'
        }
      });

      if (response.status === 999) {
        console.log(`  Rate limited at job ${fetched + 1}. Stopping fetch.`);
        break;
      }
      if (!response.ok) {
        console.log(`  ${job.company} - ${job.role}: HTTP ${response.status}`);
        await new Promise(r => setTimeout(r, 1500 + Math.random() * 1000));
        continue;
      }

      const html = await response.text();
      const $ = load(html);
      const description = $('div.description__text, div.show-more-less-html__markup').text().trim();
      fetched++;

      if (description && description.length > 50) {
        const result = matchJob(description);
        job.score = result.score;
        job.scores = result.scores;
        job.confidence = result.confidence;
        job.variant = result.variant;
        job.requirements_found = result.requirements_found;
        job.matched = result.matched;
        job.gaps = result.gaps;
        job.proof_points = result.proof_points;
        if (requiresClearance(description)) job.clearance_required = true;
        job.status = result.score >= 50 ? 'new' : 'low_match';
        scored++;
        console.log(`  [${result.score}] ${job.company} - ${job.role} (${result.variant}, ${result.confidence})`);
      }

      if (job.channel) job.channel._fetched = true;
      await new Promise(r => setTimeout(r, 1500 + Math.random() * 1000));
    } catch (e) {
      console.log(`  ${job.company} - ${job.role}: error - ${e.message}`);
    }
  }

  saveJobs(data);
  return { fetched, scored };
}

const MIN_REQUIREMENTS = 10;
// Short ads (a few bullets, common on Reed and small employers) still say enough
// to rank. Between this and MIN_REQUIREMENTS a job is scored at low confidence and
// flagged thin_jd, instead of sitting in needs_jd where nobody sees it.
const MIN_SCORABLE = 4;

async function validateAndRefetch() {
  let load;
  try {
    ({ load } = await import('cheerio'));
  } catch {
    const cheerioPath = path.resolve(__dirname, '../mcp/social/node_modules/cheerio/dist/commonjs/index.js');
    ({ load } = require(cheerioPath));
  }

  const data = loadJobs();
  // Only open leads: re-scoring resets status, which must never touch an applied or held job.
  const OPEN = ['needs_jd', 'new', 'discovered', 'low_match'];
  const underScored = data.jobs.filter(j =>
    OPEN.includes(j.status) && j.requirements_found != null && j.requirements_found < MIN_REQUIREMENTS && j.linkedin_job_id
      && !(j.thin_jd && j.status !== 'needs_jd')
  );

  if (!underScored.length) {
    console.log('All jobs have adequate requirement extraction (>= ' + MIN_REQUIREMENTS + ').');
    return { refetched: 0, improved: 0, still_thin: 0 };
  }

  console.log(`Validating ${underScored.length} jobs with <${MIN_REQUIREMENTS} requirements...`);
  let refetched = 0, improved = 0, still_thin = 0;

  for (const job of underScored) {
    try {
      const url = `https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/${job.linkedin_job_id}`;
      const response = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
          'Accept': 'text/html',
          'Accept-Language': 'en-US,en;q=0.9'
        }
      });

      if (response.status === 999) {
        console.log(`  Rate limited after ${refetched} fetches.`);
        break;
      }
      if (!response.ok) continue;

      const html = await response.text();
      const $ = load(html);
      const description = $('div.description__text, div.show-more-less-html__markup').text().trim();
      refetched++;

      if (description && description.length > 100) {
        const result = matchJob(description);
        if (result.requirements_found >= MIN_SCORABLE) {
          const thin = result.requirements_found < MIN_REQUIREMENTS;
          const oldReqs = job.requirements_found;
          job.score = result.score;
          job.scores = result.scores;
          job.confidence = result.confidence;
          job.variant = result.variant;
          job.requirements_found = result.requirements_found;
          job.matched = result.matched;
          job.gaps = result.gaps;
          job.proof_points = result.proof_points;
          if (requiresClearance(description)) job.clearance_required = true;
          if (thin) { job.thin_jd = true; job.confidence = 'low'; } else delete job.thin_jd;
          job.status = result.score >= 50 ? 'new' : 'low_match';
          improved++;
          console.log(`  ✓ [${oldReqs}->${result.requirements_found} reqs${thin ? ', thin' : ''}] ${job.company}: ${job.role} (${result.score}, ${result.variant})`);
        } else {
          still_thin++;
          job.status = 'needs_jd';
          console.log(`  ✗ ${job.company}: ${job.role} — still thin (${result.requirements_found} reqs), marked needs_jd`);
        }
      } else {
        still_thin++;
        job.status = 'needs_jd';
        console.log(`  ✗ ${job.company}: ${job.role} — no description available, marked needs_jd`);
      }

      await new Promise(r => setTimeout(r, 1200 + Math.random() * 800));
    } catch (e) {
      console.log(`  ${job.company}: ${job.role} — error: ${e.message}`);
    }
  }

  saveJobs(data);
  console.log(`\nValidation complete: ${improved} improved, ${still_thin} still thin, ${refetched} fetched.`);
  return { refetched, improved, still_thin };
}

function ingestFromFile(filePath) {
  const raw = fs.readFileSync(filePath, 'utf-8');
  const results = JSON.parse(raw);
  return ingest(results);
}

if (require.main === module) {
  const arg = process.argv[2];
  if (!arg) {
    console.log(`Ingest search results into job pipeline.

Usage:
  node ingest-search-results.js <results.json>     Ingest from file
  echo '{"jobs":[...]}' | node ingest-search-results.js --stdin   Ingest from stdin
  node ingest-search-results.js --validate         Re-fetch jobs with <${MIN_REQUIREMENTS} requirements
  node ingest-search-results.js --score-pending    Score all discovered/unscored jobs
  node ingest-search-results.js --check-open       Verify all LinkedIn jobs are still open

Options:
  --no-score       Skip fetching descriptions and scoring (classify only)
  --validate       Re-fetch and re-score under-extracted jobs
  --score-pending  Fetch descriptions and score jobs stuck in discovered/new
  --check-open     Hit LinkedIn API to verify jobs are still accepting applications
`);
    process.exit(0);
  }

  if (arg === '--check-open') {
    (async () => {
      const data = loadJobs();
      const withId = data.jobs.filter(j => j.linkedin_job_id);
      console.log(`Checking ${withId.length} jobs for liveness...`);
      const closed = [];
      for (const j of withId) {
        try {
          const url = `https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/${j.linkedin_job_id}`;
          const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36' } });
          if (res.status === 404 || res.status === 403) { closed.push(j); console.log(`  CLOSED: ${j.company} — ${j.role}`); }
          else if (res.status === 999) { console.log('  Rate limited, stopping.'); break; }
          else {
            const html = await res.text();
            if (html.includes('No longer accepting') || html.includes('no longer available')) { closed.push(j); console.log(`  CLOSED: ${j.company} — ${j.role}`); }
          }
          await new Promise(r => setTimeout(r, 1500));
        } catch (e) { /* skip */ }
      }
      if (closed.length > 0) {
        const archivePath = path.resolve(__dirname, 'jobs-archive.json');
        let archive = { jobs: [], updated: '' };
        if (fs.existsSync(archivePath)) archive = JSON.parse(fs.readFileSync(archivePath, 'utf-8'));
        for (const j of closed) {
          j.status = 'closed';
          archive.jobs.push(j);
          data.jobs = data.jobs.filter(x => x.id !== j.id);
        }
        archive.updated = new Date().toISOString().split('T')[0];
        fs.writeFileSync(archivePath, JSON.stringify(archive, null, 2) + '\n');
        syncDashboard();
        saveJobs(data);
      }
      console.log(`\nDone: ${closed.length} closed, ${data.jobs.length} remaining.`);
    })();
  } else if (arg === '--validate') {
    validateAndRefetch().catch(e => console.error(e.message));
  } else if (arg === '--score-pending') {
    const data = loadJobs();
    const pending = data.jobs.filter(j => j.id && (j.status === 'discovered' || (j.status === 'new' && j.score == null)));
    const ids = pending.map(j => j.id);
    console.log(`Scoring ${ids.length} pending jobs (discovered + unscored new)...`);
    if (ids.length === 0) { console.log('Nothing to score.'); process.exit(0); }
    fetchAndScore(ids).then(r => {
      console.log(`\nScored: ${r.scored}/${r.fetched} fetched jobs.`);
    }).catch(e => console.error(e.message));
  } else {
    const noScore = process.argv.includes('--no-score');

    let result;
    if (arg === '--stdin') {
      const input = fs.readFileSync(0, 'utf-8');
      result = ingest(JSON.parse(input));
    } else {
      result = ingestFromFile(arg);
    }

    console.log(`Ingested: ${result.added} new, ${result.skipped} duplicates, ${result.filtered} irrelevant filtered. Total pipeline: ${result.total}`);

    if (result.added > 0 && !noScore) {
      console.log(`\nFetching descriptions and scoring ${result.added} new jobs...`);
      fetchAndScore(result.newIds).then(async (scoreResult) => {
        console.log(`Scored: ${scoreResult.scored}/${scoreResult.fetched} fetched jobs.`);
        console.log(`\nRunning validation pass...`);
        await validateAndRefetch();
      }).catch(e => {
        console.error(`Scoring error: ${e.message}`);
      });
    }
  }
}

module.exports = { ingest, isDuplicate, fetchAndScore, validateAndRefetch };
