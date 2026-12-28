const fs = require('fs');
const path = require('path');

const htmlDir = path.resolve(__dirname, 'html');
const atsDir = path.resolve(__dirname, 'ats');

const cvs = [
  { file: 'cv_cto.html', out: 'Mark-Smalley-CV-CTO.txt' },
  { file: 'cv_regtech.html', out: 'Mark-Smalley-CV-RegTech.txt' },
  { file: 'cv_devrel.html', out: 'Mark-Smalley-CV-DevRel.txt' },
  { file: 'cv_fullstack.html', out: 'Mark-Smalley-CV-FullStack.txt' },
  { file: 'cv_generic.html', out: 'Mark-Smalley-CV.txt' },
  { file: 'cv_ai_engineer.html', out: 'Mark-Smalley-AI-Engineer.txt' },
  { file: 'cv_digital_assets_product.html', out: 'Mark-Smalley-Digital-Assets-Product.txt' },
  { file: 'cv_ai_product_manager.html', out: 'Mark-Smalley-AI-Product-Manager.txt' },
  { file: 'cv_senior_engineer_fintech.html', out: 'Mark-Smalley-Senior-Engineer-Fintech.txt' },
  { file: 'cv_tech_lead_devex.html', out: 'Mark-Smalley-Tech-Lead-DevEx.txt' },
  { file: 'cv_crypto_policy_specialist.html', out: 'Mark-Smalley-Crypto-Policy-Specialist.txt' },
  { file: 'cv_digital_money_product.html', out: 'Mark-Smalley-Digital-Money-Product.txt' },
  { file: 'cv_founder_eir.html', out: 'Mark-Smalley-Entrepreneur-in-Residence.txt' },
  { file: 'cv_devrel_engineer.html', out: 'Mark-Smalley-DevRel-Engineer.txt' },
  { file: 'cv_engineering_manager_digital_assets.html', out: 'Mark-Smalley-Engineering-Manager-Digital-Assets.txt' },
  { file: 'cv_lead_engineer_architect_dlt.html', out: 'Mark-Smalley-Lead-Engineer-Architect-DLT.txt' },
  { file: 'cv_director_dlt_tokenisation.html', out: 'Mark-Smalley-Director-DLT-Tokenisation.txt' },
  { file: 'cv_interim_cto_fs.html', out: 'Mark-Smalley-Interim-CTO-Financial-Services.txt' },
];

// Pass names to rebuild only those CVs, e.g. `node generate-ats.js ai_product_manager`.
// A name matches when it appears in the HTML file name; no names rebuilds every CV.
const only = process.argv.slice(2).map(a => a.toLowerCase().replace(/\.html$/, ''));
const selected = only.length ? cvs.filter(cv => only.some(name => cv.file.toLowerCase().includes(name))) : cvs;
if (only.length && !selected.length) {
  console.error(`No CV matches: ${only.join(', ')}`);
  process.exit(1);
}

