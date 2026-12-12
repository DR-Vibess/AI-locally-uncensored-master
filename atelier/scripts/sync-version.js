'use strict';
// Single source of truth for the version is package.json. This copies it into the web build
// (web/version.js, and the service-worker cache name) so desktop and web always agree.
// Runs automatically on `npm version <x>` and in CI before the web deploy.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const { version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
fs.writeFileSync(path.join(root, 'web', 'version.js'), `window.ATELIER_VERSION = '${version}';\n`);
const swFile = path.join(root, 'web', 'sw.js');
if (fs.existsSync(swFile)) {
  const sw = fs.readFileSync(swFile, 'utf8').replace(/const VERSION = '[^']*';/, `const VERSION = '${version}';`);
  fs.writeFileSync(swFile, sw);
}
console.log('Synced web build to version', version);
