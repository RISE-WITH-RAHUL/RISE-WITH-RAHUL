const cfg=window.PROMPTORA_CONFIG||{};
const db=window.supabase?.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);
const $=id=>document.getElementById(id);
let products=[],selected=null,currentUser=null,currentUsername="",ownedIds=new Set(),pendingIds=new Set(),supportOpenAfterLogin=false,repurchaseMode=false;
function openSupportWidget(){
 if(!currentUser){supportOpenAfterLogin=true;setAuthMode("in");$("authMessage").textContent="Customer Service ব্যবহার করতে আগে Login করো।";$("authDialog").showModal();return}
 $("supportWidget").hidden=false;$("supportFab").classList.add("is-open");loadCustomerSupport();
}
function closeSupportWidget(){$("supportWidget").hidden=true;$("supportFab").classList.remove("is-open")}
$("supportFab").onclick=()=>{if($("supportWidget").hidden)openSupportWidget();else closeSupportWidget()};
$("supportWidgetClose").onclick=closeSupportWidget;
$("year").textContent=new Date().getFullYear();
const money=n=>"৳"+Number(n||0).toLocaleString("en-BD");
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const statusLabel=s=>s==="approved"?"Approved":s==="rejected"?"Rejected":"Pending";
async function load(){
 $("status").textContent="Connecting to store…";
 try{
  if(!db){$("status").textContent="Supabase config পাওয়া যায়নি।";return}
  const result=await Promise.race([
   db.from("products").select("*").eq("is_active",true).eq("is_deleted",false).order("created_at",{ascending:false}),
   new Promise((_,reject)=>setTimeout(()=>reject(new Error("Store connection timeout — নেটওয়ার্ক বা Supabase সংযোগ পরীক্ষা করো।")),15000))
  ]);
  const {data,error}=result;
  if(error)throw error;
  products=data||[];
  try{
   const {data:{user}}=await db.auth.getUser();
   currentUser=user||null;
   currentUsername=user?await ensureUsername(user):"";
   updateAccountButton();
   if(user)await loadDashboard();else render();
  }catch(authError){
   console.error("Account loading error:",authError);
   currentUser=null;currentUsername="";
   updateAccountButton();render();
  }
  $("status").textContent=products.length?products.length+"টি PDF পাওয়া গেছে।":"এখনো কোনো PDF প্রকাশ করা হয়নি।";
 }catch(error){
  console.error("Store loading error:",error);
  $("status").textContent="Store লোড হয়নি: "+(error?.message||String(error))+" — পেজ Refresh করো।";
 }
}
function render(){
 const q=$("search").value.toLowerCase();
 $("products").innerHTML=products.filter(p=>(p.title||"").toLowerCase().includes(q)).map(p=>{
  const id=String(p.id),owned=ownedIds.has(id),pending=pendingIds.has(id);
  const old=Number(p.original_price||0),price=Number(p.price??50);
  const priceHtml=old>price?'<div class="sale-price"><strong>'+money(price)+'</strong><span class="old-price">'+money(old)+'</span><span class="discount">OFFER</span></div>':'<div class="price">'+money(price)+'</div>';
  const state=owned?'<span class="product-state owned-tag">✓ Already purchased — My Account থেকে Download করো</span>':pending?'<span class="product-state pending-tag">⏳ Purchase request pending</span>':'';
  const button=owned?'<button data-owned-id="'+esc(id)+'">Purchased</button>':pending?'<button disabled>Request Pending</button>':'<button data-id="'+esc(id)+'">Get this PDF</button>';
  const cover=p.cover_path?db.storage.from('covers').getPublicUrl(p.cover_path).data.publicUrl:'';
  return '<article><div class="cover">'+(cover?'<img src="'+esc(cover)+'" alt="'+esc(p.title)+' cover" loading="lazy" decoding="async">':'✧ PDF')+'</div><div class="pbody"><h3>'+esc(p.title)+'</h3><p>'+esc(p.description||"RISE WITH RAHUL learning resource")+'</p>'+priceHtml+state+button+'</div></article>';
 }).join("")||'<p>কোনো PDF পাওয়া যায়নি।</p>';
}
function updateAccountButton(){
 $("authBtn").textContent=currentUser?"My Account":"Login";
 $("accountPanel").hidden=!currentUser;
 $("accountMenu").hidden=true;
 $("menuAccountEmail").textContent=currentUser?.email||"";
 $("currentNickname").textContent="Nickname: "+(currentUsername||"Set nickname");
 $("menuUsernameInput").value=currentUsername||"";
}
function openLoginDialog(message=""){
 setAuthMode("in");
 $("authMessage").textContent=message;
 $("authDialog").showModal();
 setTimeout(()=>$("email").focus(),100);
}
$("authBtn").onclick=()=>{
 if(currentUser){
  $("accountMenu").hidden=!$("accountMenu").hidden;
  if(!$("accountMenu").hidden){
   $("currentNickname").textContent="Nickname: "+(currentUsername||"Set nickname");
   $("nicknameEditArea").hidden=true;
  }
 }else openLoginDialog();
};

