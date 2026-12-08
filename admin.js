
const c = window.PROMPTORA_CONFIG || {};
const ready =
  c.SUPABASE_URL?.startsWith("https://") &&
  c.SUPABASE_ANON_KEY &&
  !c.SUPABASE_ANON_KEY.includes("PASTE");

const client = ready
  ? supabase.createClient(c.SUPABASE_URL, c.SUPABASE_ANON_KEY)
  : null;

const $ = id => document.getElementById(id);
let editing = null;

function msg(id, s) {
  $(id).textContent = s;
}

function esc(s = "") {
  return String(s).replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function toast(s) {
  $("toast").textContent = s;
  $("toast").classList.add("show");
  setTimeout(() => $("toast").classList.remove("show"), 2200);
}

// Bangladesh time formatter
function formatDhaka(date) {
  if (!date) return "Time unavailable";

  const d = new Date(date);
  if (isNaN(d.getTime())) return "Invalid date";

  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true
  }).format(d);
}

function showDashboard() {
  $("loginPanel").classList.add("hidden");
  $("dashboard").classList.remove("hidden");
  $("logout").classList.remove("hidden");

  loadList();
  loadAnalytics();
  loadVisitorLocations();
}

function showLogin() {
  $("loginPanel").classList.remove("hidden");
  $("dashboard").classList.add("hidden");
  $("logout").classList.add("hidden");
}

async function init() {
  if (!client) {
    msg("loginMsg", "Setup required: check config.js");
    return;
  }

  const { data } = await client.auth.getSession();

  if (data.session) showDashboard();
}

$("loginForm").addEventListener("submit", async e => {
  e.preventDefault();
  if (!client) return;

  msg("loginMsg", "Signing in…");

  const { error } = await client.auth.signInWithPassword({
    email: $("email").value,
    password: $("password").value
  });

  if (error) {
    msg("loginMsg", error.message);
    return;
  }

  msg("loginMsg", "");
  showDashboard();
});

$("logout").addEventListener("click", async () => {
  await client.auth.signOut();
  showLogin();
});

// Prompt management
async function loadList() {
  const { data, error } = await client
    .from("prompts")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    $("adminList").innerHTML =
      `<p class="message">${esc(error.message)}</p>`;
    return;
  }

  $("total").textContent = data.length;

  $("adminList").innerHTML = data.map(p => `
    <div class="admin-row">
      <img src="${esc(p.image_url || "")}" alt="">
      <div class="admin-row-info">
        <strong>${esc(p.title)}</strong>
        <small>${esc(p.category)}</small>
      </div>
      <button class="mini-btn" data-edit="${esc(p.id)}">Edit</button>
      <button class="mini-btn danger" data-delete="${esc(p.id)}">Delete</button>
    </div>
  `).join("") || "<p>No prompts yet.</p>";
}

