import { realtime } from './realtime.mjs';

const element = (id) => document.getElementById(id);
const audio = element('sound');
const captions = element('captions');
const holdToTalk = element('hold-to-talk');
const talk = element('talk');
const speechStates = {
  connecting: 'Connecting…',
  thinking: 'Tutor is thinking…',
  tutor: 'Tutor is speaking',
  you: 'You’re speaking',
};
let active;
let options;
let pinyinModule;
let recapRequest;

function selectOptions(name, entries, defaultKey) {
  const select = element(name);
  for (const [value, item] of Object.entries(entries)) {
    select.add(new Option(typeof item === 'string' ? item : item.label, value));
  }
  select.value = defaultKey;
}

function scenePreview() {
  const language = options.languages[element('language').value];
  const scene = options.scenes[element('scene').value];
  element('sample').textContent = language.sample;
  element('scene-title').textContent = scene?.label || 'Surprise me';
  element('scene-description').textContent = scene?.description || 'Your tutor will pick a short everyday scene.';
}

function refreshState(session) {
  const status = element('status');
  const ready = session.mic ? (holdToTalk.checked ? 'Hold the button to speak' : 'Your turn · microphone on') : 'Your turn · type a message';
  const text = speechStates[session.state] || ready;
  if (status.textContent !== text) status.textContent = text;
  status.dataset.state = session.state;
}

function caption(session, { id, speaker, text, final }) {
  if (active !== session) return;
  let entry = session.captions.get(id);
  if (!entry) {
    const bubble = document.createElement('div');
    bubble.className = 'caption' + (speaker === 'you' ? ' you' : '');
    const author = document.createElement('strong');
    author.textContent = speaker === 'you' ? 'You' : 'Tutor';
    const words = document.createElement('p');
    bubble.append(author, words);
    captions.append(bubble);
    entry = { speaker, message: '', bubble, words };
    session.captions.set(id, entry);
  }

  entry.message = final ? text.trim() || entry.message.trim() : entry.message + text;
  entry.words.textContent = entry.message;
  if (final) {
    entry.final = true;
    element('caption-announcement').textContent = (speaker === 'you' ? 'You: ' : 'Tutor: ') + entry.message;
    if (session.selection.language === 'zh' && /\p{Script=Han}/u.test(entry.message)) {
      const phrase = entry.message;
      pinyinModule ??= import('/pinyin.mjs');
      pinyinModule.then(({ pinyin }) => {
        if (active !== session || entry.message !== phrase) return;
        let annotation = entry.bubble.querySelector('.pinyin');
        if (!annotation) {
          annotation = document.createElement('p');
          annotation.className = 'pinyin';
          annotation.lang = 'zh-Latn';
          entry.bubble.append(annotation);
        }
        annotation.textContent = pinyin(phrase, { nonZh: 'removed' });
        captions.scrollTop = captions.scrollHeight;
      }).catch(() => {});
    }
  }
  captions.scrollTop = captions.scrollHeight;
}

function tick() {
  const session = active;
  if (!session?.startedAt) return;
  const now = Date.now();
  if (now >= session.deadline) {
    end('Your ten-minute session ended.');
    return;
  }
  const elapsed = Math.floor((now - session.startedAt) / 1000);
  if (!session.wrapping && elapsed >= 165) {
    session.wrapping = true;
    send('[Lesson timing: about three minutes have passed. Please wrap up this scene warmly with one small success.]', '');
  }
  const count = Math.floor(elapsed / 60) + ':' + String(elapsed % 60).padStart(2, '0');
  if (element('timer').textContent !== count) element('timer').textContent = count;
}

function setTalking(held) {
  const session = active;
  if (!session?.ready || !session.mic) return;
  session.held = holdToTalk.checked && held;
  session.adapter.setMuted(holdToTalk.checked && !session.held);
  talk.setAttribute('aria-pressed', String(session.held));
  talk.textContent = session.held ? 'Microphone on…' : 'Hold to speak';
}

function showSetup(status = '') {
  element('setup').hidden = false;
  element('conversation').hidden = true;
  element('recap').hidden = true;
  element('setup-status').textContent = status;
  element('start').disabled = false;
  element('start').focus();
}