document.addEventListener("click",e=>{
 const menu=$("accountMenu");
 const trigger=$("authBtn");
 if(!menu.hidden&&!menu.contains(e.target)&&!trigger.contains(e.target)){
  menu.hidden=true;
  $("nicknameEditArea").hidden=true;
 }
});
$("search").oninput=render;
let authMode="in";

function setAuthMode(mode){
 authMode=mode;setAuthMethod("email");
 $("authTitle").textContent=mode==="in"?"Welcome back":"Create your account";
 $("displayName").hidden=true;$("email").hidden=false;$("password").hidden=false;$("togglePassword").hidden=false;
 $("signIn").hidden=mode!=="in";$("signUp").hidden=mode!=="up";
 $("authSwitch").hidden=false;$("forgotWrap").hidden=mode!=="in";
 $("authSwitch").innerHTML=mode==="in"?'নতুন অ্যাকাউন্ট লাগবে? <button type="button" id="showSignup" class="text-button">Create account</button>':'অ্যাকাউন্ট আছে? <button type="button" id="showLogin" class="text-button">Login</button>';
 $("password").setAttribute("autocomplete",mode==="in"?"current-password":"new-password");
 $("authMessage").textContent="";$("recoveryPanel").hidden=true;
 $("recoveryEmail").hidden=false;$("recoveryCode").hidden=true;$("newPassword").hidden=true;
 $("sendRecovery").hidden=false;$("verifyRecovery").hidden=true;$("backToLogin").hidden=false;
 $("recoveryMessage").textContent="";
}

