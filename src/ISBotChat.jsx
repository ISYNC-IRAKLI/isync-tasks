// ISBot-თან მიმოწერა. ისტორია მხოლოდ მეხსიერებაშია: აპის დახურვისას იშლება.
import { useEffect, useRef, useState } from 'react'
import { ArrowUp, Check, Maximize2, Minimize2, X } from 'lucide-react'
import { api, niceError } from './api.js'
import { relDue, hm, fmtDay } from './lib.js'

const MAX_LEN = 2000
const FATE = { new: 'ჯერ არ შექმნილა', saving: 'იქმნება', done: 'შეიქმნა', dropped: 'მომხმარებელმა უარყო' }
const dueText = (t) => (t.due ? relDue(t.due) + (t.due_time ? ' ' + hm(t.due_time) : '') : 'ვადის გარეშე')

// ბარათი ან ახალი დავალებაა, ან არსებულის ცვლილება (მაშინ id და patch აქვს)
const isDone = (d) => d.patch?.status === 'done'
const FATE_CHANGE = { new: 'ჯერ არ დადასტურებულა', saving: 'სრულდება', done: 'შესრულდა', dropped: 'მომხმარებელმა უარყო' }
const cardText = (d, nameOf) => (d.id
  ? `[ბარათი: „${d.title}“, ${isDone(d) ? 'დასრულებულად მონიშვნა' : `ვადის გადატანა: ${d.patch.due}${d.patch.due_time ? ' ' + d.patch.due_time : ''}`}. ${FATE_CHANGE[d.state]}]`
  : `[ბარათი: „${d.title}“, ${nameOf(d.assignee)}, ${d.project || 'პროექტის გარეშე'}, ${d.due || 'ვადის გარეშე'}${d.due_time ? ' ' + d.due_time : ''}. ${FATE[d.state]}]`)

