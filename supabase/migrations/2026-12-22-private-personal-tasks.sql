-- პირადი დავალებები (created_by = assignee) მხოლოდ პატრონს უჩანს, ადმინებსაც კი არა.
drop policy if exists tasks_read   on public.tasks;
drop policy if exists tasks_update on public.tasks;
drop policy if exists tasks_delete on public.tasks;
create policy tasks_read on public.tasks for select to authenticated
  using (public.is_active_member() and (assignee = public.me() or created_by = public.me() or (public.is_admin() and assignee is distinct from created_by)));
create policy tasks_update on public.tasks for update to authenticated
  using (public.is_active_member() and (assignee = public.me() or created_by = public.me() or (public.is_admin() and assignee is distinct from created_by)));
create policy tasks_delete on public.tasks for delete to authenticated
  using (created_by = public.me() or (public.is_admin() and assignee is distinct from created_by));
