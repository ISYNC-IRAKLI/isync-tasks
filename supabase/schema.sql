-- ISYNC დავალებები — Supabase-ის სქემა
-- გაუშვი ერთხელ: Supabase → SQL Editor → New query → ჩასვი → Run.
-- თავიდან გაშვებაც უსაფრთხოა (არსებულ მონაცემებს არ შლის).

create extension if not exists pgcrypto;

-- ---------- თანამშრომლები ----------
create table if not exists public.profiles (
  email      text primary key check (email = lower(email)),
  name       text not null,
  role       text not null default 'user' check (role in ('admin','user')),
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------- სიები (ტიპები, პროექტები) ----------
create table if not exists public.lists (
  kind  text not null check (kind in ('type','project')),
  name  text not null,
  sort  int  not null default 0,
  primary key (kind, name)
);

-- ---------- დავალებები ----------
create table if not exists public.tasks (
  id          text primary key default ('T' || replace(gen_random_uuid()::text, '-', '')),
  title       text not null check (length(trim(title)) > 0),
  details     text not null default '',
  type        text not null default '',
  project     text not null default '',
  assignee    text not null references public.profiles(email) on update cascade,
  created_by  text not null references public.profiles(email) on update cascade,
  created_at  timestamptz not null default now(),
  due         date,
  due_time    time,
  status      text not null default 'todo' check (status in ('todo','urgent','progress','done','blocked','postponed')),
  done_at     timestamptz,
  note        text not null default '',
  updated_at  timestamptz not null default now()
);
create index if not exists tasks_assignee_idx on public.tasks(assignee);
create index if not exists tasks_created_by_idx on public.tasks(created_by);

-- ---------- კომენტარები ----------
create table if not exists public.comments (
  id         uuid primary key default gen_random_uuid(),
  task_id    text not null references public.tasks(id) on delete cascade,
  author     text not null references public.profiles(email) on update cascade,
  body       text not null check (length(trim(body)) > 0),
  created_at timestamptz not null default now()
);
create index if not exists comments_task_idx on public.comments(task_id);

-- ---------- დამხმარე ფუნქციები ----------
create or replace function public.me() returns text
language sql stable as $$ select lower(coalesce(auth.jwt() ->> 'email', '')) $$;

create or replace function public.is_active_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where email = public.me() and active)
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where email = public.me() and active and role = 'admin')
$$;

-- ---------- რეგისტრაცია მხოლოდ სიაში მყოფთათვის ----------
-- auth.users-ში ახალი ჩანაწერი მხოლოდ მაშინ იქმნება, თუ მეილი profiles-შია და აქტიურია.
-- მეილის დადასტურება არ სჭირდება (შიდა გუნდია).
create or replace function public.guard_signup() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.profiles where email = lower(new.email) and active) then
    raise exception 'ეს მეილი გუნდის სიაში არ არის. მიმართე ადმინს.';
  end if;
  new.email_confirmed_at := coalesce(new.email_confirmed_at, now());
  return new;
end $$;

drop trigger if exists guard_signup on auth.users;
create trigger guard_signup before insert on auth.users
  for each row execute function public.guard_signup();

-- ---------- ვინ რისი შეცვლა შეუძლია ----------
-- შემსრულებელს (თუ ის არ არის დამვალებელი ან ადმინი) მხოლოდ სტატუსის, ვადის და შენიშვნის შეცვლა შეუძლია.
create or replace function public.tasks_before_write() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if new.status = 'done' and (tg_op = 'INSERT' or old.status is distinct from 'done') then
    new.done_at := now();
  elsif new.status <> 'done' then
    new.done_at := null;
  end if;
  if auth.uid() is null then return new; end if;   -- SQL Editor / სერვისი
  if tg_op = 'INSERT' then
    new.created_by := public.me();
    new.created_at := now();
    return new;
  end if;
  if public.is_admin() or old.created_by = public.me() then
    new.created_by := old.created_by;
    new.created_at := old.created_at;
    return new;
  end if;
  if new.title is distinct from old.title or new.details is distinct from old.details
     or new.type is distinct from old.type or new.project is distinct from old.project
     or new.assignee is distinct from old.assignee or new.created_by is distinct from old.created_by then
    raise exception 'ამ დავალების შეცვლა მხოლოდ დამვალებელს შეუძლია';
  end if;
  return new;
