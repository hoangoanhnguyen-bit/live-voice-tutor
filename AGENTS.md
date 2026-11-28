# Project ground rules

- Keep this project standalone and work in this checkout. Build for ChatGPT Sites.
- Keep provider keys in the ignored local environment file or hosted Site secrets. The browser gets only short-lived session credentials. Never print secrets.
- Use real voice services. Verify sound and text with a typed message before reporting a provider as working. Keep tutor instructions in one plain-text file.
- Keep voice and captions transient. Do not record or store them. Require a shared passcode and enforce a ten-minute session limit.
- Keep one local dev server and one Site. Check running processes before restarts or cleanup, list cleanup targets first, and leave no scratch copies.
- Commit and push each working milestone. Verify the hosted release after deployment.