async function showRecap(session, status) {
  element('conversation').hidden = true;
  element('recap').hidden = false;
  element('recap-title').focus();
  const message = element('recap-status');
  const content = element('recap-content');
  content.replaceChildren();
  const entries = [...session.captions.values()]
    .filter((entry) => entry.final && entry.message.trim())
    .slice(-30)
    .map(({ speaker, message }) => ({ speaker, text: message.trim().slice(0, 480) }));
  if (!entries.length) {
    message.textContent = status || 'There were no captions to recap.';
    return;
  }

  if (!session.recapTicket) {
    message.textContent = status || 'Recaps are unavailable on this server.';
    return;
  }
  const controller = new AbortController();
  recapRequest = controller;
  message.textContent = 'Making your recap…';
  try {
    const response = await fetch('/api/recap', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        language: session.selection.language,
        explanation: session.selection.explanation,
        captions: entries,
        ticket: session.recapTicket,
      }),
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(22000)]),
    });
    const recap = await response.json();
    if (!response.ok) throw new Error(recap.error);
    if (controller.signal.aborted) return;
    const list = document.createElement('dl');
    for (const { phrase, meaning } of recap.phrases) {
      const term = document.createElement('dt');
      term.textContent = phrase;
      term.lang = session.selection.language === 'zh' ? 'zh-Hans' : session.selection.language;
      const definition = document.createElement('dd');
      definition.textContent = meaning;
      list.append(term, definition);
    }
    const next = document.createElement('h2');
    next.textContent = 'Practise next';
    const suggestion = document.createElement('p');
    suggestion.textContent = recap.next;
    content.append(list, next, suggestion);
    message.textContent = status;
  } catch (error) {
    if (!controller.signal.aborted) message.textContent = error.message || 'The recap is unavailable.';
  } finally {
    if (recapRequest === controller) recapRequest = undefined;
  }
}

function end(status = '', showSummary = true) {
  const session = active;
  active = undefined;
  clearInterval(session?.clock);
  session?.adapter?.stop();
  captions.replaceChildren();
  element('caption-announcement').textContent = '';
  if (session?.ready && showSummary) void showRecap(session, status);
  else showSetup(status);
}

function send(text, shown = text) {
  const session = active;
  if (!session?.ready) return false;
  if (Date.now() >= session.deadline) {
    end('Your ten-minute session ended.');
    return false;
  }
  try {
    session.adapter.sendLine(text);
    if (shown) caption(session, { id: crypto.randomUUID(), speaker: 'you', text: shown, final: true });
    element('session-message').textContent = '';
    return true;
  } catch (error) {
    element('session-message').textContent = error.message;
    return false;
  }
}

element('settings').onsubmit = async (event) => {
  event.preventDefault();
  if (active) return;
  const { passcode, ...selection } = Object.fromEntries(new FormData(event.currentTarget));
  const session = { selection, mic: !element('no-mic').checked, captions: new Map(), state: 'connecting' };
  active = session;
  element('start').disabled = true;
  element('setup').hidden = true;
  element('conversation').hidden = false;
  element('timer').textContent = '0:00';
  element('session-message').textContent = '';
  element('setup-status').textContent = '';
  element('play').hidden = true;
  element('typed').hidden = true;
  element('voice-controls').hidden = true;
  element('mic-controls').hidden = true;
  element('lesson-title').textContent = options.languages[selection.language].label + ' tutor';
  element('lesson-meta').textContent = options.levels[selection.level].label;
  element('lesson-title').focus();
  refreshState(session);

  const callbacks = {
    provider: selection.provider,
    audio,
    onCaption: (entry) => caption(session, entry),
    onAudioBlocked: () => { if (active === session) element('play').hidden = false; },
    onDisconnect: (reason) => { if (active === session) end(reason || 'The voice connection was lost.'); },
    onError: (message) => { if (active === session) element('session-message').textContent = message; },
    onState(state) {
      if (active !== session) return;
      session.state = state;
      refreshState(session);
    },
  };

  try {
    const createAdapter = selection.provider === 'elevenlabs' ? (await import('/elevenlabs.mjs')).elevenLabs : realtime;
    if (active !== session) return;
    session.adapter = createAdapter(callbacks);
    await session.adapter.start(async (signal, sdp) => {
      const response = await fetch('/api/session', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...selection, passcode, sdp }),
        signal: AbortSignal.any([signal, AbortSignal.timeout(16000)]),
      });
      const credentials = await response.json();
      if (!response.ok) throw new Error(credentials.error);
      if (!credentials.scene) return credentials;
      session.recapTicket = credentials.recapTicket;
      session.duration = credentials.maxDurationMs;
      if (active === session) {
        element('passcode').value = '';
        element('lesson-meta').textContent = options.scenes[credentials.scene].label + ' · ' + options.levels[selection.level].label;
      }
      return credentials;
    }, { mic: session.mic, muted: holdToTalk.checked });
    if (active !== session) return;
    session.ready = true;
    session.startedAt = Date.now();
    session.deadline = session.startedAt + session.duration;
    session.clock = setInterval(tick, 300);
    element('typed').hidden = false;
    element('voice-controls').hidden = false;
    element('mic-controls').hidden = !session.mic;
    talk.hidden = !holdToTalk.checked;
    setTalking(false);
  } catch (error) {
    if (active === session) end(error.message || 'The lesson could not start.');
  }
};

