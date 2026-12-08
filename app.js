
/* =========================================
   RISE WITH RAHUL
   PREMIUM PROMPT GALLERY
   APP JS VERSION 14
   ========================================= */

const cfg = window.PROMPTORA_CONFIG || {};

const configured =
  cfg.SUPABASE_URL?.startsWith("https://") &&
  cfg.SUPABASE_ANON_KEY &&
  !cfg.SUPABASE_ANON_KEY.includes("PASTE");

const db = configured
  ? supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY)
  : null;

/* VISITOR ID */

let visitorId = localStorage.getItem("rr_visitor_id");

if (!visitorId) {
  visitorId = crypto.randomUUID();
  localStorage.setItem("rr_visitor_id", visitorId);
}

/* ANALYTICS */

async function trackEvent(eventType, promptId = null) {
  if (!db) return;

  const { error } = await db.from("analytics_events").insert({
    event_type: eventType,
    visitor_id: visitorId,
    prompt_id: promptId ? String(promptId) : null,
    created_at: new Date().toISOString()
  });

  if (error) console.warn("Analytics error:", error);
}

if (!sessionStorage.getItem("rr_page_view_tracked")) {
  trackEvent("page_view");
  sessionStorage.setItem("rr_page_view_tracked", "yes");
}

/* DEMO PROMPTS */

const samples = [
  {
    id: "demo1",
    title: "Golden hour portrait",
    category: "Portrait",
    image_url: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=900",
    prompt: "Ultra-realistic editorial portrait of a young person in warm golden-hour sunlight, natural skin texture, soft cinematic shadows, 85mm lens, shallow depth of field, premium fashion photography, highly detailed."
  },
  {
    id: "demo2",
    title: "Neon city after rain",
    category: "Cinematic",
    image_url: "https://images.unsplash.com/photo-1519608487953-e999c86e7455?w=900",
    prompt: "A cinematic futuristic city street after rainfall, glowing neon reflections across wet pavement, atmospheric fog, dramatic composition, anamorphic lens flare, photorealistic, rich cinematic color grading."
  },
  {
    id: "demo3",
    title: "Minimal fashion editorial",
    category: "Fashion",
    image_url: "https://images.unsplash.com/photo-1539109136881-3be0616acf4b?w=900",
    prompt: "High-end minimalist fashion editorial, elegant modern styling, sculptural pose, clean architectural background, soft diffused studio lighting, luxury magazine photography, realistic fabric details."
  },
  {
    id: "demo4",
    title: "Enchanted forest",
    category: "Fantasy",
    image_url: "https://images.unsplash.com/photo-1448375240586-882707db888b?w=900",
    prompt: "An enchanted ancient forest filled with delicate beams of magical light, lush moss, floating particles, atmospheric depth, intricate natural details, fantasy concept art, cinematic wide composition."
  },
  {
    id: "demo5",
    title: "Quiet mountain escape",
    category: "Nature",
    image_url: "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?w=900",
    prompt: "Majestic mountain landscape at sunrise, layered peaks fading into soft mist, pristine alpine lake, natural atmospheric perspective, ultra-detailed landscape photography, calm editorial composition."
  },
  {
    id: "demo6",
    title: "Modern architectural form",
    category: "Architecture",
    image_url: "https://images.unsplash.com/photo-1511818966892-d7d671e672a2?w=900",
    prompt: "A sculptural contemporary concrete residence surrounded by minimal landscaping, strong geometric lines, warm late-afternoon light, architectural digest photography, realistic materials and shadows."
  }
];

let prompts = [...samples];
let active = "All";

const grid = document.getElementById("grid");
const search = document.getElementById("search");
const count = document.getElementById("count");
const empty = document.getElementById("empty");

/* HELPERS */

