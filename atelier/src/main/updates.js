'use strict';
// Manual "Check for updates": asks the GitHub Releases API for the newest release.
// Only runs when the user presses the button. Sends no identifiers. Never downloads or installs anything.
const pkg = require('../../package.json');

function parse(v) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?/.exec(String(v).trim());
  return m ? { n: [+m[1], +m[2], +m[3]], pre: m[4] || '' } : null;
}
// -1 if a < b, 0 if equal, 1 if a > b. A pre-release (1.0.0-beta) sorts below its release (1.0.0).
function compareVersions(a, b) {
  const x = parse(a), y = parse(b); if (!x || !y) return 0;
  for (let i = 0; i < 3; i++) if (x.n[i] !== y.n[i]) return x.n[i] < y.n[i] ? -1 : 1;
  if (x.pre === y.pre) return 0; if (!x.pre) return 1; if (!y.pre) return -1; return x.pre < y.pre ? -1 : 1;
}

function repoSlug() {
  const m = /github\.com[/:]([^/]+\/[^/.]+)/.exec((pkg.repository && pkg.repository.url) || '');
  return m ? m[1] : null;
}
const releasesUrl = () => { const s = repoSlug(); return s ? `https://github.com/${s}/releases` : null; };

async function checkForUpdate(currentVersion, fetchImpl = fetch) {
  const slug = repoSlug(); if (!slug) throw new Error('No repository is configured in package.json.');
  const r = await fetchImpl(`https://api.github.com/repos/${slug}/releases/latest`, { headers: { 'User-Agent': 'atelier-update-check', Accept: 'application/vnd.github+json' } });
  if (r.status === 404) return { current: currentVersion, latest: null, updateAvailable: false, url: releasesUrl(), note: 'No releases published yet.' };
  if (!r.ok) throw new Error('GitHub returned ' + r.status);
  const rel = await r.json(), latest = String(rel.tag_name || '').replace(/^v/, '');
  return { current: currentVersion, latest, updateAvailable: compareVersions(currentVersion, latest) < 0, url: rel.html_url || releasesUrl() };
}
module.exports = { compareVersions, checkForUpdate, releasesUrl, repoSlug };
