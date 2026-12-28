// Keeps the local dashboard in step with the job pipeline. Every script that
// writes jobs.json calls syncDashboard(); the sync itself runs once, when the
// process exits, so a command that saves several times still syncs once.
// Set JOBS_NO_SYNC=1 to skip it (e.g. in tests).
const path = require('path');
const { spawnSync } = require('child_process');

const REFRESH = path.resolve(__dirname, '../dashboard/refresh.js');
let scheduled = false;

function syncDashboard() {
  if (scheduled || process.env.JOBS_NO_SYNC) return;
  scheduled = true;
  process.once('exit', () => {
    const r = spawnSync(process.execPath, [REFRESH, '--jobs-only'], { encoding: 'utf8', timeout: 20000 });
    const line = (r.stdout || '').trim().split('\n').pop();
    if (r.status === 0 && line) console.log(line);
    else console.log('Dashboard jobs sync failed: ' + ((r.stderr || '').trim().split('\n').pop() || 'unknown error'));
  });
}

module.exports = { syncDashboard };