function stripHtml(html) {
  html = html.replace(/<head[\s\S]*?<\/head>/gi, '');
  // Builds table: a parser reading cell-per-line sees disconnected fragments,
  // so flatten each row into one self-describing sentence and drop the header.
  html = html.replace(/<thead[\s\S]*?<\/thead>/gi, '');
  html = html.replace(/<span class="b-year">([^<]*)<\/span>/gi, ' ($1)');
  html = html.replace(/<span class="ref-name">([^<]*)<\/span>/gi, '$1 — ');
  // Stack chips carry the keywords an ATS scans for, so they must come out
  // comma-separated on one line per layer rather than run together.
  html = html.replace(/<div class="layer-items">([\s\S]*?)<\/div>/gi, (m, items) => {
    const chips = [];
    items.replace(/<span class="chip">([\s\S]*?)<\/span>/gi, (cm, chip) => {
      chips.push(chip.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim());
      return '';
    });
    return `<p>${chips.join(', ')}</p>`;
  });
  html = html.replace(/<div class="layer-name">([^<]*)<\/div>/gi, '$1: ');
  html = html.replace(/<tr>([\s\S]*?)<\/tr>/gi, (m, row) => {
    const cells = [];
    row.replace(/<td[^>]*>([\s\S]*?)<\/td>/gi, (cm, cell) => {
      cells.push(cell.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim());
      return '';
    });
    if (cells.length < 4) return m;
    return `<p>${cells[0]} — ${cells[1]}. Stack: ${cells[2]}. Outcome: ${cells[3]}.</p>`;
  });
  html = html.replace(/<style[\s\S]*?<\/style>/gi, '');
  html = html.replace(/<script[\s\S]*?<\/script>/gi, '');
  html = html.replace(/<span class="sep">[^<]*<\/span>/gi, ' · ');
  html = html.replace(/<div class="contact-bar-inner">([\s\S]*?)<\/div>/gi, (m, inner) => {
    let line = inner.replace(/<a[^>]*>([^<]*)<\/a>/gi, '$1');
    line = line.replace(/<span[^>]*>([^<]*)<\/span>/gi, '$1');
    line = line.replace(/\s+/g, ' ').trim();
    return line + '\n';
  });
  html = html.replace(/<span class="job-title">([^<]*?)(<em[^>]*>[^<]*<\/em>)?<\/span>\s*<span class="job-company">([^<]*)<\/span>/gi, (m, title, em, company) => `${title.trim()} — ${company.trim()}`);
  html = html.replace(/<span class="job-dates">([^<]*)<\/span>/gi, ' ($1)');
  html = html.replace(/<div class="section-title">([^<]*)<\/div>/gi, '\n\n=== $1 ===\n');
  // Standard template: headings are real h2s, and the contact line is a run
  // of spans that must stay on one pipe-separated line.
  html = html.replace(/<h2 class="section-title">([^<]*)<\/h2>/gi, '\n\n=== $1 ===\n');
  html = html.replace(/<div class="contact">([\s\S]*?)<\/div>/gi, (m, inner) => {
    const parts = [];
    inner.replace(/<span>([\s\S]*?)<\/span>/gi, (sm, part) => {
      parts.push(part.replace(/<[^>]+>/g, '').trim());
      return '';
    });
    return parts.join(' | ') + '\n';
  });
  html = html.replace(/<h3 class="job-title">/gi, '\n');
  html = html.replace(/<span class="skill-label">([^<]*)<\/span>/gi, '$1');
  html = html.replace(/<div class="job-header">/gi, '\n');
  html = html.replace(/<br\s*\/?>/gi, '\n');
  html = html.replace(/<\/p>/gi, '\n\n');
  html = html.replace(/<\/li>/gi, '\n');
  html = html.replace(/<\/div>/gi, '\n');
  html = html.replace(/<\/h[1-6]>/gi, '\n');
  html = html.replace(/<li[^>]*>/gi, '  • ');
  html = html.replace(/<h1[^>]*>/gi, '\n');
  html = html.replace(/<h2[^>]*>/gi, '\n');
  html = html.replace(/<em[^>]*>/gi, '');
  html = html.replace(/<\/em>/gi, '');
  html = html.replace(/<strong>/gi, '');
  html = html.replace(/<\/strong>/gi, '');
  html = html.replace(/<a[^>]*>/gi, '');
  html = html.replace(/<\/a>/gi, '');
  html = html.replace(/<code>/gi, '');
  html = html.replace(/<\/code>/gi, '');
  html = html.replace(/<[^>]+>/g, '');
  html = html.replace(/&nbsp;/g, ' ');
  html = html.replace(/&amp;/g, '&');
  html = html.replace(/&lt;/g, '<');
  html = html.replace(/&gt;/g, '>');
  html = html.replace(/&#8212;/g, '—');
  html = html.replace(/&mdash;/g, '—');
  html = html.replace(/&ndash;/g, '–');
  html = html.replace(/\n{3,}/g, '\n\n');
  html = html.replace(/[ \t]+/g, ' ');
  html = html.replace(/^ +/gm, '');
  return html.trim();
}

function formatForAts(html) {
  let text = stripHtml(html);
  const lines = text.split('\n').map(l => l.trim()).filter((l, i, arr) => {
    if (l === '' && i > 0 && arr[i - 1] === '') return false;
    return true;
  });
  return lines.join('\n');
}

if (!fs.existsSync(atsDir)) fs.mkdirSync(atsDir, { recursive: true });

for (const cv of selected) {
  const html = fs.readFileSync(path.join(htmlDir, cv.file), 'utf-8');
  const text = formatForAts(html);
  fs.writeFileSync(path.join(atsDir, cv.out), text, 'utf-8');
  console.log(`Generated: ${cv.out} (${text.length} chars)`);
}
