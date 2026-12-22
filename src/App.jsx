import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Plus, X, Check, Clock, MessageSquare, Trash2, Settings, Search, Send, AlertTriangle, LogOut, KeyRound, Users,
  Inbox, ArrowUpRight, LayoutList, ChevronDown, Bell, RefreshCw, UserPlus, Loader2, CalendarDays, FolderOpen, Tag, User, Eye, EyeOff, SlidersHorizontal, ArrowRight, ArrowDownLeft, ArrowLeft, Pencil, ChevronRight, RotateCcw, GripVertical, Lightbulb,
} from 'lucide-react'
import { api, isDemo, niceError } from './api.js'
import Cases, { AskHow } from './Cases.jsx'
import { MiroForm, TaskMiro, miroUrl } from './Miro.jsx'
import Knowledge from './Knowledge.jsx'
import ISBot, { botSay, ISBotGallery } from './ISBot.jsx'
const botDemo = () => { const m = /[?&]bot=(\w+)/.exec(location.search); return isDemo && m ? { mood: m[1], msg: null } : null }
import {
  STATUSES, STATUS_ORDER, OPEN, BUCKETS, WEEKDAYS, bucketOf, sortTasks, isOverdue, deadlineOf, todayKey, addDays, relDue, fmtDay,
  fmtStamp, nowHM, hm, initials,
} from './lib.js'

const desktop = typeof window !== 'undefined' ? window.desktop : undefined
const notify = (title, body) => {
  if (desktop) return desktop.notify(title, body)
  if ('Notification' in window && Notification.permission === 'granted') new Notification(title, { body })
}
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v) } catch { return d } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} },
}

// ======================================================================
export default function App() {
  if (isDemo && /[?&]botgallery/.test(location.search)) return <ISBotGallery />
  return <AppMain />
}
function AppMain() {
  const [me, setMe] = useState(undefined) // undefined = checking, null = signed out
  useEffect(() => {
    api.session().then(setMe).catch(() => setMe(null))
    return api.onAuth((e) => setMe(e))
  }, [])
  // ანიმაცია: აპის გაშვებისას და ყოველ ხელახლა გახსნაზე (ტასკბარიდან დახურვის შემდეგ)
  const [intro, setIntro] = useState(0)
  useEffect(() => { (desktop?.startedVisible ? desktop.startedVisible() : Promise.resolve(true)).then((v) => v && setIntro((n) => n + 1)) }, [])
  useEffect(() => desktop?.onIntro?.(() => setIntro((n) => n + 1)), [])
  const overlay = intro ? <Intro key={intro} onDone={() => setIntro(0)} /> : null
  if (me === undefined) return <><Splash />{overlay}</>
  if (!me) return <><Login onDone={setMe} />{overlay}</>
  return <><Main meEmail={me} onSignOut={async () => { await api.signOut(); setMe(null) }} />{overlay}</>
}

// დღის პირველი გახსნა: შავი ეკრანი, შუაში ISync. ნელა ჩნდება და ქრება
function Intro({ onDone }) {
  // in: ლოგო ნელა ჩნდება -> hold -> logoOut: ლოგო იმავე ზომაზე ქრება -> reveal: შავი ფონი რბილად იხსნება
  const [phase, setPhase] = useState('in')
  const done = useRef(false)
  const finish = () => { if (done.current) return; done.current = true; desktop?.setFullScreen?.(false); onDone() }
  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    desktop?.setFullScreen?.(true)
    const steps = reduce
      ? [[300, 'reveal'], [900, 'done']]
      : [[4200, 'logoOut'], [5300, 'exitFs'], [5750, 'reveal'], [7000, 'done']]
    const timers = steps.map(([ms, ph]) => setTimeout(() => {
      if (ph === 'done') return finish()
      if (ph === 'exitFs') return desktop?.setFullScreen?.(false) // ეკრანი ამ დროს სრულიად შავია, ზომის ცვლილება არ ჩანს
      setPhase(ph)
    }, ms))
    return () => timers.forEach(clearTimeout)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <div onClick={finish} className={`fixed inset-0 z-[200] grid cursor-default place-items-center bg-black transition-opacity duration-[1200ms] ease-out ${phase === 'reveal' ? 'pointer-events-none opacity-0' : 'opacity-100'}`}>
      <span className={`transition-opacity duration-[1000ms] ease-in-out ${phase === 'in' ? 'opacity-100' : 'opacity-0'}`}>
        <span className="font-logo block select-none text-center text-[120px] leading-none text-white" style={{ animation: 'introLogo 2.8s cubic-bezier(.25,.1,.25,1) both' }}>ISync.</span>
        <span className="mt-6 block select-none text-center text-[22px] tracking-[0.02em] text-white/70" style={{ animation: 'introLogo 1.6s ease-out 1.6s both' }}>აბა, შენ იცი!</span>
      </span>
    </div>
  )
}

const Splash = () => <div className="grid h-full place-items-center bg-app"><Logo big /></div>

// პაროლის ველი "თვალით": დაჭერით ჩანს რას წერ
function PasswordInput(props) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <input {...props} type={show ? 'text' : 'password'} className="field pr-10" />
      <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? 'პაროლის დამალვა' : 'პაროლის ჩვენება'} title={show ? 'დამალვა' : 'ჩვენება'}
        className="absolute right-1 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-md text-mute transition-colors hover:bg-soft hover:text-ink">
        {show ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>
    </div>
  )
}

const Logo = ({ big, light }) => (
  <span className={`font-logo select-none leading-none ${light ? 'text-white' : 'text-ink'} ${big ? 'text-[44px]' : 'text-[26px]'}`}>ISync.</span>
)

// ======================================================================
function Login({ onDone }) {
  const [mode, setMode] = useState('in') // in | first
  const [email, setEmail] = useState(LS.get('last-email', ''))
  const [pass, setPass] = useState('')
  const [pass2, setPass2] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const submit = async (e) => {
    e.preventDefault(); setErr('')
    if (mode === 'first' && pass !== pass2) return setErr('პაროლები არ ემთხვევა')
    setBusy(true)
    try {
      if (mode === 'in') await api.signIn(email, pass); else await api.signUp(email, pass)
      LS.set('last-email', email.trim().toLowerCase())
      onDone(await api.session())
    } catch (e2) { setErr(niceError(e2)) } finally { setBusy(false) }
  }
  return (
    <div className="flex h-full bg-app">
      <div className="hidden w-[42%] max-w-[560px] flex-col justify-between bg-ink p-12 text-white lg:flex">
        <Logo light />
        <div>
          <p className="max-w-[400px] text-[30px] font-medium leading-[1.25] tracking-[-0.02em]">ვინ რას აკეთებს და რა ვადაში. ერთ ადგილას.</p>
        </div>
        <div className="text-[12px] text-white/50">ISYNC · შიდა სისტემა</div>
      </div>
      <div className="flex flex-1 items-center justify-center p-8">
        <form onSubmit={submit} className="w-full max-w-[380px] animate-fadeUp">
          <div className="lg:hidden"><Logo /></div>
          <h1 className="mt-6 text-[36px] font-medium tracking-[-0.03em] lg:mt-0">{mode === 'in' ? 'შესვლა' : 'შექმენი პაროლი'}</h1>
          <p className="mt-1 text-[13px] text-mute">{mode === 'in' ? 'შედი სამსახურის მეილით და პაროლით.' : 'ჩაწერე მეილი, რომელიც ადმინმა დაამატა, და მოიფიქრე პაროლი.'}</p>
          <div className="mt-6 space-y-4">
            <Field label="ელფოსტა"><input autoFocus={!email} type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="field" placeholder="name@isync.ge" /></Field>
            <Field label={mode === 'in' ? 'პაროლი' : 'ახალი პაროლი (მინ. 6 სიმბოლო)'}><PasswordInput autoFocus={!!email} required autoComplete={mode === 'in' ? 'current-password' : 'new-password'} value={pass} onChange={(e) => setPass(e.target.value)} /></Field>
            {mode === 'first' && <Field label="გაიმეორე პაროლი"><PasswordInput required autoComplete="new-password" value={pass2} onChange={(e) => setPass2(e.target.value)} /></Field>}
          </div>
          {err && <div role="alert" className="mt-4 flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2.5 text-[13px] text-danger"><AlertTriangle size={15} className="mt-0.5 shrink-0" />{err}</div>}
          <button disabled={busy} className="btn-primary mt-6 h-11 w-full text-[14px]">
            {busy && <Loader2 size={15} className="animate-spin" />}{mode === 'in' ? 'შესვლა' : 'პაროლის შექმნა და შესვლა'}
          </button>
          <div className="mt-5 border-t border-line pt-4 text-center text-[13px] text-mute">
            {mode === 'in' ? 'პირველად შედიხარ? ' : 'უკვე გაქვს პაროლი? '}
            <button type="button" onClick={() => { setMode(mode === 'in' ? 'first' : 'in'); setErr('') }} className="font-medium text-ink underline underline-offset-4">
              {mode === 'in' ? 'შექმენი პაროლი' : 'შესვლა'}
            </button>
          </div>
          {isDemo && <p className="mt-4 rounded-lg bg-brand-bg px-3 py-2.5 text-[12px] text-brand-dark">დემო რეჟიმი: შედი admin@demo.ge-ით და ნებისმიერი პაროლით.</p>}
        </form>
      </div>
    </div>
  )
}
const Field = ({ label, children }) => <label className="block"><span className="mb-1.5 block text-[13px] font-medium text-sub">{label}</span>{children}</label>

