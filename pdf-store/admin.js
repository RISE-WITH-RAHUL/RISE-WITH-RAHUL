const cfg=window.PROMPTORA_CONFIG||{};const db=window.supabase?.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);const $=id=>document.getElementById(id);const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));let currentUser,editingProduct=null,productsCache=[];
async function makeCoverBlob(file){
 if(!file||!file.type.startsWith("image/"))throw new Error("একটি ছবি নির্বাচন করো।");
 const bitmap=await createImageBitmap(file),w=800,h=1000,scale=Math.max(w/bitmap.width,h/bitmap.height),sw=w/scale,sh=h/scale,sx=(bitmap.width-sw)/2,sy=(bitmap.height-sh)/2;
 const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;
 const ctx=canvas.getContext("2d");ctx.drawImage(bitmap,sx,sy,sw,sh,0,0,w,h);bitmap.close?.();
 return await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("ছবি compress করা যায়নি।")),"image/webp",0.78));
}
async function uploadCover(file){
 const blob=await makeCoverBlob(file),path=currentUser.id+"/"+crypto.randomUUID()+".webp";
 const {error}=await db.storage.from("covers").upload(path,blob,{contentType:"image/webp",upsert:false});
 if(error)throw error;
 return path;
}
async function start(){
 if(!db){$("adminStatus").textContent="Supabase config missing";return}
 const {data:{user}}=await db.auth.getUser();currentUser=user;
 if(!user){$("adminStatus").textContent="Admin account দিয়ে Login করে আবার এই পেজ খোলো। Store-এ গিয়ে Login করো।";return}
 const {data:profile,error}=await db.from("profiles").select("role").eq("id",user.id).single();
 if(error||profile?.role!=="admin"){$("adminStatus").textContent="Access denied — এই account admin নয়।";return}
 $("adminStatus").textContent="Admin access verified";$("panel").hidden=false;await Promise.all([loadOrders(),loadProducts(),loadRecycleBin(),loadSupportInbox()]);
}
$("upload").onclick=async()=>{
 const file=$("pdfFile").files[0],coverFile=$("coverFile").files[0],title=$("title").value.trim(),price=Number($("price").value),originalPrice=Number($("originalPrice").value||500);
 if(!file||!coverFile||!title){$("uploadMsg").textContent="Title, Cover Image ও PDF file দাও।";return}
 if(file.type!=="application/pdf"){$("uploadMsg").textContent="শুধু PDF ফাইল আপলোড করো।";return}
 if(!Number.isFinite(price)||price<0||!Number.isFinite(originalPrice)||originalPrice<0||originalPrice<price){$("uploadMsg").textContent="Offer price সঠিক দাও। আসল মূল্য Offer price-এর সমান বা বেশি হতে হবে।";return}
 let coverPath;try{coverPath=await uploadCover(coverFile)}catch(e){$("uploadMsg").textContent="Cover upload হয়নি: "+e.message;return}
 const path=currentUser.id+"/"+crypto.randomUUID()+".pdf";
 const up=await db.storage.from("pdfs").upload(path,file,{contentType:"application/pdf",upsert:false});
 if(up.error){$("uploadMsg").textContent="Upload error: "+up.error.message;return}
 const ins=await db.from("products").insert({title,description:$("description").value.trim(),price,original_price:originalPrice,file_path:path,cover_path:coverPath,is_active:true}).select().single();
 if(ins.error){$("uploadMsg").textContent="PDF Storage-এ উঠেছে, কিন্তু product save হয়নি: "+ins.error.message+". File path: "+path;return}
 $("uploadMsg").textContent="PDF publish হয়েছে!";$("title").value="";$("description").value="";$("price").value="50";$("originalPrice").value="500";$("pdfFile").value="";$("coverFile").value="";await loadProducts();
};
let manualTargetUser=null;
$("findManualUser").onclick=async()=>{
 const id=$("manualUserId").value.trim();
 $("manualGrantArea").hidden=true;$("manualUserMsg").textContent="Searching…";
 $("manualGrantMsg").textContent="";
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)){
  $("manualUserMsg").textContent="সঠিক User ID (UUID) দাও।";return;
 }
 const {data,error}=await db.from("profiles").select("id,role,created_at").eq("id",id).maybeSingle();
 if(error){$("manualUserMsg").textContent="User search হয়নি: "+error.message+" (profiles table-এ Admin SELECT permission লাগতে পারে)";return}
 if(!data){$("manualUserMsg").textContent="এই User ID পাওয়া যায়নি। কাস্টমারকে Account থেকে User ID পাঠাতে বলো।";return}
 manualTargetUser=data;
 $("manualUserInfo").textContent="User ID verified: "+data.id;
 $("manualProduct").innerHTML='<option value="">PDF নির্বাচন করো</option>'+productsCache.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.title)+'</option>').join("");
 $("manualGrantArea").hidden=false;
 $("manualUserMsg").textContent="User পাওয়া গেছে। এখন PDF নির্বাচন করো।";
};
$("grantManualAccess").onclick=async()=>{
 if(!manualTargetUser){$("manualGrantMsg").textContent="আগে User Search করো।";return}
 const productId=$("manualProduct").value;
 if(!productId){$("manualGrantMsg").textContent="একটি PDF নির্বাচন করো।";return}
 $("grantManualAccess").disabled=true;
 const existing=await db.from("purchases").select("id").eq("user_id",manualTargetUser.id).eq("product_id",productId).limit(1);
 if(existing.error){$("manualGrantMsg").textContent="আগের access যাচাই হয়নি: "+existing.error.message;$("grantManualAccess").disabled=false;return}
 if(existing.data?.length){$("manualGrantMsg").textContent="এই User-এর PDF access আগে থেকেই আছে।";$("grantManualAccess").disabled=false;return}
 const {error}=await db.from("purchases").insert({user_id:manualTargetUser.id,product_id:productId});
 $("grantManualAccess").disabled=false;
 if(error){$("manualGrantMsg").textContent="Access দেওয়া যায়নি: "+error.message;return}
 const p=productsCache.find(x=>String(x.id)===String(productId));
 $("manualGrantMsg").textContent="সফল! "+(p?.title||"PDF")+" এখন এই User-এর My Account-এ Download করা যাবে।";
};
async function loadOrders(){
 const {data,error}=await db.from("orders").select("id,user_id,product_id,sender_number,transaction_id,status,created_at").order("created_at",{ascending:false});
 if(error){$("orders").textContent="Orders load error: "+error.message;return}
 $("orders").innerHTML=(data||[]).map(o=>'<article style="padding:16px;margin:12px 0"><b>Order:</b> '+esc(o.id)+'<p>User: '+esc(o.user_id)+'<br>Product: '+esc(o.product_id)+'<br>Sender: '+esc(o.sender_number)+'<br>TrxID: '+esc(o.transaction_id)+'<br>Status: '+esc(o.status)+'</p>'+(o.status==="pending"?'<button data-approve="'+esc(o.id)+'">Approve</button> <button class="alt" data-reject="'+esc(o.id)+'">Reject</button>':'')+'</article>').join("")||"কোনো Order নেই।";
}
$("orders").onclick=async e=>{
 const a=e.target.closest("[data-approve]"),r=e.target.closest("[data-reject]");if(!a&&!r)return;
 const id=(a||r).dataset.approve||(r&&r.dataset.reject);
 const {data:order,error:orderError}=await db.from("orders").select("*").eq("id",id).single();
 if(orderError||!order){alert("Order পাওয়া যায়নি: "+(orderError?.message||""));return}
 if(a){
  const existing=await db.from("purchases").select("id").eq("user_id",order.user_id).eq("product_id",order.product_id).limit(1);
  if(existing.error){alert("Purchase check failed: "+existing.error.message);return}
  if(!existing.data?.length){
   const p=await db.from("purchases").insert({user_id:order.user_id,product_id:order.product_id,order_id:order.id});
   if(p.error){alert("Purchase access create failed: "+p.error.message);return}
  }
 }
 const u=await db.from("orders").update({status:a?"approved":"rejected"}).eq("id",id);
 if(u.error){alert("Status update failed: "+u.error.message);return}
 await loadOrders();
};
let selectedSupportThread=null;
async function loadSupportInbox(){
 const {data:threads,error}=await db.from("support_conversations").select("id,user_id,status,updated_at").order("updated_at",{ascending:false}).limit(100);
 if(error){$("supportInbox").textContent="Support load error: "+error.message;return}
 $("supportInbox").innerHTML=(threads||[]).map(t=>'<button class="support-thread-item" data-support-thread="'+esc(t.id)+'"><b>'+esc(t.status==="open"?"Open conversation":"Closed conversation")+'</b><p class="muted">'+esc(t.user_id)+'</p><small>'+esc(new Date(t.updated_at).toLocaleString("en-BD"))+'</small></button>').join("")||'<p class="muted">এখনো কোনো support message নেই।</p>';
 if(selectedSupportThread){const latest=(threads||[]).find(t=>t.id===selectedSupportThread.id);if(latest)selectedSupportThread=latest;else selectedSupportThread=null}
 if(selectedSupportThread)await loadAdminSupportMessages();
}
async function loadAdminSupportMessages(){
 if(!selectedSupportThread)return;
 const {data:msgs,error}=await db.from("support_messages").select("id,sender_id,body,created_at").eq("conversation_id",selectedSupportThread.id).order("created_at",{ascending:true}).limit(150);
 if(error){$("adminSupportStatus").textContent="Messages load error: "+error.message;return}
 $("adminSupportStatus").textContent="Customer: "+selectedSupportThread.user_id+" · "+selectedSupportThread.status;
 $("adminSupportMessages").innerHTML=(msgs||[]).map(m=>'<div class="support-message '+(m.sender_id===currentUser.id?'mine':'theirs')+'"><p>'+esc(m.body)+'</p><small>'+esc(new Date(m.created_at).toLocaleString("en-BD"))+'</small></div>').join("")||'<p class="muted">কোনো মেসেজ নেই।</p>';
 $("adminSupportMessages").scrollTop=$("adminSupportMessages").scrollHeight;
 $("adminSupportInput").disabled=selectedSupportThread.status!=="open";
 $("adminSupportSend").disabled=selectedSupportThread.status!=="open";
 $("adminSupportClose").disabled=selectedSupportThread.status!=="open";
}
$("supportInbox").onclick=async e=>{const b=e.target.closest("[data-support-thread]");if(!b)return;const {data,error}=await db.from("support_conversations").select("id,user_id,status,updated_at").eq("id",b.dataset.supportThread).single();if(error){alert(error.message);return}selectedSupportThread=data;await loadAdminSupportMessages()};
$("adminSupportRefresh").onclick=loadSupportInbox;
$("adminSupportSend").onclick=async()=>{
 if(!selectedSupportThread||selectedSupportThread.status!=="open")return;
 const body=$("adminSupportInput").value.trim();if(!body)return;
 $("adminSupportSend").disabled=true;
 const {error}=await db.from("support_messages").insert({conversation_id:selectedSupportThread.id,sender_id:currentUser.id,body});
 $("adminSupportSend").disabled=false;
 if(error){$("adminSupportStatus").textContent="Reply পাঠানো যায়নি: "+error.message;return}
 $("adminSupportInput").value="";await loadAdminSupportMessages();await loadSupportInbox();
};
$("adminSupportClose").onclick=async()=>{
 if(!selectedSupportThread||!confirm("এই conversation বন্ধ করবে?"))return;
 const {error}=await db.from("support_conversations").update({status:"closed"}).eq("id",selectedSupportThread.id);
 if(error){$("adminSupportStatus").textContent="Close হয়নি: "+error.message;return}
 selectedSupportThread.status="closed";await loadSupportInbox();await loadAdminSupportMessages();
};
async function loadProducts(){
 const {data,error}=await db.from("products").select("id,title,description,price,original_price,is_active,is_deleted,file_path,cover_path").eq("is_deleted",false).order("created_at",{ascending:false});
 if(error){$("library").textContent="PDF Library load error: "+error.message;return}
 productsCache=data||[];
 $("library").innerHTML=productsCache.map(p=>'<article style="padding:15px;margin:10px 0"><b>'+esc(p.title)+'</b><p class="muted">'+esc(p.description||"")+'</p><p><strong>৳'+esc(p.price)+'</strong> <s class="muted">৳'+esc(p.original_price??"—")+'</s> · '+(p.is_active?"Published":"Hidden")+'</p><div class="admin-product-actions"><button data-edit="'+esc(p.id)+'">Edit</button><button class="alt" data-toggle="'+esc(p.id)+'" data-active="'+String(p.is_active)+'">'+(p.is_active?"Hide":"Publish")+'</button><button class="danger" data-trash="'+esc(p.id)+'">Delete</button></div></article>').join("")||"কোনো PDF নেই।";
}
$("library").onclick=e=>{
 const edit=e.target.closest("[data-edit]"),toggle=e.target.closest("[data-toggle]"),trash=e.target.closest("[data-trash]");
 if(trash){moveToTrash(trash.dataset.trash);return}
 if(edit){editingProduct=productsCache.find(p=>String(p.id)===edit.dataset.edit);if(!editingProduct)return;$("editTitle").value=editingProduct.title||"";$("editDescription").value=editingProduct.description||"";$("editOriginalPrice").value=editingProduct.original_price??500;$("editPrice").value=editingProduct.price??50;$("editMsg").textContent="";$("editDialog").showModal();return}
 if(toggle)toggleProduct(toggle);
};
async function moveToTrash(id){
 const p=productsCache.find(x=>String(x.id)===String(id));if(!p)return;
 if(!confirm("“"+p.title+"” Recycle Bin-এ পাঠাবে?"))return;
 const {error}=await db.from("products").update({is_deleted:true,is_active:false}).eq("id",id);
 if(error){alert("Delete হয়নি: "+error.message);return}
 await loadProducts();await loadRecycleBin();
}
async function loadRecycleBin(){
 const {data,error}=await db.from("products").select("id,title,description,price,original_price,file_path,cover_path,created_at").eq("is_deleted",true).order("created_at",{ascending:false});
 if(error){$("recycleBin").textContent="Recycle Bin load error: "+error.message;return}
 $("recycleBin").innerHTML=(data||[]).map(p=>'<article style="padding:15px;margin:10px 0"><b>'+esc(p.title)+'</b><p class="muted">'+esc(p.description||"")+'</p><button data-restore="'+esc(p.id)+'">Restore</button> <button class="danger" data-permanent="'+esc(p.id)+'">Permanent Delete</button></article>').join("")||'<p class="muted">Recycle Bin খালি।</p>';
}
$("recycleBin").onclick=async e=>{
 const restore=e.target.closest("[data-restore]"),permanent=e.target.closest("[data-permanent]");
 if(restore){
  const {error}=await db.from("products").update({is_deleted:false,is_active:false}).eq("id",restore.dataset.restore);
  if(error){alert("Restore হয়নি: "+error.message);return}
  await loadProducts();await loadRecycleBin();return;
 }
 if(permanent){
  const id=permanent.dataset.permanent;
  if(!confirm("স্থায়ীভাবে মুছে ফেলবে? এই কাজ আর Undo করা যাবে না।"))return;
  const [purchases,orders,product]=await Promise.all([
   db.from("purchases").select("id").eq("product_id",id).limit(1),
   db.from("orders").select("id").eq("product_id",id).limit(1),
   db.from("products").select("file_path,cover_path").eq("id",id).single()
  ]);
  if(purchases.error||orders.error||product.error){alert("রেকর্ড যাচাই করা যায়নি। কিছু মুছিনি।");return}
  if(purchases.data?.length||orders.data?.length){alert("এই PDF-এর purchase/order history আছে। নিরাপত্তার জন্য স্থায়ীভাবে মুছতে দেওয়া হচ্ছে না।");return}
  const pdfPath=product.data.file_path,coverPath=product.data.cover_path;
  if(pdfPath){const r=await db.storage.from("pdfs").remove([pdfPath]);if(r.error){alert("PDF file মুছতে সমস্যা: "+r.error.message);return}}
  if(coverPath){const r=await db.storage.from("covers").remove([coverPath]);if(r.error){alert("Cover মুছতে সমস্যা: "+r.error.message);return}}
  const {error}=await db.from("products").delete().eq("id",id);
  if(error){alert("Product delete হয়নি: "+error.message);return}
  await loadRecycleBin();
 }
};
async function toggleProduct(b){
 const {error}=await db.from("products").update({is_active:b.dataset.active!=="true"}).eq("id",b.dataset.toggle);
 if(error){alert(error.message);return}await loadProducts();
}
$("saveEdit").onclick=async()=>{
 if(!editingProduct)return;
 const title=$("editTitle").value.trim(),description=$("editDescription").value.trim(),original_price=Number($("editOriginalPrice").value),price=Number($("editPrice").value);
 if(!title){$("editMsg").textContent="PDF title দাও।";return}
 if(!Number.isFinite(price)||price<0||!Number.isFinite(original_price)||original_price<0||original_price<price){$("editMsg").textContent="Offer price সঠিক দাও। আসল মূল্য Offer price-এর সমান বা বেশি হতে হবে।";return}
 let update={title,description,price,original_price};
 const newCover=$("editCoverFile").files[0];
 if(newCover){try{update.cover_path=await uploadCover(newCover)}catch(e){$("editMsg").textContent="Cover upload হয়নি: "+e.message;return}}
 const {error}=await db.from("products").update(update).eq("id",editingProduct.id);
 if(error){$("editMsg").textContent="Update হয়নি: "+error.message;return}
 $("editMsg").textContent="Changes saved!";$("editCoverFile").value="";await loadProducts();setTimeout(()=>$("editDialog").close(),500);
};
start();

// Admin dashboard section navigation
const adminTabs=[...document.querySelectorAll("[data-admin-tab]")];
adminTabs.forEach(tab=>tab.addEventListener("click",()=>{
 const target=tab.dataset.adminTab;
 document.querySelectorAll(".admin-tab-panel").forEach(panel=>panel.hidden=panel.id!==target);
 adminTabs.forEach(item=>item.classList.toggle("active",item===tab));
 window.scrollTo({top:0,behavior:"smooth"});
}));
