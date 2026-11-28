const OPENAI_MODEL = 'gpt-realtime-2.1';
const contentTypes = {
  '/': 'text/html; charset=utf-8',
  '/app.mjs': 'text/javascript; charset=utf-8',
  '/realtime.mjs': 'text/javascript; charset=utf-8',
  '/pinyin.mjs': 'text/javascript; charset=utf-8',
  '/style.css': 'text/css; charset=utf-8',
  '/lessons.json': 'application/json; charset=utf-8',
};

function json(data, status = 200) {
  return Response.json(data, { status, headers: { 'cache-control': 'no-store' } });
}

function lessonFrom(body, choices, tutor) {
  const get = (list, key) => typeof key === 'string' && Object.hasOwn(list, key) ? list[key] : undefined;
  const language = get(choices.languages, body.language);
  const level = get(choices.levels, body.level);
  const explanation = get(choices.explanations, body.explanation);
  const random = Object.keys(choices.scenes);
  const sceneKey = body.scene === 'surprise' ? random[Math.floor(Math.random() * random.length)] : body.scene;
  const scene = get(choices.scenes, sceneKey);
  if (!language || !level || !explanation || !scene) return null;
  const instructions = [
    tutor.trim(),
    'Target language: ' + language.name + '.',
    'Level: ' + level.label + '. ' + level.guidance,
    'Explanation language: ' + explanation + '.',
    'Scene: ' + scene.label + '. ' + scene.description,
    'For the first turn, greet and open with a question like: ' + scene.openers[body.language],
  ].join('\n\n');
  return { language, explanation, sceneKey, scene, instructions };
}

async function openaiToken(env, lesson) {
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
        instructions: lesson.instructions,
        max_output_tokens: 512,
        audio: {
          input: {
            transcription: { model: 'gpt-realtime-whisper', delay: 'low' },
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
  return json({ token: value, url: 'https://api.openai.com/v1/realtime/calls', scene: lesson.sceneKey });
}

export function createWorker(assets) {
  const choices = JSON.parse(assets['/lessons.json']);
  return {
    async fetch(request, env) {
      const url = new URL(request.url);
      if (request.method === 'GET' && Object.hasOwn(contentTypes, url.pathname)) {
        return new Response(assets[url.pathname], {
          headers: { 'content-type': contentTypes[url.pathname], 'cache-control': 'no-store' },
        });
      }
      if (url.pathname !== '/api/session' || request.method !== 'POST') return new Response('Not found', { status: 404 });
      if (request.headers.get('origin') !== url.origin) return json({ error: 'Unexpected request origin.' }, 403);
      let body;
      try { body = await request.json(); } catch { return json({ error: 'Invalid lesson request.' }, 400); }
      if (!body || body.provider !== 'openai') return json({ error: 'Choose an available voice service.' }, 400);
      const lesson = lessonFrom(body, choices, assets['/tutor.txt']);
      if (!lesson) return json({ error: 'Check the tutor, level, explanation language and scene.' }, 400);
      try {
        return await openaiToken(env, lesson);
      } catch {
        return json({ error: 'The voice service could not be reached.' }, 502);
      }
    },
  };
}
