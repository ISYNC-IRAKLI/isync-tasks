// ISYNC Tasks — მეილით შეტყობინებები.
// Supabase ახალ დავალებაზე ამ სკრიპტს მიმართავს, სკრიპტი კი მეილს შენი Google ანგარიშიდან აგზავნის.
// SECRET უნდა ემთხვეოდეს Supabase-ში private.settings ცხრილის mail_secret-ს.
const SECRET = '__SECRET__';

function doPost(e) {
  let d;
  try { d = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, error: 'bad json' }); }
  if (d.secret !== SECRET) return out_({ ok: false, error: 'forbidden' });
  if (!d.to) return out_({ ok: false, error: 'no recipient' });
  MailApp.sendEmail({ to: d.to, subject: subject_(d), htmlBody: html_(d), name: 'ISYNC Tasks' });
  return out_({ ok: true });
}

function subject_(d) {
  if (d.kind === 'comment') return 'ახალი კომენტარი: ' + d.title;
  if (d.kind === 'done') return 'შესრულდა: ' + d.title;
  return (d.urgent ? '🔴 სასწრაფო დავალება: ' : 'ახალი დავალება: ') + d.title;
}

function esc_(s) { return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

function row_(k, v) { return v ? '<tr><td style="padding:4px 16px 4px 0;color:#888">' + k + '</td><td style="padding:4px 0">' + esc_(v) + '</td></tr>' : ''; }

function html_(d) {
  const head = d.kind === 'comment' ? esc_(d.from_name) + ' დაწერა კომენტარი'
    : d.kind === 'done' ? esc_(d.from_name) + ' შეასრულა დავალება'
    : esc_(d.from_name) + ' დაგავალა';
  const due = d.due ? d.due + (d.due_time ? ', ' + String(d.due_time).slice(0, 5) : '') : '';
  return '<div style="font-family:Arial,sans-serif;color:#111;max-width:560px">'
    + '<div style="font-size:22px;font-weight:700;margin-bottom:24px">ISYNC.</div>'
    + '<div style="color:#888;font-size:13px">' + head + '</div>'
    + '<div style="font-size:22px;margin:6px 0 16px">' + esc_(d.title) + '</div>'
    + (d.body ? '<div style="background:#f4f4f4;border-radius:12px;padding:12px 14px;margin-bottom:16px;white-space:pre-wrap">' + esc_(d.body) + '</div>' : '')
    + '<table style="font-size:14px;border-collapse:collapse">' + row_('პროექტი', d.project) + row_('ტიპი', d.type) + row_('ვადა', due) + '</table>'
    + '<div style="margin-top:24px;color:#888;font-size:12px">გახსენი ISYNC Tasks აპი დეტალებისთვის.</div></div>';
}

function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

// ერთხელ გაუშვი რედაქტორიდან, რომ Google-მა მეილის გაგზავნის უფლება მოგთხოვოს.
function authorize() { MailApp.getRemainingDailyQuota(); }
