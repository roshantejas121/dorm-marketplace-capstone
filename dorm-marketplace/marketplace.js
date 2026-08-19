export const CLAIM_DURATION_MS = 30_000;

export const SEED_LISTINGS = [
  {
    id: "item-book",
    title: "Calculus Made Easy",
    category: "Books",
    condition: "Good",
    price: 12,
    isFree: false,
    dorm: "Maple Hall",
    seller: "Avery",
    status: "available",
    buyer: null,
    claimedAt: null,
    expiresAt: null,
    createdAt: "2026-08-18T09:00:00.000Z",
  },
  {
    id: "item-lamp",
    title: "Adjustable Desk Lamp",
    category: "Room",
    condition: "Like new",
    price: 0,
    isFree: true,
    dorm: "Oak Hall",
    seller: "Maya",
    status: "available",
    buyer: null,
    claimedAt: null,
    expiresAt: null,
    createdAt: "2026-08-18T10:00:00.000Z",
  },
  {
    id: "item-bike",
    title: "Campus Bike + Lock",
    category: "Transport",
    condition: "Fair",
    price: 45,
    isFree: false,
    dorm: "Pine Hall",
    seller: "Jordan",
    status: "available",
    buyer: null,
    claimedAt: null,
    expiresAt: null,
    createdAt: "2026-08-18T11:00:00.000Z",
  },
];

export function cloneSeedListings() {
  return SEED_LISTINGS.map((listing) => ({ ...listing }));
}

export function createInitialState() {
  return { listings: cloneSeedListings(), events: [] };
}

function makeId(prefix = "item") {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function cleanText(value) {
  return String(value ?? "").trim();
}

export function addListing(state, input, now = Date.now()) {
  const title = cleanText(input.title);
  const dorm = cleanText(input.dorm);
  const seller = cleanText(input.seller);
  if (!title || !dorm || !seller) {
    return { state, ok: false, message: "Title, dorm, and seller name are required." };
  }

  const price = input.isFree ? 0 : Math.max(0, Number(input.price) || 0);
  const listing = {
    id: makeId(),
    title,
    category: cleanText(input.category) || "Other",
    condition: cleanText(input.condition) || "Good",
    price,
    isFree: Boolean(input.isFree),
    dorm,
    seller,
    status: "available",
    buyer: null,
    claimedAt: null,
    expiresAt: null,
    createdAt: new Date(now).toISOString(),
  };

  return {
    ok: true,
    message: "Listing published.",
    state: {
      ...state,
      listings: [listing, ...state.listings],
      events: [{ at: now, type: "listed", listingId: listing.id }, ...state.events],
    },
  };
}

export function expireOverdueClaims(state, now = Date.now()) {
  let changed = false;
  const listings = state.listings.map((listing) => {
    if (listing.status !== "claimed" || !listing.expiresAt || listing.expiresAt > now) {
      return listing;
    }
    changed = true;
    return {
      ...listing,
      status: "available",
      buyer: null,
      claimedAt: null,
      expiresAt: null,
      lastResolution: "Claim expired — the item is available again.",
    };
  });

  if (!changed) return state;
  return {
    ...state,
    listings,
    events: [{ at: now, type: "expired" }, ...state.events],
  };
}

export function attemptClaim(state, listingId, buyer, now = Date.now(), durationMs = CLAIM_DURATION_MS) {
  const normalizedBuyer = cleanText(buyer);
  if (!normalizedBuyer) {
    return { state, ok: false, message: "Enter your name before claiming an item." };
  }

  const cleanedState = expireOverdueClaims(state, now);
  const index = cleanedState.listings.findIndex((listing) => listing.id === listingId);
  if (index === -1) return { state: cleanedState, ok: false, message: "Listing not found." };

  const listing = cleanedState.listings[index];
  if (listing.status !== "available") {
    return {
      state: cleanedState,
      ok: false,
      message: `${listing.title} is no longer available. Only one student can claim an item at a time.`,
    };
  }

  const updated = {
    ...listing,
    status: "claimed",
    buyer: normalizedBuyer,
    claimedAt: now,
    expiresAt: now + durationMs,
    lastResolution: null,
  };
  const listings = [...cleanedState.listings];
  listings[index] = updated;
  return {
    ok: true,
    message: `${listing.title} is reserved for ${normalizedBuyer}.`,
    state: {
      ...cleanedState,
      listings,
      events: [{ at: now, type: "claimed", listingId, buyer: normalizedBuyer }, ...cleanedState.events],
    },
  };
}

function transitionClaimedListing(state, listingId, transition, now = Date.now()) {
  const index = state.listings.findIndex((listing) => listing.id === listingId);
  if (index === -1) return { state, ok: false, message: "Listing not found." };
  const listing = state.listings[index];
  if (listing.status !== "claimed") {
    return { state, ok: false, message: "This action is only available for an active claim." };
  }
  const updated = transition(listing);
  const listings = [...state.listings];
  listings[index] = updated;
  return {
    ok: true,
    message: updated.lastResolution,
    state: { ...state, listings, events: [{ at: now, type: updated.status, listingId }, ...state.events] },
  };
}

export function confirmHandoff(state, listingId, now = Date.now()) {
  return transitionClaimedListing(
    state,
    listingId,
    (listing) => ({ ...listing, status: "completed", lastResolution: `Handoff confirmed with ${listing.buyer}.` }),
    now,
  );
}

export function overrideSold(state, listingId, now = Date.now()) {
  const index = state.listings.findIndex((listing) => listing.id === listingId);
  if (index === -1) return { state, ok: false, message: "Listing not found." };
  const listing = state.listings[index];
  if (listing.status === "removed" || listing.status === "completed") {
    return { state, ok: false, message: "This listing is already resolved." };
  }
  const updated = {
    ...listing,
    status: "removed",
    buyer: null,
    claimedAt: null,
    expiresAt: null,
    lastResolution: "Seller override: sold elsewhere and removed from the marketplace.",
  };
  const listings = [...state.listings];
  listings[index] = updated;
  return {
    ok: true,
    message: updated.lastResolution,
    state: { ...state, listings, events: [{ at: now, type: "removed", listingId }, ...state.events] },
  };
}

export function getTimeRemainingMs(listing, now = Date.now()) {
  if (listing.status !== "claimed" || !listing.expiresAt) return 0;
  return Math.max(0, listing.expiresAt - now);
}

export function formatCountdown(milliseconds) {
  const totalSeconds = Math.ceil(milliseconds / 1000);
  const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, "0");
  const seconds = (totalSeconds % 60).toString().padStart(2, "0");
  return `${minutes}:${seconds}`;
}
