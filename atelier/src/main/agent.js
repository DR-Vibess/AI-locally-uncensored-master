'use strict';
// A small tool-using agent. Skills = plugin tools + the plugin's own usage guidance.
// Uses the user's own Anthropic API key; nothing is sent anywhere else.

const MAX_STEPS = 14;

// "Brief mode": fewer output tokens. Shortens the wording only, never the work or the safety checks.
const BRIEF_STYLE = [
  'Reply style: BRIEF (the user chose this to save time and tokens).',
  '- Write short, plain sentences. No greetings, no restating the question, no filler.',
  '- Lead with the result or the next action. Fragments and short lists are fine when clearer.',
  '- When work is done, report in a line or two: what you made, where it is saved, and what your check showed.',
  '- Keep file paths, numbers, commands, warnings and error messages exact and complete, in your replies and in tool inputs.',
  '- If something is risky, ambiguous or failed, explain it fully instead of shortening it. If the user asks for detail, give it.',
  '- Brevity applies to wording only: still probe first, still verify, and never skip a step to save words.',
].join('\n');

function cleanSchema(s) {
  const props = {};
  for (const [k, v] of Object.entries((s && s.properties) || {})) {
    const o = { type: v.type || 'string' };
    if (v.description) o.description = String(v.description).replace(/^\(positional \d+\)/, 'Positional argument.').slice(0, 400);
    if (v.enum) o.enum = v.enum;
    if (o.type === 'array') o.items = v.items && v.items.type ? { type: v.items.type } : { type: 'string' };
    props[k] = o;
  }
  const pos = (s && s.positional) || Object.entries((s && s.properties) || {}).map(([k, v]) => [k, /^\(positional (\d+)/.exec(v.description || '')]).filter((x) => x[1]).sort((a, b) => a[1][1] - b[1][1]).map((x) => x[0]);
  return {
    type: 'object', properties: props, required: (s && s.required) || pos,
    description: pos.length ? `Positional arguments: ${pos.join(', ')}` : undefined,
  };
}

class Agent {
  constructor({ plugins, settings, caveman }) { this.plugins = plugins; this.settings = settings; this.caveman = caveman || null; this.history = []; this.abort = null; }

  reset() { this.history = []; }
  cancel() { this.abort && this.abort.abort(); }

  async _buildTools() {
    const tools = [], route = new Map(), guides = [];
    for (const p of this.plugins.list().filter((x) => x.enabled)) {
      let all; try { all = await this.plugins.tools(p.id); } catch (e) { guides.push(`(${p.name} is unavailable: ${e.message})`); continue; }
      const allow = p.agentTools ? new Set(p.agentTools) : null;
      const g = this.plugins.clients.get(p.id)?.instructions; if (g) guides.push(`## ${p.name}\n${g}`);
      for (const t of all) {
        if (allow && !allow.has(t.name)) continue;
        const name = `${p.id}__${t.name}`.slice(0, 64);
        route.set(name, { plugin: p.id, tool: t.name });
        tools.push({ name, description: (t.description || '').slice(0, 1000), input_schema: cleanSchema(t.inputSchema) });
      }
    }
    return { tools, route, guides };
  }

  // One API call. If the Token saver (local proxy) is on but does not answer, fall back to the direct API so the
  // Assistant never breaks because of an optional extra. HTTP errors from the proxy are real answers and are NOT retried.
  async _post(cfg, key, body, emit) {
    const call = (base) => fetch(`${base.replace(/\/$/, '')}/v1/messages`, {
      method: 'POST', signal: this.abort.signal,
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' }, body,
    });
    const via = this.caveman ? this.caveman.routeFor(cfg) : null;
    if (via) {
      try { return await call(via); }
      catch (e) {
        if (e && e.name === 'AbortError') throw e;
        if (!this._warned) { this._warned = true; emit({ type: 'text', text: '(Token saver did not respond, so this was sent directly.)' }); }
      }
    }
    return call(cfg.apiBase);
  }

  async send(text, emit) {
    const key = this.settings.getApiKey();
    if (!key) throw new Error('Add your API key in Settings → Assistant first.');
    const cfg = this.settings.get();
    const { tools, route, guides } = await this._buildTools();
    const system = [
      'You are Atelier, a careful creative-production assistant inside a desktop app.',
      'You act only through the tools provided. Work on the user\'s files in place of nothing: never overwrite originals, write new files next to the source (or in the output folder if given).',
      'Plan from real data (probe first), run, then verify the result and report what you produced in plain language.',
      cfg.outputDir ? `Preferred output folder: ${cfg.outputDir}` : '',
      cfg.replyStyle === 'brief' ? BRIEF_STYLE : '',
      guides.length ? `\nTool guidance from installed plugins:\n${guides.join('\n\n')}` : '',
    ].filter(Boolean).join('\n');

    this.history.push({ role: 'user', content: text });
    this.abort = new AbortController(); this._warned = false;
    for (let step = 0; step < MAX_STEPS; step++) {
      const res = await this._post(cfg, key, JSON.stringify({ model: cfg.model, max_tokens: 4096, system, tools, messages: this.history }), emit);
      if (!res.ok) { this.history.pop(); throw new Error(`API error ${res.status}: ${(await res.text()).slice(0, 300)}`); }
      const msg = await res.json();
      this.history.push({ role: 'assistant', content: msg.content });
      const uses = [];
      for (const b of msg.content) {
        if (b.type === 'text' && b.text) emit({ type: 'text', text: b.text });
        if (b.type === 'tool_use') uses.push(b);
      }
      if (msg.stop_reason !== 'tool_use' || !uses.length) { emit({ type: 'done' }); return; }
      const results = [];
      for (const u of uses) {
        const r = route.get(u.name);
        emit({ type: 'tool', id: u.id, name: u.name, input: u.input });
        let out, isErr = false;
        try {
          if (!r) throw new Error('Unknown tool');
          const res2 = await this.plugins.call(r.plugin, r.tool, u.input);
          out = res2.text.slice(0, 12000); isErr = res2.isError;
        } catch (e) { out = e.message; isErr = true; }
        emit({ type: 'result', id: u.id, ok: !isErr, text: out.slice(0, 1500) });
        results.push({ type: 'tool_result', tool_use_id: u.id, content: out, is_error: isErr });
      }
      this.history.push({ role: 'user', content: results });
    }
    emit({ type: 'text', text: '(Stopped: step limit reached.)' }); emit({ type: 'done' });
  }
}
module.exports = { Agent, BRIEF_STYLE };
