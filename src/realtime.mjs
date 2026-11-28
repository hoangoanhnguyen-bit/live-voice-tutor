export function realtime({ audio, onEvent, onStatus, onAudioBlocked, onDisconnect }) {
  let peer;
  let channel;
  let stream;
  let stopped = false;

  function send(event) {
    if (channel?.readyState !== 'open') throw new Error('The voice connection is closed.');
    channel.send(JSON.stringify(event));
  }

  function stop() {
    stopped = true;
    channel?.close();
    peer?.close();
    stream?.getTracks().forEach((track) => track.stop());
    audio.srcObject = null;
  }

  return {
    async start(credentials, { mic = true, muted = false } = {}) {
      try {
        if (mic) {
          if (!navigator.mediaDevices?.getUserMedia) throw new Error('Microphone access needs a secure browser tab.');
          stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
          if (stopped) throw new Error('Session ended.');
        }
        if (stopped) throw new Error('Session ended.');
        peer = new RTCPeerConnection();
        if (stream) {
          const track = stream.getAudioTracks()[0];
          track.enabled = !muted;
          peer.addTrack(track, stream);
        } else {
          peer.addTransceiver('audio', { direction: 'recvonly' });
        }
        peer.ontrack = (event) => {
          audio.srcObject = event.streams[0] || new MediaStream([event.track]);
          audio.play().catch(onAudioBlocked);
        };
        peer.onconnectionstatechange = () => {
          if (!stopped && peer.connectionState === 'failed') onDisconnect();
        };
        channel = peer.createDataChannel('oai-events');
        channel.onmessage = ({ data }) => {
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
        const answer = await fetch(credentials.url, {
          method: 'POST',
          body: offer.sdp,
          headers: { Authorization: 'Bearer ' + credentials.token, 'Content-Type': 'application/sdp' },
          signal: AbortSignal.timeout(12000),
        });
        if (!answer.ok) throw new Error('The voice provider rejected the connection (' + answer.status + ').');
        await peer.setRemoteDescription({ type: 'answer', sdp: await answer.text() });
        await connected;
        onStatus('connected');
        send({ type: 'response.create' });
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
      send({ type: 'conversation.item.create', item: { type: 'message', role: 'user', content: [{ type: 'input_text', text }] } });
      send({ type: 'response.create' });
    },
  };
}
