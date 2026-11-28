# Live Voice Tutor

A browser-based speaking practice app for short everyday conversations in Mandarin Chinese, French, or Spanish. It uses live voice services and is designed for ChatGPT Sites.

## Run locally

Use Node.js 22 or later. Copy `.env.example` to `.env.local`, fill in your own settings, then run `npm run dev`. Open the local URL printed by the server and allow microphone access. The app entry point will land in the next commit.

- `OPENAI_API_KEY` comes from the [OpenAI API keys page](https://platform.openai.com/api-keys) and is needed for OpenAI voice and the recap.
- `INWORLD_API_KEY` comes from the [Inworld Portal](https://portal.inworld.ai/) and is needed for Inworld voice.
- `ELEVENLABS_API_KEY` and `ELEVENLABS_AGENT_ID` come from the [ElevenLabs dashboard](https://elevenlabs.io/app) and are needed for ElevenLabs voice.
- `TUTOR_PASSCODE` is a shared passcode you choose for judges and other visitors.

Set production values in the Site settings. Keep your local values in `.env.local`.
