# Dorm Marketplace — Product Requirements Document

## Scope Cut

1. **Payments:** The MVP displays prices but does not process payments because an in-person handoff is enough to validate marketplace demand without financial infrastructure.
2. **Live chat:** The MVP does not include buyer–seller messaging because pickup coordination can remain outside the prototype while the claim workflow is validated.
3. **Delivery tracking:** The MVP does not support delivery or shipping because the product is intentionally limited to local, on-campus handoffs.

## MVP Features

1. **Create a listing:** A student can add an item with a title, category, condition, price or free status, dorm location, and seller name.
2. **Browse available items:** Students can see active listings, filter them by category, and understand each listing’s current state from visible status badges.
3. **Claim and resolve a handoff:** A buyer can claim an item, the claim expires automatically after a short mock timer if pickup is not confirmed, and the seller can confirm handoff or override the listing as sold/removed.

## Acceptance Criteria

### Claim Item — Successful Reservation

- **Given** an active listing is available, **when** a student submits a valid buyer name and selects **Claim item**, **then** the listing changes to **Claimed**, records the buyer, and shows a countdown for the pickup window.

### Claim Item — Concurrency Collision

- **Given** an active listing is available, **when** two claim requests are received before either response is rendered, **then** the first request atomically changes the listing to **Claimed** and the second request is rejected with the message that the item is no longer available.

### Claim Item — Expiration and Recovery

- **Given** a listing is claimed but the handoff is not confirmed, **when** the pickup countdown reaches zero, **then** the claim changes to **Expired**, the buyer reservation is cleared, and the listing becomes **Available** again.

## Technical Decisions

The prototype is a dependency-free vanilla JavaScript application backed by local storage. A single synchronous state transition function performs the availability check and claim mutation together, so two same-tick claim attempts cannot both succeed. A short configurable mock timer makes the ghost-buyer path demonstrable without waiting for a real pickup window. Seller override actions remain available while a claim is active so an off-platform hallway sale can be resolved immediately.

> The MVP favors explicit state transitions and visible feedback over infrastructure that is not needed to validate the campus handoff workflow.

## Out of Scope for Day 1

Authentication, payment processing, notifications, moderation, image uploads, multi-campus tenancy, and a server-side database are deliberately deferred. The UI includes a demo persona switcher so the required scenarios can be exercised locally without pretending to provide production identity controls.
