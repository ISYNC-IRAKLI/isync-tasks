// Miro-ს დაფები: პროექტს თავისი დაფა აქვს, დავალებას შეიძლება ზუსტი ადგილიც ჰქონდეს დაფაზე.
import { useState } from 'react'
import { ExternalLink, Pencil, Plus } from 'lucide-react'

// იღებს მხოლოდ miro.com-ის ბმულს; სხვას null-ს უბრუნებს
export function miroUrl(text) {
  const s = String(text || '').trim()
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s)
    if (!/^(www\.)?miro\.com$/i.test(u.hostname) || u.pathname.length < 2 || u.username || u.port) return null
    u.protocol = 'https:'
    return u.href.length <= 1000 ? u.href : null
  } catch { return null }
}

// onSave(url | null) აგზავნის ბაზაში; ცარიელი ველი ბმულს ხსნის
export function MiroForm({ value, onSave, onCancel, label }) {
  const [v, setV] = useState(value || '')
  const [bad, setBad] = useState(false)
  const submit = (e) => {
    e.preventDefault(); e.stopPropagation()
    if (!v.trim()) return onSave(null)
    const url = miroUrl(v)
    url ? onSave(url) : setBad(true)
  }
  return (
    <form onSubmit={submit} className="mt-3 space-y-2" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onCancel() } }}>
      <input autoFocus value={v} onChange={(e) => { setV(e.target.value); setBad(false) }} aria-label={label} aria-invalid={bad} placeholder="https://miro.com/app/board/…" className="field text-[13px]" />
      {bad && <p role="alert" className="text-[12px] text-danger">ეს Miro-ს ბმული არ არის. დაფაზე დააჭირე Share → Copy link და აქ ჩასვი.</p>}
      <div className="flex gap-2">
        <button className="btn-primary h-8 px-3 text-[12px]">შენახვა</button>
        <button type="button" onClick={onCancel} className="btn-ghost h-8">გაუქმება</button>
      </div>
    </form>
  )
}

export function TaskMiro({ task, board, canEdit, onUpdate }) {
  const [editing, setEditing] = useState(false)
  const url = miroUrl(task.miro) || miroUrl(board)
  if (!url && !canEdit) return null
  if (editing) return <MiroForm label="დავალების Miro-ს ბმული" value={task.miro} onCancel={() => setEditing(false)} onSave={(miro) => { setEditing(false); if (miro !== (task.miro || null)) onUpdate(task.id, { miro }) }} />
  return (
    <div className="mt-4 flex items-center gap-1">
      {url && <a href={url} target="_blank" rel="noreferrer" className="btn" title={task.miro ? 'ამ დავალების ადგილი დაფაზე' : `${task.project}: პროექტის დაფა`}><ExternalLink size={14} /> Miro</a>}
      {canEdit && (url
        ? <button onClick={() => setEditing(true)} aria-label="დავალების Miro-ს ბმულის შეცვლა" title="ამ დავალებას საკუთარი ბმული მიაბი" className="grid h-9 w-9 place-items-center rounded-full text-mute hover:bg-soft hover:text-ink"><Pencil size={13} /></button>
        : <button onClick={() => setEditing(true)} className="btn-ghost h-8 px-2"><Plus size={14} /> Miro-ს ბმული</button>)}
    </div>
  )
}
