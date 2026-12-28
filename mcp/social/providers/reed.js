// Reed.co.uk Jobseeker API.
//
// The largest UK board for small and mid-sized employers, with good regional
// coverage outside London. Free key from https://www.reed.co.uk/developers/jobseeker,
// stored in the macOS Keychain under the service name "reed-api-key".
// The API uses HTTP Basic auth with the key as the username and no password.

import { execFileSync } from 'child_process';
import { termMatchers, decodeEntities } from './ats-boards.js';

const API = 'https://www.reed.co.uk/api/1.0';
let cachedKey = null;

function apiKey() {
  if (cachedKey) return cachedKey;
  try {
    cachedKey = execFileSync('security', ['find-generic-password', '-s', 'reed-api-key', '-w'], { encoding: 'utf-8' }).trim();
  } catch {
    throw new Error('Reed API key not found. Add it with: security add-generic-password -a "$USER" -s reed-api-key -w "$(pbpaste)" -U');
  }
  return cachedKey;
}

async function reedGet(path) {
  const auth = Buffer.from(`${apiKey()}:`).toString('base64');
  const response = await fetch(`${API}${path}`, {
    headers: { 'Authorization': `Basic ${auth}` },
    signal: AbortSignal.timeout(20000)
  });
  if (!response.ok) throw new Error(`Reed API HTTP ${response.status}`);
  return response.json();
}

// Reed dates come as dd/mm/yyyy.
function isoDate(reedDate = '') {
  const [day, month, year] = reedDate.split('/');
  return year ? `${year}-${month}-${day}` : '';
}

// Reed's keyword search matches any word anywhere in the listing, so "CTO" brings
// back finance jobs and "engineering manager" brings back factory roles. Three
// filters run on every result, in this order:
//   1. the title must hold one of the searched phrases as whole words
//   2. the role must not be sales, trading, deal advisory or recruitment
//   3. the listing must not be industrial engineering (factory, plant, depot,
//      civil) unless it also mentions software
const NOISE_TITLE = /\b(business development|sales|channel|account (manager|executive|director)|merchant|trader|recruit(er|ment)|estimator|surveyor|buyer|m&a)\b/i;
// Deal and sales roles often mention fintech or crypto, which would pass the
// software check, so these drop the listing outright. OTE is case-sensitive on purpose.
const DEAL_TEXT = /\b(m&a|investment banking|corporate finance)\b|\bOTE\b/;
const INDUSTRIAL_TITLE = /\b(electronics?|electrical|mechanical|maintenance|production|manufacturing|facilities|civil|structural|design\s*(\/\s*)?engineering)\b/i;
const INDUSTRIAL_TEXT = /\b(manufactur\w*|factory|factories|food|bakery|fmcg|cnc|shift pattern|production (line|site)|plant|depot|fleet|major repairs?|civil engineer\w*|infrastructure (project|business)|engineering controller)\b/i;
const SOFTWARE_TEXT = /\b(software|saas|cloud|aws|azure|developers?|full[- ]stack|devops|typescript|python|java|microservices|blockchain|smart contracts?|crypto|fintech|data platform)\b/i;

function rejectReason(job, matchers) {
  if (matchers.length && !matchers.some(m => m.test(job.title))) return 'title';
  if (NOISE_TITLE.test(job.title) || DEAL_TEXT.test(job.description)) return 'sales/trading';
  const text = `${job.title} ${job.description}`;
  if (INDUSTRIAL_TITLE.test(job.title) || (INDUSTRIAL_TEXT.test(text) && !SOFTWARE_TEXT.test(text))) return 'industrial';
  return null;
}

function toJob(job) {
  return {
    title: decodeEntities(job.jobTitle || ''),
    company: job.employerName,
    location: job.locationName,
    posted: isoDate(job.date),
    salary: job.minimumSalary ? `£${job.minimumSalary}–£${job.maximumSalary || job.minimumSalary}` : null,
    url: job.jobUrl,
    job_id: String(job.jobId),
    applications: job.applications,
    description: decodeEntities(job.jobDescription || ''),
    source: 'reed'
  };
}

/**
 * Comma-separated phrases run as separate Reed queries (Reed would otherwise
 * treat "cto, head of engineering" as one bag of words), merged and de-duplicated.
 *
 * @param {string} keywords
 * @param {object} options  { location = 'Leeds', distanceMiles = 30, postedWithinDays, limit = 100, filter = true }
 * @returns {Promise<{jobs: object[], dropped: object}>}  dropped counts results removed per reason
 */
export async function searchReed(keywords, { location = 'Leeds', distanceMiles = 30, postedWithinDays, limit = 100, filter = true } = {}) {
  const queries = keywords.includes(',')
    ? keywords.split(',').map(q => q.trim()).filter(Boolean).slice(0, 6)
    : [keywords.trim()];

  const seen = new Map();
  for (const query of queries) {
    const params = new URLSearchParams({ keywords: query, resultsToTake: String(Math.min(limit, 100)) });
    if (location) {
      params.set('locationName', location);
      params.set('distanceFromLocation', String(distanceMiles));
    }
    const data = await reedGet(`/search?${params}`);
    for (const raw of data.results || []) {
      if (!seen.has(raw.jobId)) seen.set(raw.jobId, toJob(raw));
    }
  }

  const cutoff = postedWithinDays ? Date.now() - postedWithinDays * 86400000 : 0;
  const matchers = termMatchers(keywords);
  const dropped = {};
  const jobs = [];
  for (const job of seen.values()) {
    const reason = cutoff && new Date(job.posted).getTime() < cutoff ? 'too old'
      : filter ? rejectReason(job, matchers) : null;
    if (reason) dropped[reason] = (dropped[reason] || 0) + 1;
    else jobs.push(job);
  }
  return { jobs, dropped };
}

export async function fetchReedJob(jobId) {
  const job = await reedGet(`/jobs/${jobId}`);
  return {
    title: job.jobTitle,
    company: job.employerName,
    location: job.locationName,
    salary: job.salary,
    url: job.jobUrl || job.externalUrl,
    description: (job.jobDescription || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  };
}