$("adminList").addEventListener("click", async e => {
  const ed = e.target.closest("[data-edit]");
  const del = e.target.closest("[data-delete]");

  if (ed) {
    const { data } = await client
      .from("prompts")
      .select("*")
      .eq("id", ed.dataset.edit)
      .single();

    if (data) {
      editing = data.id;
      $("promptId").value = data.id;
      $("title").value = data.title;
      $("category").value = data.category;
      $("imageUrl").value = data.image_url || "";
      $("prompt").value = data.prompt;

      $("formTitle").textContent = "Edit prompt";
      $("saveBtn").textContent = "Save changes ↗";
      $("cancelEdit").classList.remove("hidden");

      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  if (del && confirm("Delete this prompt permanently?")) {
    const { error } = await client
      .from("prompts")
      .delete()
      .eq("id", del.dataset.delete);

    if (error) toast(error.message);
    else {
      toast("Prompt deleted");
      loadList();
    }
  }
});

$("cancelEdit").addEventListener("click", resetForm);

function resetForm() {
  editing = null;
  $("promptForm").reset();
  $("promptId").value = "";
  $("formTitle").textContent = "Add a new prompt";
  $("saveBtn").textContent = "Publish prompt ↗";
  $("cancelEdit").classList.add("hidden");
  msg("saveMsg", "");
}

$("promptForm").addEventListener("submit", async e => {
  e.preventDefault();
  if (!client) return;

  const btn = $("saveBtn");
  btn.disabled = true;
  msg("saveMsg", "Saving…");

  let image = $("imageUrl").value.trim();
  const file = $("imageFile").files[0];

  if (file) {
    const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
    const path = `${crypto.randomUUID()}.${ext}`;

    const { error: upErr } = await client.storage
      .from("prompt-images")
      .upload(path, file, {
        upsert: false,
        contentType: file.type
      });

    if (upErr) {
      msg("saveMsg", upErr.message);
      btn.disabled = false;
      return;
    }

    image = client.storage
      .from("prompt-images")
      .getPublicUrl(path).data.publicUrl;
  }

  if (!image) {
    msg("saveMsg", "Please provide an image URL or upload an image.");
    btn.disabled = false;
    return;
  }

  const row = {
    title: $("title").value.trim(),
    category: $("category").value,
    image_url: image,
    prompt: $("prompt").value.trim()
  };

  const result = editing
    ? await client.from("prompts").update(row).eq("id", editing)
    : await client.from("prompts").insert(row);

  btn.disabled = false;

  if (result.error) {
    msg("saveMsg", result.error.message);
    return;
  }

  toast(editing ? "Changes saved" : "Prompt published");
  resetForm();
  loadList();
});

// Analytics
async function loadAnalytics() {
  const { data, error } = await client
    .from("analytics_events")
    .select("event_type, visitor_id, prompt_id, created_at");

  if (error) {
    $("mostCopied").textContent = "Analytics error: " + error.message;
    return;
  }

  const visitors = new Set(data.map(x => x.visitor_id)).size;
  const views = data.filter(x => x.event_type === "page_view").length;
  const copies = data.filter(x => x.event_type === "prompt_copy").length;

  $("analyticsVisitors").textContent = visitors;
  $("analyticsViews").textContent = views;
  $("analyticsCopies").textContent = copies;

  const counts = {};

  data.filter(x => x.event_type === "prompt_copy").forEach(x => {
    if (x.prompt_id) {
      counts[x.prompt_id] = (counts[x.prompt_id] || 0) + 1;
    }
  });

  const { data: prompts } = await client
    .from("prompts")
    .select("id, title");

  const titles = Object.fromEntries(
    (prompts || []).map(p => [String(p.id), p.title])
  );

  const popular = Object.entries(counts)
    .sort((a, b) => b[1] - a[1]);

  $("mostCopied").innerHTML = popular.length
    ? popular.map(([id, total]) =>
        `<p>${esc(titles[id] || "Deleted prompt")} — <strong>${total} copies</strong></p>`
      ).join("")
    : "<p>No prompt copies yet.</p>";
}

// Visitor history and GPS locations
async function loadVisitorLocations() {
  const box = $("visitorLocationList");
  if (!box || !client) return;

  box.innerHTML = "<p>Loading visitor history...</p>";

  const [visitResult, locationResult] = await Promise.all([
    client.from("analytics_events")
      .select("event_type, visitor_id, created_at")
      .eq("event_type", "page_view")
      .order("created_at", { ascending: false })
      .limit(100),

    client.from("visitor_locations")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100)
  ]);

  const visits = visitResult.data || [];
  const locations = locationResult.data || [];

  let html = `
    <style>
      .rr-section-title {
        font-size: 18px;
        font-weight: 800;
        margin: 24px 0 14px;
      }
      .rr-visitor-card {
        background: rgba(255,255,255,.055);
        border: 1px solid rgba(255,255,255,.12);
        border-radius: 15px;
        padding: 15px;
        margin-bottom: 12px;
        overflow: hidden;
      }
      .rr-visitor-card strong {
        display: block;
        overflow-wrap: anywhere;
        margin-bottom: 8px;
      }
      .rr-visitor-card small {
        display: block;
        color: #a5aab5;
        margin-top: 6px;
        overflow-wrap: anywhere;
      }
      .rr-time {
        color: #8bd5b5 !important;
        font-weight: 700;
      }
      .rr-map-link {
        display: inline-block;
        margin-top: 12px;
        padding: 9px 13px;
        border-radius: 9px;
        background: rgba(75,190,145,.14);
        color: #83e3bb;
        text-decoration: none;
        font-weight: 700;
      }
      .rr-error {
        color: #ff9b9b;
        font-size: 13px;
      }
    </style>

    <div class="rr-section-title">🕒 Website Visit History</div>
    <p style="color:#999;font-size:12px;margin-bottom:12px">
      All times are Bangladesh Standard Time (UTC+6).
    </p>
  `;

  if (visitResult.error) {
    html += `<p class="rr-error">Visit history error: ${esc(visitResult.error.message)}</p>`;
  } else if (!visits.length) {
    html += `<p>No website visits recorded yet.</p>`;
  } else {
    html += visits.map(v => `
      <div class="rr-visitor-card">
        <strong>👤 Visitor: ${esc(v.visitor_id || "Unknown")}</strong>
        <small class="rr-time">🕒 ${esc(formatDhaka(v.created_at))}</small>
        <small>Event: Website page visit</small>
      </div>
    `).join("");
  }

  html += `
    <div class="rr-section-title">📍 Visitor GPS Locations</div>
    <p style="color:#999;font-size:12px;margin-bottom:12px">
      Only visitors who have explicitly shared their location appear here.
    </p>
  `;

  if (locationResult.error) {
    html += `<p class="rr-error">Location error: ${esc(locationResult.error.message)}</p>`;
  } else if (!locations.length) {
    html += `<p>No visitor locations shared yet.</p>`;
  } else {
    html += locations.map(v => {
      const valid =
        Number.isFinite(Number(v.latitude)) &&
        Number.isFinite(Number(v.longitude));

      const mapUrl = valid
        ? `https://www.google.com/maps?q=${encodeURIComponent(v.latitude)},${encodeURIComponent(v.longitude)}`
        : "";

      return `
        <div class="rr-visitor-card">
          <strong>📍 Visitor: ${esc(v.visitor_id)}</strong>
          <small class="rr-time">🕒 ${esc(formatDhaka(v.created_at))}</small>
          <small>Latitude: ${esc(v.latitude)}</small>
          <small>Longitude: ${esc(v.longitude)}</small>
          <small>GPS Accuracy: ${esc(v.accuracy_m)} meters</small>
          <small>Device: ${esc(v.device_info || "Unavailable")}</small>
          ${valid ? `
            <a class="rr-map-link"
               href="${mapUrl}"
               target="_blank"
               rel="noopener noreferrer">
              🗺️ Open Google Maps ↗
            </a>
          ` : ""}
        </div>
      `;
    }).join("");
  }

  box.innerHTML = html;
}

init();
