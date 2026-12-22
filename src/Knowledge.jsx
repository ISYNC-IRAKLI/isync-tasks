// ადმინის გვერდი: ISBot-ის ცოდნის ბაზა. აქ დასტურდება ნაპოვნი პასუხები და იწერება ISYNC-ის წესები.
import { useCallback, useEffect, useState } from 'react'
import { Check, Pencil, Plus, Trash2 } from 'lucide-react'
import { api, niceError } from './api.js'
import { sourceLabel, webSources } from './ISBotChat.jsx'
import { fmtDay, todayKey } from './lib.js'

const expired = (k) => !!k.expires && k.expires < todayKey()

function Editor({ row, onSave, onCancel }) {
  const [question, setQuestion] = useState(row?.question || '')
  const [answer, setAnswer] = useState(row?.answer || '')
  const [busy, setBusy] = useState(false)
  const save = async (e) => { e.preventDefault(); setBusy(true); await onSave({ question: question.trim(), answer: answer.trim() }); setBusy(false) }
  return (
    <form onSubmit={save} className="space-y-3 rounded-2xl border border-line p-4">
      <input autoFocus required maxLength={300} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="თემა ან კითხვა, მაგ.: როგორ ვარქმევთ ნახაზების ფაილებს?" aria-label="თემა ან კითხვა" className="field" />
      <textarea required maxLength={4000} rows={5} value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="პასუხი ან წესი" aria-label="პასუხი" className="w-full resize-y rounded-xl border border-line px-3.5 py-2.5 text-[14px] leading-relaxed focus:border-ink" />
      <div className="flex gap-2">
        <button disabled={busy || !question.trim() || !answer.trim()} className="pill-solid disabled:opacity-50">შენახვა</button>
        <button type="button" onClick={onCancel} className="btn-ghost h-9 px-3">გაუქმება</button>
      </div>
    </form>
  )
}

export default function Knowledge({ nameOf, toast }) {
  const [rows, setRows] = useState(null)
  const [editing, setEditing] = useState(null) // 'new' ან ჩანაწერის id
  const [deleting, setDeleting] = useState(null)
  const load = useCallback(async () => { try { setRows(await api.knowledge()) } catch (e) { setRows([]); toast(niceError(e), 'alert') } }, [toast])
  useEffect(() => { load() }, []) // eslint-disable-line
  const run = async (job, done) => { try { await job(); toast(done); setEditing(null); setDeleting(null); await load() } catch (e) { toast(niceError(e), 'alert') } }

  const list = [...(rows || [])].sort((a, b) => a.checked - b.checked || b.created_at.localeCompare(a.created_at))
  const waiting = list.filter((k) => !k.checked && !expired(k)).length
  return (
    <section className="mt-14">
      <div className="flex items-end justify-between gap-6">
        <div>
          <div className="label">ISBot-ის ცოდნის ბაზა{waiting ? ` · ${waiting} შესამოწმებელი` : ''}</div>
          <p className="mt-1.5 text-[12px] text-mute">ერთხელ მოძებნილი პასუხები და ISYNC-ის წესები. აქედან ბოტი მთელ გუნდს პასუხობს, ამიტომ კონფიდენციალური არაფერი ჩაწერო.</p>
        </div>
        <button className="pill shrink-0" onClick={() => setEditing('new')}><Plus size={14} /> წესის დამატება</button>
      </div>
      {editing === 'new' && <div className="mt-4"><Editor onCancel={() => setEditing(null)} onSave={(v) => run(() => api.addKnowledge({ ...v, checked: true }), 'დაემატა')} /></div>}
      {rows && !rows.length && editing !== 'new' && <p className="mt-4 text-[13px] text-mute">ჯერ ცარიელია.</p>}
      <ul className="mt-4 border-t border-line">
        {list.map((k) => (
          <li key={k.id} className="border-b border-line py-4">
            {editing === k.id ? <Editor row={k} onCancel={() => setEditing(null)} onSave={(v) => run(() => api.updateKnowledge(k.id, { ...v, checked: true }), 'შენახულია')} /> : (<>
              <div className="flex items-start justify-between gap-4">
                <div className="text-[15px]">{k.question}</div>
                <span className={`shrink-0 rounded-full px-3 py-1 text-[12px] ${expired(k) ? 'bg-soft text-mute' : k.checked ? 'bg-[#ecf8f0] text-[#13803b]' : 'bg-[#fff4e5] text-[#a35a00]'}`}>{expired(k) ? 'ვადა გავიდა' : k.checked ? 'დადასტურებული' : 'შეუმოწმებელი'}</span>
              </div>
              <p className="mt-1.5 whitespace-pre-wrap break-words text-[13px] leading-relaxed text-sub">{k.answer}</p>
              {webSources(k.sources).map((s) => <a key={s.url} href={s.url} target="_blank" rel="noreferrer" className="mt-1 block truncate text-[12px] text-mute underline hover:text-ink">{sourceLabel(s)}</a>)}
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px] text-mute">
                <span className="mr-auto">{nameOf(k.created_by)} · {fmtDay(k.created_at.slice(0, 10))}{k.expires ? ` · ვადა ${fmtDay(k.expires)}` : ''}</span>
                {!k.checked && !expired(k) && <button className="btn h-8 px-3" onClick={() => run(() => api.updateKnowledge(k.id, { checked: true }), 'დადასტურდა')}><Check size={13} /> დადასტურება</button>}
                <button className="btn-ghost h-8 px-2" onClick={() => setEditing(k.id)}><Pencil size={13} /> შესწორება</button>
                {deleting === k.id
                  ? <button className="btn-ghost h-8 px-2 !text-danger" onClick={() => run(() => api.deleteKnowledge(k.id), 'წაიშალა')}>ნამდვილად წაიშალოს?</button>
                  : <button className="btn-ghost h-8 px-2 hover:!text-danger" onClick={() => setDeleting(k.id)}><Trash2 size={13} /> წაშლა</button>}
              </div>
            </>)}
          </li>
        ))}
      </ul>
    </section>
  )
}
