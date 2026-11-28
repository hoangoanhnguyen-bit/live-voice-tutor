# Hackathon notes · 28 November 2026

## What I could test

The app built for ChatGPT Sites. The first private release and the passcode-protected release served on the live URL. The app rejected bad passcodes and recap requests without a valid lesson, and the setup screen fit a 390-pixel phone width. I checked that the pinyin module, as served by the app, turns 你好 into nǐ hǎo.

The OpenAI, Inworld, and ElevenLabs voice paths are implemented. At this checkpoint, provider credentials are pending, so I have no measured reply times or listening results for Mandarin, French, or Spanish. The target is roughly one second from a completed learner turn to tutor audio. The microphone and video demonstration need a working voice session first.

## What a minute might cost

These are rough USD prices from the providers, checked on 28 November. They exclude the separate recap call.

| Service | Estimate for a minute of conversation |
| --- | --- |
| OpenAI | About **$0.06–$0.07** for roughly half learner speech and half tutor speech, including the learner captions. GPT-Realtime-2.1 bills audio input and output by tokens, so silence, speaking time, and reused context affect the bill. [OpenAI pricing](https://developers.openai.com/api/docs/pricing), [Realtime cost guide](https://developers.openai.com/api/docs/guides/voice-latency-cost?voice-api=realtime) |
| Inworld | About **$0.01 plus the language model** on demand if the tutor speaks for half the minute. The estimate uses about 500 tutor characters at $15 per million and up to one minute of transcription at $0.15 per hour. The tutor uses Realtime TTS-2 Flash. [Inworld pricing](https://inworld.ai/pricing), [Inworld Realtime models](https://docs.inworld.ai/realtime/usage/using-realtime-models) |
| ElevenLabs | **$0.08 for an extra call minute**, plus the Eleven Realtime model’s token charges. Included minutes depend on the plan. [ElevenAgents pricing](https://elevenlabs.io/pricing/agents), [Eleven Realtime models](https://elevenlabs.io/docs/eleven-agents/customization/realtime-models) |

## What was tricky

Running directly in the browser makes it easy to stream audio without an audio server. OpenAI issues a one-minute credential to start the call. Inworld’s documented browser token lasts hours, so the Site exchanges the WebRTC connection details and the browser still carries audio directly. ElevenLabs needs a private agent with audio saving turned off, short history retention, and a ten-minute setting. Its SDK asks for the microphone even if the learner intends to type.

The ten-minute limit for OpenAI and Inworld runs in the app. A custom client with a valid passcode could bypass that browser timer. Next time I’d test server-side call termination and provider spending limits before distributing a public link, then measure first audible response and try a short real microphone exchange in each language.
