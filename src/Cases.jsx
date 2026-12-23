// „გამოცდილება“: გუნდის გადაჭრილი პრობლემები. ბარათს ISBot ადგენს იმით, რასაც ჩათში მოუყვებიან (დემოში დავალებებიდანაც),
// ადმინი ადასტურებს; მანამდე ბარათს მხოლოდ ადმინი და ის ხედავს, ვის საქმესაც ეხება.
import { useCallback, useEffect, useState } from 'react'
import { Check, Pencil, Search, Send, Sparkles, Trash2, X } from 'lucide-react'
import { api, niceError } from './api.js'
import { fmtDay } from './lib.js'

const FIELDS = [['problem', 'პრობლემა', 2, 300], ['law', 'კანონი ამბობს', 2, 2000], ['solution', 'ჩვენ ასე ვიყენებთ', 3, 4000], ['why', 'რატომ მუშაობს', 2, 2000], ['caution', 'ფრთხილად', 2, 2000]]

function Editor({ row, onSave, onCancel }) {
  const [v, setV] = useState(() => Object.fromEntries(FIELDS.map(([k]) => [k, row[k] || ''])))
  const ok = v.problem.trim() && v.solution.trim()
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (ok) onSave(v) }} className="space-y-3">
      {FIELDS.map(([k, label, rows, max]) => (
        <label key={k} className="block text-[12px] text-mute">{label}
          <textarea rows={rows} maxLength={max} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} className="mt-1 w-full resize-y rounded-xl border border-line px-3.5 py-2.5 text-[14px] leading-relaxed text-ink focus:border-ink" />
        </label>
      ))}
      <div className="flex gap-2"><button disabled={!ok} className="btn-primary">შენახვა</button><button type="button" onClick={onCancel} className="btn-ghost">გაუქმება</button></div>
    </form>
  )
}

