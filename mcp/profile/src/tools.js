// The tools this server offers. Every answer comes from data smalley.my
// already publishes: cv.json, and the proof points in the three public CVs.
import { matchJob } from '../../../cvs/match-core.js'
import proofs from '../data/proofs.json'
import { loadProfile } from './profile.js'
import { logCall, allowIntro, queueIntro } from './log.js'

const SITE = 'https://smalley.my'
const CV_LINKS = {
  cto: `${SITE}/cvs/dist/Mark-Smalley-CV-CTO.pdf`,
  regtech: `${SITE}/cvs/dist/Mark-Smalley-CV-RegTech.pdf`,
  devrel: `${SITE}/cvs/dist/Mark-Smalley-CV-DevRel.pdf`,
}
const PROFILE_SECTIONS = ['availability', 'contact', 'skills', 'experience', 'protocols', 'achievements', 'speaking', 'recognition', 'links']

const text = value => ({ content: [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) }] })
const fail = message => ({ content: [{ type: 'text', text: message }], isError: true })

export const TOOLS = [
  {
    name: 'get_profile',
    description: 'Mark Smalley\'s structured profile: roles, skills, protocols, achievements and speaking. Pass a section to get only that part.',
    inputSchema: {
      type: 'object',
      properties: { section: { type: 'string', enum: PROFILE_SECTIONS, description: 'Optional: one section of the profile' } },
    },
    async handler({ section }, run) {
      const profile = await loadProfile(run.env, run.ctx)
      if (section && !PROFILE_SECTIONS.includes(section)) return fail(`Unknown section "${section}". Choose one of: ${PROFILE_SECTIONS.join(', ')}`)
      return text(section ? { [section]: profile[section] } : profile)
    },
  },
  {
    name: 'get_availability',
    description: 'Whether Mark is open to work, which roles he wants, where he can work, and how to reach him.',
    inputSchema: { type: 'object', properties: {} },
    async handler(args, run) {
      const profile = await loadProfile(run.env, run.ctx)
      return text({ ...profile.availability, contact: profile.contact.email, cvs: CV_LINKS })
    },
  },
  {
    name: 'search_experience',
    description: 'Search Mark\'s experience for evidence on a topic (e.g. "custody", "regulators", "MCP", "team growth"). Returns matching highlights with where they come from.',
    inputSchema: {
      type: 'object',
      properties: { query: { type: 'string', description: 'Words to look for' } },
      required: ['query'],
    },
    async handler({ query }, run) {
      const words = String(query || '').toLowerCase().split(/\W+/).filter(w => w.length > 2)
      if (!words.length) return fail('Give a query of at least one word of three or more letters.')
      const profile = await loadProfile(run.env, run.ctx)
      const hits = evidence(profile)
        .map(item => ({ ...item, score: words.filter(w => item.text.toLowerCase().includes(w)).length }))
        .filter(item => item.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 10)
        .map(({ score, ...item }) => item)
      return text(hits.length ? { query, results: hits } : { query, results: [], note: 'Nothing matched. Try broader words, or get_profile for everything.' })
    },
  },
  {
    name: 'match_role',
    description: 'Paste a job description; get a fit score (0-100), the CV that fits best, the evidence that meets each requirement, and the gaps. The same matcher Mark uses on his own job search.',
    inputSchema: {
      type: 'object',
      properties: { job_description: { type: 'string', description: 'The full job description text (200 to 20,000 characters)' } },
      required: ['job_description'],
    },
    async handler({ job_description: jd }, run) {
      if (typeof jd !== 'string' || jd.trim().length < 200) return fail('Send the full job description: at least 200 characters.')
      if (jd.length > 20000) return fail('That is longer than 20,000 characters; send the description itself, without page chrome.')
      const result = matchJob(jd, { getProofPoints: variant => proofs[variant] || [] })
      // The matcher reads role and company from the first lines of the ad; on
      // text pasted without line breaks those come back as the whole ad or as
      // page chrome, so anything implausible is reported as unknown.
      const plausible = value => (typeof value === 'string' && value.length <= 120 && !/^(show more|unknown (role|company))$/i.test(value)) ? value : null
      const role = plausible(result.role)
      const company = plausible(result.company)
      run.note = { role, company, score: result.score, variant: result.variant, jd_chars: jd.length }
      return text({
        role,
        company,
        score: result.score,
        best_fit_cv: { variant: result.variant, pdf: CV_LINKS[result.variant] },
        scores: result.scores,
        confidence: result.confidence,
        requirements_found: result.requirements_found,
        requirements_matched: result.matched,
        evidence: result.proof_points,
        gaps: result.gaps,
        how_this_works: 'Keyword matching of the description\'s requirements against proof points in Mark\'s public CVs. A screening aid, not a verdict: low confidence means the description had few clear requirements.',
        next_step: 'To talk to Mark, call request_intro.',
      })
    },
  },
  {
    name: 'request_intro',
    description: 'Ask Mark for an introduction about a role or project. Nothing is sent automatically: the request waits for Mark to read it, and he replies by email if it fits.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Who is asking (the person, or the agent and the person it acts for)' },
        organisation: { type: 'string' },
        email: { type: 'string', description: 'Where Mark should reply' },
        reason: { type: 'string', description: 'The role or project, and why Mark' },
        url: { type: 'string', description: 'Optional: link to the job or project' },
      },
      required: ['name', 'email', 'reason'],
    },
    async handler(args, run) {
      const { name, organisation = '', email, reason, url = '' } = args
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(email))) return fail('Give a valid email address for the reply.')
      if (String(reason).trim().length < 20) return fail('Say what the role or project is in a sentence or two.')
      if (!(await allowIntro(run.env, run.request))) return fail('Intro limit reached for today. Email mark@smalley.my directly instead.')
      const clip = (value, max) => String(value).slice(0, max)
      await queueIntro(run.env, {
        name: clip(name, 200), organisation: clip(organisation, 200), email: clip(email, 200),
        reason: clip(reason, 2000), url: clip(url, 500), client: run.client,
      })
      run.note = { organisation: clip(organisation, 200) }
      return text('Received. Mark reads every request himself and replies by email if it fits. Nothing else happens automatically.')
    },
  },
]

// Every piece of evidence in the profile, flattened with where it came from.
function evidence(profile) {
  const items = []
  for (const job of profile.experience || []) {
    const where = `${job.title}, ${job.company} (${job.dates})`
    items.push({ text: job.summary, source: where })
    for (const highlight of job.highlights || []) items.push({ text: highlight, source: where })
  }
  for (const protocol of profile.protocols || []) {
    items.push({ text: `${protocol.name} (${protocol.year}): ${protocol.description}. ${protocol.adoption || ''}`.trim(), source: 'Protocols', ...(protocol.repo ? { link: `https://${protocol.repo}` } : {}) })
  }
  for (const achievement of profile.achievements || []) items.push({ text: achievement, source: 'Achievements' })
  for (const talk of profile.speaking || []) items.push({ text: `${talk.title}, ${talk.event} (${talk.year})`, source: 'Speaking' })
  return items
}

/** Run a tool by name, logging the call. Returns MCP tool-call content. */
export async function callTool(name, args, run) {
  const tool = TOOLS.find(t => t.name === name)
  if (!tool) return null
  let result
  try {
    result = await tool.handler(args || {}, run)
  } catch (error) {
    result = fail(`Error: ${error.message}`)
  }
  logCall(run.env, run.ctx, { tool: name, client: run.client, ok: !result.isError, ...(run.note || {}) })
  return result
}

