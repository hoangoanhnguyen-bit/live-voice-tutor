import { VoiceConversation } from '@elevenlabs/react';

export function elevenLabs({ onCaption, onState, onError, onDisconnect }) {
  const controller = new AbortController();
  let conversation;
  let stopped = false;
  let tutorSpeaking = false;
  let quietTimer;
  const recentlyTyped = new Map();

  function stop() {
    stopped = true;
    clearTimeout(quietTimer);
    controller.abort();
    recentlyTyped.clear();
    void conversation?.endSession().catch(() => {});
  }

  return {
    async start(getCredentials, { muted = false } = {}) {
      try {
        const { token, tutorPrompt, openingLine, targetLanguage } = await getCredentials(controller.signal);
        if (stopped) return;
        conversation = await VoiceConversation.startSession({
          connectionType: 'webrtc',
          conversationToken: token,
          dynamicVariables: { tutor_prompt: tutorPrompt, opening_line: openingLine },
          overrides: { agent: { language: targetLanguage } },
          onConnect: () => { if (!stopped) onState('ready'); },
          onDisconnect: ({ reason }) => {
            if (!stopped) onDisconnect(reason === 'agent' ? 'The tutor ended the lesson.' : undefined);
          },
          onError: () => {
            if (!stopped) onError('ElevenLabs reported a connection error.');
          },
          onModeChange: ({ mode }) => {
            if (stopped) return;
            tutorSpeaking = mode === 'speaking';
            clearTimeout(quietTimer);
            onState(tutorSpeaking ? 'tutor' : 'ready');
          },
          onVadScore: ({ vadScore }) => {
            if (stopped || tutorSpeaking || vadScore < 0.55) return;
            clearTimeout(quietTimer);
            onState('you');
            quietTimer = setTimeout(() => { if (!stopped && !tutorSpeaking) onState('thinking'); }, 700);
          },
          onAgentChatResponsePart: ({ type, text, response_id: id }) => {
            if (!stopped && type === 'delta' && id && text) onCaption({ id: 'agent-' + id, speaker: 'tutor', text, final: false });
          },
          onMessage: ({ role, message, event_id: eventId, response_id: responseId }) => {
            if (stopped || !message) return;
            if (role === 'user') {
              const typedAt = recentlyTyped.get(message);
              recentlyTyped.delete(message);
              if (typedAt && performance.now() - typedAt < 1600) return;
            }
            onCaption({
              id: role + '-' + (responseId ?? eventId),
              speaker: role === 'user' ? 'you' : 'tutor',
              text: message,
              final: true,
            });
          },
        });
        if (stopped) await conversation.endSession();
        else conversation.setMicMuted(muted);
      } catch (error) {
        stop();
        if (error.name === 'NotAllowedError') throw new Error('ElevenLabs needs microphone permission to start a voice lesson.');
        throw new Error(error.name === 'AbortError' ? 'The connection was cancelled.' : error.message || 'ElevenLabs could not connect.');
      }
    },
    stop,
    setMuted(muted) { conversation?.setMicMuted(muted); },
    sendLine(text) {
      if (!conversation || stopped) throw new Error('The voice connection is closed.');
      if (recentlyTyped.size >= 15) recentlyTyped.clear();
      recentlyTyped.set(text, performance.now());
      conversation.sendUserMessage(text);
      onState('thinking');
    },
  };
}
