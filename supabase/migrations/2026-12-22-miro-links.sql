-- Miro-ს ბმულები: პროექტის დაფა და ცალკეული დავალების ადგილი დაფაზე.
-- გაუშვი ერთხელ: Supabase → SQL Editor. თავიდან გაშვებაც უსაფრთხოა.
-- მხოლოდ miro.com: აპი ბმულს ბრაუზერში ხსნის, სხვა მისამართი აქ ვერ უნდა მოხვდეს.
alter table public.lists add column if not exists url text
  check (url ~ '^https://(www\.)?miro\.com/[^[:space:]]+$' and length(url) <= 1000);
alter table public.tasks add column if not exists miro text
  check (miro ~ '^https://(www\.)?miro\.com/[^[:space:]]+$' and length(miro) <= 1000);
