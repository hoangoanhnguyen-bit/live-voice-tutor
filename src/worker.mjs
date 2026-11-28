const OPENAI_MODEL = 'gpt-realtime-2.1';

function json(data, status = 200) {
  return Response.json(data, { status, headers: { 'cache-control': 'no-store' } });
}

async function token(request, env) {
  if (!env.OPENAI_API_KEY) return json({ error: 'OpenAI is not configured on this server.' }, 503);
  const upstream = await fetch('https://api.openai.com/v1/realtime/client_secrets', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + env.OPENAI_API_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      expires_after: { anchor: 'created_at', seconds: 60 },
      session: {
        type: 'realtime',
        model: OPENAI_MODEL,
        reasoning: { effort: 'minimal' },
        tracing: null,
        instructions: 'You are a patient Mandarin tutor. Use simple Mandarin. Greet first and ask what drink the learner would like.',
        max_output_tokens: 512,
        audio: {
          input: {
            transcription: { model: 'gpt-realtime-whisper' },
            turn_detection: { type: 'server_vad', silence_duration_ms: 650 },
          },
          output: { voice: 'marin' },
        },
      },
    }),
    signal: AbortSignal.timeout(12000),
  });
  if (!upstream.ok) return json({ error: 'OpenAI could not start a session (' + upstream.status + ').' }, 502);
  const { value } = await upstream.json();
  if (!value) return json({ error: 'OpenAI returned an incomplete session.' }, 502);
  return json({ token: value, url: 'https://api.openai.com/v1/realtime/calls' });
}

export function createWorker(assets) {
  return {
    async fetch(request, env) {
      const url = new URL(request.url);
      if (request.method === 'GET' && Object.hasOwn(assets, url.pathname)) {
        return new Response(assets[url.pathname], {
          headers: {
            'content-type': url.pathname === '/' ? 'text/html; charset=utf-8' : 'text/javascript; charset=utf-8',
            'cache-control': 'no-store',
          },
        });
      }
      if (url.pathname !== '/api/session' || request.method !== 'POST') return new Response('Not found', { status: 404 });
      if (request.headers.get('origin') !== url.origin) return json({ error: 'Unexpected request origin.' }, 403);
      try {
        return await token(request, env);
      } catch {
        return json({ error: 'The voice service could not be reached.' }, 502);
      }
    },
  };
}
