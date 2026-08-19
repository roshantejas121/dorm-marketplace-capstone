import {
  CLAIM_DURATION_MS,
  addListing,
  attemptClaim,
  confirmHandoff,
  createInitialState,
  expireOverdueClaims,
  formatCountdown,
  getTimeRemainingMs,
  overrideSold,
} from "./marketplace.js";

const STORAGE_KEY = "dorm-marketplace-state-v1";
const DEMO_DURATION_MS = 5_000;

const app = document.querySelector("#app");
let state = loadState();
let activeFilter = "All items";
let now = Date.now();
let toastTimer;

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved?.listings && Array.isArray(saved.listings)) return saved;
  } catch {
    // A corrupt local state should not prevent a student from using the prototype.
  }
  return createInitialState();
}

function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function priceLabel(listing) {
  return listing.isFree || listing.price === 0 ? "Free" : `$${Number(listing.price).toFixed(0)}`;
}

function statusCopy(listing) {
  const labels = {
    available: "Available",
    claimed: "Claimed",
    completed: "Handoff complete",
    removed: "Removed by seller",
  };
  return labels[listing.status] || listing.status;
}

function visibleListings() {
  const listings = state.listings.filter((listing) => activeFilter === "All items" || listing.category === activeFilter);
  return listings.sort((a, b) => (a.status === "available" ? -1 : 1) - (b.status === "available" ? -1 : 1));
}

function render() {
  const availableCount = state.listings.filter((listing) => listing.status === "available").length;
  const activeClaims = state.listings.filter((listing) => listing.status === "claimed").length;
  const categories = ["All items", ...new Set(state.listings.map((listing) => listing.category))];

  app.innerHTML = `
    <header class="site-header">
      <div class="brand-mark">DM</div>
      <div>
        <p class="eyebrow">CAMPUS EXCHANGE</p>
        <h1>Dorm Marketplace</h1>
      </div>
      <div class="header-meta"><span class="pulse-dot"></span> Local-first prototype</div>
    </header>

    <main class="page-shell">
      <section class="hero-grid">
        <div class="hero-copy">
          <p class="eyebrow accent">MILESTONE 02 · CAPSTONE</p>
          <h2>Useful things deserve a second room.</h2>
          <p class="hero-text">A simple campus marketplace for students, dorms, and in-person handoffs. No shipping. No payment gateways. Just a clear path from “listed” to “claimed.”</p>
          <div class="hero-actions">
            <a class="button button-primary" href="#create-listing">List an item <span>↗</span></a>
            <button class="button button-ghost" id="reset-demo" type="button">Reset demo data</button>
          </div>
        </div>
        <div class="hero-card">
          <div class="hero-card-top"><span class="mini-label">TODAY ON CAMPUS</span><span class="sparkle">✦</span></div>
          <div class="big-stat">${availableCount.toString().padStart(2, "0")}</div>
          <p>items ready for a new owner</p>
          <div class="stat-rule"></div>
          <div class="hero-card-bottom"><span>Active claims</span><strong>${activeClaims}</strong></div>
        </div>
      </section>

      <section class="scenario-strip">
        <div class="section-heading compact"><div><p class="eyebrow">ENGINEERING GUARDRAILS</p><h3>Built for the messy Tuesday moments.</h3></div><span class="scenario-count">3 scenarios covered</span></div>
        <div class="scenario-grid">
          <article class="scenario-card"><div class="scenario-icon violet">↔</div><div><h4>Concurrency collision</h4><p>One atomic availability check means two students cannot win the same item.</p></div></article>
          <article class="scenario-card"><div class="scenario-icon orange">◷</div><div><h4>Ghost buyer</h4><p>A short pickup timer releases an unconfirmed claim back to campus.</p></div></article>
          <article class="scenario-card"><div class="scenario-icon green">↗</div><div><h4>Hallway sale</h4><p>Sellers can remove a listing immediately when real life moves faster.</p></div></article>
        </div>
      </section>

      <section class="market-section">
        <div class="section-heading"><div><p class="eyebrow">THE MARKET</p><h3>Find something nearby</h3></div><div class="filter-row">${categories.map((category) => `<button class="filter-chip ${activeFilter === category ? "active" : ""}" data-filter="${escapeHtml(category)}" type="button">${escapeHtml(category)}</button>`).join("")}</div></div>
        <div class="listing-grid">${visibleListings().map(renderListingCard).join("") || `<div class="empty-state">No listings match this filter yet. Try another category or add the first item.</div>`}</div>
      </section>

      <section class="create-section" id="create-listing">
        <div class="create-copy"><p class="eyebrow accent">GIVE IT A NEW ROOM</p><h3>List something useful.</h3><p>Keep the handoff local and the details honest. A good listing is enough to start.</p></div>
        <form id="listing-form" class="listing-form">
          <label>Item title<input name="title" placeholder="e.g. Mini fridge" required maxlength="60" /></label>
          <label>Category<select name="category"><option>Books</option><option>Room</option><option>Study</option><option>Transport</option><option>Kitchen</option><option>Other</option></select></label>
          <label>Condition<select name="condition"><option>Like new</option><option>Good</option><option>Fair</option></select></label>
          <label>Dorm / pickup spot<input name="dorm" placeholder="e.g. Cedar Hall lobby" required maxlength="60" /></label>
          <label>Your name<input name="seller" placeholder="e.g. Sam" required maxlength="40" /></label>
          <label>Price (USD)<input name="price" type="number" min="0" step="1" value="0" /></label>
          <label class="checkbox-label"><input name="isFree" type="checkbox" checked /> Give it away for free</label>
          <button class="button button-primary form-submit" type="submit">Publish listing <span>↗</span></button>
        </form>
      </section>

      <section class="demo-section">
        <div><p class="eyebrow">DEMO CONTROLS</p><h3>Show the important state changes.</h3><p>These controls make the assignment scenarios easy to verify without pretending this is production infrastructure.</p></div>
        <div class="demo-actions"><button class="button button-dark" id="simulate-race" type="button">Simulate two claims</button><button class="button button-dark" id="accelerate-expiry" type="button">Expire active claim in 5s</button></div>
      </section>

      <section class="activity-section"><div class="section-heading compact"><div><p class="eyebrow">AUDIT TRAIL</p><h3>What just happened</h3></div><span class="muted">Stored locally in this browser</span></div><div class="activity-list">${renderActivity()}</div></section>
    </main>
    <div id="toast" class="toast" role="status" aria-live="polite"></div>
  `;

  bindEvents();
}

