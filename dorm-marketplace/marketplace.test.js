import test from "node:test";
import assert from "node:assert/strict";
import {
  addListing,
  attemptClaim,
  confirmHandoff,
  createInitialState,
  expireOverdueClaims,
  overrideSold,
} from "./marketplace.js";

const NOW = 1_750_000_000_000;

function firstAvailable(state) {
  return state.listings.find((listing) => listing.status === "available");
}

test("MVP can create a listing with a free price", () => {
  const result = addListing(createInitialState(), {
    title: "Air fryer",
    category: "Kitchen",
    condition: "Like new",
    dorm: "Cedar Hall",
    seller: "Priya",
    price: "0",
    isFree: true,
  }, NOW);
  assert.equal(result.ok, true);
  assert.equal(result.state.listings[0].title, "Air fryer");
  assert.equal(result.state.listings[0].isFree, true);
});

test("concurrency collision allows exactly one claim", () => {
  const initial = createInitialState();
  const listing = firstAvailable(initial);
  const first = attemptClaim(initial, listing.id, "Alex", NOW);
  const second = attemptClaim(first.state, listing.id, "Taylor", NOW);

  assert.equal(first.ok, true);
  assert.equal(second.ok, false);
  assert.equal(second.state.listings.find((item) => item.id === listing.id).buyer, "Alex");
  assert.match(second.message, /no longer available/i);
});

test("ghost buyer claim expires and releases the item", () => {
  const initial = createInitialState();
  const listing = firstAvailable(initial);
  const claimed = attemptClaim(initial, listing.id, "Alex", NOW, 5_000);
  const expired = expireOverdueClaims(claimed.state, NOW + 5_001);
  const recovered = expired.listings.find((item) => item.id === listing.id);

  assert.equal(claimed.ok, true);
  assert.equal(recovered.status, "available");
  assert.equal(recovered.buyer, null);
  assert.equal(recovered.expiresAt, null);
});

test("seller override removes an item even while it is claimed", () => {
  const initial = createInitialState();
  const listing = firstAvailable(initial);
  const claimed = attemptClaim(initial, listing.id, "Alex", NOW);
  const removed = overrideSold(claimed.state, listing.id, NOW + 10);
  const resolved = removed.state.listings.find((item) => item.id === listing.id);

  assert.equal(removed.ok, true);
  assert.equal(resolved.status, "removed");
  assert.equal(resolved.expiresAt, null);
});

test("handoff confirmation resolves a valid claim", () => {
  const initial = createInitialState();
  const listing = firstAvailable(initial);
  const claimed = attemptClaim(initial, listing.id, "Alex", NOW);
  const completed = confirmHandoff(claimed.state, listing.id, NOW + 1_000);

  assert.equal(completed.ok, true);
  assert.equal(completed.state.listings.find((item) => item.id === listing.id).status, "completed");
});
