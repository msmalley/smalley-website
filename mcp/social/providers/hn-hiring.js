// Hacker News "Ask HN: Who is hiring?" threads.
//
// Posted on the first weekday of each month by the whoishiring account. Each
// top-level comment is one company's post, conventionally opening with a line
// like "Company | Role | Location | REMOTE | Salary". Founders and early hires
// write most of them, so they reach small companies that never use a job board.

import { isUkReachable, termMatchers } from './ats-boards.js';

const ALGOLIA = 'https://hn.algolia.com/api/v1';

async function getJson(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`HTTP ${response.status} from ${url}`);
  return response.json();
}

function toText(html = '') {
  return html
    .replace(/<p>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&#x2F;/g, '/').replace(/&#x27;/g, "'").replace(/&quot;/g, '"')
    .replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&')
    .trim();
}

// The latest monthly thread, or the one `monthsBack` months earlier.
async function findThread(monthsBack = 0) {
  const data = await getJson(`${ALGOLIA}/search_by_date?tags=story,author_whoishiring&hitsPerPage=12`);
  const threads = (data.hits || []).filter(hit => /who is hiring/i.test(hit.title));
  return threads[monthsBack] || null;
}

/**
 * Search one monthly thread for posts matching the keywords and a UK-reachable location.
 * @param {string} keywords  Terms matched as whole words anywhere in the post; commas keep phrases together.
 * @param {object} options   { monthsBack = 0, ukOnly = true }
 */
export async function searchHnHiring(keywords = '', { monthsBack = 0, ukOnly = true } = {}) {
  const thread = await findThread(monthsBack);
  if (!thread) return { thread: null, jobs: [] };

  const item = await getJson(`${ALGOLIA}/items/${thread.objectID}`);
  const matchers = termMatchers(keywords);

  const jobs = (item.children || [])
    .filter(comment => comment.text)
    .map(comment => {
      const text = toText(comment.text);
      const header = text.split('\n')[0];
      const parts = header.split('|').map(part => part.trim());
      return {
        company: parts[0] || '',
        title: parts.slice(1).join(' | ') || header,
        header,
        location: header,
        posted: (comment.created_at || '').slice(0, 10),
        url: `https://news.ycombinator.com/item?id=${comment.id}`,
        description: text,
        source: 'hn-whoishiring'
      };
    })
    .filter(job => {
      if (matchers.length && !matchers.some(re => re.test(job.description))) return false;
      if (!ukOnly || isUkReachable(job.header)) return true;
      // A header that only says "REMOTE" can still be UK-friendly if the body says so.
      return /\bremote\b/i.test(job.header)
        && !/\b(us|usa|u\.s\.|america|canada|work authori[sz]ation)\b/i.test(job.header)
        && /\b(uk|united kingdom|europe|emea)\b/i.test(job.description);
    });

  return { thread: thread.title, thread_url: `https://news.ycombinator.com/item?id=${thread.objectID}`, jobs };
}