function renderListingCard(listing) {
  const disabled = listing.status !== "available";
  const art = { Books: "▤", Room: "⌂", Study: "⌁", Transport: "⌕", Kitchen: "◒", Other: "✦" }[listing.category] || "✦";
  const countdown = listing.status === "claimed" ? formatCountdown(getTimeRemainingMs(listing, now)) : "";
  return `<article class="listing-card ${disabled ? "is-resolved" : ""}">
    <div class="listing-art category-${listing.category.toLowerCase()}"><span>${art}</span><span class="category-label">${escapeHtml(listing.category)}</span></div>
    <div class="listing-body"><div class="listing-top"><span class="status status-${listing.status}"><i></i>${statusCopy(listing)}</span><span class="price">${priceLabel(listing)}</span></div>
    <h4>${escapeHtml(listing.title)}</h4><p class="condition">${escapeHtml(listing.condition)} · ${escapeHtml(listing.dorm)}</p>
    <div class="seller-row"><span class="avatar">${escapeHtml(listing.seller.charAt(0).toUpperCase())}</span><span>Listed by <strong>${escapeHtml(listing.seller)}</strong></span></div>
    ${listing.status === "claimed" ? `<div class="claim-panel"><div><span class="claim-label">Reserved for</span><strong>${escapeHtml(listing.buyer)}</strong></div><div class="countdown">${countdown}<small> pickup window</small></div></div>` : ""}
    ${listing.lastResolution ? `<p class="resolution">${escapeHtml(listing.lastResolution)}</p>` : ""}
    <div class="card-actions">${listing.status === "available" ? `<button class="button button-small button-primary claim-button" data-id="${listing.id}" type="button">Claim item</button>` : ""}${listing.status === "claimed" ? `<button class="button button-small button-primary handoff-button" data-id="${listing.id}" type="button">Confirm handoff</button>` : ""}${listing.status === "available" || listing.status === "claimed" ? `<button class="text-button remove-button" data-id="${listing.id}" type="button">${listing.status === "claimed" ? "Mark sold elsewhere" : "Force remove"}</button>` : ""}</div>
    </div>
  </article>`;
}

