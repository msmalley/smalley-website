# smalley.my

Personal portfolio and CV site for Mark Smalley — engineering leader, protocol architect, and AI-native builder.

## Structure

```
├── index.html          Home page
├── cvs/                Three CV variants (CTO, RegTech, DevRel) with PDF generation
├── portfolio/          Case studies (Ordzaar, CoKeeps, Neuroware, etc.)
├── thoughts/           Blog/writing section
├── speaking/           Speaking engagements and media
├── workflow/           AI-augmented engineering methodology and live demos
├── regtech/            Regulatory credentials and advisory track record
├── explore/            Filterable content grid by tech tag
├── open-source/        Open source contributions and protocol pages
├── mcp/social/         Social + jobs MCP server (Twitter, LinkedIn, job search, posting)
├── css/                Stylesheets (_sm.css base + page-specific)
├── js/                 JavaScript (SM framework: loader, core, navbar, footer, animations)
├── data/               JSON data files driving all pages
├── fonts/              Self-hosted typefaces
└── img/                Images and assets
```

## Development

Static site — no build step. Runs on any local server (MAMP, Live Server, `python -m http.server`).

The JS framework auto-detects the base path from `location.pathname`. On production (GitHub Pages), it resolves to `/`. On local MAMP, it detects `/personal/smalley-website`.

## Versioning

Single-source version in `version.txt`. Bump with:

```bash
./bump.sh patch   # 1.0.0 → 1.0.1
./bump.sh minor   # 1.0.0 → 1.1.0
./bump.sh major   # 1.0.0 → 2.0.0
```

Propagates to all `?v=` query strings in HTML, `sm-loader.js`, and `sm-core.js`.

## Deployment

GitHub Pages with custom domain (`smalley.my`). Push to `main` to deploy.

## Changelog

#### 2026-12-31
- New article: Destinations Unknown: Introducing Kara McLaudden, on a fictional singer, her first song and music video, and the audio editor they were made in
- Articles can set a portrait beside a paragraph, with the picture matching the height of the text

#### 2026-12-29
- The MCP server is now findable from the site itself: linked under Contact in the footer, listed in `/llms.txt` and `/cv.json`, and its AI Catalog is linked from the homepage head

#### 2026-12-28
- Job pipeline: `status` takes `--cv` to record which CV was sent, and changes to archived applications (such as a later decline) now update the dashboard too
- Dashboard stays in step with the job pipeline: every script that changes the job list refreshes the dashboard's jobs data on exit, the header shows when jobs were last synced, ads too short to score get their own "Read these yourself" panel, and employer-board leads are labelled by channel
- Job pipeline: employer-board, Reed and Hacker News jobs are now scored from the boards' own descriptions and appear on the actionable list; short ads are scored at low confidence instead of waiting for a fuller description; a listing repeated within one search batch is no longer added twice
- Job matcher: section headings, company-stage lines and reworded duplicates no longer count as requirements
- Moddable traffic claims corrected: the layer-cake article and CVs now give the dated July spike and December's steady figure instead of a weekly million, with a visible correction note on the article
- CVs and homepage read as West Yorkshire based (Leeds, Manchester, hybrid London or UK remote) instead of UK, Europe and remote globally; the homepage now seeks Head of Engineering or CTO roles in fintech, digital assets and applied AI
- CTO CV leads with custody and key management: Project Castor delivery, custody architecture for a licensed digital asset custodian, multi-signature, MPC and threshold signing, and Ovi ID across Bitcoin, EVM and Solana; RegTech CV now says Castor was delivered rather than advised on
- CV and homepage figures match the live engine and rules site: 331 variants across 35 families, 9,462 tests, 58 games, 1,423 PDFs
- Job search reads more sources: employer boards on Greenhouse, Lever, Ashby, Workable and Teamtailor from a watchlist, the monthly Hacker News hiring thread, and the Reed.co.uk API with title, sales and industrial-role filtering
- Job title matching treats CTO, VP and EM as their spelled-out forms
- Social and email connections force IPv4 without connection racing, which timed out behind a VPN with a distant exit
- Job ingest no longer mistakes numeric board ids for LinkedIn ids, and re-scoring only ever touches open leads
- Agent-readable site: `/cv.json`, `/llms.txt` and schema.org Person data on the homepage, generated from the data files on every version bump with live Moddable figures
- The public profile data no longer carries a phone number or referees' contact details
- Public MCP server (mcp.smalley.my): profile, experience search, job description matching against the public CVs, and an intro queue that is read by hand; discoverable through an MCP server card and `/.well-known/ai-catalog.json`
- The job matcher's scoring core no longer touches the file system, so the CLI and the MCP server run identical code
- Job matching reads requirements more accurately: company prose, recruiter voice, salary lines and duplicated ad text no longer count as requirements, and sentences run together without a space are split
- Job ingest and enrichment flag roles that need SC or DV security clearance (five years of UK residency) and keep them off the actionable list; rejections gain an `eligibility` category