// ქართულ დომენს ბრაუზერი „xn--…“ სახით აბრუნებს, ამიტომ იქ მხოლოდ სათაური იწერება
export const webSources = (v) => (Array.isArray(v) ? v : []).filter((s) => /^https?:\/\//.test(s?.url || ''))
export const sourceLabel = ({ url, title }) => { const host = new URL(url).hostname.replace(/^www\./, ''); return host.includes('xn--') ? title : `${host}: ${title}` }

// ბოტმა რომ იცოდეს, რა შესთავაზა და რა გახდა, ბარათები ისტორიაში ტექსტად მიჰყვება
const forBot = (nameOf) => ({ role, content, drafts = [] }) => ({
  role, content: [content, ...drafts.map((d) => cardText(d, nameOf))].join('\n').slice(0, 8000),
})

function DraftCard({ draft, nameOf, onCreate, onDrop }) {
  const { state } = draft, change = !!draft.id
  const [verb, doing, finished] = !change ? ['შექმნა', 'იქმნება…', 'შეიქმნა'] : isDone(draft) ? ['დასრულება', 'ინახება…', 'დასრულდა'] : ['გადატანა', 'ინახება…', 'ვადა შეიცვალა']
  const meta = change ? [nameOf(draft.assignee), isDone(draft) ? 'დასრულებულად მოინიშნება' : `${dueText(draft.was)} → ${dueText(draft.patch)}`].join(' · ') : [nameOf(draft.assignee), dueText(draft), draft.project, draft.type].filter(Boolean).join(' · ')
  return (
    <div className={`rounded-2xl border border-line p-3.5 ${state === 'dropped' ? 'opacity-50' : ''}`}>
      <p className="break-words text-[14px] font-medium leading-snug">{draft.title}</p>
      {draft.details && <p className="mt-1 whitespace-pre-wrap break-words text-[13px] leading-snug text-sub">{draft.details}</p>}
      <p className="mt-1.5 text-[12px] text-mute">{draft.status === 'urgent' && <span className="font-medium text-danger">სასწრაფო · </span>}{meta}</p>
      {state === 'done' ? <p role="status" className="mt-2.5 flex items-center gap-1.5 text-[13px] font-medium text-[#15803D]"><Check size={14} /> {finished}</p>
        : state === 'dropped' ? <p className="mt-2.5 text-[13px] text-mute">გაუქმდა</p>
        : (
          <div className="mt-3 flex gap-1.5">
            <button disabled={state === 'saving'} onClick={onCreate} className="btn-primary">{state === 'saving' ? doing : verb}</button>
            <button disabled={state === 'saving'} onClick={onDrop} className="btn-ghost">არ მინდა</button>
          </div>
        )}
    </div>
  )
}

const STARTERS = ['დღეს რა მაქვს გასაკეთებელი?', 'რა მაქვს ვადაგასული?']

// ყოველთვის ჩატვირთულია და მხოლოდ იმალება, რომ დახურვისას მიმოწერა და მოლოდინში მყოფი პასუხი არ დაიკარგოს
export default function ISBotChat({ open, brief, onMood, onClose, nameOf, onCreate, onChange }) {
  const [messages, setMessages] = useState([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [big, setBig] = useState(false) // მთელ ეკრანზე
  const list = useRef(null), input = useRef(null), creating = useRef(new Set())

  useEffect(() => { if (brief) setMessages((now) => [...now, { role: 'assistant', content: brief.text }]) }, [brief]) // დილის შეჯამება
  useEffect(() => { if (open && !busy) input.current?.focus() }, [open, busy])
  useEffect(() => { const el = list.current; if (el) el.scrollTop = el.scrollHeight }, [messages, busy, error, open, big])
  useEffect(() => { const el = input.current; if (el) { el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 120) + 'px' } }, [text, open, big])

  const send = async (raw) => {
    const body = raw.trim(); if (!body || busy) return
    const next = [...messages, { role: 'user', content: body }]
    setMessages(next); setText(''); setError(null); setBusy(true); onMood('thinking')
    try {
      const { reply, drafts, sources = [], base } = await api.chat(next.map(forBot(nameOf)))
      setMessages((now) => [...now, { role: 'assistant', content: reply, sources: webSources(sources), base, drafts: drafts.map((d) => ({ ...d, state: 'new' })) }]); onMood('happy')
    } catch (e) {
      // უპასუხოდ დარჩენილი კითხვა ველში ბრუნდება, რომ ხელახლა აკრეფა არ დასჭირდეს
      setMessages((now) => now.slice(0, -1)); onMood('sad')
      setText(body); setError(niceError(e))
    } finally { setBusy(false) }
  }

  const setDraft = (mi, di, state) => setMessages((now) => now.map((m, i) => (i !== mi ? m : { ...m, drafts: m.drafts.map((d, j) => (j === di ? { ...d, state } : d)) })))
  const createDraft = async (mi, di) => {
    const { state, ...task } = messages[mi].drafts[di]
    const key = `${mi}-${di}`
    if (state !== 'new' || creating.current.has(key)) return // სწრაფმა ორმაგმა დაჭერამ ორი დავალება არ უნდა შექმნას
    creating.current.add(key); setDraft(mi, di, 'saving')
    const ok = await (task.id ? onChange(task.id, task.patch) : onCreate(task))
    creating.current.delete(key)
    setDraft(mi, di, ok ? 'done' : 'new'); onMood(ok ? 'happy' : 'sad')
  }

  if (!open) return null
  const side = big ? 'px-[max(1rem,calc(50%-380px))]' : 'px-4' // დიდ ფანჯარაში ტექსტი შუაში, წასაკითხი სიგანით
  return (
    <section role="dialog" aria-label="ISBot-თან ჩათი"
      onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); big ? setBig(false) : onClose() } }}
      className={`fixed z-[81] flex flex-col bg-white ${big ? 'inset-0' : 'bottom-[104px] right-7 h-[min(520px,calc(100vh-128px))] w-[360px] animate-fadeUp rounded-2xl border border-line shadow-pop'}`}>
      <header onDoubleClick={(e) => { if (!e.target.closest('button')) setBig(!big) }} className="flex select-none items-center justify-between border-b border-line py-2 pl-4 pr-2">
        <span className="font-logo text-[15px]">ISBot</span>
        <div className="flex">
          <button onClick={() => { setBig(!big); input.current?.focus() }} aria-label={big ? 'ჩათის დაპატარავება' : 'ჩათი მთელ ეკრანზე'} title={big ? 'დაპატარავება' : 'მთელ ეკრანზე'} className="grid h-9 w-9 place-items-center rounded-full text-mute hover:bg-soft hover:text-ink">{big ? <Minimize2 size={15} /> : <Maximize2 size={15} />}</button>
          <button onClick={onClose} aria-label="ჩათის დახურვა" title="დახურვა" className="grid h-9 w-9 place-items-center rounded-full text-mute hover:bg-soft hover:text-ink"><X size={16} /></button>
        </div>
      </header>

      <div ref={list} role="log" aria-live="polite" className={`flex-1 space-y-2.5 overflow-y-auto py-4 ${side}`}>
        {!messages.length && (
          <div>
            <p className="text-[14px] leading-snug">გამარჯობა! მკითხე დავალებებზე ან მომწერე, რა ჩავინიშნო და ვის დავავალო.</p>
            <div className="mt-3 flex flex-col items-start gap-1.5">
              {STARTERS.map((s) => <button key={s} disabled={busy} onClick={() => send(s)} className="btn">{s}</button>)}
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className="space-y-2">
            <div className={`w-fit max-w-[88%] select-text whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-[14px] leading-snug ${m.role === 'user' ? 'ml-auto rounded-br-md bg-ink text-white' : 'rounded-bl-md bg-soft'}`}>{m.content}</div>
            {m.base && <p className="px-1 text-[12px] text-mute">{m.base.ours ? 'ჩვენი გამოცდილებიდან' : 'ცოდნის ბაზიდან'}, {fmtDay(m.base.saved)} · {m.base.checked ? 'დადასტურებული' : <span className="text-[#a35a00]">ჯერ შეუმოწმებელი</span>}</p>}
            {m.sources?.length > 0 && (
              <div className="flex max-w-[88%] flex-col gap-0.5 px-1 text-[12px] text-mute">
                {m.sources.map((s) => <a key={s.url} href={s.url} target="_blank" rel="noreferrer" title={s.title} className="truncate underline hover:text-ink">{sourceLabel(s)}</a>)}
              </div>
            )}
            {m.drafts?.map((d, j) => <DraftCard key={j} draft={d} nameOf={nameOf} onCreate={() => createDraft(i, j)} onDrop={() => setDraft(i, j, 'dropped')} />)}
          </div>
        ))}
        {busy && <p className="text-[13px] text-mute">ISBot ფიქრობს…</p>}
        {error && <p role="alert" className="text-[13px] text-danger">{error}</p>}
      </div>

      <form onSubmit={(e) => { e.preventDefault(); send(text) }} className={`flex items-end gap-2 border-t border-line py-3 ${big ? side : 'px-3'}`}>
        <textarea ref={input} rows={1} value={text} maxLength={MAX_LEN} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(text) } }}
          placeholder="მისწერე ISBot-ს…" aria-label="შეტყობინება"
          className="min-h-[40px] flex-1 resize-none rounded-2xl border border-line px-3.5 py-2 text-[14px] leading-[22px] placeholder:text-mute focus:border-ink" />
        <button type="submit" disabled={busy || !text.trim()} aria-label="გაგზავნა" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink text-white hover:bg-black disabled:opacity-30"><ArrowUp size={18} /></button>
      </form>
    </section>
  )
}
