# RISE WITH RAHUL — Admin Dashboard সহ ফ্রি ওয়েবসাইট

তোমার দেওয়া Facebook profile picture-টি Logo হিসেবে ব্যবহার করা হয়েছে এবং Facebook Page link যুক্ত করা হয়েছে।\n\nএই সংস্করণে Admin Dashboard থেকে Prompt যোগ, Edit, Delete এবং ছবি Upload করা যাবে। Publish করলে Public Gallery-তে সঙ্গে সঙ্গে দেখা যাবে।

## যা লাগবে
- একটি বিনামূল্যের Supabase account/project
- একটি GitHub account (ফ্রি hosting-এর জন্য)

## ধাপ ১ — Supabase সেটআপ
1. https://supabase.com এ গিয়ে Free project তৈরি করো।
2. Project Dashboard → SQL Editor → New query খুলে `supabase-setup.sql`-এর সব SQL চালাও।
3. Authentication → Providers → Email চালু রাখো।
4. Authentication → Users থেকে তোমার Admin email/password দিয়ে user তৈরি করো।
5. SQL Editor-এ নিচের query চালাও; email নিজেরটা বসাবে:
   ```sql
   insert into public.admins(user_id)
   select id from auth.users where email = 'YOUR-EMAIL@example.com'
   on conflict do nothing;
   ```
   এই ধাপটি জরুরি। শুধু account তৈরি করলেই admin access পাবে না।
6. Project Settings → API (বা Connect/API Keys) থেকে Project URL এবং anon/public key কপি করো।
7. `config.js` খুলে `SUPABASE_URL` ও `SUPABASE_ANON_KEY`-এ বসাও। **কখনো service_role/secret key বসাবে না।**

## ধাপ ২ — GitHub Pages-এ ফ্রি Hosting
1. https://github.com/new এ গিয়ে Public repository বানাও, নাম দাও `promptora`।
2. ZIP extract করে ভেতরের সব ফাইল repository-র root-এ upload করো।
3. GitHub repository → Settings → Pages → Deploy from a branch নির্বাচন করো।
4. Branch `main`, folder `/ (root)` দিয়ে Save করো।
5. কিছুক্ষণ পর `https://YOUR-USERNAME.github.io/promptora/` ঠিকানায় সাইট লাইভ হবে।

## ধাপ ৩ — ব্যবহার
- Public website: `https://YOUR-USERNAME.github.io/promptora/`
- Admin dashboard: `https://YOUR-USERNAME.github.io/promptora/admin.html`
- Supabase-এ তৈরি করা email/password দিয়ে Admin-এ login করো।
- Title, Category, Image URL অথবা image upload, Prompt দিয়ে Publish করো।
- Edit/Delete-ও Admin Dashboard থেকেই হবে; public site refresh করলে নতুন content দেখা যাবে।

## গুরুত্বপূর্ণ নিরাপত্তা
- `config.js`-এ শুধু Supabase URL এবং anon/public key থাকবে। এগুলো browser-এ দেখা যায়, তাই কখনো service_role/secret key দেবে না।
- SQL-এর Row Level Security চালু আছে। Admin table-এ নিজের user ID যোগ না করলে কেউ content পরিবর্তন করতে পারবে না।
- Admin account-এর password শক্ত রাখবে এবং অন্য কাউকে দেবে না।
- Supabase Free plan-এর storage/bandwidth/database limits আছে; ব্যবহার বাড়লে limits যাচাই করবে।
- Uploaded image limit 5 MB; JPG, PNG, WEBP, GIF সমর্থিত।
- Demo promptগুলো Supabase config না থাকলে preview হিসেবে দেখা যায়; সেগুলো database-এ publish করা নয়।
