import { receiveEvent } from './events.mjs';

const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
const fail = (error, status) => json({error}, status);
const get = {
  '/api/auth/config': () => json({google:false}),
  '/api/auth/google/start': () => fail('google_not_connected',503),
  '/api/auth/google/callback': () => fail('google_not_connected',503),
  '/api/auth/me': () => json({user:null}),
  '/api/pay/status': (_,env) => json({keysBound:false,mode:env.SHIPSITE_ENVIRONMENT === 'preview' ? 'test' : 'live'}),
  '/api/pay/checkout': req => ['batch','batch-year'].includes(new URL(req.url).searchParams.get('tier')) ? fail('stripe_not_connected',503) : fail('invalid_request',400),
  '/api/pay/portal': () => fail('stripe_not_connected',503),
  '/api/pay/return': req => new URL(req.url).searchParams.get('session_id') ? fail('not_found',404) : fail('invalid_request',400),
  '/api/pay/plan': () => json({tier:'free',max_tracks_per_batch:1,batch_tracks_per_month:0,saved_presets:0,trial_tracks_total:0,remaining:0,expires_at:null,reset_at:null}),
};
const post = {
  '/api/auth/logout': req => req.headers.has('Origin') && req.headers.get('Origin') !== new URL(req.url).origin ? fail('invalid_origin',403) : json({ok:true}),
  '/api/pay/webhook': () => fail('stripe_not_connected',503),
  '/api/batch/trial': () => fail('sign_in_required',401),
  '/api/batch/authorize': () => fail('sign_in_required',401),
  '/api/_site/contact': contact,
  '/api/_site/events': receiveEvent,
};
export function handleApi(req,env,path) {
  const method = Object.hasOwn(get,path) ? 'GET' : Object.hasOwn(post,path) ? 'POST' : null;
  if (!method) return fail('not_found',404);
  if (req.method !== method) return new Response(null,{status:405,headers:{Allow:method}});
  return (method === 'GET' ? get : post)[path](req,env);
}
async function contact(req,env) {
  const invalid = () => fail('invalid_request',400);
  if (req.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json' || !req.body) return invalid();
  const reader = req.body.getReader();
  const decoder = new TextDecoder();
  let size = 0, raw = '';
  for (;;) {
    const {value,done} = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 20480) { await reader.cancel(); return fail('payload_too_large',413); }
    raw += decoder.decode(value,{stream:true});
  }
  let input;
  try { input = JSON.parse(raw + decoder.decode()); } catch { return invalid(); }
  const email = typeof input?.email === 'string' ? input.email.trim() : '';
  const message = typeof input?.message === 'string' ? input.message.trim() : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !message || message.length > 4000) return invalid();
  try {
    const hour = Math.floor(Date.now()/3600000);
    const ip = req.headers.get('CF-Connecting-IP') || 'local';
    const digest = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(`${hour}:${ip}`));
    const source = Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2,'0')).join('');
    const allowed = await env.DB.prepare('INSERT INTO contact_limits VALUES (?, ?, 1) ON CONFLICT(source,hour) DO UPDATE SET attempts = attempts + 1 WHERE attempts < 5 RETURNING attempts').bind(source,hour).first();
    if (!allowed) return fail('rate_limited',429);
    await env.DB.batch([
      env.DB.prepare('INSERT INTO shipsite_contact_messages (id,email,message) VALUES (?,?,?)').bind(crypto.randomUUID(),email,message),
      env.DB.prepare('DELETE FROM contact_limits WHERE hour < ?').bind(hour-1),
    ]);
    return json({ok:true},201);
  } catch { return fail('unavailable',503); }
}
