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

  // ───────── Brief mode, Token saver routing, Caveman plugin (no network, no downloads) ─────────
  {
    const net = require('net'), { spawn } = require('child_process');
    const { Agent, BRIEF_STYLE } = require('../src/main/agent');
    const cv = require('../src/main/caveman');

    // spec / port / mode sanitising (the spec ends up in a spawn argument, so injection must be impossible)
    assert.strictEqual(cv.sanitize({ spec: 'latest; rm -rf /' }).spec, 'latest'); assert.strictEqual(cv.sanitize({ spec: '$(evil)' }).spec, 'latest');
    assert.strictEqual(cv.sanitize({ spec: '5.1.0' }).spec, '5.1.0'); assert.strictEqual(cv.sanitize({ spec: '6.0.0-beta.1' }).spec, '6.0.0-beta.1');
    assert.strictEqual(cv.sanitize({ port: 80 }).port, 18787); assert.strictEqual(cv.sanitize({ port: 'abc' }).port, 18787); assert.strictEqual(cv.sanitize({ port: 9000 }).port, 9000);
    assert.strictEqual(cv.sanitize({ mode: 'weird' }).mode, 'compress'); assert.strictEqual(cv.sanitize({}).enabled, false); assert.strictEqual(cv.sanitize({}).telemetry, false);
    assert(cv.nodeOk('v22.13.0') && cv.nodeOk('v24.1.0') && !cv.nodeOk('v22.12.9') && !cv.nodeOk('v20.18.0')); console.log('✓ Token saver settings are sanitised; Node 22.13+ check');

    // route decision: only when on + running + standard API address
    const cm = new cv.Caveman({ dir: path.join(tmp, 'cvdir') }); const on = { apiBase: cv.DEFAULT_API, caveman: { enabled: true, port: 18787 } };
    assert.strictEqual(cm.routeFor(on), null); cm.child = { exitCode: null, pid: 1 };
    assert.strictEqual(cm.routeFor(on), 'http://127.0.0.1:18787'); assert.strictEqual(cm.routeFor({ ...on, apiBase: 'https://gateway.example.com' }), null);
    assert.strictEqual(cm.routeFor({ ...on, caveman: { enabled: false } }), null); cm.child = { exitCode: 1 }; assert.strictEqual(cm.routeFor(on), null); cm.child = null;
    console.log('✓ route only when on, running and using the standard API address');

    // port probe
    const srv = net.createServer().listen(0, '127.0.0.1'); await new Promise((r) => srv.once('listening', r));
    assert.strictEqual(await cv.probePort(srv.address().port), true); const pt = srv.address().port; await new Promise((r) => srv.close(r)); assert.strictEqual(await cv.probePort(pt), false); console.log('✓ port probe');

    // Agent: Brief mode + proxy routing with fail-open
    const mkAgent = (replyStyle, route) => new Agent({
      plugins: { list: () => [], clients: new Map(), tools: async () => [], call: async () => ({ text: '', isError: false }) },
      settings: { getApiKey: () => 'k', get: () => ({ model: 'm', apiBase: 'https://api.anthropic.com', outputDir: '', replyStyle }) },
      caveman: route === undefined ? null : { routeFor: () => route },
    });
    const calls = []; const ok = () => ({ ok: true, status: 200, json: async () => ({ content: [{ type: 'text', text: 'hi' }], stop_reason: 'end_turn' }), text: async () => '' });
    const run = async (a) => { const ev = []; await a.send('hello', (e) => ev.push(e)); return ev; };

    global.fetch = async (url, init) => { calls.push({ url, body: JSON.parse(init.body) }); return ok(); };
    await run(mkAgent('brief')); assert(calls[0].body.system.includes(BRIEF_STYLE)); assert(/BRIEF/.test(calls[0].body.system));
    calls.length = 0; await run(mkAgent('normal')); assert(!/BRIEF/.test(calls[0].body.system)); console.log('✓ Brief mode adds the style rule only when on');
    assert(/never skip a step/i.test(BRIEF_STYLE) && /exact and complete/.test(BRIEF_STYLE)); console.log('✓ Brief mode keeps checks, paths and warnings intact');
    assert(/where it is saved/.test(BRIEF_STYLE) && /asks for detail, give it/.test(BRIEF_STYLE) && /tool inputs/.test(BRIEF_STYLE)); console.log('✓ Brief mode still reports the output location, yields to requests for detail, keeps tool inputs exact');

    calls.length = 0; await run(mkAgent('normal', 'http://127.0.0.1:18787')); assert(calls[0].url === 'http://127.0.0.1:18787/v1/messages'); console.log('✓ Assistant uses the proxy when the Token saver is on');

    calls.length = 0; global.fetch = async (url, init) => { calls.push(url); if (url.startsWith('http://127')) throw new TypeError('fetch failed'); return ok(); };
    const ev = await run(mkAgent('normal', 'http://127.0.0.1:18787'));
    assert.deepStrictEqual(calls, ['http://127.0.0.1:18787/v1/messages', 'https://api.anthropic.com/v1/messages']); assert(ev.some((e) => e.type === 'text' && /sent directly/.test(e.text))); console.log('✓ proxy down: falls back to the direct API');

    calls.length = 0; global.fetch = async (url) => { calls.push(url); return { ok: false, status: 500, text: async () => 'boom' }; };
    await assert.rejects(run(mkAgent('normal', 'http://127.0.0.1:18787')), /API error 500/); assert.strictEqual(calls.length, 1); console.log('✓ a real HTTP error from the proxy is reported, not silently retried');
    global.fetch = realFetch;

    // opt-in plugin: starts disabled, ${userData} placeholder, read-only MCP tools
    const L2 = pm.list(); const cp = L2.find((p) => p.id === 'caveman'); assert(cp && cp.enabled === false && cp.agentTools.join() === 'status,stats'); console.log('✓ Caveman plugin is listed but off by default');
    await assert.rejects(pm.call('caveman', 'status', {}), /disabled/);
    pm.setEnabled('caveman', true); assert(pm.list().find((p) => p.id === 'caveman').enabled); assert(pm._client('caveman').spec.env.CAVEMAN_HOME === path.join(tmp, 'caveman')); console.log('✓ plugin enables on request; CAVEMAN_HOME resolved to the app data folder');
    const st = await pm.call('caveman', 'status', {}); const sj = JSON.parse(st.text); assert.strictEqual(sj.installed, false); assert.strictEqual(sj.proxyRunning, false); assert.strictEqual(sj.telemetry, 'off'); console.log('✓ plugin status tool works over MCP:', st.text);
    const tl = await pm.tools('caveman'); assert.deepStrictEqual(tl.map((t) => t.name).sort(), ['stats', 'status']); const nostats = await pm.call('caveman', 'stats', {}); assert(/not set up/i.test(nostats.text)); console.log('✓ plugin exposes only read-only tools (no install/start/stop for the model)');
    const ins = pm._client('caveman').instructions; const skillBody = fs.readFileSync(path.join(__dirname, '..', 'plugins', 'caveman', 'SKILL.md'), 'utf8').replace(/^---[\s\S]*?---\s*/, '').trim();
    assert.strictEqual(ins, skillBody); assert(/Do not estimate|invent a figure/.test(ins) && /unavailable/.test(ins) && /cannot start it/.test(ins) && !/^---/.test(ins)); console.log('✓ plugin guidance comes from SKILL.md: no invented savings, read-only, sent without frontmatter');
    const sk = fs.readFileSync(path.join(__dirname, '..', 'plugins', 'caveman', 'SKILL.md'), 'utf8'); const fm = /^---\nname: ([a-z0-9-]+)\ndescription: (.+)\n---/.exec(sk); assert(fm && fm[1] === 'caveman-token-saver' && fm[2].length > 100 && fm[2].length < 1024, 'SKILL.md frontmatter'); assert(sk.split('\n').length < 500);
    const evj = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'plugins', 'caveman', 'evals', 'evals.json'), 'utf8')); assert(evj.skill_name === 'caveman-token-saver' && evj.evals.length >= 3 && evj.evals.every((e) => e.prompt && e.expected_output)); console.log('✓ SKILL.md frontmatter valid; eval prompts present');
    pm.setEnabled('caveman', false); assert(!pm.list().find((p) => p.id === 'caveman').enabled);
  }
  pm.shutdown(); console.log('\nALL PASSED');
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
