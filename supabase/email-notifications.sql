-- ISYNC Tasks — მეილით შეტყობინებები (Google Apps Script-ის მეშვეობით)
-- ახალ დავალებაზე მეილი მიდის შემსრულებელთან; შესრულებაზე — დამვალებელთან.
-- მისამართი და საიდუმლო private.settings-შია (აპიდან არ იკითხება):
--   insert into private.settings values ('mail_url', '<Apps Script Web app URL>'), ('mail_secret', '<SECRET>')
--   on conflict (key) do update set value = excluded.value;

create extension if not exists pg_net;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table if not exists private.settings (key text primary key, value text not null);

create or replace function private.send_mail(payload jsonb) returns void
language plpgsql security definer set search_path = private, public as $$
declare u text; s text;
begin
  select value into u from private.settings where key = 'mail_url';
  select value into s from private.settings where key = 'mail_secret';
  if u is null or s is null then return; end if;
  perform net.http_post(url := u, body := payload || jsonb_build_object('secret', s),
                        headers := '{"Content-Type":"application/json"}'::jsonb, timeout_milliseconds := 15000);
exception when others then
  raise warning 'mail failed: %', sqlerrm;   -- მეილის შეცდომამ დავალების შენახვა არ უნდა შეაჩეროს
end $$;

create or replace function private.tasks_mail() returns trigger
language plpgsql security definer set search_path = private, public as $$
declare actor text := public.me(); base jsonb;
begin
  if auth.uid() is null then return null; end if;   -- SQL Editor-იდან ჩასმაზე მეილი არ მიდის
  base := jsonb_build_object('title', new.title, 'body', new.details, 'project', new.project, 'type', new.type,
                             'due', new.due, 'due_time', new.due_time, 'urgent', new.status = 'urgent');
  if (tg_op = 'INSERT' or new.assignee is distinct from old.assignee) and new.assignee <> actor then
    perform private.send_mail(base || jsonb_build_object('kind', 'new', 'to', new.assignee,
      'from_name', (select name from public.profiles where email = actor)));
  elsif tg_op = 'UPDATE' and new.status = 'done' and old.status <> 'done' and new.created_by <> actor then
    perform private.send_mail(base || jsonb_build_object('kind', 'done', 'to', new.created_by, 'body', '',
      'from_name', (select name from public.profiles where email = actor)));
  end if;
  return null;
end $$;

drop trigger if exists tasks_mail on public.tasks;
create trigger tasks_mail after insert or update of assignee, status on public.tasks
  for each row execute function private.tasks_mail();