#### 2026-12-15
- Chess and variant play links open the new play page on moddable.games; hex map links stay on the engine
- Rule variant count reads the rules site's headline figure (variants plus component games, 336), so it matches rules.moddable.games
- Dashboard: a Play rooms card in Traffic & Engagement for tools.moddable.games, with rooms opened, sign-ups, hosts, signed-in MCP apps and top game families from the accounts database, and /play views separated from the wider moddable.games traffic
- Chess and hex map links (footer, Moddable portfolio, both open-source pages) open the engine's play page now that chess.moddable.games and hex.moddable.games redirect there

#### 2026-12-09
- New article: "Forged in District 42: How the Scripts Became a Studio", on ForgeHorde, the open-source local model studio that grew out of the Neon Knights scripts; takes District 42 through its five editors (one street from game map to photograph, rain and anime redraws, the corner landmarks at street level, a two-minute reel cut in the Video editor with its soundtrack from the Audio editor, the soundtrack as editable notes, one character talking three ways, and the pixel art and walk trials side by side)

#### 2026-12-08
- Three-up video figure style for articles, stacking on narrow screens
- CTO, DevRel and RegTech CVs add ForgeHorde (42 tools): agent API and MCP, evaluation-first model choice, and governance (scoped keys, audit log, licence checks) for the RegTech reader
- Live-stat fallbacks and CV figures brought up to date with the Moddable engine: 322 variants across 31 families, 94 MCP tools, eight board topologies

#### 2026-11-06
- New article: "District 42: A Cyberpunk City Built by Scripts and Brought to Life on a Laptop", on building the Neon Knights city in RPGJS Studio with scripts and local models, with playable music and voice samples in its tables
- Article tables can carry play buttons for short audio clips (`js/sm-audio-samples.js`)
- Dashboard: Neon Knights play events (maps, weather, DJ tracks, board games, conversations) from Workers Analytics Engine, and neon.smalley.my as its own analytics site, no longer counted in smalley.my's figures
- Dashboard snapshots are always fetched fresh instead of from the browser cache
- Thoughts entries can carry a `shortTitle` for the thoughts index, where a long headline would wrap; the article itself, feeds and share cards keep the full title

#### 2026-09-30
- Midnight article extended with what followed the first two experiments: real wallets for the agents with spending limits, a private crew treasury audited with Midnight's own tools, all four Midnight token types issued and converted on preview, and Midnight Armada as where it leads
- Moddable engine figures bind live in the Midnight article intro; stale fallback values (variants, families) refreshed across pages and data

#### 2026-09-29
- Dashboard: Midnight Armada commission requests appear in the community inbox, and midnightarmada.com has its own analytics

#### 2026-09-22
- New article: "What AI Agents Taught Me About Building on Midnight", covering a privacy contract built and claimed on Midnight's preview network by an AI agent, a three-agent crew running in Midnight City, and games as the proving ground for agents and programmable privacy
- Article share cards use the bare headline; the name suffix stays in browser tab titles only, since cards already show the site name
- Sitemap generator skips pages marked `noindex`, so unpublished drafts are no longer advertised to search engines
- Pipeline records with a final status now always move to the archive, whichever script set them (`cvs/job-archive.js`); dead listings found by the enrichment fetch were being left in the active tracker
- Job ingest filters out compliance, MLRO, financial-crime and counsel roles (engineering titles excepted), forward-deployed and AWS-specialist roles, and a handful of declined sources
- Two more role-targeted standard CVs (entrepreneur in residence, developer relations engineer), keeping original job titles