async function ensureUsername(user){
 const {data:profile,error:profileError}=await db.from("profiles").select("username").eq("id",user.id).maybeSingle();
 if(!profileError&&String(profile?.username||"").trim()) return String(profile.username);
 const {data,error}=await db.rpc("ensure_my_username");
 if(error){console.error("Username setup:",error.message);return ""}
 return String(data||"");
}
async function refreshUsernameStatus(){
 const msg=$("menuUsernameMessage");
 const {data,error}=await db.rpc("get_my_username_status");
 if(error){msg.textContent="Username status লোড হয়নি: "+error.message;return}
 const status=typeof data==="string"?JSON.parse(data):data;
 if(status?.next_change_at){
  const date=new Date(status.next_change_at);
  msg.className="username-status is-warning";msg.textContent="⏳ পরবর্তী Nickname পরিবর্তন: "+date.toLocaleString("bn-BD",{dateStyle:"medium",timeStyle:"short"});
 }else{
  msg.className="username-status is-success";msg.textContent="✓ এখনই Nickname পরিবর্তন করতে পারবে।";
 }
}
async function saveUsername(){
 const value=$("menuUsernameInput").value.trim();
 const msg=$("menuUsernameMessage"),btn=$("menuSaveUsername");
 if(!/^[A-Za-z][A-Za-z0-9_]{2,19}$/.test(value)){msg.className="username-status is-danger";msg.textContent="⚠️ Nickname ৩–২০ অক্ষরের হতে হবে। ইংরেজি অক্ষর দিয়ে শুরু করো; স্পেস ব্যবহার করা যাবে না।";return}
 btn.disabled=true;msg.textContent="সেভ হচ্ছে…";
 const {data,error}=await db.rpc("set_my_username",{p_username:value});
 btn.disabled=false;
 if(error){
  const lower=String(error.message||"").toLowerCase();
  if(lower.includes("১৪ দিন")||lower.includes("14 days")||lower.includes("username পরিবর্তন")){
   alert("১৪ দিন পূর্ণ হওয়ার আগে Nickname পরিবর্তন করা যাবে না। ১৪ দিন পরে আবার চেষ্টা করো।");
   msg.className="username-status is-danger";msg.textContent="⛔ ১৪ দিন পূর্ণ হওয়ার আগে Nickname পরিবর্তন করা যাবে না।";
  }else if(lower.includes("already taken")||lower.includes("ইতিমধ্যে")||error.code==="23505"){
   alert("এই Username ইতিমধ্যে নেওয়া হয়েছে। অন্য একটি নাম বেছে নাও।");
   msg.className="username-status is-danger";msg.textContent="⚠️ এই Nickname নেওয়া আছে। অন্য নাম দাও।";
  }else{
   msg.className="username-status is-danger";msg.textContent="⚠️ সেভ হয়নি: "+error.message;
  }
  await refreshUsernameStatus();return;
 }
 currentUsername=String(data||value);
 $("menuUsernameInput").value=currentUsername;
 $("currentNickname").textContent="Nickname: "+currentUsername;
 msg.className="username-status is-success";msg.textContent="✓ Nickname সফলভাবে সেভ হয়েছে!";
 await refreshUsernameStatus();
 await loadPublicReviews();
}
$("menuSaveUsername").onclick=saveUsername;
$("currentNickname").onclick=async()=>{
 const area=$("nicknameEditArea");
 area.hidden=!area.hidden;
 if(!area.hidden){
  $("menuUsernameInput").value=currentUsername||"";
  $("menuUsernameMessage").textContent="";
  await refreshUsernameStatus();
  $("menuUsernameInput").focus();
 }
};
$("setupNicknameSave").onclick=async()=>{
 const value=$("setupNicknameInput").value.trim();
 if(!/^[A-Za-z][A-Za-z0-9_]{2,19}$/.test(value)){
  $("setupNicknameMessage").textContent="৩–২০ অক্ষর; ইংরেজি অক্ষর দিয়ে শুরু করো।";
  return;
 }
 $("setupNicknameSave").disabled=true;
 const {data,error}=await db.rpc("set_my_username",{p_username:value});
 $("setupNicknameSave").disabled=false;
 if(error){$("setupNicknameMessage").textContent=error.message;return;}
 currentUsername=String(data||value);
 $("nicknameSetupDialog").close();
 updateAccountButton();
};

async function auth(mode){
 const email=$("email").value.trim(),password=$("password").value,displayName=$("displayName").value.trim();
 if(!email||!password){$("authMessage").textContent="Email ও password দাও।";return}
 if(mode==="up"&&displayName&&!/^[A-Za-z][A-Za-z0-9_]{2,19}$/.test(displayName)){$("authMessage").textContent="Username ৩–২০ অক্ষর; ইংরেজি অক্ষর দিয়ে শুরু করো।";return}
 if(password.length<6){$("authMessage").textContent="Password কমপক্ষে ৬ অক্ষরের হতে হবে।";return}
 $("signIn").disabled=true;$("signUp").disabled=true;
 const r=mode==="in"?await db.auth.signInWithPassword({email,password}):await db.auth.signUp({email,password});
 $("signIn").disabled=false;$("signUp").disabled=false;
 if(r.error){$("authMessage").textContent=mode==="in"?"Login হয়নি: "+r.error.message:"Account তৈরি হয়নি: "+r.error.message;return}
 if(mode==="in"){
  currentUser=r.data.user;
  const {data:beforeProfile}=await db.from("profiles").select("username").eq("id",currentUser.id).maybeSingle();
  const hadNickname=!!String(beforeProfile?.username||"").trim();
  currentUsername=await ensureUsername(currentUser);
  $("authMessage").textContent="Login successful";$("authDialog").close();updateAccountButton();
  if(!hadNickname){
   $("setupNicknameInput").value=currentUsername||"";
   $("setupNicknameMessage").textContent="চাইলে নিজের পছন্দের Nickname দাও, অথবা অটোমেটিক নামটি রাখতে পারো।";
   $("nicknameSetupDialog").showModal();
  }
  await loadDashboard();if(supportOpenAfterLogin){supportOpenAfterLogin=false;$("supportWidget").hidden=false;$("supportFab").classList.add("is-open");await loadCustomerSupport()}if(selected)openPurchaseDialog();
 }else{
  await db.auth.signOut();
  $("authMessage").textContent="Account তৈরি হয়েছে! এখন একই Email ও Password দিয়ে Login করো।";
  $("email").value=email;$("password").value=password;setAuthMode("in");
  $("authMessage").textContent="Account তৈরি হয়েছে! এখন Email ও Password দিয়ে Login করো।";
 }
}
$("signIn").onclick=()=>auth("in");$("signUp").onclick=()=>auth("up");


