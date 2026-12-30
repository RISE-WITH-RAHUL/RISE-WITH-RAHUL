const cfg=window.PROMPTORA_CONFIG||{};
const db=window.supabase?.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);
const $=id=>document.getElementById(id);
let products=[],selected=null,currentUser=null,ownedIds=new Set(),pendingIds=new Set();
$("year").textContent=new Date().getFullYear();
const money=n=>"৳"+Number(n||0).toLocaleString("en-BD");
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const statusLabel=s=>s==="approved"?"Approved":s==="rejected"?"Rejected":"Pending";
async function load(){
 if(!db){$("status").textContent="Supabase config পাওয়া যায়নি।";return}
 const {data,error}=await db.from("products").select("*").eq("is_active",true).order("created_at",{ascending:false});
 if(error){$("status").textContent="লোড হয়নি: "+error.message;return}
 products=data||[];
 const {data:{user}}=await db.auth.getUser();currentUser=user;updateAccountButton();
 if(user)await loadDashboard();else render();
 $("status").textContent=products.length?products.length+"টি PDF পাওয়া গেছে।":"এখনো কোনো PDF প্রকাশ করা হয়নি।";
}
function render(){
 const q=$("search").value.toLowerCase();
 $("products").innerHTML=products.filter(p=>(p.title||"").toLowerCase().includes(q)).map(p=>{
  const id=String(p.id),owned=ownedIds.has(id),pending=pendingIds.has(id);
  const old=Number(p.original_price||0),price=Number(p.price??50);
  const priceHtml=old>price?'<div class="sale-price"><strong>'+money(price)+'</strong><span class="old-price">'+money(old)+'</span><span class="discount">OFFER</span></div>':'<div class="price">'+money(price)+'</div>';
  const state=owned?'<span class="product-state owned-tag">✓ Already purchased — My Account থেকে Download করো</span>':pending?'<span class="product-state pending-tag">⏳ Purchase request pending</span>':'';
  const button=owned?'<button disabled>Purchased</button>':pending?'<button disabled>Request Pending</button>':'<button data-id="'+esc(id)+'">Get this PDF</button>';
  return '<article><div class="cover">✧ PDF</div><div class="pbody"><h3>'+esc(p.title)+'</h3><p>'+esc(p.description||"RISE WITH RAHUL learning resource")+'</p>'+priceHtml+state+button+'</div></article>';
 }).join("")||'<p>কোনো PDF পাওয়া যায়নি।</p>';
}
function updateAccountButton(){
 $("authBtn").textContent=currentUser?"My Account":"Login";
 $("accountPanel").hidden=!currentUser;
 $("accountMenu").hidden=true;
 $("menuAccountEmail").textContent=currentUser?.email||currentUser?.phone||"";
}
$("authBtn").onclick=()=>{
 if(currentUser){
  $("accountMenu").hidden=!$("accountMenu").hidden;
  $("accountPanel").hidden=false;
  if(!$("accountPanel").hidden){$("accountPanel").scrollIntoView({behavior:"smooth"});loadDashboard()}
 }else $("authDialog").showModal();
};
$("search").oninput=render;
let authMode="in";
let authMethod="email",pendingPhone="",pendingLinkedPhone="";
function setAuthMode(mode){
 authMode=mode;setAuthMethod("email");
 $("authTitle").textContent=mode==="in"?"Welcome back":"Create your account";
 $("email").hidden=false;$("password").hidden=false;$("togglePassword").hidden=false;
 $("signIn").hidden=mode!=="in";$("signUp").hidden=mode!=="up";
 $("authSwitch").hidden=false;$("forgotWrap").hidden=mode!=="in";
 $("authSwitch").innerHTML=mode==="in"?'নতুন অ্যাকাউন্ট লাগবে? <button type="button" id="showSignup" class="text-button">Create account</button>':'অ্যাকাউন্ট আছে? <button type="button" id="showLogin" class="text-button">Login</button>';
 $("password").setAttribute("autocomplete",mode==="in"?"current-password":"new-password");
 $("authMessage").textContent="";$("recoveryPanel").hidden=true;
 $("recoveryEmail").hidden=false;$("recoveryCode").hidden=true;$("newPassword").hidden=true;
 $("sendRecovery").hidden=false;$("verifyRecovery").hidden=true;$("backToLogin").hidden=false;
 $("recoveryMessage").textContent="";
}