#### 2026-09-17
- Application trail removed from the repository and the live site: job tracker, drafts, applicant profile, portal screenshots and generated cover letters are now local-only. Generators, templates and stylesheets stay
- Standard ATS-first CV template (`cv_standard.css`) with a generic CV and role-targeted forks, all reading as UK-local and employee-level; kept private and sent as attachments
- Cover letter "standard" variant paired with that template: per-letter headline, prose paragraphs, and filenames keyed to the job reference so each letter maps to one posting
- `generate-pdfs.js` and `generate-ats.js` accept CV names, so rebuilding one private CV no longer churns the public PDFs
- Job ingest role filter widened to senior, staff and principal engineers, technical programme managers and legal-tech roles
- Chess variants article draft brought up to date with the engine: 296 documented variants across ten families, 230 playable, and a fourth category of challenge

#### 2026-09-02
- Fourth CV variant (Full Stack), targeting senior/staff/lead and engineering manager roles: capability band, selected-builds table, layered stack matrix, emerald/graphite palette
- `generate-pdfs.js` no longer wipes `dist/` on every run; it was deleting every generated cover letter alongside the CVs it rebuilt
- ATS generator handles tabular and chip markup: build rows flatten to one self-describing line, stack keywords come out comma-separated
- Moddable figures across all four CVs refreshed from the stats API: 89 MCP tools (the CVs claimed 41, and the ATS text still said 16), 204 playable variants across 10 families, ~2,900 commits. Replaces the retired "two engines" framing with the micro-kernel architecture, where a game is a configuration entry rather than code
- 8 new job leads ingested
- Engine embeds now run through the Tools SDK via `sm-engine-embed.js`, fetching families and variants from the API at load. The modules it replaces hand-rolled iframes around a typed-in list and offered 6 chess variants where the engine serves 135
- Workflow page gains a Moddable layer cake section covering the four-repository stack (rules, engine, tools, web), each layer live-bound and linking to the architecture write-up
- Moddable case study consolidated onto one engine: a single embed frame carrying every family and variant, with the live frontmatter definition beside it
- Retired `sm-chess-embed.js` and `sm-hex-embed.js`
- Hex embed style lists corrected against the engine's own `registerGame()` declarations. Restored the theme-matched `bg` parameter and made embeds re-render when the theme flips
- Fixed the underlying engine bug these embeds exposed: hex tile styles never reached the renderer, so every style except Twilight's rendered as flat colour. Fixed upstream in moddable-engine, which also restores tile art on moddable.games
- Decline and two applications recorded; 84 applications sent, 19 responses
- Moddable statistics now derive from the stats endpoint site-wide instead of being typed into pages. `sm-live.js` binds values through `data-stat` attributes and `{{stat:key|fallback}}` tokens in JSON prose, caches for an hour, falls back to inline values when the endpoint is unreachable, and skips the network entirely on pages with no bindings
- Corrected every stale Moddable figure across the homepage, portfolio, open-source pages and data files. `/workflow/` and the 16-days article keep their May 2026 snapshot as a historical record, with the contradiction between the intro and its own numbers grid resolved
- `job-pipeline.js` gains `record`, for logging an outcome where no job description was ever captured. It stores no score rather than inventing one from a reconstructed description
- Declines now stamp `declined_date` and archive like other terminal statuses; the dashboard reads that field to measure response time and was never receiving it
- Fixed `text-wrap: balance` leaking into print on every CV: the screen rules use element+class selectors that a bare `li` override could not beat, so each bullet carried an extra short line

#### 2026-07-15
- Dashboard: KV store monitoring for Moddable Games (subscriber + mod submission tracking from Cloudflare KV)
- Job pipeline: `applied_at` timestamp now stamped on status transition; backfilled 16 existing applications
- Job pipeline: archived 47 terminal-status jobs from jobs.json to jobs-archive.json (pipeline stays current)
- Fixed dashboard "applications this week" counter to use `applied_at` instead of ingestion date