// ======================================================================
function Main({ meEmail, onSignOut }) {
  const [data, setData] = useState(null)
  const [err, setErr] = useState('')
  const [view, setView] = useState(() => { const v = LS.get('view', 'mine'); return v === 'all' || (v === 'cases' && !api.cases) ? 'mine' : v })
  const [selectedId, setSelectedId] = useState(null)
  const [toasts, setToasts] = useState([])
  const [modal, setModal] = useState(null) // 'settings' | 'password'
  useEffect(() => { window.scrollTo(0, 0) }, [view])
  const [now, setNow] = useState(new Date())
  const [online, setOnline] = useState(true)
  const tasksRef = useRef([])

  const toast = useCallback((text, kind = 'info') => {
    const id = Math.random().toString(36).slice(2)
    setToasts((t) => [...t, { id, text, kind }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'alert' ? 8000 : 3500)
  }, [])

  const load = useCallback(async () => {
    try { const d = await api.loadAll(); setData(d); tasksRef.current = d.tasks; setErr(''); setOnline(true) } catch (e) { setErr(niceError(e)); setOnline(false) }
  }, [])
  useEffect(() => { load() }, [load])
  useEffect(() => LS.set('view', view), [view])

  const profiles = data?.profiles || []
  const byEmail = useMemo(() => Object.fromEntries(profiles.map((p) => [p.email, p])), [profiles])
  const meP = byEmail[meEmail] || { email: meEmail, name: meEmail, role: 'user' }
  const isAdmin = meP.role === 'admin'
  const nameOf = (e) => byEmail[e]?.name || e

  // ---------- realtime ----------
  const reloadTimer = useRef(null)
  const [commentTick, setCommentTick] = useState(0)
  useEffect(() => {
    if (!data) return
    return api.subscribe((table, p) => {
      if (table === 'comments') {
        setCommentTick((x) => x + 1)
        const c = p?.new
        if (p?.eventType === 'INSERT' && c && c.author !== meEmail) {
          const t = tasksRef.current.find((x) => x.id === c.task_id)
          if (t) notify(`კომენტარი: ${t.title}`, `${nameOf(c.author)}: ${c.body}`)
        }
      }
      if (table === 'profiles') { load(); return }
      clearTimeout(reloadTimer.current)
      reloadTimer.current = setTimeout(async () => {
        try {
          const prev = tasksRef.current
          const tasks = await api.loadTasks()
          for (const t of tasks) {
            const old = prev.find((x) => x.id === t.id)
            if (t.assignee === meEmail && t.created_by !== meEmail && (!old || old.assignee !== meEmail)) {
              notify(`ახალი დავალება: ${t.title}`, `${nameOf(t.created_by)}${t.due ? ` · ვადა ${relDue(t.due)}${t.due_time ? ' ' + hm(t.due_time) : ''}` : ''}`)
              toast(`ახალი დავალება: ${t.title}`, 'alert'); botSay('received')
            } else if (old && t.created_by === meEmail && t.assignee !== meEmail && old.status !== t.status && t.status === 'done') {
              notify(`შესრულდა: ${t.title}`, nameOf(t.assignee))
            }
          }
          tasksRef.current = tasks
          setData((d) => ({ ...d, tasks }))
        } catch {}
      }, 250)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!data, meEmail])

  // ---------- clock + reminders ----------
  useEffect(() => {
    const tick = () => {
      const n = new Date(); setNow(n)
      const s = LS.get('settings', { before: 15 })
      const sent = LS.get('reminded', {})
      let changed = false
      for (const t of tasksRef.current) {
        if (t.assignee !== meEmail || !OPEN(t.status) || !t.due || !t.due_time) continue
        const mins = (deadlineOf(t) - n) / 60000
        const key = t.id + '|' + t.due + '|' + t.due_time
        if (mins <= 0 && sent[key] !== 'due') { notify(`ვადა გავიდა: ${t.title}`, `ვადა იყო ${hm(t.due_time)}. ჯერ არ არის შესრულებული.`); sent[key] = 'due'; changed = true }
        else if (mins > 0 && s.before && mins <= s.before && !sent[key]) { notify(`${Math.ceil(mins)} წუთი დარჩა: ${t.title}`, `ვადა ${hm(t.due_time)}`); sent[key] = 'pre'; changed = true }
      }
      if (changed) LS.set('reminded', sent)
    }
    tick(); const iv = setInterval(tick, 20000); return () => clearInterval(iv)
  }, [meEmail])

  // refresh when the window regains focus (covers sleep / lost realtime)
  useEffect(() => {
    const f = () => load()
    window.addEventListener('focus', f); window.addEventListener('online', f)
    return () => { window.removeEventListener('focus', f); window.removeEventListener('online', f) }
  }, [load])

  // ---------- mutations (optimistic) ----------
  const [askHow, setAskHow] = useState(null) // დახურული რთული დავალება, რომელზეც ISBot კითხულობს
  const hard = (t) => api.cases && t.assignee === meEmail && t.created_by !== meEmail
    && (t.status === 'blocked' || t.status === 'postponed' || isOverdue(t, new Date())) && Date.now() - LS.get('asked-how', 0) > 7 * 864e5
  const askAbout = async (t) => {
    const said = await api.comments(t.id).catch(() => null)
    if (!said || said.some((c) => c.author === meEmail)) return botSay('done', { allDone: false }) // უკვე ახსნილია
    LS.set('asked-how', Date.now()); setAskHow(t)
  }
  const patchLocal = (id, patch) => setData((d) => { const tasks = d.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)); tasksRef.current = tasks; return { ...d, tasks } })
  const update = async (id, patch) => {
    const before = tasksRef.current.find((t) => t.id === id)
    if (!before) { toast('ეს დავალება აღარ არის', 'alert'); return false }
    const p = { ...patch }
    if (p.status) p.done_at = p.status === 'done' ? new Date().toISOString() : null
    patchLocal(id, p)
    const ask = p.status === 'done' && before.status !== 'done' && hard(before)
    if (ask) botSay('saving')
    else if (p.status === 'done' && before?.status !== 'done') botSay('done', { allDone: !tasksRef.current.some((t) => t.id !== id && t.assignee === meEmail && OPEN(t.status)) })
    else if (p.status === 'progress' && before?.status !== 'progress') botSay('progress')
    else botSay('saving')
    try { const row = await api.updateTask(id, patch); patchLocal(id, row); if (ask) askAbout(row); return true } catch (e) { patchLocal(id, before); toast(niceError(e), 'alert'); botSay('error') }
  }
  const create = async (t) => {
    const tmp = { id: 'tmp' + Date.now(), created_by: meEmail, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), comment_count: 0, details: '', note: '', ...t, _pending: true }
    setData((d) => ({ ...d, tasks: [...d.tasks, tmp] }))
    try {
      const row = await api.insertTask(t)
      setData((d) => { const tasks = d.tasks.map((x) => (x.id === tmp.id ? row : x)); tasksRef.current = tasks; return { ...d, tasks } })
      if (t.assignee !== meEmail) { toast(`დავალება გაეგზავნა: ${nameOf(t.assignee)}`); botSay('sent') } else botSay('created')
      return true
    } catch (e) { setData((d) => ({ ...d, tasks: d.tasks.filter((x) => x.id !== tmp.id) })); toast(niceError(e), 'alert'); botSay('error') }
  }
  const remove = async (id) => {
    const t = data.tasks.find((x) => x.id === id)
    setData((d) => ({ ...d, tasks: d.tasks.filter((x) => x.id !== id) })); setSelectedId(null)
    try { await api.deleteTask(id); toast(`წაიშალა: ${t.title}`); botSay('removed') } catch (e) { setData((d) => ({ ...d, tasks: [...d.tasks, t] })); toast(niceError(e), 'alert'); botSay('error') }
  }

  // ---------- keyboard ----------
  useEffect(() => {
    const onKey = (e) => {
      const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)
      if (e.key === 'Escape') { setSelectedId(null); setModal(null) }
      if (!typing && (e.key === 'n' || e.key === 'N')) { e.preventDefault(); if (view === 'team' || view === 'cases') setView('mine'); setTimeout(() => document.getElementById('quick-add')?.focus(), 30) }
    }
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey)
  }, [view])

  if (!data) return (
    <div className="grid h-full place-items-center text-center">
      <div>
        <Logo big />
        {err ? (<><p className="mt-4 text-[14px] text-[#c4262b]">{err}</p><button className="pill mt-4" onClick={load}><RefreshCw size={14} /> თავიდან ცდა</button></>) : <p className="mt-4 text-[13px] text-mute">იტვირთება…</p>}
      </div>
    </div>
  )

  const tasks = data.tasks
  const mine = tasks.filter((t) => t.assignee === meEmail && t.created_by === meEmail)
  const received = tasks.filter((t) => t.assignee === meEmail && t.created_by !== meEmail)
  const given = tasks.filter((t) => t.created_by === meEmail && t.assignee !== meEmail)
  const overdueMine = mine.filter((t) => isOverdue(t, now)).length
  const selected = tasks.find((t) => t.id === selectedId) || null
  const types = data.lists.filter((l) => l.kind === 'type').map((l) => l.name)
  const projects = data.lists.filter((l) => l.kind === 'project').map((l) => l.name)
  const activeProfiles = profiles.filter((p) => p.active)

  const views = [
    { id: 'mine', label: 'ჩემი', icon: Inbox, count: mine.filter((t) => OPEN(t.status)).length },
    { id: 'received', label: 'მიღებული', icon: ArrowDownLeft, count: received.filter((t) => OPEN(t.status)).length },
    { id: 'given', label: 'გაცემული', icon: ArrowUpRight, count: given.filter((t) => OPEN(t.status)).length },
    ...(api.cases ? [{ id: 'cases', label: 'გამოცდილება', icon: Lightbulb }] : []),
    ...(isAdmin ? [{ id: 'team', label: 'გუნდი', icon: Users }] : []),
  ]
  const listFor = view === 'mine' ? mine : view === 'received' ? received : view === 'given' ? given : tasks
  const boards = Object.fromEntries(data.lists.filter((l) => l.kind === 'project' && l.url).map((l) => [l.name, l.url]))
  const ctx = { meEmail, isAdmin, nameOf, byEmail, profiles: activeProfiles, types, projects, boards, now }

  return (
    <div className="flex h-full">
      <aside className="flex w-[232px] shrink-0 flex-col border-r border-line bg-white">
        <div className="px-6 pb-6 pt-7"><button onClick={() => setView('mine')} aria-label="მთავარი"><Logo /></button></div>
        <nav className="flex flex-col gap-0.5 px-3" aria-label="ნავიგაცია">
          {views.map((n) => (
            <button key={n.id} onClick={() => { setView(n.id); setSelectedId(null) }} aria-current={view === n.id ? 'page' : undefined}
              className={`flex h-10 items-center gap-3 rounded-xl px-3 text-[14px] transition-colors duration-150 ${view === n.id ? 'bg-ink text-white' : 'text-sub hover:bg-soft hover:text-ink'}`}>
              <n.icon size={17} className={view === n.id ? 'text-white' : 'text-mute'} />
              <span className="flex-1 text-left">{n.label}</span>
              {n.count ? <span className={`text-[12px] tabular-nums ${view === n.id ? 'text-white/60' : 'text-mute'}`}>{n.count}</span> : null}
            </button>
          ))}
        </nav>
        <div className="mt-auto px-3 pb-5 pt-8"><DigitalWatch /></div>
        <div className="space-y-2 border-t border-line p-3">
          {!online && <div className="rounded-xl bg-[#FFF7ED] px-3 py-2 text-[12px] text-[#C2410C]">კავშირი არ არის</div>}
          <UserMenu me={meP} onPassword={() => setModal('password')} onSettings={() => setModal('settings')} onSignOut={onSignOut} />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <UpdateBar />
        <div className="flex min-h-0 flex-1">
          <main className="min-w-0 flex-1 overflow-y-auto">
            {view === 'team' && isAdmin ? <TeamView ctx={ctx} profiles={profiles} lists={data.lists} reload={load} toast={toast} tasks={tasks} selectedId={selectedId} onSelect={(id) => setSelectedId((s) => (s === id ? null : id))} onDeselect={() => setSelectedId(null)} onCreate={create} onUpdate={update} /> : view === 'cases' && api.cases ? <Cases ctx={ctx} toast={toast} /> : (
              <TaskList key={view} view={view} tasks={listFor} ctx={ctx} selectedId={selectedId}
                onSelect={(id) => setSelectedId((s) => (s === id ? null : id))} onCreate={create} onUpdate={update} />
            )}
          </main>
          {selected && (
            <DetailPanel key={selected.id} task={selected} ctx={ctx} tick={commentTick} onClose={() => setSelectedId(null)} onUpdate={update} onRemove={remove} toast={toast} />
          )}
        </div>
      </div>

      <ISBot name={nameOf(meEmail).split(' ')[0]} nameOf={nameOf} onCreate={create} onChange={update} enabled={LS.get('buddy-on', true)} demo={botDemo()} me={meEmail} open={tasks.filter((t) => t.assignee === meEmail && OPEN(t.status))}
        overdue={tasks.filter((t) => t.assignee === meEmail && isOverdue(t, now)).length} openCount={tasks.filter((t) => t.assignee === meEmail && OPEN(t.status)).length} />
      {askHow && <AskHow task={askHow} onClose={() => setAskHow(null)} onSend={async (body) => { try { await api.addComment(askHow.id, meEmail, body); setAskHow(null); toast('მადლობა, ჩავიწერე') } catch (e) { toast(niceError(e), 'alert') } }} />}
      {modal === 'password' && <PasswordModal onClose={() => setModal(null)} toast={toast} />}
      {modal === 'settings' && <SettingsModal onClose={() => setModal(null)} toast={toast} />}

      <div className="pointer-events-none fixed bottom-6 left-1/2 z-[120] flex -translate-x-1/2 flex-col items-center gap-2" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`flex max-w-[560px] animate-fadeUp items-center gap-2.5 rounded-full px-5 py-2.5 text-[13px] shadow-pop ${t.kind === 'alert' ? 'bg-danger text-white' : 'bg-ink text-white'}`}>
            {t.kind === 'alert' ? <Bell size={15} /> : <Check size={15} />}<span className="truncate">{t.text}</span>
          </div>
        ))}
      </div>
    </div>
  )
}


