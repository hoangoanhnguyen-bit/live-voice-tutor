const transcriptEvents = new Map([
  ['response.output_audio_transcript.delta', ['tutor', false, 'delta']],
  ['response.output_audio_transcript.done', ['tutor', true, 'transcript']],
  ['response.audio_transcript.delta', ['tutor', false, 'delta']],
  ['response.audio_transcript.done', ['tutor', true, 'transcript']],
  ['conversation.item.input_audio_transcription.delta', ['you', false, 'delta']],
  ['conversation.item.input_audio_transcription.completed', ['you', true, 'transcript']],
]);

const inworldTextEvents = new Map([
  ['response.output_text.delta', ['tutor', false, 'delta']],
  ['response.output_text.done', ['tutor', true, 'text']],
]);

function waitForIce(peer, signal) {
  if (peer.iceGatheringState === 'complete' || signal.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    function finish() {
      clearTimeout(timeout);
      peer.removeEventListener('icegatheringstatechange', changed);
      signal.removeEventListener('abort', finish);
      resolve();
    }
    function changed() {
      if (peer.iceGatheringState === 'complete') finish();
    }
    const timeout = setTimeout(finish, 1200);
    peer.addEventListener('icegatheringstatechange', changed);
    signal.addEventListener('abort', finish, { once: true });
  });
}

export function realtime({ provider, audio, onCaption, onState, onError, onAudioBlocked, onDisconnect }) {
  const controller = new AbortController();
  const pending = [];
  let peer;
  let channel;
  let stream;
  let stopped = false;
  let responding = false;
  let playing = false;
  let disconnectTimer;
  const serverSignaling = provider === 'inworld';

  function send(event) {
    if (channel?.readyState !== 'open') throw new Error('The voice connection is closed.');
    channel.send(JSON.stringify(event));
  }

  function respond() {
    responding = true;
    onState('thinking');
    send({ type: 'response.create' });
  }

  function deliverNext() {
    if (responding || playing || !pending.length) return;
    const text = pending.shift();
    send({ type: 'conversation.item.create', item: { type: 'message', role: 'user', content: [{ type: 'input_text', text }] } });
    respond();
  }

  function onEvent(event) {
    if (typeof event?.type !== 'string') return;
    const transcript = serverSignaling && event.type.startsWith('response.')
      ? inworldTextEvents.get(event.type)
      : transcriptEvents.get(event.type);
    if (transcript && typeof event[transcript[2]] === 'string') {
      const [speaker, final, field] = transcript;
      const id = event.item_id ?? event.response_id ?? speaker;
      if (speaker === 'tutor' && !final) onState('tutor');
      onCaption({ id, speaker, text: event[field], final });
    }

    switch (event.type) {
      case 'input_audio_buffer.speech_started':
        onState('you');
        break;
      case 'input_audio_buffer.speech_stopped':
        onState('thinking');
        break;
      case 'output_audio_buffer.started':
        playing = true;
        onState('tutor');
        break;
      case 'output_audio_buffer.stopped':
      case 'output_audio_buffer.cleared':
        playing = false;
        if (!responding) onState('ready');
        deliverNext();
        break;
      case 'response.created':
        responding = true;
        break;
      case 'response.done':
        responding = false;
        if (!playing) onState('ready');
        if (event.response?.status === 'failed') onError('The tutor couldn’t answer that turn. Try again.');
        deliverNext();
        break;
      case 'error':
        if (event.error?.code === 'token_expired') onDisconnect();
        else onError('The voice service reported an error. Try again or end the lesson.');
        break;
    }
  }

  function stop() {
    stopped = true;
    clearTimeout(disconnectTimer);
    controller.abort();
    pending.length = 0;
    channel?.close();
    peer?.close();
    stream?.getTracks().forEach((track) => track.stop());
    audio.srcObject = null;
  }

  return {
    async start(getCredentials, { mic = true, muted = false } = {}) {
      try {
        if (mic) {
          if (!navigator.mediaDevices?.getUserMedia) throw new Error('Microphone access needs a secure browser tab. You can type instead.');
          stream = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true },
          });
        }
        if (stopped) throw new Error('Session ended.');
        const credentials = await getCredentials(controller.signal);
        if (stopped) throw new Error('Session ended.');
        peer = new RTCPeerConnection({ iceServers: credentials.iceServers ?? [] });
        if (stream) {
          const track = stream.getAudioTracks()[0];
          track.enabled = !muted;
          peer.addTrack(track, stream);
        } else {
          peer.addTransceiver('audio', { direction: serverSignaling ? 'sendrecv' : 'recvonly' });
        }

        peer.ontrack = (event) => {
          if (stopped) return;
          audio.srcObject = event.streams[0] || new MediaStream([event.track]);
          audio.play().catch(() => { if (!stopped) onAudioBlocked(); });
        };
        peer.onconnectionstatechange = () => {
          clearTimeout(disconnectTimer);
          if (stopped) return;
          if (peer.connectionState === 'failed') onDisconnect();
          if (peer.connectionState === 'disconnected') disconnectTimer = setTimeout(onDisconnect, 5000);
        };
        channel = peer.createDataChannel('oai-events');
        channel.onmessage = ({ data }) => {
          if (stopped) return;
          let event;
          try { event = JSON.parse(data); } catch { return; }
          onEvent(event);
        };

        const connected = new Promise((resolve, reject) => {
          const timeout = setTimeout(() => reject(new Error('The voice connection timed out.')), 12000);
          channel.onopen = () => { clearTimeout(timeout); resolve(); };
          channel.onclose = () => {
            clearTimeout(timeout);
            reject(new Error('The voice connection closed.'));
            if (!stopped) onDisconnect();
          };
        });
        connected.catch(() => {});
        const offer = await peer.createOffer();
        await peer.setLocalDescription(offer);
        let answer;
        let openingLine;
        if (serverSignaling) {
          await waitForIce(peer, controller.signal);
          const negotiated = await getCredentials(controller.signal, peer.localDescription.sdp);
          answer = negotiated.sdp;
          openingLine = negotiated.openingLine;
        } else {
          const response = await fetch(credentials.url, {
            method: 'POST',
            body: peer.localDescription.sdp,
            headers: { Authorization: 'Bearer ' + credentials.token, 'Content-Type': 'application/sdp' },
            signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
          });
          if (!response.ok) throw new Error('The voice provider rejected the connection (' + response.status + ').');
          answer = await response.text();
        }
        await peer.setRemoteDescription({ type: 'answer', sdp: answer });
        await connected;
        if (stopped) throw new Error('Session ended.');
        if (serverSignaling) {
          responding = true;
          onState('thinking');
          send({ type: 'response.speak', text: openingLine });
        } else {
          respond();
        }
      } catch (error) {
        stop();
        if (error.name === 'NotAllowedError') throw new Error('Microphone access was denied. Allow it or type instead.');
        if (error.name === 'NotFoundError') throw new Error('No microphone was found. You can type instead.');
        throw error;
      }
    },
    stop,
    setMuted(muted) {
      stream?.getAudioTracks().forEach((track) => { track.enabled = !muted; });
    },
    sendLine(text) {
      if (channel?.readyState !== 'open') throw new Error('The voice connection is closed.');
      if (pending.length >= 3) throw new Error('Give the tutor a moment to reply.');
      pending.push(text);
      deliverNext();
    },
  };
}
