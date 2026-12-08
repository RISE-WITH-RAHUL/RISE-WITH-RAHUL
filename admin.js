alert("ADMIN JS VERSION 5 LOADED");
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
  if ($(id)) $(id).textContent = s;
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
  if (!$("toast")) {
    alert(s);
    return;
  }
  $("toast").textContent = s;
  $("toast").classList.add("show");
  setTimeout(() => $("toast").classList.remove("show"), 2200);
}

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

// Dashboard
function showDashboard() {
  $("loginPanel").classList.add("hidden");
  $("dashboard").classList.remove("hidden");
  $("logout").classList.remove("hidden");

  showVisitorCenterHome();
  loadList();
  loadAnalytics();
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

// Visitor Center navigation
function showVisitorCenterHome() {
  $("visitorCenterHome")?.classList.remove("hidden");
  $("visitHistoryView")?.classList.add("hidden");
  $("gpsLocationsView")?.classList.add("hidden");
}

function openVisitHistory() {
  $("visitorCenterHome")?.classList.add("hidden");
  $("visitHistoryView")?.classList.remove("hidden");
  $("gpsLocationsView")?.classList.add("hidden");
  loadVisitHistory();
}

function openGPSLocations() {
  $("visitorCenterHome")?.classList.add("hidden");
  $("visitHistoryView")?.classList.add("hidden");
  $("gpsLocationsView")?.classList.remove("hidden");
  loadGPSLocations();
}

$("openVisitHistory")?.addEventListener("click", openVisitHistory);
$("openGPSLocations")?.addEventListener("click", openGPSLocations);
$("backFromHistory")?.addEventListener("click", showVisitorCenterHome);
$("backFromGPS")?.addEventListener("click", showVisitorCenterHome);

// Add Clear All buttons to the two visitor pages
function addClearButton(listId, buttonId, label, handler) {
  const list = $(listId);
  if (!list || $(buttonId)) return;

  list.insertAdjacentHTML("beforebegin", `
    <button id="${buttonId}" class="mini-btn danger"
      style="margin:12px 0 18px">
      ${label}
    </button>
  `);

  $(buttonId).addEventListener("click", handler);
}

addClearButton(
  "visitHistoryList",
  "clearVisitHistory",
  "Clear All Visit History",
  clearVisitHistory
);

addClearButton(
  "visitorLocationList",
  "clearGPSHistory",
  "Clear All GPS History",
  clearGPSHistory
);


// Website Visit History
let visitHistoryData = [];


async function loadVisitHistory() {
  const box = $("visitHistoryList");
  if (!box) return;

  box.innerHTML = `
    <input
      type="search"
      id="visitHistorySearch"
      placeholder="Search by Visitor ID..."
      style="width:100%;padding:13px;margin-bottom:12px;border-radius:10px;border:1px solid #888;background:transparent;color:inherit;"
    />

    <input
      type="date"
      id="visitHistoryDate"
      style="width:100%;padding:13px;margin-bottom:15px;border-radius:10px;border:1px solid #888;background:transparent;color:inherit;"
    />

    <div id="visitHistoryResults">Loading visit history...</div>
  `;

  const { data, error } = await client
    .from("analytics_events")
    .select("id, visitor_id, created_at")
    .eq("event_type", "page_view")
    .order("created_at", { ascending: false })
    .limit(100);

  const results = $("visitHistoryResults");

  if (error) {
    results.innerHTML = `<p class="rr-error">${esc(error.message)}</p>`;
    return;
  }

  visitHistoryData = data || [];

  const searchInput = $("visitHistorySearch");
  const dateInput = $("visitHistoryDate");

  function applyVisitFilters() {
    const query = searchInput.value.trim().toLowerCase();
    const selectedDate = dateInput.value;

    const filtered = visitHistoryData.filter(v => {
      const visitorMatches = String(v.visitor_id || "")
        .toLowerCase()
        .includes(query);

      const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Dhaka",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
      }).formatToParts(new Date(v.created_at));

      const dateParts = {};
      parts.forEach(part => {
        dateParts[part.type] = part.value;
      });

      const dhakaDate =
        `${dateParts.year}-${dateParts.month}-${dateParts.day}`;

      const dateMatches =
        !selectedDate || dhakaDate === selectedDate;

      return visitorMatches && dateMatches;
    });

    renderVisitHistory(filtered);
  }

  searchInput.addEventListener("input", applyVisitFilters);
  dateInput.addEventListener("change", applyVisitFilters);

  applyVisitFilters();
}


  visitHistoryData = data || [];
  renderVisitHistory(visitHistoryData);

  $("visitHistorySearch").addEventListener("input", e => {
    const query = e.target.value.trim().toLowerCase();

    const filtered = visitHistoryData.filter(v =>
      String(v.visitor_id || "")
        .toLowerCase()
        .includes(query)
    );

    renderVisitHistory(filtered);
  });
  
}