function normalizeBdPhone(raw){
 let value=String(raw||"").trim().replace(/[\\s()-]/g,"");
 if(/^01[3-9]\\d{8}$/.test(value)) value="+88"+value;
 else if(/^8801[3-9]\\d{8}$/.test(value)) value="+"+value;
 return /^\\+8801[3-9]\\d{8}$/.test(value)?value:null;
}
function setAuthMethod(method){
 authMethod=method;
 $("emailMethodTab").classList.toggle("active",method==="email");
 $("phoneMethodTab").classList.toggle("active",method==="phone");
 $("emailLoginPanel").hidden=method!=="email";
 $("phoneLoginPanel").hidden=method!=="phone";
 $("authTitle").textContent=method==="email"?(authMode==="in"?"Welcome back":"Create your account"):"Login with mobile number";
 $("authMessage").textContent="";$("phoneAuthMessage").textContent="";
}
$("emailMethodTab").onclick=()=>setAuthMethod("email");
$("phoneMethodTab").onclick=()=>setAuthMethod("phone");
$("sendPhoneOtp").onclick=async()=>{
 const phone=normalizeBdPhone($("phoneNumber").value);
 if(!phone){$("phoneAuthMessage").textContent="সঠিক বাংলাদেশি নম্বর দাও: 01XXXXXXXXX";return}
 $("sendPhoneOtp").disabled=true;
 const {error}=await db.auth.signInWithOtp({phone,options:{shouldCreateUser:true}});
 $("sendPhoneOtp").disabled=false;
 if(error){$("phoneAuthMessage").textContent="OTP পাঠানো যায়নি: "+error.message;return}
 pendingPhone=phone;
 $("phoneCode").hidden=false;$("verifyPhoneOtp").hidden=false;
 $("phoneAuthMessage").textContent="OTP পাঠানো হয়েছে। SMS থেকে ৬ সংখ্যার কোড লিখো।";
};
$("verifyPhoneOtp").onclick=async()=>{
 const token=$("phoneCode").value.trim();
 if(!/^\\d{6}$/.test(token)){$("phoneAuthMessage").textContent="৬ সংখ্যার OTP দাও।";return}
 $("verifyPhoneOtp").disabled=true;
 const {data,error}=await db.auth.verifyOtp({phone:pendingPhone,token,type:"sms"});
 $("verifyPhoneOtp").disabled=false;
 if(error){$("phoneAuthMessage").textContent="OTP যাচাই হয়নি: "+error.message;return}
 currentUser=data.user;pendingPhone="";$("authDialog").close();updateAccountButton();await loadDashboard();
 if(selected)openPurchaseDialog();
};

