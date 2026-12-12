'use strict';
// Headless test of the plugin pipeline (no GUI needed): load plugin, list tools, run a real tool, test safe install.
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto'), assert = require('assert');
const { execFileSync } = require('child_process');
const AdmZip = require('adm-zip');
const { PluginManager } = require('../src/main/plugins');

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'atelier-t-'));
  const pm = new PluginManager({ bundledDir: path.join(__dirname, '..', 'plugins'), userDir: path.join(tmp, 'p'), stateFile: path.join(tmp, 's.json'), resourcesPath: path.join(tmp, 'none') });
  const L = pm.list(); assert(L.find((p) => p.id === 'video-engine' && p.enabled)); console.log('✓ plugin discovered');
  const tools = await pm.tools('video-engine'); assert(tools.length >= 40, 'expected full tool list'); console.log('✓ MCP tools listed:', tools.length);
  const cut = tools.find((t) => t.name === 'cut'); assert(/positional 1/.test(cut.inputSchema.properties.input.description)); console.log('✓ schema drives UI form');

  const vid = path.join(tmp, 'in.mp4');
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=duration=4:size=320x240:rate=25', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=4', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', vid]);
  const pr = await pm.call('video-engine', 'probe', { inputs: [vid] }); assert(!pr.isError, pr.text); console.log('✓ probe ran for real');
  const out = path.join(tmp, 'cut.mp4');
  const r = await pm.call('video-engine', 'cut', { input: vid, start: '1', end: '3', output: out }); assert(!r.isError, r.text); assert(fs.existsSync(out)); console.log('✓ cut wrote', fs.statSync(out).size, 'bytes');
  const dry = await pm.call('video-engine', 'cut', { input: vid, start: '1', end: '2', output: path.join(tmp, 'x.mp4'), dry_run: true }); assert(!fs.existsSync(path.join(tmp, 'x.mp4'))); console.log('✓ dry run wrote nothing');

  pm.setEnabled('video-engine', false); await assert.rejects(pm.call('video-engine', 'probe', { inputs: [vid] })); pm.setEnabled('video-engine', true); console.log('✓ disable blocks calls');

  // install: good archive, bad checksum, zip-slip
  const mk = (extra) => { const z = new AdmZip(); z.addFile('plugin.json', Buffer.from(JSON.stringify({ id: 'demo-plugin', name: 'Demo', version: '1.0.0', command: { node: 'index.js' } }))); z.addFile('index.js', Buffer.from('//x')); if (extra) z.addFile('xx/xx/escape.txt', Buffer.from('evil')); // adm-zip sanitises names on create, so patch the raw bytes like a real attacker would
    const buf = z.toBuffer(); return extra ? Buffer.from(buf.toString('latin1').split('xx/xx/').join('../../'), 'latin1') : buf; };
  const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
  const realFetch = global.fetch; let body = mk();
  global.fetch = async () => ({ ok: true, arrayBuffer: async () => body });
  await pm.install({ id: 'demo-plugin', url: 'https://x.test/a.zip', sha256: sha(body) }); assert(pm.list().find((p) => p.id === 'demo-plugin')); console.log('✓ verified install works');
  await assert.rejects(pm.install({ id: 'demo-plugin', url: 'https://x.test/a.zip', sha256: '0'.repeat(64) }), /Checksum/); console.log('✓ bad checksum rejected');
  await assert.rejects(pm.install({ id: 'demo-plugin', url: 'http://x.test/a.zip', sha256: sha(body) }), /https/); console.log('✓ non-https rejected');
  await assert.rejects(pm.install({ id: 'demo-plugin', url: 'https://x.test/a.zip' }), /SHA-256/); console.log('✓ missing checksum rejected');
  body = mk('../../escape.txt'); await assert.rejects(pm.install({ id: 'demo-plugin', url: 'https://x.test/a.zip', sha256: sha(body) }), /Unsafe/); console.log('✓ zip-slip blocked');
  global.fetch = realFetch; pm.uninstall('demo-plugin'); assert.throws(() => pm.uninstall('video-engine')); console.log('✓ uninstall rules');

  // version + update check (no network: fetch is faked)
  const U = require('../src/main/updates');
  assert.strictEqual(U.compareVersions('0.1.0', '0.2.0'), -1); assert.strictEqual(U.compareVersions('1.0.0', '1.0.0'), 0);
  assert.strictEqual(U.compareVersions('v1.10.0', '1.9.0'), 1); assert.strictEqual(U.compareVersions('1.0.0-beta', '1.0.0'), -1);
  const ver = require('../package.json').version; assert(/^\d+\.\d+\.\d+/.test(ver)); console.log('✓ version compare, current =', ver);
  const fake = (status, body) => async () => ({ status, ok: status >= 200 && status < 300, json: async () => body });
  let u = await U.checkForUpdate('0.1.0', fake(200, { tag_name: 'v0.2.0', html_url: 'https://github.com/x/y/releases/tag/v0.2.0' })); assert(u.updateAvailable && u.latest === '0.2.0');
  u = await U.checkForUpdate('0.2.0', fake(200, { tag_name: 'v0.2.0' })); assert(!u.updateAvailable);
  u = await U.checkForUpdate('0.1.0', fake(404, {})); assert(!u.updateAvailable && /No releases/.test(u.note));
  await assert.rejects(U.checkForUpdate('0.1.0', fake(500, {})), /500/); console.log('✓ update check handles newer / current / none / error');

  // web build and desktop must report the same version
  const wv = fs.readFileSync(path.join(__dirname, '..', 'web', 'version.js'), 'utf8'); assert(wv.includes("'" + ver + "'"), 'run npm run sync-version'); console.log('✓ web version matches desktop');
  pm.shutdown(); console.log('\nALL PASSED');
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