// რეტრო ციფრული საათი (LCD, 7-სეგმენტიანი ციფრები)
const DAYS_EN = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']
function DigitalWatch() {
  const [t, setT] = useState(() => new Date())
  useEffect(() => { const iv = setInterval(() => setT(new Date()), 1000); return () => clearInterval(iv) }, [])
  const p2 = (n) => String(n).padStart(2, '0')
  const hh = p2(t.getHours()), mm = p2(t.getMinutes()), ss = p2(t.getSeconds())
  const lcd = 'relative leading-none'
  const ghost = 'absolute inset-0 text-ink/[0.06]'
  return (
    <div className="mx-auto w-[196px] rounded-2xl border border-line bg-white px-3.5 pb-3 pt-2.5 text-ink" role="img" aria-label={`საათი ${hh}:${mm}:${ss}`}>
      <div className="flex items-center justify-between text-[11px]">
        <span className={`${lcd} font-seg14`}><span className={ghost}>~~</span>{DAYS_EN[t.getDay()]}</span>
        <span className={`${lcd} font-seg7`}><span className={ghost}>88</span>{String(t.getDate()).padStart(2, '!')}</span>
      </div>
      <div className="mt-2 flex items-end justify-between">
        <span className={`${lcd} font-seg7 text-[34px]`}><span className={ghost}>88:88</span>{hh}<span className={t.getSeconds() % 2 ? 'opacity-20' : ''}>:</span>{mm}</span>
        <span className={`${lcd} font-seg7 mb-[2px] text-[15px]`}><span className={ghost}>88</span>{ss}</span>
      </div>
    </div>
  )
}


// ----------------------------------------------------------------------
function UpdateBar() {
  const [u, setU] = useState(null)
  useEffect(() => { if (!desktop?.getUpdate) return; desktop.getUpdate().then(setU); return desktop.onUpdate((s) => setU((x) => ({ ...x, ...s }))) }, [])
  if (u?.status !== 'ready') return null
  return (
    <div className="flex animate-fadeUp items-center justify-center gap-4 bg-ink px-6 py-2.5 text-[13px] text-white">
      <RefreshCw size={14} /><span>ახალი ვერსია {u.version} მზადაა.</span>
      <button onClick={() => desktop.installUpdate()} className="rounded-full bg-white px-3.5 py-1 text-ink hover:bg-white/85">გადატვირთვა და განახლება</button>
    </div>
  )
}

function UserMenu({ me, onPassword, onSettings, onSignOut }) {
  return (
    <Popover align="left" width={232} button={(open) => (
      <span className={`flex w-[208px] items-center gap-2.5 rounded-xl px-2 py-2 text-left transition-colors ${open ? 'bg-soft' : 'hover:bg-soft'}`}>
        <Avatar name={me.name} size={30} />
        <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-medium">{me.name}</span><span className="block truncate text-[11px] text-mute">{me.role === 'admin' ? 'ადმინი' : 'თანამშრომელი'}</span></span>
        <ChevronDown size={14} className="text-mute" />
      </span>
    )}>
      {(close) => (<>
        <div className="px-3 pb-2 pt-1.5 text-[12px] text-mute">{me.email}</div>
        <MenuItem icon={Settings} onClick={() => { close(); onSettings() }}>პარამეტრები</MenuItem>
        <MenuItem icon={KeyRound} onClick={() => { close(); onPassword() }}>პაროლის შეცვლა</MenuItem>
        <MenuItem icon={LogOut} onClick={() => { close(); onSignOut() }}>გასვლა</MenuItem>
      </>)}
    </Popover>
  )
}
const MenuItem = ({ icon: I, children, onClick, active }) => (
  <button onClick={onClick} className={`flex h-10 w-full items-center gap-2.5 rounded-xl px-3 text-left text-[14px] transition hover:bg-soft ${active ? 'bg-soft font-medium' : ''}`}>
    {I && <I size={15} className="text-mute" />}<span className="flex-1 truncate">{children}</span>{active && <Check size={14} />}
  </button>
)
const Avatar = ({ name, size = 24 }) => (
  <span className="grid shrink-0 place-items-center rounded-full bg-ink font-medium text-white" style={{ width: size, height: size, fontSize: size * 0.42 }}>{initials(name)}</span>
)

// Floating menu rendered into <body>: nothing can cover it; opens upward when there is no room below.
function Popover({ button, children, width = 240, align = 'right', disabled }) {
  const [pos, setPos] = useState(null)
  const btn = useRef(null), menu = useRef(null)
  const toggle = (e) => {
    e.stopPropagation(); if (disabled) return
    if (pos) return setPos(null)
    const r = btn.current.getBoundingClientRect()
    const h = 320, up = window.innerHeight - r.bottom < h && r.top > window.innerHeight - r.bottom
    setPos({ up, x: align === 'right' ? Math.max(8, window.innerWidth - r.right) : Math.max(8, r.left), y: up ? window.innerHeight - r.top + 8 : r.bottom + 8 })
  }
  useEffect(() => {
    if (!pos) return
    const close = (e) => { if (!menu.current?.contains(e.target) && !btn.current?.contains(e.target)) setPos(null) }
    const r0 = btn.current?.getBoundingClientRect()
    const shut = () => setPos(null), esc = (e) => e.key === 'Escape' && setPos(null)
    // close on scroll only if the button really moved (focus can cause tiny layout scrolls)
    const onScroll = (e) => { if (menu.current?.contains(e.target)) return; const r = btn.current?.getBoundingClientRect(); if (!r || !r0 || Math.abs(r.top - r0.top) > 6) setPos(null) }
    document.addEventListener('mousedown', close); window.addEventListener('resize', shut); window.addEventListener('scroll', onScroll, true); window.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', close); window.removeEventListener('resize', shut); window.removeEventListener('scroll', onScroll, true); window.removeEventListener('keydown', esc) }
  }, [pos])
  const style = { width, [align === 'right' ? 'right' : 'left']: pos?.x, [pos?.up ? 'bottom' : 'top']: pos?.y }
  return (
    <span onClick={(e) => e.stopPropagation()} className="inline-flex">
      <button type="button" ref={btn} onClick={toggle} className={disabled ? 'cursor-default' : ''}>{button(!!pos)}</button>
      {pos && createPortal(
        <div ref={menu} data-popover onClick={(e) => e.stopPropagation()} style={style} className="fixed z-[100] max-h-[60vh] animate-fadeUp overflow-y-auto rounded-2xl border border-line bg-white p-1.5 shadow-pop">
          {children(() => setPos(null))}
        </div>, document.body)}
    </span>
  )
}