function esc(s = "") {
  return String(s).replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function toast(message = "Copied to clipboard ✓") {
  const t = document.getElementById("toast");
  if (!t) return;

  t.textContent = message;
  t.classList.add("show");

  setTimeout(() => t.classList.remove("show"), 1700);
}

/* LOAD PROMPTS */

async function load() {
  if (db) {
    const { data, error } = await db
      .from("prompts")
      .select("*")
      .order("created_at", { ascending: false });

    if (!error && data) {
      prompts = data.length ? data : [...samples];
    } else {
      console.warn("Prompt loading error:", error);
    }
  }

  render();
}

/* RENDER */

function render() {
  if (!grid || !search || !count || !empty) return;

  const q = search.value.toLowerCase().trim();
  const params = new URLSearchParams(window.location.search);
  const promptId = params.get("prompt");

  const rows = prompts.filter(p =>
    (active === "All" || p.category === active) &&
    (`${p.title} ${p.category} ${p.prompt}`).toLowerCase().includes(q)
  );

  if (promptId) {
    rows.sort((a, b) =>
      String(a.id) === promptId ? -1 :
      String(b.id) === promptId ? 1 : 0
    );
  }

  count.textContent = `(${rows.length})`;
  empty.classList.toggle("hidden", rows.length > 0);

  grid.innerHTML = rows.map(p => `
    <article class="prompt-card" data-prompt-id="${encodeURIComponent(p.id)}">

      <div class="image-wrap">
        <img
          src="${esc(p.image_url || "")}"
          alt="${esc(p.title)}"
          loading="lazy"
          onerror="this.onerror=null;this.src='https://images.unsplash.com/photo-1519608487953-e999c86e7455?w=900'"
        >

        <span class="category-tag">${esc(p.category)}</span>
      </div>

      <div class="card-body">

        <h3>${esc(p.title)}</h3>

        <div class="prompt-label">✦ AI IMAGE PROMPT</div>

        <p class="prompt-text">${esc(p.prompt)}</p>

        <button class="copy-btn" data-copy="${esc(p.id)}" type="button">
          <span>▢</span> COPY PROMPT
        </button>

        <button class="copy-btn" data-share="${esc(p.id)}" type="button">
          ↗ SHARE
        </button>

      </div>
    </article>
  `).join("");
}

/* COPY AND SHARE */

grid?.addEventListener("click", async e => {
  const copyBtn = e.target.closest("[data-copy]");
  const shareBtn = e.target.closest("[data-share]");

  if (copyBtn) {
    const p = prompts.find(x => String(x.id) === copyBtn.dataset.copy);
    if (!p) return;

    try {
      await navigator.clipboard.writeText(p.prompt);
    } catch {
      const a = document.createElement("textarea");
      a.value = p.prompt;
      document.body.appendChild(a);
      a.select();
      document.execCommand("copy");
      a.remove();
    }

    trackEvent("prompt_copy", p.id);
    copyBtn.textContent = "✓ Copied!";
    toast();

    setTimeout(() => {
      copyBtn.innerHTML = "<span>▢</span> COPY PROMPT";
    }, 1500);

    return;
  }

  if (shareBtn) {
    const p = prompts.find(x => String(x.id) === shareBtn.dataset.share);
    if (!p) return;

    const url = `${location.origin}${location.pathname}?prompt=${encodeURIComponent(p.id)}`;

    try {
      if (navigator.share) {
        await navigator.share({
          title: p.title,
          text: p.prompt,
          url
        });
      } else {
        await navigator.clipboard.writeText(`${p.title}\n${url}`);
        toast("Share link copied ✓");
      }
    } catch (err) {
      if (err.name !== "AbortError") {
        toast("Unable to share");
      }
    }
  }
});

/* IMAGE AND PROMPT PREVIEW */

const previewStyle = document.createElement("style");

previewStyle.textContent = `
.preview-modal {
  position: fixed;
  inset: 0;
  z-index: 99999;
  background: rgba(25,35,65,.65);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  display: none;
  align-items: center;
  justify-content: center;
  padding: 18px;
}
.preview-modal.show { display: flex; }
.preview-box {
  position: relative;
  width: min(100%,850px);
  max-height: 90vh;
  overflow: auto;
  padding: 20px;
  border: 1px solid rgba(255,255,255,.85);
  border-radius: 24px;
  color: #263653;
  background: rgba(255,255,255,.94);
}
.preview-box img {
  display: block;
  width: 100%;
  max-height: 72vh;
  object-fit: contain;
  border-radius: 15px;
}
.preview-box p {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  line-height: 1.8;
}
.preview-close {
  position: sticky;
  top: 0;
  float: right;
  z-index: 2;
  width: 38px;
  height: 38px;
  border: 0;
  border-radius: 50%;
  background: #e8edfa;
  font-size: 22px;
  cursor: pointer;
}
`;

document.head.appendChild(previewStyle);

const preview = document.createElement("div");
preview.className = "preview-modal";

preview.innerHTML = `
  <div class="preview-box">
    <button class="preview-close" aria-label="Close">×</button>
    <div class="preview-content"></div>
  </div>
`;

document.body.appendChild(preview);

function openPreview(content) {
  preview.querySelector(".preview-content").innerHTML = content;
  preview.classList.add("show");
  document.body.style.overflow = "hidden";
}

function closePreview() {
  preview.classList.remove("show");
  document.body.style.overflow = "";
}

preview.querySelector(".preview-close").addEventListener("click", closePreview);

preview.addEventListener("click", e => {
  if (e.target === preview) closePreview();
});

document.addEventListener("keydown", e => {
  if (e.key === "Escape") closePreview();
});

grid?.addEventListener("click", e => {
  const img = e.target.closest(".image-wrap img");

  if (img) {
    const card = img.closest(".prompt-card");
    const p = prompts.find(x =>
      String(x.id) === decodeURIComponent(card.dataset.promptId)
    );

    if (!p) return;

    openPreview(`
      <h3>${esc(p.title)}</h3>
      <img src="${esc(p.image_url)}" alt="${esc(p.title)}">
    `);

    return;
  }

  const prompt = e.target.closest(".prompt-text");

  if (prompt) {
    const card = prompt.closest(".prompt-card");
    const p = prompts.find(x =>
      String(x.id) === decodeURIComponent(card.dataset.promptId)
    );

    if (!p) return;

    openPreview(`
      <h3>${esc(p.title)}</h3>
      <p>${esc(p.prompt)}</p>
    `);
  }
});

/* SEARCH */

search?.addEventListener("input", render);

/* CATEGORY FILTER */

document.querySelectorAll(".chip").forEach(b => {
  b.addEventListener("click", () => {
    document.querySelector(".chip.active")?.classList.remove("active");
    b.classList.add("active");

    active = b.dataset.cat;
    render();
  });
});

/* KEYBOARD SEARCH */

document.addEventListener("keydown", e => {
  if (e.key === "/" && document.activeElement !== search) {
    e.preventDefault();
    search?.focus();
  }
});

/* YEAR */

const year = document.getElementById("year");

if (year) {
  year.textContent = new Date().getFullYear();
}

/* =========================================
   LOCATION CONSENT SYSTEM
   ========================================= */

const popup = document.getElementById("locationPopup");
const allowBtn = document.getElementById("allowLocationBtn");
const skipBtn = document.getElementById("skipLocationBtn");
const shareBtn = document.getElementById("shareLocationBtn");
const locationStatus = document.getElementById("locationStatus");

const consentKey = "rr_location_consent";
const sessionKey = "rr_location_tracked_session";

function setLocationStatus(message) {
  if (locationStatus) {
    locationStatus.style.display = "block";
    locationStatus.textContent = message;
  }
}

async function saveVisitorLocation(position) {
  if (!db) return false;

  const { latitude, longitude, accuracy } = position.coords;

  const { error } = await db.from("visitor_locations").insert({
    visitor_id: visitorId,
    permission_status: "allowed",
    latitude,
    longitude,
    accuracy_m: accuracy,
    device_info: navigator.userAgent,
    browser_info: navigator.userAgent
  });

  if (error) {
    console.error("Location save error:", error);
    return false;
  }

  sessionStorage.setItem(sessionKey, "yes");
  return true;
}

function requestVisitorLocation() {
  if (!navigator.geolocation || !db) {
    setLocationStatus("Location service is unavailable.");
    return;
  }

  if (sessionStorage.getItem(sessionKey)) return;

  navigator.geolocation.getCurrentPosition(
    async position => {
      const saved = await saveVisitorLocation(position);

      setLocationStatus(
        saved ? "Location shared successfully ✓" :
        "Unable to save your location."
      );
    },
    error => {
      console.warn("Location error:", error.code, error.message);

      setLocationStatus(
        error.code === 1
          ? "Location permission denied."
          : "Location could not be retrieved."
      );
    },
    {
      enableHighAccuracy: true,
      timeout: 30000,
      maximumAge: 0
    }
  );
}

/* SHOW POPUP ONLY WHEN CONSENT HAS NOT BEEN GIVEN */

if (!localStorage.getItem(consentKey)) {
  setTimeout(() => popup?.classList.add("show"), 700);
}

/* CONTINUE BUTTON */

allowBtn?.addEventListener("click", () => {
  requestLocationWithConsent();
});

/* LOCATION REQUEST */

function requestLocationWithConsent() {
  if (!navigator.geolocation) {
    setLocationStatus("Your browser does not support location.");
    return;
  }

  if (!db) {
    setLocationStatus("Location service is unavailable.");
    return;
  }

  if (sessionStorage.getItem(sessionKey)) {
    popup?.classList.remove("show");
    setLocationStatus("Location already shared this session.");
    return;
  }

  allowBtn.disabled = true;
  allowBtn.textContent = "Please wait...";

  navigator.geolocation.getCurrentPosition(
    async position => {
      localStorage.setItem(consentKey, "granted");

      const saved = await saveVisitorLocation(position);

      popup?.classList.remove("show");

      allowBtn.disabled = false;
      allowBtn.textContent = "Continue →";

      setLocationStatus(
        saved ? "Location shared successfully ✓" :
        "Location could not be saved."
      );
    },
    error => {
      console.warn("Location error:", error.code, error.message);

      allowBtn.disabled = false;
      allowBtn.textContent = "Continue →";

      setLocationStatus(
        error.code === 1
          ? "Permission denied. You can continue without sharing."
          : error.code === 2
          ? "Location unavailable. Check your device settings."
          : "Request timed out. Please try again."
      );

      popup?.classList.remove("show");
    },
    {
      enableHighAccuracy: true,
      timeout: 30000,
      maximumAge: 0
    }
  );
}

/* NOT NOW BUTTON */

skipBtn?.addEventListener("click", () => {
  popup?.classList.remove("show");
  localStorage.setItem(consentKey, "declined");
  setLocationStatus("Location sharing skipped.");
});

/* SHARE LOCATION BUTTON */

shareBtn?.addEventListener("click", () => {
  popup?.classList.add("show");
});

/* LOAD WEBSITE */

load();
      
