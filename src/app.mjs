import { realtime } from './realtime.mjs';

const element = (id) => document.getElementById(id);
const audio = element('sound');
const captions = element('captions');
let tutor;
let options;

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

function line(speaker, message) {
  const caption = document.createElement('div');
  caption.className = 'caption' + (speaker === 'You' ? ' you' : '');
  const author = document.createElement('strong');
  author.textContent = speaker;
  const text = document.createElement('p');
  text.textContent = message;
  caption.append(author, text);
  captions.append(caption);
  captions.scrollTop = captions.scrollHeight;
}

function end(status = '') {
  tutor?.stop();
  tutor = undefined;
  element('setup').hidden = false;
  element('conversation').hidden = true;
  element('setup-status').textContent = status;
  element('start').disabled = false;
  element('typed').hidden = true;
  element('play').hidden = true;
  element('start').focus();
}

element('settings').onsubmit = async (event) => {
  event.preventDefault();
  element('start').disabled = true;
  element('setup-status').textContent = 'Connecting…';
  captions.replaceChildren();
  const selection = Object.fromEntries(new FormData(event.currentTarget));
  try {
    const response = await fetch('/api/session', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(selection),
    });
    const credentials = await response.json();
    if (!response.ok) throw new Error(credentials.error);
    element('setup').hidden = true;
    element('conversation').hidden = false;
    element('status').textContent = 'Connecting…';
    element('lesson-title').textContent = options.languages[selection.language].label + ' tutor';
    element('lesson-meta').textContent = options.scenes[credentials.scene].label + ' · ' + options.levels[selection.level].label;
    element('lesson-title').focus();
    tutor = realtime({
      audio,
      onEvent(event) {
        if (event.type === 'response.output_audio_transcript.done' && event.transcript) line('Tutor', event.transcript);
        if (event.type === 'conversation.item.input_audio_transcription.completed' && event.transcript) line('You', event.transcript);
        if (event.type === 'error') element('session-message').textContent = 'The voice service reported an error.';
      },
      onAudioBlocked: () => { element('play').hidden = false; },
      onDisconnect: () => end('The connection was lost.'),
      onStatus: () => { element('status').textContent = 'Connected'; },
    });
    await tutor.start(credentials, { mic: !element('no-mic').checked });
    element('typed').hidden = false;
  } catch (error) {
    end(error.message || 'The session could not start.');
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
  if (!message) return;
  tutor.sendLine(message);
  line('You', message);
  input.value = '';
};
window.addEventListener('pagehide', () => tutor?.stop());

try {
  const response = await fetch('/lessons.json');
  if (!response.ok) throw new Error();
  options = await response.json();
  selectOptions('language', options.languages, 'zh');
  selectOptions('level', options.levels, 'starter');
  selectOptions('explanation', options.explanations, 'en');
  selectOptions('scene', { ...options.scenes, surprise: 'Surprise me' }, 'drink');
  element('language').onchange = scenePreview;
  element('scene').onchange = scenePreview;
  scenePreview();
  element('start').disabled = false;
} catch {
  element('setup-status').textContent = 'The lesson choices could not load. Refresh to try again.';
}