// ----------------------------------------------------------------------
function StatusIcon({ status, size = 20 }) {
  const c = STATUSES[status].dot
  const base = { width: size, height: size }
  if (status === 'done') return <span className="grid place-items-center rounded-full" style={{ ...base, background: c }}><Check size={size * 0.6} color="#fff" strokeWidth={3} /></span>
  if (status === 'progress') return <span className="grid place-items-center rounded-full border-2" style={{ ...base, borderColor: c }}><span className="rounded-full" style={{ width: size * 0.4, height: size * 0.4, background: c }} /></span>
  if (status === 'urgent') return <span className="grid place-items-center rounded-full font-bold leading-none text-white" style={{ ...base, background: c, fontSize: size * 0.62 }}>!</span>
  if (status === 'blocked') return <span className="grid place-items-center rounded-full" style={{ ...base, background: c }}><X size={size * 0.6} color="#fff" strokeWidth={3} /></span>
  if (status === 'postponed') return <span className="grid place-items-center rounded-full border-2" style={{ ...base, borderColor: c }}><Clock size={size * 0.55} color={c} strokeWidth={2.5} /></span>
  return <span className="block rounded-full border-2 border-[#c9c9c9] transition-colors group-hover/st:border-ink" style={base} />
}
function StatusPicker({ value, onChange, align = 'right' }) {
  const s = STATUSES[value]
  return (
    <Popover width={224} align={align} button={() => (
      <span className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[12px] font-medium transition hover:brightness-95 ${s.tone}`}>
        <span className="h-1.5 w-1.5 rounded-full" style={{ background: value === 'urgent' ? '#fff' : s.dot }} />{s.label}<ChevronDown size={12} className="opacity-60" />
      </span>
    )}>
      {(close) => STATUS_ORDER.map((k) => (
        <button key={k} onClick={() => { onChange(k); close() }} className={`flex h-10 w-full items-center gap-2.5 rounded-xl px-3 text-left text-[14px] transition hover:bg-soft ${k === value ? 'bg-soft font-medium' : ''}`}>
          <StatusIcon status={k} size={16} /><span className="flex-1">{STATUSES[k].label}</span>{k === value && <Check size={14} />}
        </button>
      ))}
    </Popover>
  )
}

// Choice dropdown in the same style (person / project / type)
function Choice({ icon: I, value, options, onChange, placeholder, render, disabled, width = 240, allowEmpty }) {
  const label = value ? (render ? render(value) : value) : placeholder
  return (
    <Popover width={width} align="left" disabled={disabled} button={(open) => (
      <span className={`inline-flex max-w-[220px] items-center gap-1.5 rounded-full border px-3 py-1 text-[13px] transition ${disabled ? 'border-transparent px-0 text-[#555]' : open ? 'border-ink' : 'border-line hover:border-ink'} ${value ? 'text-ink' : 'text-mute'}`}>
        {I && <I size={13} className="shrink-0 text-mute" />}<span className="truncate">{label}</span>{!disabled && <ChevronDown size={12} className="shrink-0 text-mute" />}
      </span>
    )}>
      {(close) => (<>
        {allowEmpty && <MenuItem onClick={() => { onChange(''); close() }} active={!value}>{placeholder}</MenuItem>}
        {options.map((o) => <MenuItem key={o} onClick={() => { onChange(o); close() }} active={o === value}>{render ? render(o) : o}</MenuItem>)}
      </>)}
    </Popover>
  )
}

// ======================================================================
// წრეზე დაჭერა: მიმდინარე (მეორე დაჭერით უკან). შესრულება ცალკე ღილაკითაა.
const NEXT = { todo: 'progress', urgent: 'progress', progress: 'todo', postponed: 'progress', done: 'progress', blocked: 'progress' }
const TITLES = { mine: 'ჩემი დავალებები', received: 'მიღებული', given: 'გაცემული', all: 'ყველა დავალება' }

function TaskList({ view, tasks, ctx, selectedId, onSelect, onCreate, onUpdate, title, person: personEmail, top }) {
  const [tab, setTab] = useState('open') // open | closed
  const [project, setProject] = useState('')
  const [person, setPerson] = useState('')
  const [query, setQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const today = todayKey()

  const filtered = useMemo(() => {
    let l = tasks.filter((t) => (tab === 'open' ? OPEN(t.status) : !OPEN(t.status)))
    if (project) l = l.filter((t) => t.project === project)
    if (person) l = l.filter((t) => (view === 'received' || view === 'person' ? t.created_by : t.assignee) === person)
    if (query.trim()) { const q = query.toLowerCase(); l = l.filter((t) => (t.title + ' ' + t.details + ' ' + t.project + ' ' + t.type).toLowerCase().includes(q)) }
    return sortTasks(l)
  }, [tasks, tab, project, person, query, view])

  // ხელით დალაგება: თითოეული მომხმარებლის რიგი ინახება ამ კომპიუტერზე (ჯგუფის შიგნით)
  const orderKey = `order:${ctx.meEmail}`
  const [order, setOrder] = useState(() => LS.get(orderKey, []))
  const saveOrder = (o) => { setOrder(o); LS.set(orderKey, o.slice(0, 2000)) }
  const groups = useMemo(() => {
    if (tab === 'closed') return filtered.length ? [['closed', 'დასრულებული', filtered]] : []
    const pos = new Map(order.map((id, i) => [id, i]))
    const g = {}
    filtered.forEach((t) => { const b = bucketOf(t, today); (g[b] = g[b] || []).push(t) })
    for (const b in g) g[b].sort((x, y) => (pos.get(x.id) ?? 1e9) - (pos.get(y.id) ?? 1e9))
    return BUCKETS.filter(([b]) => g[b]?.length).map(([b, label]) => [b, label, g[b]])
  }, [filtered, today, tab, order])
  const moveInBucket = (ids, from, to) => {
    if (to < 0 || to >= ids.length || from === to) return
    const next = [...ids]; const [m] = next.splice(from, 1); next.splice(to, 0, m)
    const set = new Set(next); saveOrder([...next, ...order.filter((id) => !set.has(id))])
  }

  // გადათრევა: მწკრივი მაუსს მიჰყვება, დანარჩენები რბილად იწევენ
  const listRef = useRef(null), drag = useRef(null), lastTops = useRef(new Map())
  const [dragId, setDragId] = useState(null)
  const startDrag = (e, t, bucket, ids) => {
    if (e.button !== 0) return
    e.preventDefault(); e.stopPropagation()
    const row = e.currentTarget.closest('[data-row]')
    drag.current = { id: t.id, bucket, ids, grab: e.clientY - row.getBoundingClientRect().top, y: e.clientY }
    setDragId(t.id)
    const move = (ev) => {
      const d = drag.current; if (!d) return
      d.y = ev.clientY
      const sec = listRef.current?.querySelector(`[data-bucket="${d.bucket}"]`); if (!sec) return
      const rows = [...sec.querySelectorAll('[data-row]')]
      const me = rows.find((r) => r.dataset.row === d.id)
      const others = rows.filter((r) => r !== me)
      const top = ev.clientY - d.grab, center = top + me.offsetHeight / 2
      const base = sec.getBoundingClientRect().top
      let idx = others.findIndex((r) => center < base + r.offsetTop + r.offsetHeight / 2)
      if (idx === -1) idx = others.length
      const cur = d.ids.indexOf(d.id)
      if (idx !== cur) { moveInBucket(d.ids, cur, idx); const n = [...d.ids]; n.splice(cur, 1); n.splice(idx, 0, d.id); d.ids = n }
      follow()
    }
    const up = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up)
      const d = drag.current; drag.current = null
      const el = listRef.current?.querySelector(`[data-row="${d?.id}"]`)
      if (el) { el.style.transition = 'transform .22s cubic-bezier(.2,.8,.2,1)'; el.style.transform = '' }
      setTimeout(() => setDragId(null), 220)
    }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
  }
  const follow = () => {
    const d = drag.current; if (!d) return
    const el = listRef.current?.querySelector(`[data-row="${d.id}"]`); if (!el) return
    el.style.transition = 'none'
    el.style.transform = `translate3d(0,${d.y - d.grab - (el.parentElement.getBoundingClientRect().top + el.offsetTop)}px,0)`
  }
  // FLIP: სხვა მწკრივები ახალ ადგილზე რბილად გადადიან
  useLayoutEffect(() => {
    const root = listRef.current; if (!root) return
    const now = new Map()
    root.querySelectorAll('[data-row]').forEach((el) => {
      const top = el.offsetTop + el.parentElement.offsetTop
      now.set(el.dataset.row, top)
      const prev = lastTops.current.get(el.dataset.row)
      if (drag.current?.id === el.dataset.row) return
      if (prev !== undefined && prev !== top) {
        el.style.transition = 'none'; el.style.transform = `translate3d(0,${prev - top}px,0)`
        requestAnimationFrame(() => { el.style.transition = 'transform .2s cubic-bezier(.2,.8,.2,1)'; el.style.transform = '' })
      }
    })
    lastTops.current = now
    follow()
  })
  let num = 0

  const open = tasks.filter((t) => OPEN(t.status))
  const overdue = open.filter((t) => isOverdue(t, ctx.now)).length
  const todayN = open.filter((t) => t.due === today && !isOverdue(t, ctx.now)).length
  const closedN = tasks.length - open.length
  const d = new Date()
  const headline = open.length === 0 ? 'ყველაფერი გაკეთებულია'
    : view === 'given' ? `${open.length} დავალება სხვებთან მიმდინარეობს`
    : view === 'person' ? `${open.length} აქტიური დავალება${overdue ? `, აქედან ${overdue} ვადაგასული` : ''}`
    : todayN + overdue === 0 ? `დღეს ვადიანი დავალება არ არის`
    : `დღეს ${todayN + overdue} დავალება${overdue ? `, აქედან ${overdue} ვადაგასული` : ''}`
  const filterOn = !!(project || person)

  return (
    <div className="mx-auto max-w-[760px] px-10 pb-24 pt-12">
      {top}
      <div className="text-[13px] text-mute">{WEEKDAYS[d.getDay()]}, {fmtDay(today)}</div>
      <h1 className="mt-1 text-[40px] font-medium leading-[1.1] tracking-[-0.03em]">{title || TITLES[view]}</h1>
      <p className={`mt-2 text-[15px] ${overdue && view !== 'given' ? 'text-danger' : 'text-sub'}`}>{headline}</p>

      <QuickAdd ctx={ctx} view={view} onCreate={onCreate} defaultAssignee={personEmail} />

      <div className="mt-10 flex items-center gap-1 border-b border-line">
        {[['open', 'აქტიური', open.length], ['closed', 'დასრულებული', closedN]].map(([k, l, n]) => (
          <button key={k} onClick={() => setTab(k)} aria-pressed={tab === k}
            className={`relative -mb-px flex h-10 items-center gap-1.5 px-3 text-[14px] transition-colors ${tab === k ? 'text-ink' : 'text-mute hover:text-ink'}`}>
            {l}<span className="text-[12px] tabular-nums text-mute">{n}</span>
            <span className={`absolute inset-x-3 bottom-0 h-[2px] rounded-full bg-ink transition-opacity ${tab === k ? 'opacity-100' : 'opacity-0'}`} />
          </button>
        ))}
        <div className="ml-auto flex items-center gap-1 pb-1">
          {(searchOpen || query) ? (
            <div className="flex h-8 items-center gap-2 rounded-full border border-line px-3 focus-within:border-ink">
              <Search size={14} className="text-mute" />
              <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} onBlur={() => !query && setSearchOpen(false)} placeholder="ძებნა" aria-label="ძებნა" className="w-36 bg-transparent text-[13px] placeholder:text-mute" />
              {query && <button onClick={() => { setQuery(''); setSearchOpen(false) }} aria-label="გასუფთავება" className="text-mute hover:text-ink"><X size={13} /></button>}
            </div>
          ) : <button onClick={() => setSearchOpen(true)} className="grid h-8 w-8 place-items-center rounded-full text-mute hover:bg-soft hover:text-ink" aria-label="ძებნა" title="ძებნა"><Search size={16} /></button>}
          <Popover align="right" width={260} button={(o) => (
            <span className={`relative grid h-8 w-8 place-items-center rounded-full transition-colors ${o || filterOn ? 'bg-ink text-white' : 'text-mute hover:bg-soft hover:text-ink'}`} title="ფილტრი" aria-label="ფილტრი"><SlidersHorizontal size={15} /></span>
          )}>
            {() => (
              <div className="p-1.5">
                <div className="label px-1.5 pb-1.5">პროექტი</div>
                <select value={project} onChange={(e) => setProject(e.target.value)} className="field h-9 text-[13px]"><option value="">ყველა</option>{ctx.projects.map((p) => <option key={p}>{p}</option>)}</select>
                <div className="label px-1.5 pb-1.5 pt-3">{view === 'received' ? 'ვინც დამავალა' : view === 'person' ? 'ვინც დაავალა' : 'შემსრულებელი'}</div>
                <select value={person} onChange={(e) => setPerson(e.target.value)} className="field h-9 text-[13px]"><option value="">ყველა</option>{ctx.profiles.map((p) => <option key={p.email} value={p.email}>{p.name}</option>)}</select>
                {filterOn && <button onClick={() => { setProject(''); setPerson('') }} className="btn-ghost mt-2 w-full">ფილტრის მოხსნა</button>}
              </div>
            )}
          </Popover>
        </div>
      </div>

      <div ref={listRef}>
      {groups.map(([b, label, list]) => {
        const ids = list.map((t) => t.id), sortable = tab === 'open'
        return (
          <section key={b} className="mt-7">
            <h2 className={`mb-1 text-[12px] font-medium uppercase tracking-[0.04em] ${b === 'overdue' ? 'text-danger' : 'text-mute'}`}>{label} <span className="tabular-nums">· {list.length}</span></h2>
            <ul data-bucket={b} className="relative">{list.map((t, i) => (
              <TaskRow key={t.id} t={t} i={i} n={sortable ? ++num : null} ctx={ctx} view={view} selected={selectedId === t.id} onSelect={() => onSelect(t.id)} onUpdate={onUpdate}
                dragging={dragId === t.id} onGrip={sortable && list.length > 1 ? (e) => startDrag(e, t, b, ids) : null}
                onMove={sortable ? (dir) => moveInBucket(ids, i, i + dir) : null} />
            ))}</ul>
          </section>
        )
      })}
      </div>

      {groups.length === 0 && (
        <div className="animate-fadeUp py-20 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-soft"><Check size={20} className="text-ink" /></div>
          <p className="mt-4 text-[15px] text-sub">{filterOn || query ? 'ამ ფილტრით არაფერი მოიძებნა' : tab === 'closed' ? 'დასრულებული ჯერ არაფერია' : view === 'given' ? 'ჯერ არავისთვის დაგივალებია' : 'ახალი დავალება არ გაქვს'}</p>
        </div>
      )}
    </div>
  )
}

// ----------------------------------------------------------------------
function QuickAdd({ ctx, view, onCreate, defaultAssignee }) {
  const [title, setTitle] = useState('')
  const [focus, setFocus] = useState(false)
  const [assignee, setAssignee] = useState(defaultAssignee || (view === 'mine' || view === 'received' ? ctx.meEmail : LS.get('last-assignee', ctx.meEmail)))
  const [project, setProject] = useState(LS.get('last-project', ''))
  const [type, setType] = useState('')
  const [due, setDue] = useState(todayKey())
  const [time, setTime] = useState('')
  const [urgent, setUrgent] = useState(false)
  const box = useRef(null), ta = useRef(null)
  // ტექსტი გრძელია? ველი ქვემოთ იზრდება, რომ მთლიანად ჩანდეს
  useEffect(() => { const el = ta.current; if (!el) return; el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px' }, [title])
  const submit = (e) => {
    e.preventDefault()
    if (!title.trim()) return
    onCreate({ title: title.trim(), assignee, project, type, due: due || null, due_time: time || null, status: urgent ? 'urgent' : 'todo' })
    LS.set('last-assignee', assignee); LS.set('last-project', project)
    setTitle(''); setTime(''); setUrgent(false)
  }
  useEffect(() => {
    if (!focus) return
    const away = (e) => { if (!box.current?.contains(e.target) && !e.target.closest?.('[data-popover]')) setFocus(false) }
    document.addEventListener('mousedown', away); return () => document.removeEventListener('mousedown', away)
  }, [focus])
  const forOther = assignee !== ctx.meEmail
  const expanded = focus || !!title
  return (
    <form ref={box} onSubmit={submit} onFocus={() => setFocus(true)}
      className={`mt-8 rounded-2xl border transition-colors duration-150 ${expanded ? 'border-ink' : 'border-line hover:border-[#BDBDBD]'}`}>
      <div className="flex items-start gap-3 px-4">
        <Plus size={18} className="mt-[18px] shrink-0 text-mute" />
        <textarea id="quick-add" ref={ta} rows={1} value={title} onChange={(e) => setTitle(e.target.value.replace(/\n/g, ' '))} aria-label="ახალი დავალება"
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(e) } }}
          placeholder={forOther ? `დაავალე ${ctx.nameOf(assignee)}-ს…` : 'რა უნდა გაკეთდეს?'}
          className="block min-w-0 flex-1 resize-none overflow-hidden bg-transparent py-[15px] text-[16px] leading-6 placeholder:text-[#A3A3A3] focus:outline-none" />
        {expanded && <button type="submit" disabled={!title.trim()} className="btn-primary mt-[9px] shrink-0">{forOther ? 'დავალება' : 'დამატება'}</button>}
      </div>
      {expanded && (
        <div className="flex animate-fadeUp flex-wrap items-center gap-2 border-t border-line px-4 py-3 text-[13px]">
          <Choice icon={User} value={assignee} options={ctx.profiles.map((p) => p.email)} onChange={setAssignee} render={(e) => (e === ctx.meEmail ? 'მე' : ctx.nameOf(e))} placeholder="ვის" />
          <label className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line px-3 hover:border-ink focus-within:border-ink">
            <CalendarDays size={13} className="text-mute" /><input type="date" value={due} onChange={(e) => setDue(e.target.value)} aria-label="ვადა" className="bg-transparent text-[13px]" />
          </label>
          <label className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line px-3 hover:border-ink focus-within:border-ink">
            <Clock size={13} className="text-mute" /><input type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-label="საათი" className="bg-transparent text-[13px]" />
          </label>
          <Choice icon={FolderOpen} value={project} options={ctx.projects} onChange={setProject} placeholder="პროექტი" allowEmpty />
          <Choice icon={Tag} value={type} options={ctx.types} onChange={setType} placeholder="ტიპი" allowEmpty />
          <button type="button" onClick={() => setUrgent((u) => !u)} aria-pressed={urgent}
            className={`ml-auto inline-flex h-8 items-center gap-1.5 rounded-full border px-3 transition-colors ${urgent ? 'border-danger bg-danger text-white' : 'border-line text-danger hover:border-danger'}`}>
            <AlertTriangle size={13} /> სასწრაფო
          </button>
        </div>
      )}
    </form>
  )
}

// ----------------------------------------------------------------------
function TaskRow({ t, i, n, ctx, view, selected, onSelect, onUpdate, dragging, onGrip, onMove }) {
  const overdue = isOverdue(t, ctx.now)
  const closed = !OPEN(t.status)
  const canStatus = ctx.isAdmin || t.assignee === ctx.meEmail || t.created_by === ctx.meEmail
  const mins = t.due_time && OPEN(t.status) && t.due === todayKey() ? Math.round((deadlineOf(t) - ctx.now) / 60000) : null
  const soon = mins !== null && mins > 0 && mins <= 60
  const who = view === 'mine' ? null : view === 'received' || view === 'person' ? (t.created_by === t.assignee ? 'საკუთარი' : ctx.nameOf(t.created_by)) : view === 'given' ? ctx.nameOf(t.assignee) : `${ctx.nameOf(t.created_by)} → ${ctx.nameOf(t.assignee)}`
  const dueText = !t.due ? null : overdue ? `ვადა გავიდა · ${relDue(t.due)}${t.due_time ? ' ' + hm(t.due_time) : ''}` : soon ? `${mins} წთ დარჩა` : `${relDue(t.due)}${t.due_time ? ', ' + hm(t.due_time) : ''}`
  const special = t.status !== 'todo' && t.status !== 'done' && t.status !== 'urgent'
  return (
    <li data-row={t.id} className={`relative ${dragging ? 'z-10' : ''}`}>
    <div onClick={onSelect} tabIndex={0} style={{ animationDelay: `${Math.min(i, 10) * 15}ms` }}
      onKeyDown={(e) => { if (e.key === 'Enter') onSelect(); else if (onMove && e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); onMove(e.key === 'ArrowUp' ? -1 : 1); const el = e.currentTarget; setTimeout(() => el.focus(), 0) } }}
      className={`group flex animate-fadeUp cursor-pointer items-center gap-3 rounded-xl px-2 py-3 transition-[background-color,box-shadow] duration-150 ${dragging ? 'bg-white shadow-pop ring-1 ring-line' : selected ? 'bg-soft' : 'hover:bg-[#FAFAFA]'} ${t._pending ? 'opacity-60' : ''}`}>
      {n != null && (
        <span onPointerDown={onGrip || undefined} onClick={(e) => onGrip && e.stopPropagation()} title={onGrip ? 'გადაათრიე ადგილის შესაცვლელად (ან Alt + ↑/↓)' : undefined}
          className={`relative grid h-7 w-6 shrink-0 place-items-center text-[13px] tabular-nums text-mute ${onGrip ? 'cursor-grab touch-none active:cursor-grabbing' : ''}`}>
          <span className={onGrip ? `transition-opacity ${dragging ? 'opacity-0' : 'group-hover:opacity-0'}` : ''}>{n}</span>
          {onGrip && <GripVertical size={16} className={`absolute text-ink transition-opacity ${dragging ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`} />}
        </span>
      )}
      <button disabled={!canStatus || t._pending} aria-label={`სტატუსი: ${STATUSES[t.status].label}. შემდეგი: ${STATUSES[NEXT[t.status]].label}`} title={`შემდეგი: ${STATUSES[NEXT[t.status]].label}`}
        onClick={(e) => { e.stopPropagation(); onUpdate(t.id, { status: NEXT[t.status] }) }} className="group/st grid h-7 w-7 shrink-0 place-items-center rounded-full transition-transform active:scale-90">
        <StatusIcon status={t.status} />
      </button>
      <div className="min-w-0 flex-1">
        <div className={`break-words text-[15px] leading-snug ${closed ? 'text-mute' : 'text-ink'} ${t.status === 'done' ? 'line-through decoration-[#C4C4C4]' : ''} ${t.status === 'urgent' ? 'font-medium' : ''}`}>{t.title}</div>
        {(who || special) && (
          <div className="mt-0.5 truncate text-[12px] text-mute">
            {special && <span style={{ color: STATUSES[t.status].dot }}>{STATUSES[t.status].label}</span>}
            {special && who && ' · '}{who}
          </div>
        )}
      </div>
      {t.comment_count > 0 && <span className="inline-flex items-center gap-1 text-[12px] text-mute" aria-label={`${t.comment_count} კომენტარი`}><MessageSquare size={13} />{t.comment_count}</span>}
      {dueText && !closed && (
        <span className={`shrink-0 whitespace-nowrap text-[12px] tabular-nums ${overdue ? 'font-medium text-danger' : soon ? 'font-medium text-accent' : 'text-mute'}`}>{dueText}</span>
      )}
      {canStatus && !t._pending && (
        t.status === 'done'
          ? <button onClick={(e) => { e.stopPropagation(); onUpdate(t.id, { status: 'todo' }) }} title="დაბრუნება" aria-label="შესრულების გაუქმება"
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-2.5 text-[12px] text-mute transition-colors hover:bg-soft hover:text-ink"><RotateCcw size={13} /> დაბრუნება</button>
          : <button onClick={(e) => { e.stopPropagation(); onUpdate(t.id, { status: 'done' }) }} title="შესრულებულია" aria-label="მონიშნე შესრულებულად"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line text-mute transition-colors hover:border-ink hover:bg-ink hover:text-white"><Check size={15} strokeWidth={2.5} /></button>
      )}
    </div>
    </li>
  )
}

// ======================================================================
function DetailPanel({ task: t, ctx, tick, onClose, onUpdate, onRemove, toast }) {
  const canEdit = ctx.isAdmin || t.created_by === ctx.meEmail
  const canStatus = canEdit || t.assignee === ctx.meEmail
  const [title, setTitle] = useState(t.title)
  const [details, setDetails] = useState(t.details || '')
  const [comments, setComments] = useState(null)
  const [comment, setComment] = useState('')
  const [confirmDel, setConfirmDel] = useState(false)
  const listRef = useRef(null)
  useEffect(() => { setTitle(t.title) }, [t.title])
  useEffect(() => { setDetails(t.details || '') }, [t.details])
  useEffect(() => { let live = true; api.comments(t.id).then((c) => live && setComments(c)).catch(() => live && setComments([])); return () => { live = false } }, [t.id, tick])
  useEffect(() => { listRef.current?.scrollTo({ top: 1e6, behavior: 'smooth' }) }, [comments?.length])
  const pending = !!t._pending
  const saveTitle = () => { const v = title.trim(); if (v && v !== t.title) onUpdate(t.id, { title: v }); else setTitle(t.title) }
  const saveDetails = () => { if (details !== (t.details || '')) onUpdate(t.id, { details }) }
  const send = async () => {
    const v = comment.trim(); if (!v) return
    setComment('')
    const tmp = { id: 'tmp' + Date.now(), task_id: t.id, author: ctx.meEmail, body: v, created_at: new Date().toISOString(), _pending: true }
    setComments((c) => [...(c || []), tmp])
    try { const c = await api.addComment(t.id, ctx.meEmail, v); setComments((cs) => cs.map((x) => (x.id === tmp.id ? c : x))) } catch (e) { setComments((cs) => cs.filter((x) => x.id !== tmp.id)); setComment(v); toast(niceError(e), 'alert') }
  }
  const delComment = async (id) => { const before = comments; setComments((c) => c.filter((x) => x.id !== id)); try { await api.deleteComment(id) } catch (e) { setComments(before); toast(niceError(e), 'alert') } }
  const overdue = isOverdue(t, ctx.now)

  return (
    <aside className="flex w-[420px] shrink-0 animate-slideIn flex-col border-l border-line bg-white" aria-label="დავალების დეტალები">
      <div className="flex items-center justify-between px-6 pt-5">
        {canStatus ? <StatusPicker align="left" value={t.status} onChange={(k) => onUpdate(t.id, { status: k })} /> : <span className={`rounded-full px-3 py-1 text-[12px] ${STATUSES[t.status].tone}`}>{STATUSES[t.status].label}</span>}
        <button onClick={onClose} aria-label="დახურვა" className="grid h-9 w-9 place-items-center rounded-full text-mute transition hover:bg-soft hover:text-ink" title="დახურვა (Esc)"><X size={17} /></button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6">
        <textarea value={title} readOnly={!canEdit || pending} onChange={(e) => setTitle(e.target.value)} onBlur={saveTitle} aria-label="სათაური"
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }} rows={2}
          className="mt-4 w-full resize-none bg-transparent text-[22px] font-medium leading-snug tracking-[-0.01em]" />
        <div className="flex items-center gap-2 text-[13px] text-sub">
          <Avatar name={ctx.nameOf(t.created_by)} size={22} /> {ctx.nameOf(t.created_by)} <ArrowRight size={13} className="text-mute" /> <Avatar name={ctx.nameOf(t.assignee)} size={22} /> {ctx.nameOf(t.assignee)}
        </div>
        {!pending && <TaskMiro key={t.id} task={t} board={ctx.boards[t.project]} canEdit={canStatus} onUpdate={onUpdate} />}
        {overdue && <div role="alert" className="mt-4 flex items-center gap-2 rounded-xl bg-[#FEF2F2] px-3.5 py-2.5 text-[13px] text-danger"><AlertTriangle size={14} />ვადა გავიდა</div>}

        {canStatus && t.status !== 'done' && !pending && (
          <button onClick={() => onUpdate(t.id, { status: 'done' })} className="btn-primary mt-5 h-11 w-full text-[14px]"><Check size={16} /> შესრულებულია</button>
        )}

        <Section label="ვადა">
          <div className="flex gap-2">
            <label className="flex h-10 flex-1 items-center gap-2 rounded-xl border border-line px-3 transition focus-within:border-ink">
              <CalendarDays size={14} className="text-mute" />
              <input type="date" disabled={!canStatus || pending} value={t.due || ''} onChange={(e) => onUpdate(t.id, { due: e.target.value || null })} aria-label="თარიღი" className="w-full bg-transparent text-[13px]" />
            </label>
            <label className="flex h-10 w-[130px] items-center gap-2 rounded-xl border border-line px-3 transition focus-within:border-ink">
              <Clock size={14} className="text-mute" />
              <input type="time" disabled={!canStatus || pending} value={hm(t.due_time)} onChange={(e) => onUpdate(t.id, { due_time: e.target.value || null })} aria-label="საათი" className="w-full bg-transparent text-[13px]" />
            </label>
          </div>
          {canStatus && OPEN(t.status) && (
            <div className="mt-2 flex gap-1.5">
              {[['დღეს', 0], ['ხვალ', 1], ['+1 კვირა', 7]].map(([l, n]) => (
                <button key={l} className="btn h-8 px-3 text-[12px]" onClick={() => onUpdate(t.id, { due: addDays(todayKey(), n) })}>{l}</button>
              ))}
            </div>
          )}
        </Section>

        <Section label="აღწერა">
          <textarea value={details} readOnly={!canEdit || pending} onChange={(e) => setDetails(e.target.value)} onBlur={saveDetails} rows={3} aria-label="აღწერა"
            placeholder={canEdit ? 'დაამატე აღწერა…' : 'აღწერა არ არის'} className="w-full resize-none rounded-xl border border-line px-3.5 py-2.5 text-[14px] leading-relaxed transition placeholder:text-[#A3A3A3] focus:border-ink" />
          {t.note && <p className="mt-2 rounded-xl bg-soft px-3.5 py-2.5 text-[13px]"><span className="text-mute">შენიშვნა: </span>{t.note}</p>}
        </Section>

        <details className="group/more mt-5" open={false}>
          <summary className="flex cursor-pointer list-none items-center gap-1.5 text-[13px] text-mute hover:text-ink">
            <ChevronDown size={14} className="transition-transform group-open/more:rotate-180" /> მეტი: შემსრულებელი, პროექტი, ტიპი
          </summary>
          <div className="mt-3 flex flex-wrap gap-2">
            <Choice icon={User} disabled={!canEdit || pending} value={t.assignee} options={ctx.profiles.map((p) => p.email)} render={ctx.nameOf} onChange={(v) => onUpdate(t.id, { assignee: v })} placeholder="შემსრულებელი" />
            <Choice icon={FolderOpen} disabled={!canEdit || pending} value={t.project} options={ctx.projects} onChange={(v) => onUpdate(t.id, { project: v })} placeholder="პროექტი" allowEmpty />
            <Choice icon={Tag} disabled={!canEdit || pending} value={t.type} options={ctx.types} onChange={(v) => onUpdate(t.id, { type: v })} placeholder="ტიპი" allowEmpty />
          </div>
          <div className="mt-3 space-y-0.5 text-[12px] text-mute">
            <div>შეიქმნა {fmtStamp(t.created_at)}</div>
            {t.status === 'done' && t.done_at && <div>შესრულდა {fmtStamp(t.done_at)}</div>}
          </div>
        </details>

        <Section label={`კომენტარები${comments?.length ? ` · ${comments.length}` : ''}`}>
          <div ref={listRef} className="space-y-2">
            {comments === null && <p className="text-[13px] text-mute">იტვირთება…</p>}
            {comments?.map((c) => {
              const mine = c.author === ctx.meEmail
              return (
                <div key={c.id} className={`group animate-fadeUp rounded-2xl px-4 py-3 ${mine ? 'ml-8 bg-ink text-white' : 'mr-8 bg-soft'} ${c._pending ? 'opacity-60' : ''}`}>
                  <div className={`flex items-center justify-between text-[11px] ${mine ? 'text-white/60' : 'text-mute'}`}>
                    <span>{mine ? 'მე' : ctx.nameOf(c.author)} · {fmtStamp(c.created_at)}</span>
                    {(mine || ctx.isAdmin) && !c._pending && <button onClick={() => delComment(c.id)} aria-label="კომენტარის წაშლა" className="opacity-0 transition hover:text-danger group-hover:opacity-100 focus:opacity-100"><Trash2 size={12} /></button>}
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-[14px] leading-relaxed">{c.body}</p>
                </div>
              )
            })}
          </div>
          {!pending && (
            <div className="mt-3 flex items-end gap-2 rounded-2xl border border-line p-1.5 pl-4 transition focus-within:border-ink">
              <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={1} aria-label="კომენტარი" onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }}
                placeholder="დაწერე კომენტარი…" className="min-h-[36px] flex-1 resize-none bg-transparent py-2 text-[14px] placeholder:text-[#A3A3A3]" />
              <button onClick={send} disabled={!comment.trim()} aria-label="გაგზავნა" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ink text-white transition disabled:opacity-20"><Send size={14} /></button>
            </div>
          )}
        </Section>
      </div>
      {canEdit && !pending && (
        <div className="flex items-center border-t border-line px-6 py-3">
          {confirmDel ? (
            <div className="flex items-center gap-2 text-[13px]">
              <span>წავშალო?</span>
              <button onClick={() => onRemove(t.id)} className="inline-flex h-8 items-center rounded-full bg-danger px-3.5 text-white">დიახ, წაშალე</button>
              <button onClick={() => setConfirmDel(false)} className="btn-ghost h-8">გაუქმება</button>
            </div>
          ) : <button onClick={() => setConfirmDel(true)} className="btn-ghost h-8 px-2 hover:!text-danger"><Trash2 size={14} /> წაშლა</button>}
        </div>
      )}
    </aside>
  )
}
const Section = ({ label, children }) => <section className="mt-6"><div className="label mb-2">{label}</div>{children}</section>

// ======================================================================
function TeamView({ ctx, profiles, lists, reload, toast, tasks, selectedId, onSelect, onDeselect, onCreate, onUpdate }) {
  const [editing, setEditing] = useState(null) // profile or {} for new
  const [personEmail, setPersonEmail] = useState(null)
  const person = profiles.find((p) => p.email === personEmail)
  const [accounts, setAccounts] = useState({})
  useEffect(() => { profiles.forEach((p) => api.hasAccount(p.email).then((v) => setAccounts((a) => ({ ...a, [p.email]: v }))).catch(() => {})) }, [profiles])
  if (person) {
    const theirs = tasks.filter((t) => t.assignee === person.email)
    return (<>
      <TaskList key={person.email} view="person" tasks={theirs} ctx={ctx} selectedId={selectedId} onSelect={onSelect} onCreate={onCreate} onUpdate={onUpdate}
        title={person.name} person={person.email}
        top={<div className="mb-6 flex items-center justify-between">
          <button onClick={() => { setPersonEmail(null); onDeselect() }} className="btn-ghost -ml-3"><ArrowLeft size={15} /> გუნდი</button>
          <button onClick={() => setEditing(person)} className="btn"><Settings size={14} /> პროფილი</button>
        </div>} />
      {editing && <ProfileModal p={editing} ctx={ctx} hasAccount={accounts[person.email]} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload() }} toast={toast} />}
    </>)
  }
  return (
    <div className="mx-auto max-w-[760px] px-10 pb-24 pt-12">
      <div className="flex items-end justify-between">
        <div><div className="text-[13px] text-mute">მხოლოდ ადმინისთვის</div><h1 className="mt-1 text-[40px] font-medium leading-[1.1] tracking-[-0.03em]">გუნდი</h1></div>
        <button className="pill-solid" onClick={() => setEditing({})}><UserPlus size={14} /> თანამშრომლის დამატება</button>
      </div>
      <ul className="mt-8 border-t border-line">
        {profiles.map((p) => (
          <li key={p.email} onClick={() => setPersonEmail(p.email)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setPersonEmail(p.email)} className={`group flex cursor-pointer items-center gap-4 border-b border-line py-4 transition-colors hover:bg-[#fafafa] ${p.active ? '' : 'opacity-50'}`}>
            <Avatar name={p.name} size={34} />
            <div className="min-w-0 flex-1"><div className="text-[16px]">{p.name}</div><div className="text-[12px] text-mute">{p.email}</div></div>
            <span className="text-[13px] tabular-nums text-sub">{tasks.filter((t) => t.assignee === p.email && OPEN(t.status)).length} აქტიური</span>
            {p.role === 'admin' && <span className="rounded-full bg-ink px-3 py-1 text-[12px] text-white">ადმინი</span>}
            {!p.active && <span className="rounded-full bg-soft px-3 py-1 text-[12px] text-mute">გათიშული</span>}
            <span className={`rounded-full px-3 py-1 text-[12px] ${accounts[p.email] ? 'bg-[#ecf8f0] text-[#13803b]' : 'bg-[#fff4e5] text-[#a35a00]'}`}>{accounts[p.email] === undefined ? '…' : accounts[p.email] ? 'შემოსულია' : 'ჯერ არ შემოსულა'}</span>
            <button onClick={(e) => { e.stopPropagation(); setEditing(p) }} aria-label={`${p.name}: პროფილის რედაქტირება`} title="პროფილი" className="grid h-8 w-8 place-items-center rounded-full text-mute hover:bg-soft hover:text-ink"><Pencil size={14} /></button>
            <ChevronRight size={16} className="text-mute" />
          </li>
        ))}
      </ul>
      <p className="mt-4 text-[12px] text-mute">დააჭირე თანამშრომელს, რომ მისი დავალებები ნახო. ახალი თანამშრომელი პირველად შესვლისას თავად ქმნის პაროლს („პირველად შედიხარ?“). პაროლის დავიწყების შემთხვევაში აქედან დაუყენებ ახალს.</p>

      <div className="mt-14 grid grid-cols-2 gap-10">
        <ListEditor title="პროექტები" kind="project" items={lists.filter((l) => l.kind === 'project')} reload={reload} toast={toast} />
        <ListEditor title="დავალების ტიპები" kind="type" items={lists.filter((l) => l.kind === 'type')} reload={reload} toast={toast} />
      </div>
      <Knowledge nameOf={ctx.nameOf} toast={toast} />
      {editing && <ProfileModal p={editing} ctx={ctx} hasAccount={accounts[editing.email]} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload() }} toast={toast} />}
    </div>
  )
}

