# Hackathon notes · 28 November 2026

## What I could test

The app built for ChatGPT Sites. The first private release and the passcode-protected release served on the live URL. The app rejected bad passcodes and recap requests without a valid lesson, and the setup screen fit a 390-pixel phone width. I checked that the pinyin module, as served by the app, turns 你好 into nǐ hǎo.

I sent one real typed café turn in each language. The replies had audible audio and matching tutor captions. The Mandarin turns used Simplified Chinese in the captions. One OpenAI Mandarin recap returned five phrases, and the demo's recap returned four. These short tests cover basic responses. The microphone and pronunciation still need a live test. On the public Site, OpenAI answered in 0.84–0.93 seconds and returned a five-phrase recap. I verified that the judge link opens without ChatGPT sign-in and rejects a wrong shared passcode.

| Service | Mandarin | French | Spanish |
| --- | --- | --- | --- |
| OpenAI | 0.76 s | 0.86 s | 0.92 s |
| Inworld | 0.69 s | 0.85 s | 0.69 s |
| ElevenLabs | 0.60 s | 0.66 s | 0.65 s |

These times measure sending the typed line to receiving audible tutor audio on the Mac. An additional Mandarin OpenAI take took 1.07 seconds. The initial greeting took about 2.8–4.3 seconds including the connection setup. The 31-second demo uses real tutor audio and selected captions from the typed Mandarin session.

## What a minute might cost

These are rough USD prices from the providers, checked on 28 November. They exclude the separate recap call.

| Service | Estimate for a minute of conversation |
| --- | --- |
| OpenAI | About **$0.06–$0.07** for roughly half learner speech and half tutor speech, including the learner captions. GPT-Realtime-2.1 bills audio input and output by tokens, so silence, speaking time, and reused context affect the bill. [OpenAI pricing](https://developers.openai.com/api/docs/pricing), [Realtime cost guide](https://developers.openai.com/api/docs/guides/voice-latency-cost?voice-api=realtime) |
| Inworld | About **$0.01 plus the language model** on demand if the tutor speaks for half the minute. The estimate uses about 500 tutor characters at $15 per million and up to one minute of transcription at $0.15 per hour. The tutor uses Realtime TTS-2 Flash. [Inworld pricing](https://inworld.ai/pricing), [Inworld Realtime models](https://docs.inworld.ai/realtime/usage/using-realtime-models) |
| ElevenLabs | **$0.08 for an extra call minute**, plus the language model’s token charges. Included minutes depend on the plan. I used Eleven v4 Turbo for voice. [ElevenAgents pricing](https://elevenlabs.io/pricing/agents), [Eleven Realtime models](https://elevenlabs.io/docs/eleven-agents/customization/realtime-models) |

## What was tricky

Running directly in the browser makes it easy to stream audio without an audio server. OpenAI issues a one-minute credential to start the call. Inworld’s documented browser token lasts hours, so the Site exchanges the WebRTC connection details and the browser still carries audio directly. The first Inworld reply failed with the older model in one documentation example. Its current default, Gemini 3.1 Flash-Lite at the time of the test, worked with Realtime TTS-2 Flash and Inworld’s spoken greeting event. ElevenLabs needs a private agent with audio saving turned off, short history retention, and a ten-minute setting. I enabled text input and streaming captions on the agent. Its browser SDK asks for microphone permission even when the learner intends to type. I verified typed replies with a silent input track using Eleven v4 Turbo.

The ten-minute limit for OpenAI and Inworld runs in the app. A custom client with a valid passcode could bypass that browser timer. Next time I’d test server-side call termination and provider spending limits before distributing a public link, then measure first audible response and try a short real microphone exchange in each language.
