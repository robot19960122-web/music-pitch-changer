const names = new Set(['page_view', 'task_start', 'task_complete', 'export', 'import_complete', 'compare_complete', 'task_error', 'checkout']);
const json = (data, status) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

export async function receiveEvent(req, env) {
  const invalid = () => json({error: 'invalid_event'}, 400);
  const origin = req.headers.get('origin');
  if (origin && origin !== new URL(req.url).origin) return json({error: 'invalid_origin'}, 403);
  if (req.headers.get('content-type')?.split(';')[0].trim() !== 'application/json' || !req.body) return invalid();
  const reader = req.body.getReader();
  const decoder = new TextDecoder();
  let raw = '', bytes = 0;
  let input;
  try {
    for (;;) {
      const {value, done} = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 4096) { await reader.cancel(); return json({error: 'payload_too_large'}, 413); }
      raw += decoder.decode(value, {stream: true});
    }
    input = JSON.parse(raw + decoder.decode());
  } catch { return invalid(); }
  const {name, path, props: fields} = input ?? {};
  if (!names.has(name) || typeof path !== 'string' || path.length > 200 || !/^\/(?:[a-z0-9-]+\/)*[a-z0-9-]*$/.test(path)) return invalid();
  const props = {};
  if (name === 'page_view') {
    if (fields?.entrance === true) props.entrance = true;
    for (const key of ['referrer', 'utm_source']) {
      if (typeof fields?.[key] === 'string' && /^[a-z0-9][a-z0-9_.-]{0,79}$/i.test(fields[key])) props[key] = fields[key];
    }
  }
  if (['transpose', 'compare', 'batch_export'].includes(fields?.tool)) props.tool = fields.tool;
  if (['wav', 'zip'].includes(fields?.format)) props.format = fields.format;
  if (['unsupported_format', 'too_large', 'processing_error', 'download_error', 'no_input'].includes(fields?.reason)) props.reason = fields.reason;
  if (/^task_/.test(name)) {
    if (typeof fields?.attempt_id === 'string' && /^[a-f0-9-]{36}$/.test(fields.attempt_id)) props.attempt_id = fields.attempt_id;
    if (fields?.retry === true) props.retry = true;
  }
  try {
    const now = Date.now();
    const minute = Math.floor(now / 60000);
    const visitor = (env.SHIPSITE_ENVIRONMENT === 'preview' && req.headers.get('x-shipsite-qa-visit')) || req.headers.get('CF-Connecting-IP') || 'local';
    const hex = bytes => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
    const source = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${minute}:${visitor}`))));
    const allowed = await env.DB.prepare('INSERT INTO shipsite_event_limits VALUES (?, ?, 1) ON CONFLICT(source,minute) DO UPDATE SET attempts = attempts + 1 WHERE attempts < 60 RETURNING attempts').bind(source, minute).first();
    if (!allowed) return json({error: 'rate_limited'}, 429);
    const id = `evt_${hex(crypto.getRandomValues(new Uint8Array(8)))}`;
    await env.DB.batch([
      env.DB.prepare('INSERT INTO shipsite_events (id,name,path,props,occurred_at) VALUES (?,?,?,?,?)').bind(id, name, path, JSON.stringify(props), new Date(now).toISOString()),
      env.DB.prepare('DELETE FROM shipsite_event_limits WHERE minute < ?').bind(minute - 1),
      env.DB.prepare('DELETE FROM shipsite_events WHERE occurred_at < ?').bind(new Date(now - 90 * 86400000).toISOString()),
    ]);
    return json({ok: true, id}, 201);
  } catch { return json({error: 'event_unavailable'}, 503); }
}