$("showForgot").onclick=()=>{
 $("email").hidden=true;$("password").hidden=true;$("togglePassword").hidden=true;
 $("signIn").hidden=true;$("signUp").hidden=true;$("authSwitch").hidden=true;$("forgotWrap").hidden=true;
 $("authTitle").textContent="Reset your password";
 $("recoveryPanel").hidden=false;
 $("recoveryEmail").value=$("email").value.trim();
 $("recoveryMessage").textContent="তোমার Gmail-এ Password Reset লিংক পাঠাও।";
 $("recoveryCode").hidden=true;$("newPassword").hidden=true;$("verifyRecovery").hidden=true;
 $("sendRecovery").hidden=false;$("backToLogin").hidden=false;$("sendRecovery").textContent="Send Reset Link";
};
$("backToLogin").onclick=()=>{setAuthMode("in");};
$("sendRecovery").onclick=async()=>{
 const email=$("recoveryEmail").value.trim();
 if(!email){$("recoveryMessage").textContent="তোমার Gmail address দাও।";return}
 $("sendRecovery").disabled=true;
 const redirectTo=window.location.origin+window.location.pathname;
 const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo});
 $("sendRecovery").disabled=false;
 $("recoveryMessage").textContent=error?"Reset link পাঠানো যায়নি: "+error.message:"Reset link পাঠানো হয়েছে। Gmail-এর Inbox/Spam থেকে লিংকে ক্লিক করো।";
};
async function showNewPasswordForm(){
 $("authDialog").showModal();
 $("authTitle").textContent="Set a new password";
 $("email").hidden=true;$("password").hidden=true;$("togglePassword").hidden=true;
 $("signIn").hidden=true;$("signUp").hidden=true;$("authSwitch").hidden=true;$("forgotWrap").hidden=true;
 $("recoveryPanel").hidden=false;
 $("recoveryEmail").hidden=true;$("recoveryCode").hidden=true;$("sendRecovery").hidden=true;$("backToLogin").hidden=true;
 $("newPassword").hidden=false;$("verifyRecovery").hidden=false;
 $("recoveryMessage").textContent="নতুন পাসওয়ার্ড লিখে সেট করো।";
}
$("verifyRecovery").onclick=async()=>{
 const password=$("newPassword").value;
 if(!password||password.length<6){$("recoveryMessage").textContent="নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।";return}
 $("verifyRecovery").disabled=true;
 const {error}=await db.auth.updateUser({password});
 $("verifyRecovery").disabled=false;
 if(error){$("recoveryMessage").textContent="পাসওয়ার্ড বদলানো যায়নি: "+error.message;return}
 const email=$("recoveryEmail").value.trim();
 await db.auth.signOut();
 $("email").value=email;$("password").value="";setAuthMode("in");
 $("authDialog").showModal();
 $("authMessage").textContent="পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে। এখন নতুন পাসওয়ার্ড দিয়ে Login করো।";
};
db.auth.onAuthStateChange((event,session)=>{
 if(event==="PASSWORD_RECOVERY"&&session){
  $("recoveryEmail").value=session.user?.email||"";
  showNewPasswordForm();
 }
});
$("authSwitch").onclick=e=>{if(e.target.id==="showSignup")setAuthMode("up");if(e.target.id==="showLogin")setAuthMode("in")};
$("togglePassword").onclick=()=>{
 const field=$("password"),show=field.type==="password";
 field.type=show?"text":"password";$("togglePassword").textContent=show?"Hide":"Show";
 $("togglePassword").setAttribute("aria-label",show?"Hide password":"Show password");
};
async function logoutCurrentAccount(){
 const {error}=await db.auth.signOut();
 if(error){alert("Logout হয়নি: "+error.message);return false}
 currentUser=null;currentUsername="";ownedIds.clear();pendingIds.clear();updateAccountButton();$("accountMenu").hidden=true;
 $("myFiles").innerHTML="";$("orderHistory").innerHTML="";$("accountPanel").hidden=true;
 render();return true;
}
$("menuSignOut").onclick=logoutCurrentAccount;
$("copyUserId").onclick=async()=>{try{await navigator.clipboard.writeText(currentUser.id);$("copyUserId").textContent="Copied!";setTimeout(()=>$("copyUserId").textContent="Copy ID",1500)}catch(e){alert("User ID: "+currentUser.id)}};
function openPurchaseDialog(){
 if(!selected)return;
 $("buyTitle").textContent=(repurchaseMode?"আবার কিনুন: ":"")+selected.title+" — "+money(selected.price??50);
 $("buyAmountNotice").textContent=money(selected.price??50);
 $("orderMessage").textContent="";
 $("buyDialog").showModal();
}
$("products").onclick=e=>{
 const ownedButton=e.target.closest("[data-owned-id]");
 if(ownedButton){
  selected=products.find(p=>String(p.id)===ownedButton.dataset.ownedId);
  if(selected){$("alreadyBoughtTitle").textContent=selected.title;$("alreadyBoughtDialog").showModal();}
  return;
 }
 const b=e.target.closest("[data-id]");if(!b)return;
 selected=products.find(p=>String(p.id)===b.dataset.id);
 if(!selected)return;
 if(!currentUser){
  openLoginDialog("PDF কিনতে হলে আগে Login অথবা Create account করতে হবে। Login সফল হলে সরাসরি Payment পেজ খুলবে।");
  return;
 }
 openPurchaseDialog();
};
$("alreadyBoughtCancel").onclick=()=>$("alreadyBoughtDialog").close();
$("buyAgainButton").onclick=()=>{ $("alreadyBoughtDialog").close(); repurchaseMode=true; openPurchaseDialog(); };
$("buyDialog").addEventListener("close",()=>{repurchaseMode=false;});
$("copyNumber").onclick=()=>navigator.clipboard.writeText("01931190672");
$("submitOrder").onclick=async()=>{
 const {data:{user}}=await db.auth.getUser();
 if(!user){$("buyDialog").close();$("authDialog").showModal();$("authMessage").textContent="আগে Login করো।";return}
 if(!selected)return;
 const pid=String(selected.id);
 const [pCheck,oCheck]=await Promise.all([
  db.from("purchases").select("id").eq("user_id",user.id).eq("product_id",selected.id).limit(1),
  db.from("orders").select("id").eq("product_id",selected.id).eq("user_id",user.id).eq("status","pending").limit(1)
 ]);
 if(pCheck.error||oCheck.error){$("orderMessage").textContent="যাচাই করা যায়নি: "+(pCheck.error||oCheck.error).message;return}
 if((pCheck.data||[]).length&&!repurchaseMode){ownedIds.add(pid);$("orderMessage").textContent="এই PDF তুমি আগেই কিনেছ। My Account থেকে Download করো।";render();return}
 if((oCheck.data||[]).length){pendingIds.add(pid);$("orderMessage").textContent="এই PDF-এর একটি Purchase Request আগেই Pending আছে।";render();return}
 const sender=$("sender").value.trim(),trx=$("trx").value.trim();
 if(!sender||!trx){$("orderMessage").textContent="Payment number ও Transaction ID দাও।";return}
 const amount=Number(selected.price??50);
 if(!Number.isFinite(amount)||amount<0){$("orderMessage").textContent="PDF-এর মূল্য সঠিক নয়।";return}
 const {error}=await db.from("orders").insert({user_id:user.id,product_id:selected.id,amount,payment_method:$("method").value,sender_number:sender,transaction_id:trx,status:"pending"});
 $("orderMessage").textContent=error?"Submit হয়নি: "+error.message:"Order জমা হয়েছে। Admin যাচাই করার পর Dashboard-এ আপডেট দেখতে পাবে।";
 if(!error){pendingIds.add(pid);repurchaseMode=false;$("sender").value="";$("trx").value="";render();await loadDashboard()}
};