function ListEditor({ title, kind, items, reload, toast }) {
  const [v, setV] = useState('')
  const [linking, setLinking] = useState(null) // პროექტი, რომლის დაფის ბმულიც იწერება
  const boards = kind === 'project'
  const saveUrl = async (url) => { try { await api.setListUrl(kind, linking, url); setLinking(null); toast(url ? 'დაფა მიებულია' : 'ბმული მოიხსნა'); reload() } catch (e) { toast(niceError(e), 'alert') } }
  const add = async (e) => { e.preventDefault(); const name = v.trim(); if (!name) return; setV(''); try { await api.addListItem(kind, name, items.length + 1); reload() } catch (e2) { toast(niceError(e2), 'alert') } }
  const del = async (name) => { try { await api.removeListItem(kind, name); reload() } catch (e) { toast(niceError(e), 'alert') } }
  return (
    <section>
      <div className="label mb-3">{title}</div>
      <div className="flex flex-wrap gap-2">
        {items.map((i) => (
          <span key={i.name} className="group inline-flex items-center gap-1.5 rounded-full border border-line py-1 pl-3 pr-1.5 text-[13px]">
            {i.name}
            {boards && <button onClick={() => setLinking(linking === i.name ? null : i.name)} aria-label={`${i.name}: Miro-ს დაფის ბმული`} title={i.url ? 'Miro-ს დაფა მიებულია' : 'მიაბი Miro-ს დაფა'} className={`rounded-full px-1.5 text-[11px] ${miroUrl(i.url) ? 'bg-ink text-white' : 'border border-line text-mute hover:text-ink'}`}>Miro</button>}
            <button onClick={() => del(i.name)} className="grid h-5 w-5 place-items-center rounded-full text-mute hover:bg-soft hover:text-[#e5484d]"><X size={12} /></button>
          </span>
        ))}
      </div>
      {linking && <div className="mt-3"><div className="text-[12px] text-mute">{linking}: Miro-ს დაფა</div><MiroForm key={linking} label={`${linking}: Miro-ს დაფის ბმული`} value={items.find((i) => i.name === linking)?.url} onSave={saveUrl} onCancel={() => setLinking(null)} /></div>}
      <form onSubmit={add} className="mt-3 flex items-center gap-2 border-b border-line py-1 focus-within:border-ink">
        <Plus size={14} className="text-mute" /><input value={v} onChange={(e) => setV(e.target.value)} placeholder="დამატება" className="flex-1 bg-transparent text-[13px]" />
      </form>
    </section>
  )
}