end $$;

drop trigger if exists tasks_before_write on public.tasks;
create trigger tasks_before_write before insert or update on public.tasks
  for each row execute function public.tasks_before_write();

-- ---------- ადმინი: თანამშრომლის პაროლის შეცვლა ----------
create or replace function public.admin_set_password(target_email text, new_password text) returns void
language plpgsql security definer set search_path = public, auth, extensions as $$
begin
  if not public.is_admin() then raise exception 'მხოლოდ ადმინისთვის'; end if;
  if length(new_password) < 6 then raise exception 'პაროლი მინიმუმ 6 სიმბოლო უნდა იყოს'; end if;
  update auth.users set encrypted_password = crypt(new_password, gen_salt('bf')), updated_at = now()
   where lower(email) = lower(target_email);
  if not found then raise exception 'ამ თანამშრომელს ჯერ არ შეუქმნია ანგარიში — პირველად შესვლისას თავად შეიქმნის პაროლს'; end if;
end $$;

create or replace function public.has_account(target_email text) returns boolean
language sql stable security definer set search_path = public, auth as $$
  select public.is_admin() and exists (select 1 from auth.users where lower(email) = lower(target_email))
$$;

-- ---------- უსაფრთხოება (RLS) ----------
alter table public.profiles enable row level security;
alter table public.lists    enable row level security;
alter table public.tasks    enable row level security;
alter table public.comments enable row level security;

drop policy if exists profiles_read  on public.profiles;
drop policy if exists profiles_admin on public.profiles;
create policy profiles_read  on public.profiles for select to authenticated using (public.is_active_member());
create policy profiles_admin on public.profiles for all    to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists lists_read  on public.lists;
drop policy if exists lists_admin on public.lists;
create policy lists_read  on public.lists for select to authenticated using (public.is_active_member());
create policy lists_admin on public.lists for all    to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists tasks_read   on public.tasks;
drop policy if exists tasks_insert on public.tasks;
drop policy if exists tasks_update on public.tasks;
drop policy if exists tasks_delete on public.tasks;
-- პირადი დავალება (თვითონ დაიწერა საკუთარ თავზე) მხოლოდ მის პატრონს უჩანს, ადმინსაც კი არა.
-- ადმინი ხედავს გუნდის დავალებებს: ვინც ვის დაავალა.
create policy tasks_read on public.tasks for select to authenticated
  using (public.is_active_member() and (assignee = public.me() or created_by = public.me() or (public.is_admin() and assignee is distinct from created_by)));
create policy tasks_insert on public.tasks for insert to authenticated
  with check (public.is_active_member());
create policy tasks_update on public.tasks for update to authenticated
  using (public.is_active_member() and (assignee = public.me() or created_by = public.me() or (public.is_admin() and assignee is distinct from created_by)));
create policy tasks_delete on public.tasks for delete to authenticated
  using (created_by = public.me() or (public.is_admin() and assignee is distinct from created_by));

drop policy if exists comments_read   on public.comments;
drop policy if exists comments_insert on public.comments;
drop policy if exists comments_delete on public.comments;
create policy comments_read on public.comments for select to authenticated
  using (exists (select 1 from public.tasks t where t.id = task_id));          -- tasks RLS-ით იფილტრება
create policy comments_insert on public.comments for insert to authenticated
  with check (author = public.me() and exists (select 1 from public.tasks t where t.id = task_id));
create policy comments_delete on public.comments for delete to authenticated
  using (author = public.me() or public.is_admin());

