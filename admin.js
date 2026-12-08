const c=window.PROMPTORA_CONFIG||{},ready=c.SUPABASE_URL?.startsWith("https://")&&c.SUPABASE_ANON_KEY&&!c.SUPABASE_ANON_KEY.includes("PASTE");const client=ready?supabase.createClient(c.SUPABASE_URL,c.SUPABASE_ANON_KEY):null;
const $=id=>document.getElementById(id);let editing=null;
function msg(id,s){$(id).textContent=s}
function esc(s=""){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function toast(s){$("toast").textContent=s;$("toast").classList.add("show");setTimeout(()=>$("toast").classList.remove("show"),2200)}
function showDashboard(){ $("loginPanel").classList.add("hidden");$("dashboard").classList.remove("hidden");$("logout").classList.remove("hidden");loadList();
loadAnalytics();loadVisitorLocations();}
function showLogin(){ $("loginPanel").classList.remove("hidden");$("dashboard").classList.add("hidden");$("logout").classList.add("hidden")}
async function init(){if(!client){msg("loginMsg","Setup required: add your Supabase URL and anon key in config.js, then reload.");return}const {data}=await client.auth.getSession();if(data.session)showDashboard()}
$("loginForm").addEventListener("submit",async e=>{e.preventDefault();if(!client)return;msg("loginMsg","Signing in…");const {error}=await client.auth.signInWithPassword({email:$("email").value,password:$("password").value});if(error){msg("loginMsg",error.message);return}msg("loginMsg","");showDashboard()});
$("logout").addEventListener("click",async()=>{await client.auth.signOut();showLogin()});
async function loadList(){const {data,error}=await client.from("prompts").select("*").order("created_at",{ascending:false});if(error){$("adminList").innerHTML=`<p class="message">${esc(error.message)}. Check the SQL setup and admin role.</p>`;return}$("total").textContent=data.length;$("adminList").innerHTML=data.map(p=>`<div class="admin-row"><img src="${esc(p.image_url||"")}" alt=""><div class="admin-row-info"><strong>${esc(p.title)}</strong><small>${esc(p.category)}</small></div><button class="mini-btn" data-edit="${p.id}">Edit</button><button class="mini-btn danger" data-delete="${p.id}">Delete</button></div>`).join("")||"<p>No prompts yet. Add your first one above.</p>";}
$("adminList").addEventListener("click",async e=>{const ed=e.target.closest("[data-edit]"),del=e.target.closest("[data-delete]");if(ed){const {data}=await client.from("prompts").select("*").eq("id",ed.dataset.edit).single();if(data){editing=data.id;$("promptId").value=data.id;$("title").value=data.title;$("category").value=data.category;$("imageUrl").value=data.image_url||"";$("prompt").value=data.prompt;$("formTitle").textContent="Edit prompt";$("saveBtn").textContent="Save changes ↗";$("cancelEdit").classList.remove("hidden");window.scrollTo({top:0,behavior:"smooth"})}}if(del&&confirm("Delete this prompt permanently?")){const {error}=await client.from("prompts").delete().eq("id",del.dataset.delete);if(error)toast(error.message);else{toast("Prompt deleted");loadList()}}});
$("cancelEdit").addEventListener("click",resetForm);
function resetForm(){editing=null;$("promptForm").reset();$("promptId").value="";$("formTitle").textContent="Add a new prompt";$("saveBtn").textContent="Publish prompt ↗";$("cancelEdit").classList.add("hidden");msg("saveMsg","")}
$("promptForm").addEventListener("submit",async e=>{e.preventDefault();if(!client)return;const btn=$("saveBtn");btn.disabled=true;msg("saveMsg","Saving…");let image=$("imageUrl").value.trim();const file=$("imageFile").files[0];if(file){const ext=(file.name.split(".").pop()||"jpg").toLowerCase();const path=`${crypto.randomUUID()}.${ext}`;const {error:upErr}=await client.storage.from("prompt-images").upload(path,file,{upsert:false,contentType:file.type});if(upErr){msg("saveMsg",upErr.message);btn.disabled=false;return}image=client.storage.from("prompt-images").getPublicUrl(path).data.publicUrl}if(!image){msg("saveMsg","Please provide an image URL or upload an image.");btn.disabled=false;return}const row={title:$("title").value.trim(),category:$("category").value,image_url:image,prompt:$("prompt").value.trim()};const result=editing?await client.from("prompts").update(row).eq("id",editing):await client.from("prompts").insert(row);btn.disabled=false;if(result.error){msg("saveMsg",result.error.message);return}toast(editing?"Changes saved":"Prompt published");resetForm();loadList()});

async function loadAnalytics() {
  const { data, error } = await client
    .from("analytics_events")
    .select("event_type, visitor_id, prompt_id");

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
async function loadVisitorLocations() {
  const box = $("visitorLocationList");
  if (!box || !client) return;

  box.textContent = "Loading visitor locations...";

  const { data, error } = await client
    .from("visitor_locations")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    box.textContent = "Location error: " + error.message;
    return;
  }

  if (!data || !data.length) {
    box.textContent = "No visitor locations shared yet.";
    return;
  }

  box.innerHTML = data.map(v => `
    <div class="admin-row">
      <div class="admin-row-info">
        <strong>Visitor: ${esc(v.visitor_id)}</strong>
        <small>Latitude: ${esc(v.latitude)} | Longitude: ${esc(v.longitude)}</small>
        <small>Accuracy: ${esc(v.accuracy_m)} meters</small>
        <small>Device: ${esc(v.device_info)}</small>
        <small>Date: ${esc(v.created_at)}</small>
        <a href="https://www.google.com/maps?q=${encodeURIComponent(v.latitude)},${encodeURIComponent(v.longitude)}"
           target="_blank" rel="noopener noreferrer">
          View on Google Maps ↗
        </a>
      </div>
    </div>
  `).join("");
}
init();