function Modal({ title, onClose, children }) {
  return createPortal(
    <div className="fixed inset-0 z-[90] grid place-items-center bg-black/20 p-6 backdrop-blur-[2px]" onMouseDown={onClose}>
      <div onMouseDown={(e) => e.stopPropagation()} className="max-h-full w-full max-w-[480px] animate-fadeUp overflow-y-auto rounded-3xl bg-white p-8 shadow-[0_30px_80px_rgba(0,0,0,.18)]">
        <div className="flex items-center justify-between">
          <h2 className="text-[24px] font-medium tracking-[-0.02em]">{title}</h2>
          <button onClick={onClose} className="grid h-8 w-8 place-items-center rounded-full text-mute hover:bg-soft hover:text-ink"><X size={16} /></button>
        </div>
        {children}
      </div>
    </div>, document.body)
}

function ProfileModal({ p, ctx, hasAccount, onClose, onSaved, toast }) {
  const isNew = !p.email
  const [email, setEmail] = useState(p.email || '')
  const [name, setName] = useState(p.name || '')
  const [role, setRole] = useState(p.role || 'user')
  const [active, setActive] = useState(p.active !== false)
  const [pass, setPass] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async (e) => {
    e.preventDefault(); setBusy(true)
    try {
      if (!isNew && p.email === ctx.meEmail && role !== 'admin') throw new Error('საკუთარ თავს ადმინის როლს ვერ მოუხსნი')
      await api.saveProfile({ email, name: name.trim() || email, role, active })
      if (pass) await api.setPassword(email.trim().toLowerCase(), pass)
      toast(isNew ? `დაემატა: ${name || email}` : 'შენახულია'); onSaved()
    } catch (e2) { toast(niceError(e2), 'alert') } finally { setBusy(false) }
  }
  return (
    <Modal title={isNew ? 'ახალი თანამშრომელი' : p.name} onClose={onClose}>
      <form onSubmit={save} className="mt-6 space-y-5">
        <Field label="ელფოსტა"><input type="email" required disabled={!isNew} value={email} onChange={(e) => setEmail(e.target.value)} className="field disabled:text-mute" /></Field>
        <Field label="სახელი და გვარი"><input required value={name} onChange={(e) => setName(e.target.value)} className="field" /></Field>
        <div className="flex items-center justify-between">
          <span className="text-[14px]">როლი</span>
          <div className="flex gap-1.5">{[['user', 'თანამშრომელი'], ['admin', 'ადმინი']].map(([v, l]) => <button type="button" key={v} onClick={() => setRole(v)} className={`rounded-full border px-3 py-1 text-[13px] ${role === v ? 'border-ink bg-ink text-white' : 'border-line'}`}>{l}</button>)}</div>
        </div>
        <div className="flex items-center justify-between"><span className="text-[14px]">აქტიური</span><Toggle on={active} onChange={setActive} /></div>
        {!isNew && (
          hasAccount
            ? <Field label="ახალი პაროლი (თუ დაავიწყდა)"><PasswordInput value={pass} onChange={(e) => setPass(e.target.value)} placeholder="ცარიელი = არ იცვლება" /></Field>
            : <p className="rounded-xl bg-soft px-3.5 py-2.5 text-[13px] text-mute">ჯერ არ შემოსულა. პირველად შესვლისას თავად შექმნის პაროლს.</p>
        )}
        {isNew && <p className="rounded-xl bg-soft px-3.5 py-2.5 text-[13px] text-mute">შეატყობინე, რომ დააყენოს ISYNC Tasks და დააჭიროს „პირველად შედიხარ?“, შემდეგ ამ მეილით შექმნას პაროლი.</p>}
        <button disabled={busy} className="pill-solid w-full justify-center py-3 disabled:opacity-50">{busy && <Loader2 size={14} className="animate-spin" />}შენახვა</button>
      </form>
    </Modal>
  )
}