let customerSupportConversation=null;
async function loadCustomerSupport(){
 if(!currentUser)return;
 const box=$("supportMessages");if(!box)return;
 $("supportThreadStatus").textContent="Loading messages…";
 const {data:threads,error}=await db.from("support_conversations").select("id,status,updated_at").eq("user_id",currentUser.id).order("updated_at",{ascending:false}).limit(1);
 if(error){$("supportThreadStatus").textContent="Support load হয়নি: "+error.message;return}
 customerSupportConversation=threads?.[0]||null;
 if(!customerSupportConversation){$("supportThreadStatus").textContent="এখনো কোনো মেসেজ নেই। নিচে লিখে Admin-কে পাঠাও।";box.innerHTML="";return}
 const {data:msgs,error:msgError}=await db.from("support_messages").select("id,sender_id,body,created_at").eq("conversation_id",customerSupportConversation.id).order("created_at",{ascending:true}).limit(100);
 if(msgError){$("supportThreadStatus").textContent="Messages load হয়নি: "+msgError.message;return}
 $("supportThreadStatus").textContent=customerSupportConversation.status==="closed"?"এই conversation বন্ধ করা হয়েছে। নতুন মেসেজ পাঠালে নতুন conversation তৈরি হবে।":"Admin Support · "+(msgs?.length||0)+" messages";
 box.innerHTML=(msgs||[]).map(m=>'<div class="support-message '+(m.sender_id===currentUser.id?'mine':'theirs')+'"><p>'+esc(m.body)+'</p><small>'+esc(new Date(m.created_at).toLocaleString("en-BD"))+'</small></div>').join("")||'<p class="muted">এখনো কোনো মেসেজ নেই।</p>';
 box.scrollTop=box.scrollHeight;
}
$("supportRefresh")?.addEventListener("click",loadCustomerSupport);
$("supportSend")?.addEventListener("click",async()=>{
 if(!currentUser)return;
 const body=$("supportInput").value.trim();if(!body)return;
 const send=$("supportSend");send.disabled=true;
 if(!customerSupportConversation||customerSupportConversation.status==="closed"){
  const {data:thread,error}=await db.from("support_conversations").insert({user_id:currentUser.id,subject:"Customer Support"}).select("id,status,updated_at").single();
  if(error){$("supportThreadStatus").textContent="Conversation তৈরি হয়নি: "+error.message;send.disabled=false;return}
  customerSupportConversation=thread;
 }
 const {error}=await db.from("support_messages").insert({conversation_id:customerSupportConversation.id,sender_id:currentUser.id,body});
 send.disabled=false;
 if(error){$("supportThreadStatus").textContent="Message পাঠানো যায়নি: "+error.message;return}
 $("supportInput").value="";await loadCustomerSupport();
});