#### 2026-07-13
- Application sprint: 9 new applications, 12 total, 0 responses
- DevRel cover letter template (plum/violet, Space Grotesk) matching cv_devrel styling
- Cover letter generator now selects template by variant (CTO/RegTech use original, DevRel uses new)
- Moddable stats refresh across entire site: 41 MCP tools, 37 games, 315 variants, 2,974 pages
- Canonical tags added to all 38 pages (fixes Google Search Console "duplicate without canonical")
- Bug fix: social_post now auto-persists platform_id to pipeline.json (was silently lost)
- 7 new job leads ingested
- 5 expired opportunities tracked, 8 rejected

#### 2026-07-06
- Job pipeline hygiene: role-type filter on ingest (rejects IC devs, sales, marketing, junior roles), company alias dedup (Tether/Tether Operations Limited), regex patterns for edge cases. Pipeline 351 → 210 relevant jobs.
- Variant-specific keyword expansion maps in match-job.js (CTO/RegTech/DevRel each have their own semantic neighbourhood)
- Dashboard: tri-score support in top_leads filter, search includes title field
- Blog article "Building the Machine That Builds Your Career": transparency angle, expansion map section, sidebar tags/nav
- 6 fresh leads ingested and auto-scored, top score 80

#### 2026-06-19
- First job application sent via the automated pipeline, email-direct with the CTO CV attached
- Email attachment support added to MCP email_send tool (nodemailer + file paths)
- web3.career job search provider added (3 sources now: LinkedIn Guest API, crypto.jobs, web3.career)
- Job enrichment engine: channel classification, email detection, freshness scoring (cvs/enrich-jobs.js)
- Search result ingestion tool for bulk import (cvs/ingest-search-results.js)
- Cover letter draft system: structured JSON in cvs/drafts/ with target metadata and status tracking
- Pipeline status tracking: new → ready → applied with dates and cover letter references
- Portal form-fill automation planned (issue #25) for non-email applications

#### 2026-06-17
- Built job application engine (cvs/): master profile.json, job matcher, cover letter templates, pipeline CLI
- Added multi-source job search to MCP: LinkedIn Guest API (no auth) + crypto.jobs RSS
- Added social_job_detail tool for fetching full LinkedIn job descriptions by ID
- Reply-to threading support on social_post and social_thread tools
- Migrated drafts.json → pipeline.json with full post lifecycle tracking
- Comeback posts published (Twitter + LinkedIn); reply queued pending rate limit reset
- Created issue #24 (MCP expansion: additional job sources, email IMAP/SMTP)

#### 2026-06-15
- Added social MCP server (mcp/social/) — unified Twitter + LinkedIn posting, search, threads, delete
- Twitter supports both official API and cookie-based auth; LinkedIn uses OAuth2 with local token generator
- Content pipeline established: cross-project triggers auto-generate drafts in mcp/social/pipeline.json
- Created issue #23 tracking content cadence and platform expansion

#### 2026-06-14
- Rewrote "The Other 14 Days" section of 16-days post with cloud agent pipeline narrative
- Added step 06 (Autonomous Pipeline) to workflow page
- Added automation infrastructure bullet to CTO and DevRel CVs
- Regenerated all CV PDFs and ATS text versions

#### 2026-06-12
- Site is LIVE at https://smalley.my (GitHub Pages + Cloudflare DNS)
- HTTPS enforced, SSL cert provisioned
- Removed all But/And sentence-starters from thoughts pages (22 instances); global rule added
- Rewrote 16-days-one-ecosystem: front-loaded scope, removed version numbers, tightened sections
- Added inline proof links (SC media release, Blueprint PDF, CoKeeps) to thoughts pages
- Added figures with figcaptions linking to live projects on all thought page images
- Added Dungeon Chess screenshot, replaced Ordzaar hero with marketplace screenshot
- Reduced hero canvas opacity for subtlety
- Fixed sm-base meta tags (removed — broke production paths including RSS feed 404)
- Fixed all favicon paths to absolute /favicon.ico
- Added text-wrap: balance to all hero-tagline variants
- Regenerated all OG images from build/gen-og.py; added unique CVs OG images
- Added full OG/Twitter meta tags to individual CV pages
- Created issues in Moddable repos for But/And cleanup (#106, #100, #56)
- Various copy trims across protocol-design-lessons, what-regulators-need, vanilla-js, cardinal-sins

#### 2026-06-10
- External proof links: verified and added 15+ third-party sources that name us (issue #18)
- Portfolio pages (Neuroware, CoKeeps, Project Castor) now link to press coverage and official citations
- Speaking pages (BFM Radio, Conferences) now link to episode pages and event listings
- Added SC Malaysia media release (names Mark Smalley), Deloitte directory, VentureBeat, Digital News Asia, Mashable SEA, The Edge, FOSS Asia 2015 speaker listing, REDmoney events
- Updated media.json, speaking.json, portfolio.json with verified URLs
- Major cross-project sync: updated all Moddable content to reflect current state of sibling repos
- Chess Engine: v0.7.1 → v0.9.1 (native ESM, MCP server, 7 AI-callable tools)
- Hexmaps: v0.5.1 → v0.8.1 (Consumer SDK, 6 games, 6 MCP tools)
- Added tools.moddable.games / MCP server content across all relevant pages
- Updated 16 Days article with MCP server section, Consumer SDK details, 6 games
- Updated portfolio/moddable case study: 6 games, 15 MCP tools, Consumer SDKs, Developers section
- Updated open-source/chess and open-source/hexmaps pages with current capabilities
- Updated both CVs (CTO + DevRel) with MCP server, tools.moddable.games proof point, current versions
- Fixed workflow page: old stats (64 variants, 4 hexmap games) → current (70 variants, 6 games, 15 MCP tools)
- Fixed stale web.moddable.games URL on workflow page → moddable.games
- Updated homepage chess variant count from 64 to 70
- Updated PDF pagination engine: 64 → 100+ variant PDFs
- Updated data/thoughts.json and data/opensource.json and data/portfolio.json with current stats

#### 2026-06-04
- Resolved issue #17: renamed css/process.css to css/workflow.css with all class names updated
- Renamed OG images: process.jpg to workflow.jpg, thoughts-game-engines.jpg to thoughts-16-days.jpg
- Removed dead timeline code: data/timeline.json, timeline OG image, timeline CSS from pages.css
- CV Tier 1 improvements across all three variants (CTO, RegTech, DevRel)
- CTO CV: Moddable reframed as AI-augmented engineering methodology, bullets tightened to impact-first
- RegTech CV: executive summary trimmed to 3 sentences, Moddable reframed as algorithmic decision systems, regulatory framework bridge added
- DevRel CV: SlideShare line updated with verified metrics (21 presentations, 59K+ views, 31.5K on "Introducing Bitcoin")
- Added hyperlinks to verifiable claims across all CVs (SADO, DN-Key, Everstore, TEDx)
- Added PDF download buttons alongside View CV links on all CTA callouts and CVs index page
- Renamed CV files: removed a/b/c prefix (cv_cto, cv_regtech, cv_devrel)
- Tightened print styles so all CVs fit cleanly on 2 pages
- Updated README structure to reflect current site pages
- Speaking page: made "Content That Travels" intro text full-width single line
- Removed all em dashes from paragraph/content text across the site (replaced with colons, commas, full stops)
- Removed dead .portfolio-intro CSS
- Mobile alignment pass: centre-aligned all cards, tags, milestones, sidebars, and credentials at 768px across every page
- Justified paragraphs on all sub-pages (case studies and thoughts articles)
- Fixed demo controls (chess/hexmaps) stretching on mobile with flex-wrap
- Added wrap-around prev/next navigation to thoughts articles (matching portfolio/open-source pattern)
- Internal cross-links added to "Protocol Design Lessons" article (Everstore, DN-Key, SADO, Ordit, Oviato, Project Castor)
- Replaced game logo images with actual tool screenshots in "16 Days" article
- Added visual break (hr) between chess and hexmaps sections in "16 Days" article
- Moved .case-nav to shared _sm.css; nav stacks vertically on mobile
- Explore page heading updated to "Everything I've built and said"

#### 2026-06-01
- New article: "Four Protocols, Nine Years, One Design Philosophy" — Everstore, DN-Key, SADO, Oviato design lessons
- New page: /open-source/everstore/ — complete relational database engine on UTXO chains (2016, pre-EVM)
- Updated DN-Key page with SC Malaysia blueprint citation and full 9-year adoption arc
- Updated Oviato page with Ovi ID, agentic payments, additional investors, DN-Key connection
- Updated all 3 CVs: Everstore added, DN-Key arc strengthened, pre-EVM claim stated
- Code block upgrade: Prism.js syntax highlighting, copy-to-clipboard, full-width dark blocks site-wide
- OG images generated for new pages
- Version: 1.0.22

#### 2026-05-31
- Design elevation: staggered animations, hexagonal hero canvas, typography scale, micro-interactions, noise texture
- Dark/light theme toggle with animated transition (persists to localStorage)
- Social sharing buttons on article sidebar (X, Facebook, LinkedIn, Copy)
- Font swap: Syne → Space Grotesk for display headings
- Nav responsiveness: truncated labels below 1100px, RSS icon, theme toggle
- Mobile pass: centred footer, heroes, stats; sidebar collapses at 1100px
- Interactive hexagonal grid in homepage hero (mouse-reactive, teal nodes)
- Primary CTA shimmer animation, secondary button teal border hover
- Animated link underlines site-wide (slide from left)
- RegTech article drafted with Malaysia vs Singapore regulatory comparison
- Ecosystem cards on /process/ now clickable, workflow section centred
- RegTech credential cards now full clickable links, milestones centred
- Open source cards link to sub-pages, demos, or repos
- Hexmap embed fixes (awaiting moddable-hexmaps#33 for bg colour)
- Timeline dots hidden on mobile to prevent clipping
- Stats grid orphan item spans full width on mobile
- Version: 1.0.13

#### 2026-05-29
- Added /regtech/ credibility page consolidating all regulatory expertise with CV callout
- Added /process/ page: "How I Build" — AI-augmented engineering process with live stats and demos
- Added live interactive embeds (chess engine + hexmap generator) to portfolio/moddable, tools/chess, tools/hexmaps
- Added "How I Build" and "RegTech" to site navigation and homepage
- Unified tools and open-source index pages into card-grid layout (matching portfolio/speaking)
- CV callouts: CTO on /process/, DevRel on /speaking/, RegTech on /regtech/
- Fixed orphan words site-wide: text-wrap balance on all short text, pretty on body
- Moved btn-primary/btn-secondary and cta-box to shared _sm.css
- Added 13 sub-pages (portfolio, tools, open-source, speaking) — every timeline entry now links to a detail page
- Created /explore/ page: filterable grid of all content by tech tag with search and highlighting
- Full-bleed parallax hero images with scroll-driven blur/brightness reveal
- 25 images from source sites, 52+ internal cross-links between pages
- Restructured speaking section into card grid with 5 sub-pages (TEDx, WebCamp KL, Conferences, BFM Radio, Blockchain for Developers)
- Conference page with SlideShare embeds (FOSS Asia, Bitcoin World Conf, MDEC FinTech)
- Tech pills on all sub-pages linking to /explore/?tag=X
- Sharpened CVs with verified data (15 SlideShares, BloqVerse architecture, Project Castor evolution)
- Fixed WebCamp KL attribution, StartingBlock attribution
- Homepage updates: 2x2 featured grid, timeline card, stats strip cleanup, centred intro with quote marks
- Fixed bump.sh for macOS, polished footer, added Explore to nav
- Removed all inline style attributes — hero backgrounds now use data-bg + JS
- Added OG and Twitter Card meta tags to all 33 pages with dedicated OG image
- Pushed to GitHub (msmalley/smalley-website)

#### 2026-05-28
- Merged CVs into main site, added thoughts/blog section

#### 2026-05-27
- Initial site build: all pages, data, and infrastructure
