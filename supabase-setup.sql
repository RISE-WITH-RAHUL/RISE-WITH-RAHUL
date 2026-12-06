-- PROMPTORA DATABASE SETUP
-- Run this entire script in Supabase Dashboard > SQL Editor.
create table if not exists public.prompts (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null default 'Other',
  image_url text not null,
  prompt text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.prompts enable row level security;
alter table public.admins enable row level security;
create or replace function public.is_promptora_admin()
returns boolean language sql stable security definer
set search_path = '' as $$
  select exists(select 1 from public.admins where user_id = (select auth.uid()));
$$;
drop policy if exists "Public can read prompts" on public.prompts;
create policy "Public can read prompts" on public.prompts for select using (true);
drop policy if exists "Admins can insert prompts" on public.prompts;
create policy "Admins can insert prompts" on public.prompts for insert to authenticated with check (public.is_promptora_admin());
drop policy if exists "Admins can update prompts" on public.prompts;
create policy "Admins can update prompts" on public.prompts for update to authenticated using (public.is_promptora_admin()) with check (public.is_promptora_admin());
drop policy if exists "Admins can delete prompts" on public.prompts;
create policy "Admins can delete prompts" on public.prompts for delete to authenticated using (public.is_promptora_admin());
drop policy if exists "Admins can read own admin record" on public.admins;
create policy "Admins can read own admin record" on public.admins for select to authenticated using (user_id = (select auth.uid()));

-- Create a PUBLIC bucket for display images.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('prompt-images', 'prompt-images', true, 5242880, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do nothing;
drop policy if exists "Public can view prompt images" on storage.objects;
create policy "Public can view prompt images" on storage.objects for select using (bucket_id = 'prompt-images');
drop policy if exists "Admins can upload prompt images" on storage.objects;
create policy "Admins can upload prompt images" on storage.objects for insert to authenticated with check (bucket_id = 'prompt-images' and public.is_promptora_admin());
drop policy if exists "Admins can update prompt images" on storage.objects;
create policy "Admins can update prompt images" on storage.objects for update to authenticated using (bucket_id = 'prompt-images' and public.is_promptora_admin()) with check (bucket_id = 'prompt-images' and public.is_promptora_admin());
drop policy if exists "Admins can delete prompt images" on storage.objects;
create policy "Admins can delete prompt images" on storage.objects for delete to authenticated using (bucket_id = 'prompt-images' and public.is_promptora_admin());

-- AFTER creating your account in Supabase Authentication > Users:
-- Replace the email below and run the insert query separately.
-- insert into public.admins(user_id)
-- select id from auth.users where email = 'YOUR-ADMIN-EMAIL@example.com'
-- on conflict do nothing;