-- ახალ Supabase პროექტებში ცხრილები ავტომატურად აღარ იხსნება: უფლებებს ხელით ვაძლევთ (RLS მაინც მოქმედებს)
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.profiles, public.lists, public.tasks, public.comments to authenticated;
revoke all on public.profiles, public.lists, public.tasks, public.comments from anon;

grant execute on function public.admin_set_password(text, text) to authenticated;
grant execute on function public.has_account(text) to authenticated;

-- ---------- ცოცხალი განახლებები ----------
alter table public.tasks    replica identity full;
alter table public.comments replica identity full;
do $$ begin
  begin alter publication supabase_realtime add table public.tasks;    exception when others then null; end;
  begin alter publication supabase_realtime add table public.comments; exception when others then null; end;
  begin alter publication supabase_realtime add table public.profiles; exception when others then null; end;
end $$;

-- ---------- საწყისი სიები ----------
insert into public.lists(kind, name, sort) values
  ('type','დასარეკი',1),('type','გასაგზავნი',2),('type','გადასამოწმებელი',3),('type','მოსამზადებელი',4),('type','შეხვედრა',5),('type','სხვა',6),
  ('project','ბაღდათის პარკი',1),('project','საჩხერეს ჩიხურა',2),('project','ზესტაფონის კომპლექსი',3),('project','პროკურატურა',4),('project','ზოგადი',5)
on conflict do nothing;

-- ISBot-ის ცოდნის ბაზა: ნაპოვნი პასუხები და ISYNC-ის წესები.
-- გაუშვი ერთხელ: Supabase → SQL Editor. თავიდან გაშვებაც უსაფრთხოა.
create table if not exists public.bot_knowledge (
  id         uuid primary key default gen_random_uuid(),
  question   text not null check (length(trim(question)) between 1 and 300),
  answer     text not null check (length(trim(answer)) between 1 and 4000),
  sources    jsonb not null default '[]' check (jsonb_typeof(sources) = 'array'),
  checked    boolean not null default false, -- ადმინმა დაადასტურა
  expires    date,                           -- ამის შემდეგ ბოტი აღარ იყენებს; ცარიელი = უვადო
  created_by text not null default public.me() references public.profiles(email) on update cascade,
  created_at timestamptz not null default now()
);
alter table public.bot_knowledge enable row level security;

-- კითხულობს მთელი გუნდი; თანამშრომლის სახელით ბოტი მხოლოდ შეუმოწმებელს ამატებს; დანარჩენი ადმინისაა
drop policy if exists knowledge_read   on public.bot_knowledge;
drop policy if exists knowledge_insert on public.bot_knowledge;
drop policy if exists knowledge_admin  on public.bot_knowledge;
create policy knowledge_read   on public.bot_knowledge for select to authenticated using (public.is_active_member());
create policy knowledge_insert on public.bot_knowledge for insert to authenticated
  with check (public.is_active_member() and created_by = public.me() and not checked and expires is not null);
create policy knowledge_admin  on public.bot_knowledge for all to authenticated using (public.is_admin()) with check (public.is_admin());

revoke all on public.bot_knowledge from anon;
grant select, insert, update, delete on public.bot_knowledge to authenticated;

-- Miro-ს ბმულები: პროექტის დაფა და ცალკეული დავალების ადგილი დაფაზე.
-- გაუშვი ერთხელ: Supabase → SQL Editor. თავიდან გაშვებაც უსაფრთხოა.
-- მხოლოდ miro.com: აპი ბმულს ბრაუზერში ხსნის, სხვა მისამართი აქ ვერ უნდა მოხვდეს.
alter table public.lists add column if not exists url text
  check (url ~ '^https://(www\.)?miro\.com/[^[:space:]]+$' and length(url) <= 1000);
alter table public.tasks add column if not exists miro text
  check (miro ~ '^https://(www\.)?miro\.com/[^[:space:]]+$' and length(miro) <= 1000);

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