async function loadPublicReviews(){
 const grid=$("reviewsGrid");if(!grid)return;
 const {data,error}=await db.from("pdf_reviews").select("id,product_id,display_name,rating,review,created_at,products(title)").order("created_at",{ascending:false}).limit(60);
 if(error){grid.innerHTML='<p class="muted">রিভিউ এখনো সেটআপ করা হয়নি।</p>';return}
 grid.innerHTML=(data||[]).map(r=>{
  const stars="★".repeat(Number(r.rating||0))+"☆".repeat(5-Number(r.rating||0));
  const date=r.created_at?new Date(r.created_at).toLocaleDateString("en-BD"):"";
  return '<article class="review-card"><div class="review-stars">'+stars+'</div><b>'+esc(r.display_name||"Verified Buyer")+'</b><span class="verified-badge">✓ Verified Purchase</span><p>'+esc(r.review)+'</p><small>'+esc(r.products?.title||"Purchased PDF")+(date?" · "+esc(date):"")+'</small></article>';
 }).join("")||'<p class="muted">এখনো কোনো রিভিউ নেই। PDF কিনে প্রথম রিভিউটি তুমি দিতে পারো!</p>';
}
async function submitPdfReview(card){
 const productId=card.dataset.reviewProduct;
 const name=String(currentUsername||"").trim();
 const rating=Number(card.querySelector("[data-review-rating]").value);
 const review=card.querySelector("[data-review-text]").value.trim();
 const msg=card.querySelector("[data-review-message]");
 const btn=card.querySelector("[data-review-submit]");
 if(!name){msg.textContent="Username তৈরি হয়নি। My Account থেকে Username সেট করো।";return}
 if(!review){msg.textContent="রিভিউ লিখো।";return}
 if(name.length>20||review.length>1000||rating<1||rating>5){msg.textContent="নাম ৫০ অক্ষরের এবং রিভিউ ১০০০ অক্ষরের মধ্যে রাখো।";return}
 btn.disabled=true;msg.textContent="জমা হচ্ছে…";
 const {data:{user}}=await db.auth.getUser();
 if(!user){btn.disabled=false;msg.textContent="রিভিউ দিতে Login করো।";return}
 const {data:purchase,error:purchaseError}=await db.from("purchases").select("id").eq("user_id",user.id).eq("product_id",productId).limit(1);
 if(purchaseError||!purchase?.length){btn.disabled=false;msg.textContent="শুধু কেনা PDF-এর জন্য রিভিউ দেওয়া যাবে।";return}
 const {data:existing,error:existingError}=await db.from("pdf_reviews").select("id").eq("user_id",user.id).eq("product_id",productId).maybeSingle();
 if(existingError){btn.disabled=false;msg.textContent="রিভিউ যাচাই করা যায়নি। আবার চেষ্টা করো।";return}
 if(existing?.id){btn.disabled=false;msg.textContent="এই PDF-এর জন্য তুমি ইতিমধ্যে রিভিউ দিয়েছো। একবার জমা দেওয়ার পর আর পরিবর্তন করা যাবে না।";await loadDashboard();return}
 const payload={user_id:user.id,product_id:productId,display_name:name,rating,review};
 const result=await db.from("pdf_reviews").insert(payload);
 btn.disabled=false;
 if(result.error){msg.textContent=result.error.code==="23505"?"এই PDF-এর জন্য তুমি ইতিমধ্যে রিভিউ দিয়েছো।":"রিভিউ জমা হয়নি: "+result.error.message;return}
 msg.textContent="ধন্যবাদ! তোমার রিভিউ প্রকাশিত হয়েছে।";
 await loadPublicReviews();
 await loadDashboard();
}
function showAccountView(view){
 $("myLibraryView").hidden=view!=="library";
 $("orderHistoryView").hidden=view!=="orders";
 if(view){$("accountPanel").scrollIntoView({behavior:"smooth",block:"start"});}
}
$("openMyLibrary").onclick=()=>showAccountView("library");
$("openOrderHistory").onclick=()=>showAccountView("orders");
document.querySelectorAll(".close-account-view").forEach(btn=>btn.onclick=()=>showAccountView(""));

