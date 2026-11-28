# Live Voice Tutor

Practise a short everyday conversation with a voice tutor in Mandarin Chinese, French, or Spanish. Choose a level, a scene, and the language you want the tutor to use for explanations. The tutor speaks first.

## Run it on your Mac

Use Node.js 22 or later. If you are setting up a new checkout, run `cp .env.example .env.local`. Edit `.env.local` in a text editor and enter values after the equals signs. Run these commands.

```sh
npm ci
npm run dev
```

Open [Live Voice Tutor on this Mac](http://localhost:3000). Pick a tutor and scene, enter the shared passcode, and choose **Start lesson**. Allow the microphone, or choose **Type instead of using the microphone** with OpenAI or Inworld. In a noisy room, turn on **Hold-to-talk** in the lesson. Select **End** for a short recap.

| Setting | Where it comes from |
| --- | --- |
| `OPENAI_API_KEY` | Create an API key in the OpenAI Platform dashboard. This enables OpenAI voice and the recap for every provider. [OpenAI API keys](https://platform.openai.com/api-keys) |
| `TUTOR_PASSCODE` | Choose a shared passcode to give to judges. Use the same passcode locally and on the Site. |
| `INWORLD_API_KEY` | Copy the full Base64 credential from Inworld Portal. A Realtime-only key is sufficient. [Inworld Portal](https://portal.inworld.ai/) |
| `ELEVENLABS_API_KEY` | Create an ElevenLabs key with access to read the agent and start calls. [ElevenLabs dashboard](https://elevenlabs.io/app) |
| `ELEVENLABS_AGENT_ID` | Copy the ID of the private ElevenLabs agent configured below. |

Only the OpenAI key and the passcode are needed for the first track. Keep local secrets in the ignored `.env.local` file.

## Host on ChatGPT Sites

Open **ChatGPT → Sites → Live Voice Tutor → More actions → Settings → Environment variables**. Enter the applicable settings as secrets, then publish a build to apply them. The source builds with `npm run build` into the Worker format that Sites accepts. [Sites help](https://help.openai.com/en/articles/20001339-creating-and-using-chatgpt-sites)

The Site checks the passcode before issuing a session. Audio travels directly between the browser and the voice service. The app closes normal browser sessions by ten minutes and asks the tutor to wrap up at about three. ElevenLabs also checks the limit on its side. The app stores no recordings or captions. It sends the displayed captions to OpenAI for a recap when the learner ends a lesson. Provider-side retention depends on the account and agent settings. [OpenAI API data controls](https://developers.openai.com/api/docs/guides/your-data), [Inworld data retention](https://docs.inworld.ai/portal/zero-data-retention), [ElevenLabs privacy](https://elevenlabs.io/docs/eleven-agents/customization/privacy)

## Set up the optional ElevenLabs track

1. In ElevenAgents, open a private agent and enable authentication. In the Agent tab select **Realtime** voice mode and **Eleven Realtime v1 Mini**. If your account has Custom mode, choose Eleven v4 Turbo for low-latency voice. The app was verified with that configuration. [Realtime models](https://elevenlabs.io/docs/eleven-agents/customization/realtime-models), [Agent authentication](https://elevenlabs.io/docs/eleven-agents/customization/authentication)
2. Set the system prompt to `{{tutor_prompt}}` and the first message to `{{opening_line}}`. Add Mandarin Chinese, French, and Spanish under the agent’s languages and enable the language override. Turn on **Text input** under Widget settings and enable the client events `user_transcript`, `agent_response`, `agent_chat_response_part`, and `vad_score`. [Dynamic variables](https://elevenlabs.io/docs/eleven-agents/customization/personalization/dynamic-variables), [Client events](https://elevenlabs.io/docs/eleven-agents/customization/events/client-events)
3. In Advanced settings, turn off audio saving, set data retention to 0 days, and set the maximum conversation duration to 600 seconds. Publish the agent, then add its ID and key. The app checks those privacy and call settings before opening a voice session. [Audio saving](https://elevenlabs.io/docs/eleven-agents/customization/privacy/audio-saving), [Data retention](https://elevenlabs.io/docs/eleven-agents/customization/privacy/retention)

ElevenLabs needs microphone permission when the browser starts a voice session. You can use **Hold-to-talk** to keep it muted between turns and send typed lines during the lesson.

## Change how the tutor teaches

Edit `src/tutor.txt`. Every voice service uses this file. The language, level, and scene choices live in `src/lessons.json`.
