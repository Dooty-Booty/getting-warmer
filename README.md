# Getting Warmer
Guess the secret country with friends. Static site in `site/`, no server and no accounts.
- Preview: `node tools/serve.mjs`, then http://localhost:5178
- Tests: `node tools/play-test.mjs <folder for screenshots>` and `node tools/globe-test.mjs <folder>`, `node tools/join-test.mjs`
- Rebuild map data: `npm i` in `tools`, then `node build-data.mjs`
- Rooms: messages go through seven free public relays (MQTT and Nostr) (`site/net.js`), encrypted with the room code. One player's browser is the host; another takes over if it disappears.

Credits: Natural Earth (map and relief, public domain), flag-icons (MIT), three.js (MIT), MQTT.js (MIT), noble-curves (MIT).
