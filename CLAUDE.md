# Notes for Claude

- The rules live only in `src/game/engine/`, as pure functions. The screen, the server and the computer choose from `effectsOf`; none of them works out a rule itself.
- Every rule and every special case has a test. A new answer to something the rulebook leaves open also goes in the list in `README.md`.
- The name of the app is a working title: keep it in one place in the code, so that it can change.
- This repository is public. Never add the publisher's rulebook, its text or its art: drawings and wording are our own.
