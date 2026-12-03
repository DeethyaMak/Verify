-- Whether each finding is verified, needs review or is unverified (BE-RESULTS-03).
-- Run once in the Supabase SQL editor. Safe to run again.
--
-- The columns are left empty on findings saved before this: nothing old is marked as checked. The backend reads
-- an empty value as "unverified".

alter table public.issues add column if not exists verification_status text;
alter table public.issues drop constraint if exists issues_verification_status_check;
alter table public.issues add constraint issues_verification_status_check
  check (verification_status in ('verified', 'review', 'unverified'));

alter table public.project_issues add column if not exists verification_status text;
alter table public.project_issues drop constraint if exists project_issues_verification_status_check;
alter table public.project_issues add constraint project_issues_verification_status_check
  check (verification_status in ('verified', 'review', 'unverified'));

-- Tell the API about the new columns right away.
notify pgrst, 'reload schema';

-- Check (BE-RESULTS-04): findings in a single file can now be saved with the category "other". This lists anything
-- limiting the category columns. No rows, or rules that already allow "other", means nothing else to do. Otherwise
-- the rule has to be widened, or analyses containing such a finding will not be saved.
select c.table_name, c.data_type, c.udt_name, pg_get_constraintdef(k.oid) as rule
from information_schema.columns c
left join pg_constraint k
  on k.conrelid = format('public.%I', c.table_name)::regclass
 and k.contype = 'c'
 and pg_get_constraintdef(k.oid) ilike '%category%'
where c.table_schema = 'public' and c.table_name in ('issues', 'project_issues') and c.column_name = 'category'
  and (k.oid is not null or c.data_type <> 'text');
