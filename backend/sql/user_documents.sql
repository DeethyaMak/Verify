-- The user's own documents (coding standards, grading rubrics) that a review can be judged against.
-- Run once in the Supabase SQL editor. Safe to run again.

create table if not exists public.user_documents (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 120),
  kind        text not null default 'standards' check (kind in ('standards', 'rubric', 'reference')),
  filename    text check (filename is null or char_length(filename) <= 200),  -- the uploaded file; null for pasted text
  content     text not null,                                                   -- the extracted text
  char_count  integer not null check (char_count >= 0),
  created_at  timestamptz not null default now()
);

-- A name identifies a document in the findings ("Per Team standards: ..."), so it is unique per user.
create unique index if not exists user_documents_user_name_key on public.user_documents (user_id, lower(name));
create index if not exists user_documents_user_created_idx on public.user_documents (user_id, created_at desc);

-- Row level security: a signed-in user can only ever touch their own rows. (The backend uses the service role,
-- which bypasses this, and filters on user_id itself; these policies protect the table from direct access.)
alter table public.user_documents enable row level security;

drop policy if exists "user_documents_select_own" on public.user_documents;
create policy "user_documents_select_own" on public.user_documents
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "user_documents_insert_own" on public.user_documents;
create policy "user_documents_insert_own" on public.user_documents
  for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists "user_documents_update_own" on public.user_documents;
create policy "user_documents_update_own" on public.user_documents
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "user_documents_delete_own" on public.user_documents;
create policy "user_documents_delete_own" on public.user_documents
  for delete to authenticated using (user_id = (select auth.uid()));

-- Which of the user's documents an analysis was judged against (names and sizes, never their text).
-- Left empty for analyses that used none.
alter table public.analyses add column if not exists reference_docs jsonb;
