
-- ISYNC Memory: გუნდის გამოცდილება. ერთი ბარათი = პრობლემა, რომელიც ჩვენ გადავჭერით, ან ხერხი, რომელსაც ვიყენებთ.
-- გაუშვი ერთხელ: Supabase → SQL Editor. თავიდან გაშვებაც უსაფრთხოა.
create table if not exists public.experience (
  id         uuid primary key default gen_random_uuid(),
  problem    text not null check (length(trim(problem)) between 1 and 300),
  solution   text not null check (length(trim(solution)) between 1 and 4000), -- ჩვენ ასე ვიყენებთ
  law        text not null default '' check (length(law) <= 2000),            -- კანონი ამბობს
  why        text not null default '' check (length(why) <= 2000),
  caution    text not null default '' check (length(caution) <= 2000),
  project    text not null default '' check (length(project) <= 200),
  expert     text not null default public.me() references public.profiles(email) on update cascade, -- ვინ იცის მეტი
  checked    boolean not null default false, -- ადმინმა დაადასტურა; მანამდე მხოლოდ ადმინი და ავტორი ხედავს
  created_by text not null default public.me() references public.profiles(email) on update cascade,
  created_at timestamptz not null default now()
);
alter table public.experience enable row level security;

drop policy if exists experience_read   on public.experience;
drop policy if exists experience_insert on public.experience;
drop policy if exists experience_edit   on public.experience;
drop policy if exists experience_admin  on public.experience;
create policy experience_read   on public.experience for select to authenticated
  using (public.is_active_member() and (checked or expert = public.me()));
-- თანამშრომელი მხოლოდ თავის გამოცდილებას ყვება; მისი შესწორება ბარათს შესამოწმებლად აბრუნებს
create policy experience_insert on public.experience for insert to authenticated
  with check (public.is_active_member() and created_by = public.me() and expert = public.me() and not checked);
create policy experience_edit   on public.experience for update to authenticated
  using (public.is_active_member() and expert = public.me()) with check (public.is_active_member() and expert = public.me() and not checked);
create policy experience_admin  on public.experience for all to authenticated using (public.is_admin()) with check (public.is_admin());

revoke all on public.experience from anon, authenticated;
grant select, insert, delete on public.experience to authenticated;
grant update (problem, solution, law, why, caution, project, checked) on public.experience to authenticated;