function renderVisitHistory(records) {
  const results = $("visitHistoryResults");
  if (!results) return;

  if (!records.length) {
    results.innerHTML = "<p>No matching visit records found.</p>";
    return;
  }

  results.innerHTML = records.map(v => `
    <div class="rr-visitor-card">
      <strong>👤 Visitor: ${esc(v.visitor_id || "Unknown")}</strong>
      <small class="rr-time">🕒 ${esc(formatDhaka(v.created_at))}</small>
      <small>Event: Website page visit</small>
      <button class="mini-btn danger"
        data-delete-visit="${esc(v.id)}">
        Delete
      </button>
    </div>
  `).join("");
}


// GPS Location History
async function loadGPSLocations() {
  const box = $("visitorLocationList");
  if (!box) return;

  box.innerHTML = "<p>Loading GPS locations...</p>";

  const { data, error } = await client
    .from("visitor_locations")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    box.innerHTML = `<p class="rr-error">${esc(error.message)}</p>`;
    return;
  }

  if (!data.length) {
    box.innerHTML = "<p>No visitor locations shared yet.</p>";
    return;
  }

  box.innerHTML = data.map(v => {
    const valid =
      Number.isFinite(Number(v.latitude)) &&
      Number.isFinite(Number(v.longitude));

    const mapUrl = valid
      ? `https://www.google.com/maps?q=${encodeURIComponent(v.latitude)},${encodeURIComponent(v.longitude)}`
      : "";

    return `
      <div class="rr-visitor-card">
        <strong>📍 Visitor: ${esc(v.visitor_id || "Unknown")}</strong>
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
        <button class="mini-btn danger"
          data-delete-gps="${esc(v.id)}">
          Delete
        </button>
      </div>
    `;
  }).join("");
}

// Individual delete actions
$("visitHistoryList")?.addEventListener("click", async e => {
  const btn = e.target.closest("[data-delete-visit]");
  if (!btn) return;

  if (!confirm("এই Visit History রেকর্ডটি মুছে ফেলবে?")) return;

  const { data, error } = await client
  .from("analytics_events")
  .delete()
  .eq("id", btn.dataset.deleteVisit)
  .eq("event_type", "page_view")
  .select("id");

if (error) {
  toast("Delete failed: " + error.message);
  return;
}

if (!data || data.length === 0) {
  toast("No record deleted. Check Admin permission.");
  return;
}

toast("Visit record deleted");
loadVisitHistory();
loadAnalytics();

  if (error) {
    toast("Delete failed: " + error.message);
    return;
  }

  toast("Visit record deleted");
  loadVisitHistory();
  loadAnalytics();
});

$("visitorLocationList")?.addEventListener("click", async e => {
  const btn = e.target.closest("[data-delete-gps]");
  if (!btn) return;

  if (!confirm("এই GPS রেকর্ডটি মুছে ফেলবে?")) return;

  const { data, error } = await client
    .from("visitor_locations")
    .delete()
    .eq("id", btn.dataset.deleteGps)
    .select("id");

if (error) {
  toast("Delete failed: " + error.message);
  return;
}

if (!data || data.length === 0) {
  toast("No record deleted. Check Admin permission.");
  return;
}

  if (error) {
    toast("Delete failed: " + error.message);
    return;
  }

  toast("GPS record deleted");
  loadGPSLocations();
});

// Clear all visit history
async function clearVisitHistory() {
  if (!confirm("সতর্কতা! সব Website Visit History স্থায়ীভাবে মুছে ফেলবে?")) {
    return;
  }

  const { error } = await client
    .from("analytics_events")
    .delete()
    .eq("event_type", "page_view")
    .not("id", "is", null);

  if (error) {
    toast("Delete failed: " + error.message);
    return;
  }

  toast("All visit history deleted");
  loadVisitHistory();
  loadAnalytics();
}

// Clear all GPS history
async function clearGPSHistory() {
  if (!confirm("সতর্কতা! সব GPS Location History স্থায়ীভাবে মুছে ফেলবে?")) {
    return;
  }

  const { error } = await client
    .from("visitor_locations")
    .delete()
    .not("id", "is", null);

  if (error) {
    toast("Delete failed: " + error.message);
    return;
  }

  toast("All GPS history deleted");
  loadGPSLocations();
}

init();
  
