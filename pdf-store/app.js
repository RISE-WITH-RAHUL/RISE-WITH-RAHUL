const cfg=window.PROMPTORA_CONFIG||{};
const db=window.supabase?.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);
const $=id=>document.getElementById(id);
let products=[],selected=null,currentUser=null;
$("year").textContent=new Date().getFullYear();
const money=n=>"৳"+Number(n||0).toLocaleString("en-BD");
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const statusLabel=s=>s==="approved"?"Approved":s==="rejected"?"Rejected":"Pending";
async function load(){
 if(!db){$("status").textContent="Supabase config পাওয়া যায়নি।";return}
 const {data,error}=await db.from("products").select("*").eq("is_active",true).order("created_at",{ascending:false});
 if(error){$("status").textContent="লোড হয়নি: "+error.message;return}
 products=data||[];render();
 $("status").textContent=products.length?products.length+"টি PDF পাওয়া গেছে।":"এখনো কোনো PDF প্রকাশ করা হয়নি।";
 const {data:{user}}=await db.auth.getUser();currentUser=user;updateAccountButton();if(user)await loadDashboard();
}
function render(){
 const q=$("search").value.toLowerCase();
 $("products").innerHTML=products.filter(p=>(p.title||"").toLowerCase().includes(q)).map(p=>'<article><div class="cover">✧ PDF</div><div class="pbody"><h3>'+esc(p.title)+'</h3><p>'+esc(p.description||"RISE WITH RAHUL learning resource")+'</p><div class="price">'+money(p.price??50)+'</div><button data-id="'+esc(p.id)+'">Get this PDF</button></div></article>').join("")||'<p>কোনো PDF পাওয়া যায়নি।</p>';
}
function updateAccountButton(){$("authBtn").textContent=currentUser?"My Account":"Login";$("accountPanel").hidden=!currentUser}
$("search").oninput=render;
$("authBtn").onclick=()=>{if(currentUser){$("accountPanel").hidden=!$("accountPanel").hidden;if(!$("accountPanel").hidden){$("accountPanel").scrollIntoView({behavior:"smooth"});loadDashboard()}}else $("authDialog").showModal()};
async function auth(mode){
 const email=$("email").value.trim(),password=$("password").value;
 if(!email||!password){$("authMessage").textContent="Email ও password দাও।";return}
 const r=mode==="in"?await db.auth.signInWithPassword({email,password}):await db.auth.signUp({email,password});
 $("authMessage").textContent=r.error?r.error.message:(mode==="in"?"Login successful":"Account তৈরি হয়েছে।");
 if(!r.error&&mode==="in"){currentUser=r.data.user;$("authDialog").close();updateAccountButton();await loadDashboard()}
}
$("signIn").onclick=()=>auth("in");$("signUp").onclick=()=>auth("up");
$("signOut").onclick=async()=>{const {error}=await db.auth.signOut();if(error){alert(error.message);return}currentUser=null;updateAccountButton();$("myFiles").innerHTML="";$("orderHistory").innerHTML="";$("accountPanel").hidden=true;updateAccountButton()};
$("products").onclick=e=>{const b=e.target.closest("[data-id]");if(!b)return;selected=products.find(p=>String(p.id)===b.dataset.id);$("buyTitle").textContent=selected.title+" — "+money(selected.price??50);$("orderMessage").textContent="";$("buyDialog").showModal()};
$("copyNumber").onclick=()=>navigator.clipboard.writeText("01931190672");
$("submitOrder").onclick=async()=>{
 const {data:{user}}=await db.auth.getUser();
 if(!user){$("buyDialog").close();$("authDialog").showModal();$("authMessage").textContent="আগে Login করো।";return}
 const sender=$("sender").value.trim(),trx=$("trx").value.trim();
 if(!sender||!trx){$("orderMessage").textContent="Payment number ও Transaction ID দাও।";return}
 const amount=Number(selected?.price??50);
 if(!selected||!Number.isFinite(amount)||amount<0){$("orderMessage").textContent="PDF-এর মূল্য সঠিক নয়।";return}
 const {error}=await db.from("orders").insert({user_id:user.id,product_id:selected.id,amount,payment_method:$("method").value,sender_number:sender,transaction_id:trx,status:"pending"});
 $("orderMessage").textContent=error?"Submit হয়নি: "+error.message:"Order জমা হয়েছে। Admin যাচাই করার পর Dashboard-এ আপডেট দেখতে পাবে।";
 if(!error){$("sender").value="";$("trx").value="";await loadDashboard()}
};
async function loadDashboard(){
 if(!currentUser)return;
 $("accountPanel").hidden=false;$("accountEmail").textContent=currentUser.email||"Customer account";
 const [purchaseRes,orderRes]=await Promise.all([
  db.from("purchases").select("product_id,products(title,file_path)"),
  db.from("orders").select("id,product_id,amount,payment_method,status,created_at").eq("user_id",currentUser.id).order("created_at",{ascending:false})
 ]);
 const owned=purchaseRes.data||[],orders=orderRes.data||[];
 $("ownedCount").textContent=owned.length;
 $("orderCount").textContent=orders.length;
 $("pendingCount").textContent=orders.filter(o=>o.status==="pending").length;
 if(purchaseRes.error)$("myFiles").innerHTML='<p>PDF লোড হয়নি: '+esc(purchaseRes.error.message)+'</p>';
 else $("myFiles").innerHTML=owned.map((x,i)=>'<div class="owned-card"><b>'+esc(x.products?.title||"Purchased PDF")+'</b><p>আপনার অ্যাকাউন্টে আনলক করা আছে</p><button data-download="'+i+'">Download PDF</button></div>').join("")||'<p class="muted">এখনো কোনো PDF কেনা হয়নি।</p>';
 $("myFiles").onclick=async e=>{
  const b=e.target.closest("[data-download]");if(!b)return;
  const item=owned[Number(b.dataset.download)];
  if(!item?.products?.file_path){alert("PDF file path পাওয়া যায়নি।");return}
  b.disabled=true;b.textContent="Preparing…";
  const {data,error}=await db.storage.from("pdfs").createSignedUrl(item.products.file_path,120);
  b.disabled=false;b.textContent="Download PDF";
  if(error){alert("Download হয়নি: "+error.message);return}
  window.open(data.signedUrl,"_blank");
 };
 if(orderRes.error)$("orderHistory").innerHTML='<p>Order History লোড হয়নি: '+esc(orderRes.error.message)+'</p>';
 else $("orderHistory").innerHTML=orders.map(o=>{
  const p=products.find(x=>String(x.id)===String(o.product_id));
  const dt=o.created_at?new Date(o.created_at).toLocaleString("en-BD"):"";
  return '<div class="history-row"><div><b>'+esc(p?.title||"PDF Order")+'</b><p class="muted">'+esc(o.payment_method||"")+" · "+money(o.amount)+" · "+esc(dt)+'</p></div><span class="status-pill status-'+esc(o.status)+'">'+statusLabel(o.status)+'</span></div>';
 }).join("")||'<p class="muted">এখনো কোনো Order নেই।</p>';
}
load();