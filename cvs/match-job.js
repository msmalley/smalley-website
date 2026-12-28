const fs = require('fs');
const path = require('path');
const { getProofPoints } = require('./parse-cv-proofs');
const core = require('./match-core');

const profilePath = path.resolve(__dirname, '../data/profile.json');

function loadProfile() {
  return JSON.parse(fs.readFileSync(profilePath, 'utf-8'));
}

// Node entry point: proof points are read from the CV HTML files.
function matchJob(jobDescription, options = {}) {
  return core.matchJob(jobDescription, { getProofPoints, ...options });
}

const { extractRequirements, detectVariant } = core;

if (require.main === module) {
  const arg = process.argv[2];
  if (!arg) {
    console.error('Usage: node match-job.js <job-description.txt>');
    console.error('       node match-job.js --stdin');
    process.exit(1);
  }

  let jd;
  if (arg === '--stdin') {
    const chunks = [];
    process.stdin.on('data', c => chunks.push(c));
    process.stdin.on('end', () => {
      jd = Buffer.concat(chunks).toString();
      const result = matchJob(jd);
      console.log(JSON.stringify(result, null, 2));
    });
  } else {
    jd = fs.readFileSync(arg, 'utf-8');
    const result = matchJob(jd);
    console.log(JSON.stringify(result, null, 2));
  }
}

module.exports = { matchJob, extractRequirements, detectVariant, loadProfile };