element('end').onclick = () => end();
element('play').onclick = async () => {
  try {
    await audio.play();
    element('play').hidden = true;
  } catch {
    element('session-message').textContent = 'This browser could not play the tutor’s audio.';
  }
};
element('typed').onsubmit = (event) => {
  event.preventDefault();
  const input = element('line');
  const message = input.value.trim();
  if (message && send(message)) input.value = '';
};
element('voice-controls').onclick = (event) => {
  const button = event.target.closest('button[data-line]');
  if (button) send(button.dataset.line, button.textContent);
};

holdToTalk.onchange = () => {
  talk.hidden = !holdToTalk.checked;
  setTalking(false);
  if (active) refreshState(active);
};
talk.onpointerdown = (event) => {
  if (!event.isPrimary || event.button !== 0) return;
  talk.setPointerCapture(event.pointerId);
  setTalking(true);
};
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) {
  talk.addEventListener(type, () => setTalking(false));
}
talk.onkeydown = (event) => {
  if (![' ', 'Enter'].includes(event.key)) return;
  event.preventDefault();
  if (!event.repeat) setTalking(true);
};
talk.onkeyup = (event) => {
  if (![' ', 'Enter'].includes(event.key)) return;
  event.preventDefault();
  setTalking(false);
};
window.addEventListener('blur', () => setTalking(false));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) setTalking(false);
  tick();
});
document.addEventListener('freeze', () => { if (active) end('The browser paused this lesson.'); });
element('again').onclick = () => {
  recapRequest?.abort();
  element('recap-content').replaceChildren();
  showSetup();
};
window.addEventListener('pagehide', () => {
  recapRequest?.abort();
  if (active) end('', false);
});

try {
  const [lessons, runtime] = await Promise.all([fetch('/lessons.json'), fetch('/api/status')]);
  if (!lessons.ok || !runtime.ok) throw new Error();
  options = await lessons.json();
  const configured = await runtime.json();
  selectOptions('provider', { openai: 'OpenAI', inworld: 'Inworld', elevenlabs: 'ElevenLabs' }, 'openai');
  element('provider').onchange = () => {
    const elevenLabsSelected = element('provider').value === 'elevenlabs';
    element('no-mic').disabled = elevenLabsSelected;
    if (elevenLabsSelected) element('no-mic').checked = false;
    element('mic-choice').textContent = elevenLabsSelected ? 'ElevenLabs needs microphone permission' : 'Type instead of using the microphone';
  };
  const available = Object.values(configured.providers).some(Boolean);
  if (available) {
    const provider = element('provider');
    for (const option of provider.options) {
      option.disabled = !configured.providers[option.value];
      if (option.disabled) option.textContent += ' · setup needed';
    }
    provider.value = configured.providers.inworld
      ? 'inworld'
      : Object.keys(configured.providers).find((id) => configured.providers[id]);
  }
  if (!configured.passcodeReady || !available) {
    element('setup-status').textContent = 'Voice setup is pending. The site owner needs to add a voice service key and shared passcode.';
  }
  selectOptions('language', options.languages, 'zh');
  selectOptions('level', options.levels, 'starter');
  selectOptions('explanation', options.explanations, 'en');
  selectOptions('scene', { ...options.scenes, surprise: 'Surprise me' }, 'drink');
  element('language').onchange = scenePreview;
  element('scene').onchange = scenePreview;
  scenePreview();
  element('provider').onchange();
  element('start').disabled = false;
} catch {
  element('setup-status').textContent = 'The lesson choices could not load. Refresh to try again.';
}