function renderActivity() {
  const events = state.events.slice(0, 5);
  if (!events.length) return `<p class="empty-activity">No actions yet. Your next listing will appear here.</p>`;
  return events.map((event) => {
    const listing = state.listings.find((item) => item.id === event.listingId);
    const title = listing?.title || "A listing";
    const copy = { listed: `You listed ${title}`, claimed: `${event.buyer} claimed ${title}`, expired: "A claim expired and the item was released", removed: `${title} was removed by the seller`, completed: `${title} handoff was confirmed` }[event.type] || "State updated";
    return `<div class="activity-row"><span class="activity-dot activity-${event.type}"></span><span>${escapeHtml(copy)}</span><time>${formatRelativeTime(event.at)}</time></div>`;
  }).join("");
}

function formatRelativeTime(timestamp) {
  const seconds = Math.max(0, Math.round((Date.now() - timestamp) / 1000));
  if (seconds < 5) return "just now";
  if (seconds < 60) return `${seconds}s ago`;
  return `${Math.round(seconds / 60)}m ago`;
}

function showToast(message, kind = "success") {
  const toast = document.querySelector("#toast");
  if (!toast) return;
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.className = `toast visible ${kind}`;
  toastTimer = setTimeout(() => { toast.className = "toast"; }, 4200);
}

function updateState(nextState, message, kind = "success") {
  state = nextState;
  persist();
  render();
  showToast(message, kind);
}

function bindEvents() {
  document.querySelectorAll("[data-filter]").forEach((button) => button.addEventListener("click", () => {
    activeFilter = button.dataset.filter;
    render();
  }));

  document.querySelectorAll(".claim-button").forEach((button) => button.addEventListener("click", () => {
    const buyer = window.prompt("What is your name for the pickup handoff?");
    if (buyer === null) return;
    const result = attemptClaim(state, button.dataset.id, buyer, Date.now());
    if (result.ok) updateState(result.state, result.message);
    else showToast(result.message, "error");
  }));

  document.querySelectorAll(".handoff-button").forEach((button) => button.addEventListener("click", () => {
    const result = confirmHandoff(state, button.dataset.id);
    if (result.ok) updateState(result.state, result.message);
    else showToast(result.message, "error");
  }));

  document.querySelectorAll(".remove-button").forEach((button) => button.addEventListener("click", () => {
    const result = overrideSold(state, button.dataset.id);
    if (result.ok) updateState(result.state, result.message);
    else showToast(result.message, "error");
  }));

  document.querySelector("#listing-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const result = addListing(state, Object.fromEntries(data.entries()), Date.now());
    if (result.ok) {
      updateState(result.state, result.message);
      event.currentTarget.reset();
      document.querySelector('[name="isFree"]').checked = true;
    } else showToast(result.message, "error");
  });

  document.querySelector("#reset-demo")?.addEventListener("click", () => {
    state = createInitialState();
    persist();
    activeFilter = "All items";
    render();
    showToast("Demo data reset.");
  });

  document.querySelector("#simulate-race")?.addEventListener("click", () => {
    const listing = state.listings.find((item) => item.status === "available");
    if (!listing) return showToast("Reset the demo to run the race again.", "error");
    const fixedNow = Date.now();
    const first = attemptClaim(state, listing.id, "Alex", fixedNow);
    const second = attemptClaim(first.state, listing.id, "Taylor", fixedNow);
    updateState(first.state, second.ok ? "Unexpected result: both claims succeeded." : "Race resolved: Alex won; Taylor was rejected.", second.ok ? "error" : "success");
  });

  document.querySelector("#accelerate-expiry")?.addEventListener("click", () => {
    const listing = state.listings.find((item) => item.status === "claimed");
    if (!listing) return showToast("Claim an item first, then accelerate its timer.", "error");
    state = { ...state, listings: state.listings.map((item) => item.id === listing.id ? { ...item, expiresAt: Date.now() + DEMO_DURATION_MS } : item) };
    persist();
    render();
    showToast("The active claim will expire in five seconds.");
  });
}

function tick() {
  now = Date.now();
  const nextState = expireOverdueClaims(state, now);
  if (nextState !== state) {
    state = nextState;
    persist();
  }
  if (document.querySelector(".listing-card")) render();
}

render();
setInterval(tick, 1000);
