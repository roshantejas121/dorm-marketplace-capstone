# Dorm Marketplace

Dorm Marketplace is the Challenge #10 capstone prototype for a local campus exchange. Students can list useful items, browse what is nearby, claim an item for a short pickup window, and resolve the handoff without shipping or payment processing.

## MVP

The product includes listing creation, category browsing, atomic item claims, a mock expiration timer, handoff confirmation, and seller-side removal when an item sells elsewhere. State is persisted in the browser's local storage so the prototype remains useful after a refresh without requiring a database.

The deliberate scope cuts are documented in [`PRD.md`](./PRD.md). The MVP does not include payments, live chat, or delivery tracking.

## Run locally

The project has no frontend dependencies. From this directory, start the static server:

```bash
npm start
```

Then open <http://localhost:4173> in a browser.

## Verify the assignment scenarios

Run the automated state-machine tests:

```bash
npm test
```

The browser includes two demo controls. **Simulate two claims** submits two same-tick claim attempts against one listing and shows that only the first succeeds. **Expire active claim in 5s** shortens the active claim window so the item visibly returns to Available. Every active claim also offers **Confirm handoff**, and every available or claimed item offers a seller override.

## Implementation notes

`marketplace.js` is the dependency-free domain layer. `attemptClaim` performs the availability check and mutation as one synchronous state transition, which makes the concurrency rule explicit and testable. `expireOverdueClaims` is called on every UI tick and before new claims, so an overdue reservation cannot keep an item locked. The browser UI in `app.js` renders all state changes as badges, countdowns, resolution messages, and an audit trail.
