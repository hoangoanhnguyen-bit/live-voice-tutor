import { realtime } from './realtime.mjs';

const element = (id) => document.getElementById(id);
const audio = element('sound');
let tutor;

function line(speaker, message) {
  const caption = document.createElement('p');
  caption.textContent = speaker + ': ' + message;
  element('captions').append(caption);
}

function end(status = 'Session ended.') {
  tutor?.stop();
  tutor = undefined;
  element('status').textContent = status;
  element('start').disabled = false;
  element('end').disabled = true;
  element('typed').hidden = true;
  element('play').hidden = true;
}

element('start').onclick = async () => {
  element('start').disabled = true;
  element('status').textContent = 'Connecting…';
  element('captions').replaceChildren();
  try {
    const response = await fetch('/api/session', { method: 'POST' });
    const credentials = await response.json();
    if (!response.ok) throw new Error(credentials.error);
    tutor = realtime({
      audio,
      onEvent(event) {
        if (event.type === 'response.output_audio_transcript.done' && event.transcript) line('Tutor', event.transcript);
        if (event.type === 'conversation.item.input_audio_transcription.completed' && event.transcript) line('You', event.transcript);
        if (event.type === 'error') element('status').textContent = 'The voice service reported an error.';
      },
      onAudioBlocked: () => { element('play').hidden = false; },
      onDisconnect: () => end('The connection was lost.'),
      onStatus: () => { element('status').textContent = 'Connected'; },
    });
    await tutor.start(credentials, { mic: !element('no-mic').checked });
    element('end').disabled = false;
    element('typed').hidden = false;
  } catch (error) {
    end(error.message || 'The session could not start.');
  }
};
element('end').onclick = () => end();
element('play').onclick = async () => {
  await audio.play();
  element('play').hidden = true;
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