export default function Cases({ ctx, toast }) {
  const [rows, setRows] = useState(null)
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [busy, setBusy] = useState(false)
  const load = useCallback(async () => { try { setRows(await api.cases()) } catch (e) { setRows([]); toast(niceError(e), 'alert') } }, [toast])
  useEffect(() => { load() }, [load])
  const run = async (job, done) => { try { await job(); toast(done); setEditing(null); setDeleting(null); await load() } catch (e) { toast(niceError(e), 'alert') } }
  const learn = async () => { setBusy(true); try { const n = await api.learn(); toast(n ? `ნაპოვნია ახალი შემთხვევა: ${n}` : 'ახალი არაფერი იპოვა'); await load() } catch (e) { toast(niceError(e), 'alert') } finally { setBusy(false) } }

  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const list = (rows || [])
    .filter((c) => { const text = [c.problem, c.law, c.solution, c.why, c.caution, c.project, ctx.nameOf(c.expert)].join(' ').toLowerCase(); return words.every((w) => text.includes(w)) })
    .sort((a, b) => a.checked - b.checked || b.created_at.localeCompare(a.created_at))
  return (
    <div className="mx-auto max-w-[760px] px-10 pb-24 pt-12">
      <div className="flex items-end justify-between gap-6">
        <div>
          <h1 className="text-[40px] font-medium leading-[1.1] tracking-[-0.03em]">გამოცდილება</h1>
          <p className="mt-2 text-[14px] text-sub">ჩვენი ხერხები და პრობლემები, რომლებიც უკვე გადავჭერით. ახალი ISBot-ს მოუყევი ჩათში.</p>
        </div>
        {ctx.isAdmin && api.learn && <button onClick={learn} disabled={busy} className="btn shrink-0"><Sparkles size={14} /> {busy ? 'ვეძებ…' : 'ახლავე ამოკრიბე'}</button>}
      </div>
      <label className="mt-8 flex h-12 items-center gap-3 rounded-2xl border border-line px-4 focus-within:border-ink">
        <Search size={16} className="text-mute" /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="რა პრობლემა გაქვს?" aria-label="ძებნა გამოცდილებაში" className="flex-1 bg-transparent text-[15px]" />
      </label>
      {rows && !list.length && <p className="mt-6 text-[14px] text-mute">{query ? 'ასეთი შემთხვევა ჯერ არ გვქონია.' : 'ჯერ ცარიელია.'}</p>}
      <ul className="mt-6 space-y-3">
        {list.map((c) => {
          const mine = c.expert === ctx.meEmail
          return (
            <li key={c.id} className="rounded-2xl border border-line p-5">
              {editing === c.id ? <Editor row={c} onCancel={() => setEditing(null)} onSave={(v) => run(() => api.updateCase(c.id, { ...v, checked: ctx.isAdmin }), ctx.isAdmin ? 'შენახულია' : 'შენახულია. ადმინი დაადასტურებს')} /> : (<>
                <div className="flex items-start justify-between gap-4">
                  <h2 className="text-[17px] font-medium leading-snug">{c.problem}</h2>
                  {!c.checked && <span className="shrink-0 rounded-full bg-[#fff4e5] px-3 py-1 text-[12px] text-[#a35a00]">შესამოწმებელი</span>}
                </div>
                {FIELDS.slice(1).filter(([k]) => c[k]).map(([k, label]) => (
                  <p key={k} className={`mt-3 whitespace-pre-wrap leading-relaxed ${k === 'solution' ? 'text-[15px]' : 'text-[13px] text-sub'}`}><span className="block text-[12px] text-mute">{label}</span>{c[k]}</p>
                ))}
                <div className="mt-4 flex flex-wrap items-center gap-2 text-[12px] text-mute">
                  <span className="mr-auto">{[c.project, `მეტი იცის: ${ctx.nameOf(c.expert)}`, fmtDay(c.created_at.slice(0, 10))].filter(Boolean).join(' · ')}</span>
                  {ctx.isAdmin && !c.checked && <button className="btn h-8 px-3" onClick={() => run(() => api.updateCase(c.id, { checked: true }), 'დადასტურდა, უკვე მთელი გუნდი ხედავს')}><Check size={13} /> დადასტურება</button>}
                  {(ctx.isAdmin || mine) && <button className="btn-ghost h-8 px-2" onClick={() => setEditing(c.id)}><Pencil size={13} /> შესწორება</button>}
                  {ctx.isAdmin && (deleting === c.id
                    ? <button className="btn-ghost h-8 px-2 !text-danger" onClick={() => run(() => api.deleteCase(c.id), 'წაიშალა')}>ნამდვილად წაიშალოს?</button>
                    : <button className="btn-ghost h-8 px-2 hover:!text-danger" onClick={() => setDeleting(c.id)}><Trash2 size={13} /> წაშლა</button>)}
                </div>
              </>)}
            </li>
          )
        })}
      </ul>
      <p className="mt-6 text-[12px] leading-relaxed text-mute">{api.learn ? 'ISBot ბარათებს მხოლოდ სამუშაო დავალებებიდან და მათი კომენტარებიდან კრებს. საკუთარ თავზე დაწერილ დავალებებს არ კითხულობს და ადამიანებს არ აფასებს.' : 'აქ მხოლოდ ის ხვდება, რაც ISBot-ს თავად მოუყევი. ადმინის დადასტურებამდე ბარათს მხოლოდ შენ და ადმინი ხედავთ.'}</p>
    </div>
  )
}

// რთული დავალება ახსნის გარეშე დაიხურა: ერთი კითხვა, კვირაში მაქსიმუმ ერთხელ. პასუხი დავალების კომენტარია.
export function AskHow({ task, onSend, onClose }) {
  const [v, setV] = useState('')
  const send = (e) => { e.preventDefault(); if (v.trim()) onSend(v.trim()) }
  return (
    <form onSubmit={send} aria-label="როგორ მოაგვარე?" className="fixed bottom-[104px] right-7 z-[80] w-[340px] animate-fadeUp rounded-2xl border border-line bg-white p-4 shadow-pop">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[14px] leading-snug">„{task.title}“ რთული გამოდგა. რა უშლიდა ხელს და როგორ მოაგვარე?</p>
        <button type="button" onClick={onClose} aria-label="არ მინდა" className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-mute hover:bg-soft hover:text-ink"><X size={14} /></button>
      </div>
      <textarea autoFocus rows={3} maxLength={2000} value={v} onChange={(e) => setV(e.target.value)} aria-label="შენი პასუხი" placeholder="ორი წინადადებაც კმარა" className="mt-3 w-full resize-none rounded-xl border border-line px-3 py-2 text-[14px] focus:border-ink" />
      <div className="mt-2 flex items-center justify-between gap-3">
        <span className="text-[12px] text-mute">დავალების კომენტარად დაიწერება</span>
        <button disabled={!v.trim()} className="btn-primary h-8 px-3 text-[12px]"><Send size={12} /> გაგზავნა</button>
      </div>
    </form>
  )
}