function PasswordModal({ onClose, toast }) {
  const [a, setA] = useState(''), [b, setB] = useState(''), [busy, setBusy] = useState(false)
  const save = async (e) => {
    e.preventDefault(); if (a !== b) return toast('პაროლები არ ემთხვევა', 'alert')
    setBusy(true); try { await api.changePassword(a); toast('პაროლი შეიცვალა'); onClose() } catch (e2) { toast(niceError(e2), 'alert') } finally { setBusy(false) }
  }
  return (
    <Modal title="პაროლის შეცვლა" onClose={onClose}>
      <form onSubmit={save} className="mt-6 space-y-5">
        <Field label="ახალი პაროლი (მინ. 6 სიმბოლო)"><PasswordInput autoFocus required minLength={6} value={a} onChange={(e) => setA(e.target.value)} /></Field>
        <Field label="გაიმეორე"><PasswordInput required value={b} onChange={(e) => setB(e.target.value)} /></Field>
        <button disabled={busy} className="pill-solid w-full justify-center py-3 disabled:opacity-50">შეცვლა</button>
      </form>
    </Modal>
  )
}

function SettingsModal({ onClose }) {
  const [s, setS] = useState(LS.get('settings', { before: 15 }))
  const [auto, setAuto] = useState(false)
  const [ver, setVer] = useState(null)
  useEffect(() => { desktop?.getAutostart?.().then(setAuto); desktop?.getUpdate?.().then(setVer) }, [])
  const set = (k, v) => { const n = { ...s, [k]: v }; setS(n); LS.set('settings', n) }
  return (
    <Modal title="პარამეტრები" onClose={onClose}>
      <div className="mt-6 space-y-5">
        <div className="flex items-center justify-between gap-6">
          <div><div className="text-[14px]">შეხსენება ვადამდე</div><div className="text-[12px] text-mute">როცა დავალებას საათიც აქვს</div></div>
          <select value={s.before} onChange={(e) => set('before', +e.target.value)} className="rounded-full border border-line bg-white px-3 py-1.5 text-[13px]">
            {[[0, 'გამორთული'], [5, '5 წუთით ადრე'], [15, '15 წუთით ადრე'], [30, '30 წუთით ადრე'], [60, '1 საათით ადრე']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
        <button className="pill" onClick={() => notify('სატესტო შეტყობინება', 'ასე გამოჩნდება ახალი დავალება და შეხსენება.')}><Bell size={14} /> შეტყობინების ტესტი</button>
        {desktop && (
          <div className="flex items-center justify-between gap-6 border-t border-line pt-5">
            <div><div className="text-[14px]">კომპიუტერის ჩართვისას გაეშვას</div><div className="text-[12px] text-mute">ფონურ რეჟიმში, რომ ახალი დავალება არ გამოგრჩეს</div></div>
            <Toggle on={auto} onChange={async (v) => setAuto(await desktop.setAutostart(v))} />
          </div>
        )}
        {desktop && (
          <div className="flex items-center justify-between gap-6 border-t border-line pt-5">
            <div><div className="text-[14px]">ISYNC Tasks {ver?.current}</div><div className="text-[12px] text-mute">{ver?.status === 'latest' ? 'უახლესი ვერსია გაქვს' : ver?.status === 'ready' ? `ვერსია ${ver.version} მზადაა` : 'განახლება ავტომატურად მოწმდება'}</div></div>
            {ver?.status === 'ready' ? <button className="pill-solid" onClick={() => desktop.installUpdate()}>განახლება</button> : <button className="pill" onClick={() => desktop.checkUpdate()}><RefreshCw size={14} /> შემოწმება</button>}
          </div>
        )}
      </div>
    </Modal>
  )
}
const Toggle = ({ on, onChange }) => (
  <button type="button" onClick={() => onChange(!on)} className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${on ? 'bg-ink' : 'bg-[#dcdcdc]'}`}>
    <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? 'left-[22px]' : 'left-0.5'}`} />
  </button>
)