async function loadDashboard(){
 if(!currentUser)return;
 $("accountPanel").hidden=false;showAccountView("");$("accountEmail").textContent=currentUser.email||"Customer account";$("customerUserId").textContent=currentUser.id;
  const [purchaseRes,orderRes,myReviewRes]=await Promise.all([
  db.from("purchases").select("product_id,products(title,file_path)"),
  db.from("orders").select("id,product_id,amount,payment_method,status,created_at").eq("user_id",currentUser.id).order("created_at",{ascending:false}),
  db.from("pdf_reviews").select("id,product_id,display_name,rating,review").eq("user_id",currentUser.id)
 ]);
 const owned=purchaseRes.data||[],orders=orderRes.data||[];
 ownedIds=new Set(owned.map(x=>String(x.product_id)));
 pendingIds=new Set(orders.filter(o=>o.status==="pending").map(o=>String(o.product_id)));
 $("ownedCount").textContent=owned.length;$("orderCount").textContent=orders.length;$("pendingCount").textContent=orders.filter(o=>o.status==="pending").length;
 if(purchaseRes.error)$("myFiles").innerHTML='<p>PDF লোড হয়নি: '+esc(purchaseRes.error.message)+'</p>';
 else $("myFiles").innerHTML=owned.map((x,i)=>{
  const prior=(myReviewRes.data||[]).find(r=>String(r.product_id)===String(x.product_id));
  const reviewSection=prior
   ?'<div class="customer-review-form review-submitted"><h4>তোমার রিভিউ জমা হয়েছে</h4><div class="review-stars">'+("★".repeat(Number(prior.rating||0))+ "☆".repeat(5-Number(prior.rating||0)))+'</div><p>'+esc(prior.review||"")+'</p><small>একবার রিভিউ জমা দিলে আর পরিবর্তন করা যাবে না।</small></div>'
   :'<div class="customer-review-form" data-review-product="'+esc(x.product_id)+'"><h4>এই PDF-এর রিভিউ দাও</h4><div class="fixed-review-name">নাম: <b>'+esc(currentUsername||"") +'</b> <small>তোমার Username</small></div><select data-review-rating aria-label="Rating"><option value="5">★★★★★ — 5 Star</option><option value="4">★★★★☆ — 4 Star</option><option value="3">★★★☆☆ — 3 Star</option><option value="2">★★☆☆☆ — 2 Star</option><option value="1">★☆☆☆☆ — 1 Star</option></select><textarea data-review-text maxlength="1000" rows="3" placeholder="তোমার অভিজ্ঞতা লিখো…"></textarea><button type="button" data-review-submit>Submit Review</button><p data-review-message class="review-form-message"></p></div>';
  return '<div class="owned-card"><b>'+esc(x.products?.title||"Purchased PDF")+'</b><p>আপনার অ্যাকাউন্টে আনলক করা আছে</p><button data-download="'+i+'">Download PDF</button>'+reviewSection+'</div>';
 }).join("")||'<p class="muted">এখনো কোনো PDF কেনা হয়নি।</p>';
 $("myFiles").onclick=async e=>{
  const reviewButton=e.target.closest("[data-review-submit]");
  if(reviewButton){const reviewCard=reviewButton.closest("[data-review-product]");await submitPdfReview(reviewCard);return}
  const b=e.target.closest("[data-download]");if(!b)return;const item=owned[Number(b.dataset.download)];
  if(!item?.products?.file_path){alert("PDF file path পাওয়া যায়নি।");return}
  b.disabled=true;b.textContent="Preparing…";const fileName=(String(item.products?.title||"RISE-WITH-RAHUL-PDF").replace(/[\\/:*?"<>|]+/g,"-").trim()||"RISE-WITH-RAHUL-PDF")+".pdf";const {data,error}=await db.storage.from("pdfs").createSignedUrl(item.products.file_path,120,{download:fileName});
  b.disabled=false;b.textContent="Download PDF";if(error){alert("Download হয়নি: "+error.message);return}const link=document.createElement("a");link.href=data.signedUrl;link.download=fileName;link.rel="noopener";document.body.appendChild(link);link.click();link.remove();
 };
 $("orderHistory").innerHTML=orderRes.error?'<p>Order History লোড হয়নি: '+esc(orderRes.error.message)+'</p>':orders.map(o=>{
  const p=products.find(x=>String(x.id)===String(o.product_id));const dt=o.created_at?new Date(o.created_at).toLocaleString("en-BD"):"";
  return '<div class="history-row"><div><b>'+esc(p?.title||"PDF Order")+'</b><p class="muted">'+esc(o.payment_method||"")+" · "+money(o.amount)+" · "+esc(dt)+'</p></div><span class="status-pill status-'+esc(o.status)+'">'+statusLabel(o.status)+'</span></div>';
 }).join("")||'<p class="muted">এখনো কোনো Order নেই।</p>';
 if(!$("supportWidget").hidden)await loadCustomerSupport();
 render();
 await loadPublicReviews();
}
load();