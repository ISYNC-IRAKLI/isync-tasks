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