async function auth(mode){
 const email=$("email").value.trim(),password=$("password").value;
 if(!email||!password){$("authMessage").textContent="Email ও password দাও।";return}
 if(password.length<6){$("authMessage").textContent="Password কমপক্ষে ৬ অক্ষরের হতে হবে।";return}
 $("signIn").disabled=true;$("signUp").disabled=true;
 const r=mode==="in"?await db.auth.signInWithPassword({email,password}):await db.auth.signUp({email,password});
 $("signIn").disabled=false;$("signUp").disabled=false;
 if(r.error){$("authMessage").textContent=mode==="in"?"Login হয়নি: "+r.error.message:"Account তৈরি হয়নি: "+r.error.message;return}
 if(mode==="in"){
  currentUser=r.data.user;$("authMessage").textContent="Login successful";$("authDialog").close();updateAccountButton();await loadDashboard();if(selected)openPurchaseDialog();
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
 currentUser=null;ownedIds.clear();pendingIds.clear();updateAccountButton();$("accountMenu").hidden=true;
 $("myFiles").innerHTML="";$("orderHistory").innerHTML="";$("accountPanel").hidden=true;
 render();return true;
}
$("menuSignOut").onclick=logoutCurrentAccount;
function openPurchaseDialog(){
 if(!selected)return;
 $("buyTitle").textContent=selected.title+" — "+money(selected.price??50);
 $("orderMessage").textContent="";
 $("buyDialog").showModal();
}
$("products").onclick=e=>{
 const b=e.target.closest("[data-id]");if(!b)return;
 selected=products.find(p=>String(p.id)===b.dataset.id);
 if(!selected)return;
 if(!currentUser){
  setAuthMode("in");
  $("authMessage").textContent="PDF কিনতে হলে আগে Login অথবা Create account করতে হবে। Login সফল হলে Payment পেজ খুলবে।";
  $("authDialog").showModal();
  return;
 }
 openPurchaseDialog();
};
$("copyNumber").onclick=()=>navigator.clipboard.writeText("01931190672");
$("submitOrder").onclick=async()=>{
 const {data:{user}}=await db.auth.getUser();
 if(!user){$("buyDialog").close();$("authDialog").showModal();$("authMessage").textContent="আগে Login করো।";return}
 if(!selected)return;
 const pid=String(selected.id);
 const [pCheck,oCheck]=await Promise.all([
  db.from("purchases").select("id").eq("product_id",selected.id).limit(1),
  db.from("orders").select("id").eq("product_id",selected.id).eq("user_id",user.id).eq("status","pending").limit(1)
 ]);
 if(pCheck.error||oCheck.error){$("orderMessage").textContent="যাচাই করা যায়নি: "+(pCheck.error||oCheck.error).message;return}
 if((pCheck.data||[]).length){ownedIds.add(pid);$("orderMessage").textContent="এই PDF তুমি আগেই কিনেছ। My Account থেকে Download করো।";render();return}
 if((oCheck.data||[]).length){pendingIds.add(pid);$("orderMessage").textContent="এই PDF-এর একটি Purchase Request আগেই Pending আছে।";render();return}
 const sender=$("sender").value.trim(),trx=$("trx").value.trim();
 if(!sender||!trx){$("orderMessage").textContent="Payment number ও Transaction ID দাও।";return}
 const amount=Number(selected.price??50);
 if(!Number.isFinite(amount)||amount<0){$("orderMessage").textContent="PDF-এর মূল্য সঠিক নয়।";return}
 const {error}=await db.from("orders").insert({user_id:user.id,product_id:selected.id,amount,payment_method:$("method").value,sender_number:sender,transaction_id:trx,status:"pending"});
 $("orderMessage").textContent=error?"Submit হয়নি: "+error.message:"Order জমা হয়েছে। Admin যাচাই করার পর Dashboard-এ আপডেট দেখতে পাবে।";
 if(!error){pendingIds.add(pid);$("sender").value="";$("trx").value="";render();await loadDashboard()}
};

$("showPhoneLink").onclick=()=>{$("phoneLinkForm").hidden=false;$("phoneLinkMessage").textContent="এই নম্বরটি তোমার বর্তমান অ্যাকাউন্টে যুক্ত হবে; কেনা PDF একই থাকবে।";};
$("sendAccountPhoneOtp").onclick=async()=>{
 const phone=normalizeBdPhone($("accountPhone").value);
 if(!phone){$("phoneLinkMessage").textContent="সঠিক বাংলাদেশি নম্বর দাও: 01XXXXXXXXX";return}
 $("sendAccountPhoneOtp").disabled=true;
 const {error}=await db.auth.updateUser({phone});
 $("sendAccountPhoneOtp").disabled=false;
 if(error){$("phoneLinkMessage").textContent="OTP পাঠানো যায়নি: "+error.message;return}
 pendingLinkedPhone=phone;$("accountPhoneCode").hidden=false;$("verifyAccountPhoneOtp").hidden=false;
 $("phoneLinkMessage").textContent="SMS-এ পাওয়া OTP লিখে Verify করো।";
};
$("verifyAccountPhoneOtp").onclick=async()=>{
 const token=$("accountPhoneCode").value.trim();
 if(!/^\\d{6}$/.test(token)){$("phoneLinkMessage").textContent="৬ সংখ্যার OTP দাও।";return}
 $("verifyAccountPhoneOtp").disabled=true;
 const {data,error}=await db.auth.verifyOtp({phone:pendingLinkedPhone,token,type:"phone_change"});
 $("verifyAccountPhoneOtp").disabled=false;
 if(error){$("phoneLinkMessage").textContent="নম্বর যুক্ত হয়নি: "+error.message;return}
 currentUser=data.user;pendingLinkedPhone="";$("phoneLinkMessage").textContent="মোবাইল নম্বর সফলভাবে যুক্ত হয়েছে। এখন এই নম্বর দিয়ে OTP Login করতে পারবে।";
 $("accountEmail").textContent=currentUser.email||currentUser.phone;
 $("showPhoneLink").textContent="Mobile linked: "+currentUser.phone;$("showPhoneLink").hidden=true;$("phoneLinkForm").hidden=true;
};

async function loadDashboard(){
 if(!currentUser)return;
 $("accountPanel").hidden=false;$("accountEmail").textContent=currentUser.email||currentUser.phone||"Customer account";
 $("showPhoneLink").textContent=currentUser.phone?"Mobile linked: "+currentUser.phone:"Link mobile number to this account";
 $("showPhoneLink").hidden=!!currentUser.phone;
 const [purchaseRes,orderRes]=await Promise.all([
  db.from("purchases").select("product_id,products(title,file_path)"),
  db.from("orders").select("id,product_id,amount,payment_method,status,created_at").eq("user_id",currentUser.id).order("created_at",{ascending:false})
 ]);
 const owned=purchaseRes.data||[],orders=orderRes.data||[];
 ownedIds=new Set(owned.map(x=>String(x.product_id)));
 pendingIds=new Set(orders.filter(o=>o.status==="pending").map(o=>String(o.product_id)));
 $("ownedCount").textContent=owned.length;$("orderCount").textContent=orders.length;$("pendingCount").textContent=orders.filter(o=>o.status==="pending").length;
 if(purchaseRes.error)$("myFiles").innerHTML='<p>PDF লোড হয়নি: '+esc(purchaseRes.error.message)+'</p>';
 else $("myFiles").innerHTML=owned.map((x,i)=>'<div class="owned-card"><b>'+esc(x.products?.title||"Purchased PDF")+'</b><p>আপনার অ্যাকাউন্টে আনলক করা আছে</p><button data-download="'+i+'">Download PDF</button></div>').join("")||'<p class="muted">এখনো কোনো PDF কেনা হয়নি।</p>';
 $("myFiles").onclick=async e=>{
  const b=e.target.closest("[data-download]");if(!b)return;const item=owned[Number(b.dataset.download)];
  if(!item?.products?.file_path){alert("PDF file path পাওয়া যায়নি।");return}
  b.disabled=true;b.textContent="Preparing…";const {data,error}=await db.storage.from("pdfs").createSignedUrl(item.products.file_path,120);
  b.disabled=false;b.textContent="Download PDF";if(error){alert("Download হয়নি: "+error.message);return}window.open(data.signedUrl,"_blank");
 };
 $("orderHistory").innerHTML=orderRes.error?'<p>Order History লোড হয়নি: '+esc(orderRes.error.message)+'</p>':orders.map(o=>{
  const p=products.find(x=>String(x.id)===String(o.product_id));const dt=o.created_at?new Date(o.created_at).toLocaleString("en-BD"):"";
  return '<div class="history-row"><div><b>'+esc(p?.title||"PDF Order")+'</b><p class="muted">'+esc(o.payment_method||"")+" · "+money(o.amount)+" · "+esc(dt)+'</p></div><span class="status-pill status-'+esc(o.status)+'">'+statusLabel(o.status)+'</span></div>';
 }).join("")||'<p class="muted">এখনো কোনো Order নেই।</p>';
 render();
}
load();