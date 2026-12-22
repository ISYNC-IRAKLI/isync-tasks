// ISBot-თან მიმოწერა. ისტორია მხოლოდ მეხსიერებაშია: აპის დახურვისას იშლება.
import { useEffect, useRef, useState } from 'react'
import { ArrowUp, X } from 'lucide-react'
import { api, niceError } from './api.js'

const MAX_LEN = 2000
const STARTERS = ['დღეს რა მაქვს გასაკეთებელი?', 'რა მაქვს ვადაგასული?', 'რით დავიწყო?']

// ყოველთვის ჩატვირთულია და მხოლოდ იმალება, რომ დახურვისას მიმოწერა და მოლოდინში მყოფი პასუხი არ დაიკარგოს
export default function ISBotChat({ open, onMood, onClose }) {
  const [messages, setMessages] = useState([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const list = useRef(null), input = useRef(null)

  useEffect(() => { if (open && !busy) input.current?.focus() }, [open, busy])
  useEffect(() => { const el = list.current; if (el) el.scrollTop = el.scrollHeight }, [messages, busy, error, open])
  useEffect(() => { const el = input.current; if (el) { el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 120) + 'px' } }, [text, open])

  const send = async (raw) => {
    const body = raw.trim(); if (!body || busy) return
    const next = [...messages, { role: 'user', content: body }]
    setMessages(next); setText(''); setError(null); setBusy(true); onMood('thinking')
    try {
      const reply = await api.chat(next)
      setMessages([...next, { role: 'assistant', content: reply }]); onMood('happy')
    } catch (e) {
      // უპასუხოდ დარჩენილი კითხვა ველში ბრუნდება, რომ ხელახლა აკრეფა არ დასჭირდეს
      setMessages(messages); onMood('sad')
      setText(body); setError(niceError(e))
    } finally { setBusy(false) }
  }

  if (!open) return null
  return (
    <section role="dialog" aria-label="ISBot-თან ჩათი"
      onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }}
      className="fixed bottom-[104px] right-7 z-[81] flex h-[min(520px,calc(100vh-128px))] w-[360px] animate-fadeUp flex-col rounded-2xl border border-line bg-white shadow-pop">
      <header className="flex items-center justify-between border-b border-line py-2 pl-4 pr-2">
        <span className="font-logo text-[15px]">ISBot</span>
        <button onClick={onClose} aria-label="ჩათის დახურვა" className="grid h-9 w-9 place-items-center rounded-full text-mute hover:bg-soft hover:text-ink"><X size={16} /></button>
      </header>

      <div ref={list} role="log" aria-live="polite" className="flex-1 space-y-2.5 overflow-y-auto px-4 py-4">
        {!messages.length && (
          <div>
            <p className="text-[14px] leading-snug">გამარჯობა! მკითხე შენს დავალებებზე, ვადებზე ან გუნდის საქმეებზე.</p>
            <div className="mt-3 flex flex-col items-start gap-1.5">
              {STARTERS.map((s) => <button key={s} disabled={busy} onClick={() => send(s)} className="btn">{s}</button>)}
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`w-fit max-w-[88%] select-text whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-[14px] leading-snug ${m.role === 'user' ? 'ml-auto rounded-br-md bg-ink text-white' : 'rounded-bl-md bg-soft'}`}>{m.content}</div>
        ))}
        {busy && <p className="text-[13px] text-mute">ISBot ფიქრობს…</p>}
        {error && <p role="alert" className="text-[13px] text-danger">{error}</p>}
      </div>

      <form onSubmit={(e) => { e.preventDefault(); send(text) }} className="flex items-end gap-2 border-t border-line p-3">
        <textarea ref={input} rows={1} value={text} maxLength={MAX_LEN} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(text) } }}
          placeholder="მისწერე ISBot-ს…" aria-label="შეტყობინება"
          className="min-h-[40px] flex-1 resize-none rounded-2xl border border-line px-3.5 py-2 text-[14px] leading-[22px] placeholder:text-mute focus:border-ink" />
        <button type="submit" disabled={busy || !text.trim()} aria-label="გაგზავნა" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink text-white hover:bg-black disabled:opacity-30"><ArrowUp size={18} /></button>
      </form>
    </section>
  )
}
