import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Plus, X, Check, Clock, MessageSquare, Trash2, Settings, Search, Send, AlertTriangle, LogOut, KeyRound, Users,
  Inbox, ArrowUpRight, LayoutList, ChevronDown, Bell, RefreshCw, UserPlus, Loader2, CalendarDays, FolderOpen, Tag, User, Eye, EyeOff,
} from 'lucide-react'
import { api, isDemo, niceError } from './api.js'
import {
  STATUSES, STATUS_ORDER, OPEN, BUCKETS, bucketOf, sortTasks, isOverdue, deadlineOf, todayKey, addDays, relDue, fmtDay,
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
  const [me, setMe] = useState(undefined) // undefined = checking, null = signed out
  useEffect(() => {
    api.session().then(setMe).catch(() => setMe(null))
    return api.onAuth((e) => setMe(e))
  }, [])
  if (me === undefined) return <Splash />
  if (!me) return <Login onDone={setMe} />
  return <Main meEmail={me} onSignOut={async () => { await api.signOut(); setMe(null) }} />
}

const Splash = () => <div className="grid h-full place-items-center"><Logo big /></div>

// პაროლის ველი "თვალით" — დაჭერით ჩანს რას წერ
function PasswordInput(props) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <input {...props} type={show ? 'text' : 'password'} className="field pr-9" />
      <button type="button" tabIndex={-1} onClick={() => setShow((v) => !v)} title={show ? 'დამალვა' : 'ჩვენება'}
        className="absolute right-0 top-1/2 -translate-y-1/2 p-1.5 text-mute hover:text-ink">
        {show ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>
    </div>
  )
}

const Logo = ({ big }) => (
  <span className={`font-logo select-none leading-none ${big ? 'text-[48px]' : 'text-[28px]'}`}>ISync.</span>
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
    <div className="flex h-full">
      <div className="flex flex-1 flex-col justify-between px-14 py-12">
        <Logo />
        <form onSubmit={submit} className="w-full max-w-[380px] animate-fadeUp">
          <div className="label">{mode === 'in' ? 'დავალებები' : 'პირველი შესვლა'}</div>
          <h1 className="mt-1 text-[40px] font-medium leading-[1.1] tracking-[-0.03em]">{mode === 'in' ? 'შესვლა' : 'შექმენი პაროლი'}</h1>
          {mode === 'first' && <p className="mt-2 text-[13px] text-mute">ჩაწერე სამსახურის მეილი, რომელიც ადმინმა დაამატა, და მოიფიქრე პაროლი.</p>}
          <div className="mt-8 space-y-5">
            <Field label="ელფოსტა"><input autoFocus={!email} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="field" placeholder="name@isync.ge" /></Field>
            <Field label={mode === 'in' ? 'პაროლი' : 'ახალი პაროლი (მინ. 6 სიმბოლო)'}><PasswordInput autoFocus={!!email} required value={pass} onChange={(e) => setPass(e.target.value)} /></Field>
            {mode === 'first' && <Field label="გაიმეორე პაროლი"><PasswordInput required value={pass2} onChange={(e) => setPass2(e.target.value)} /></Field>}
          </div>
          {err && <div className="mt-5 flex items-center gap-2 rounded-xl bg-[#fdeeee] px-3.5 py-2.5 text-[13px] text-[#c4262b]"><AlertTriangle size={14} />{err}</div>}
          <button disabled={busy} className="pill-solid mt-8 w-full justify-center py-3 text-[14px] disabled:opacity-50">
            {busy ? <Loader2 size={15} className="animate-spin" /> : null}{mode === 'in' ? 'შესვლა' : 'პაროლის შექმნა და შესვლა'}
          </button>
          <button type="button" onClick={() => { setMode(mode === 'in' ? 'first' : 'in'); setErr('') }} className="mt-4 w-full text-center text-[13px] text-mute underline-offset-4 hover:text-ink hover:underline">
            {mode === 'in' ? 'პირველად შედიხარ? შექმენი პაროლი' : 'უკვე მაქვს პაროლი: შესვლა'}
          </button>
          {isDemo && <p className="mt-6 rounded-xl bg-soft px-3.5 py-2.5 text-[12px] text-mute">დემო რეჟიმი: შედი admin@demo.ge-ით და ნებისმიერი პაროლით.</p>}
        </form>
        <div className="text-[12px] text-mute">ISYNC · შიდა სისტემა</div>
      </div>
      <div className="hidden w-[44%] items-end bg-ink p-14 text-white lg:flex">
        <div>
          <div className="text-[13px] text-white/50">გუნდის დავალებები</div>
          <p className="mt-3 max-w-[420px] text-[28px] font-medium leading-snug tracking-[-0.02em]">ვინ რას აკეთებს, რა ვადაში და რა ეტაპზეა: ერთ ადგილას.</p>
        </div>
      </div>
    </div>
  )
}
const Field = ({ label, children }) => <label className="block"><span className="label">{label}</span>{children}</label>

// ======================================================================
function Main({ meEmail, onSignOut }) {
  const [data, setData] = useState(null)
  const [err, setErr] = useState('')
  const [view, setView] = useState(LS.get('view', 'mine'))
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
              toast(`ახალი დავალება: ${t.title}`, 'alert')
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
  const patchLocal = (id, patch) => setData((d) => { const tasks = d.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)); tasksRef.current = tasks; return { ...d, tasks } })
  const update = async (id, patch) => {
    const before = data.tasks.find((t) => t.id === id)
    const p = { ...patch }
    if (p.status) p.done_at = p.status === 'done' ? new Date().toISOString() : null
    patchLocal(id, p)
    try { const row = await api.updateTask(id, patch); patchLocal(id, row) } catch (e) { patchLocal(id, before); toast(niceError(e), 'alert') }
  }
  const create = async (t) => {
    const tmp = { id: 'tmp' + Date.now(), created_by: meEmail, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), comment_count: 0, details: '', note: '', ...t, _pending: true }
    setData((d) => ({ ...d, tasks: [...d.tasks, tmp] }))
    try {
      const row = await api.insertTask(t)
      setData((d) => { const tasks = d.tasks.map((x) => (x.id === tmp.id ? row : x)); tasksRef.current = tasks; return { ...d, tasks } })
      if (t.assignee !== meEmail) toast(`დავალება გაეგზავნა: ${nameOf(t.assignee)}`)
    } catch (e) { setData((d) => ({ ...d, tasks: d.tasks.filter((x) => x.id !== tmp.id) })); toast(niceError(e), 'alert') }
  }
  const remove = async (id) => {
    const t = data.tasks.find((x) => x.id === id)
    setData((d) => ({ ...d, tasks: d.tasks.filter((x) => x.id !== id) })); setSelectedId(null)
    try { await api.deleteTask(id); toast(`წაიშალა: ${t.title}`) } catch (e) { setData((d) => ({ ...d, tasks: [...d.tasks, t] })); toast(niceError(e), 'alert') }
  }

  // ---------- keyboard ----------
  useEffect(() => {
    const onKey = (e) => {
      const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)
      if (e.key === 'Escape') { setSelectedId(null); setModal(null) }
      if (!typing && (e.key === 'n' || e.key === 'N')) { e.preventDefault(); if (view === 'team') setView('mine'); setTimeout(() => document.getElementById('quick-add')?.focus(), 30) }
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
  const mine = tasks.filter((t) => t.assignee === meEmail)
  const given = tasks.filter((t) => t.created_by === meEmail && t.assignee !== meEmail)
  const overdueMine = mine.filter((t) => isOverdue(t, now)).length
  const selected = tasks.find((t) => t.id === selectedId) || null
  const types = data.lists.filter((l) => l.kind === 'type').map((l) => l.name)
  const projects = data.lists.filter((l) => l.kind === 'project').map((l) => l.name)
  const activeProfiles = profiles.filter((p) => p.active)

  const views = [
    { id: 'mine', label: 'ჩემი', icon: Inbox, count: mine.filter((t) => OPEN(t.status)).length },
    { id: 'given', label: 'გაცემული', icon: ArrowUpRight, count: given.filter((t) => OPEN(t.status)).length },
    ...(isAdmin ? [{ id: 'all', label: 'ყველა', icon: LayoutList }, { id: 'team', label: 'გუნდი', icon: Users }] : []),
  ]
  const listFor = view === 'mine' ? mine : view === 'given' ? given : tasks
  const ctx = { meEmail, isAdmin, nameOf, byEmail, profiles: activeProfiles, types, projects, now }

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-[72px] shrink-0 items-center gap-10 border-b border-line px-8">
        <button onClick={() => setView('mine')}><Logo /></button>
        <nav className="flex items-center gap-6">
          {views.map((n) => (
            <button key={n.id} onClick={() => { setView(n.id); setSelectedId(null) }} className={`relative flex items-center gap-1.5 py-1 text-[15px] transition-colors ${view === n.id ? 'text-ink' : 'text-mute hover:text-ink'}`}>
              {n.label}{n.count ? <span className="text-[12px] tabular-nums text-mute">{n.count}</span> : null}
              <span className={`absolute -bottom-0.5 left-0 h-px bg-ink transition-all duration-300 ${view === n.id ? 'w-full' : 'w-0'}`} />
            </button>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-4">
          {!online && <span className="rounded-full bg-[#fff4e5] px-3 py-1 text-[12px] text-[#a35a00]">კავშირი არ არის</span>}
          {overdueMine > 0 && <button onClick={() => setView('mine')} className="inline-flex items-center gap-1.5 rounded-full bg-[#fdeeee] px-3 py-1 text-[12px] text-[#c4262b]"><AlertTriangle size={13} /> ვადაგასული: {overdueMine}</button>}
          <span className="tabular-nums text-[13px] text-mute">{nowHM()}</span>
          <UserMenu me={meP} onPassword={() => setModal('password')} onSettings={() => setModal('settings')} onSignOut={onSignOut} />
        </div>
      </header>
      <UpdateBar />

      <div className="flex min-h-0 flex-1">
        <main className="min-w-0 flex-1 overflow-y-auto">
          {view === 'team' ? <TeamView ctx={ctx} profiles={profiles} lists={data.lists} reload={load} toast={toast} /> : (
            <TaskList key={view} view={view} tasks={listFor} ctx={ctx} selectedId={selectedId}
              onSelect={(id) => setSelectedId((s) => (s === id ? null : id))} onCreate={create} onUpdate={update} />
          )}
        </main>
        {selected && view !== 'team' && (
          <DetailPanel key={selected.id} task={selected} ctx={ctx} tick={commentTick} onClose={() => setSelectedId(null)} onUpdate={update} onRemove={remove} toast={toast} />
        )}
      </div>

      {modal === 'password' && <PasswordModal onClose={() => setModal(null)} toast={toast} />}
      {modal === 'settings' && <SettingsModal onClose={() => setModal(null)} toast={toast} />}

      <div className="pointer-events-none fixed bottom-6 left-1/2 z-[120] flex -translate-x-1/2 flex-col items-center gap-2">
        {toasts.map((t) => (
          <div key={t.id} className={`flex max-w-[560px] animate-fadeUp items-center gap-2.5 rounded-full px-5 py-2.5 text-[13px] shadow-[0_8px_30px_rgba(0,0,0,.12)] ${t.kind === 'alert' ? 'bg-[#e5484d] text-white' : 'bg-ink text-white'}`}>
            {t.kind === 'alert' ? <Bell size={15} /> : <Check size={15} />}<span className="truncate">{t.text}</span>
          </div>
        ))}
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
    <Popover button={(open) => (
      <span className={`inline-flex items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-[13px] transition ${open ? 'border-ink' : 'border-line hover:border-ink'}`}>
        <Avatar name={me.name} /> {me.name.split(' ')[0]} <ChevronDown size={13} className="text-mute" />
      </span>
    )}>
      {(close) => (<>
        <div className="px-3 pb-2 pt-1.5"><div className="text-[14px] font-medium">{me.name}</div><div className="text-[12px] text-mute">{me.email}{me.role === 'admin' ? ' · ადმინი' : ''}</div></div>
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
    const shut = () => setPos(null), esc = (e) => e.key === 'Escape' && setPos(null)
    document.addEventListener('mousedown', close); window.addEventListener('resize', shut); window.addEventListener('scroll', shut, true); window.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', close); window.removeEventListener('resize', shut); window.removeEventListener('scroll', shut, true); window.removeEventListener('keydown', esc) }
  }, [pos])
  const style = { width, [align === 'right' ? 'right' : 'left']: pos?.x, [pos?.up ? 'bottom' : 'top']: pos?.y }
  return (
    <span onClick={(e) => e.stopPropagation()} className="inline-flex">
      <button type="button" ref={btn} onClick={toggle} className={disabled ? 'cursor-default' : ''}>{button(!!pos)}</button>
      {pos && createPortal(
        <div ref={menu} onClick={(e) => e.stopPropagation()} style={style} className="fixed z-[100] max-h-[60vh] animate-fadeUp overflow-y-auto rounded-2xl border border-line bg-white p-1.5 shadow-[0_16px_50px_rgba(0,0,0,.16)]">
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
function StatusPicker({ value, onChange }) {
  const s = STATUSES[value]
  return (
    <Popover width={224} button={() => (
      <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-[12px] transition hover:brightness-95 ${s.tone}`}>
        <span className="h-1.5 w-1.5 rounded-full" style={{ background: value === 'urgent' ? '#fff' : s.dot }} />{s.label}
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
const NEXT = { todo: 'progress', urgent: 'progress', progress: 'done', postponed: 'progress', done: 'todo', blocked: 'todo' }
const TITLES = {
  mine: ['ჩემი დავალებები', 'რაც მე უნდა გავაკეთო'],
  given: ['გაცემული', 'რაც სხვებს დავავალე'],
  all: ['ყველა დავალება', 'მთელი გუნდი'],
}

function TaskList({ view, tasks, ctx, selectedId, onSelect, onCreate, onUpdate }) {
  const [filter, setFilter] = useState('open')
  const [project, setProject] = useState('')
  const [person, setPerson] = useState('')
  const [query, setQuery] = useState('')
  const [showClosed, setShowClosed] = useState(false)
  const today = todayKey()

  const filtered = useMemo(() => {
    let l = tasks
    if (filter === 'open') l = l.filter((t) => OPEN(t.status) || (showClosed && !OPEN(t.status)))
    else if (filter !== 'all') l = l.filter((t) => t.status === filter)
    if (project) l = l.filter((t) => t.project === project)
    if (person) l = l.filter((t) => (view === 'mine' ? t.created_by : t.assignee) === person)
    if (query.trim()) { const q = query.toLowerCase(); l = l.filter((t) => (t.title + ' ' + t.details + ' ' + t.project + ' ' + t.type).toLowerCase().includes(q)) }
    return sortTasks(l)
  }, [tasks, filter, project, person, query, showClosed, view])

  const groups = useMemo(() => {
    const g = {}
    filtered.forEach((t) => { const b = bucketOf(t, today); (g[b] = g[b] || []).push(t) })
    return BUCKETS.filter(([b]) => g[b]?.length).map(([b, label]) => [b, label, g[b]])
  }, [filtered, today])

  const counts = useMemo(() => { const c = { all: tasks.length, open: 0 }; STATUS_ORDER.forEach((s) => (c[s] = 0)); tasks.forEach((t) => { c[t.status]++; if (OPEN(t.status)) c.open++ }); return c }, [tasks])
  const closedCount = tasks.filter((t) => !OPEN(t.status)).length
  const doneToday = tasks.filter((t) => t.status === 'done' && t.done_at && t.done_at.slice(0, 10) === today).length
  const dueToday = tasks.filter((t) => t.due === today).length
  const [title, sub] = TITLES[view]
  const peopleOpts = ctx.profiles.map((p) => p.email)

  return (
    <div className="mx-auto max-w-[960px] px-8 pb-24 pt-10">
      <div className="flex items-end justify-between gap-6">
        <div>
          <div className="label">{sub}</div>
          <h1 className="mt-1 text-[44px] font-medium leading-[1.05] tracking-[-0.03em]">{title}</h1>
        </div>
        <div className="flex gap-8 pb-1.5 text-right">
          <Stat n={counts.open} label="აქტიური" />
          <Stat n={dueToday} label="დღის ვადით" />
          <Stat n={doneToday} label="დღეს შესრულდა" />
        </div>
      </div>

      <QuickAdd ctx={ctx} view={view} onCreate={onCreate} />

      <div className="mt-10 flex flex-wrap items-center gap-2">
        <Chip active={filter === 'open'} onClick={() => setFilter('open')} label="აქტიური" n={counts.open} />
        {STATUS_ORDER.map((s) => <Chip key={s} active={filter === s} onClick={() => setFilter(s)} label={STATUSES[s].label} n={counts[s]} dot={STATUSES[s].dot} />)}
        <Chip active={filter === 'all'} onClick={() => setFilter('all')} label="ყველა" n={counts.all} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Choice icon={FolderOpen} value={project} options={ctx.projects} onChange={setProject} placeholder="ყველა პროექტი" allowEmpty />
        <Choice icon={User} value={person} options={peopleOpts} onChange={setPerson} render={ctx.nameOf} placeholder={view === 'mine' ? 'ვინც დამავალა' : 'შემსრულებელი'} allowEmpty />
        <div className="ml-auto flex items-center gap-2 border-b border-line py-1 focus-within:border-ink">
          <Search size={14} className="text-mute" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ძებნა" className="w-40 bg-transparent text-[13px] placeholder:text-mute" />
          {query && <button onClick={() => setQuery('')} className="text-mute hover:text-ink"><X size={13} /></button>}
        </div>
      </div>

      {groups.map(([b, label, list]) => (
        <section key={b} className="mt-8">
          <div className={`label mb-2 flex items-center gap-2 ${b === 'overdue' ? '!text-[#c4262b]' : ''}`}>{label}<span className="tabular-nums">{list.length}</span></div>
          <ul className="border-t border-line">
            {list.map((t, i) => <TaskRow key={t.id} t={t} i={i} ctx={ctx} view={view} selected={selectedId === t.id} onSelect={() => onSelect(t.id)} onUpdate={onUpdate} />)}
          </ul>
        </section>
      ))}

      {filter === 'open' && closedCount > 0 && (
        <button onClick={() => setShowClosed((v) => !v)} className="pill-ghost mt-6">{showClosed ? 'დასრულებულების დამალვა' : `დასრულებულების ჩვენება (${closedCount})`}</button>
      )}
      {groups.length === 0 && (
        <div className="animate-fadeUp py-16 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-full border border-line"><Check size={18} className="text-mute" /></div>
          <p className="mt-4 text-[15px]">{tasks.length ? 'ამ ფილტრით დავალება არ არის' : view === 'given' ? 'ჯერ არავისთვის დაგივალებია' : 'ჯერ დავალება არ გაქვს'}</p>
        </div>
      )}
      <p className="mt-10 text-[12px] text-mute">მინიშნება: <Kbd>N</Kbd> ახალი დავალება · <Kbd>Esc</Kbd> პანელის დახურვა · წრეზე დაჭერა სტატუსს ცვლის</p>
    </div>
  )
}
const Stat = ({ n, label }) => <div><div className="text-[26px] font-medium tabular-nums leading-none tracking-tight">{n}</div><div className="label mt-1">{label}</div></div>
const Kbd = ({ children }) => <kbd className="rounded border border-line px-1.5 py-0.5 font-sans text-[11px] text-[#555]">{children}</kbd>
const Chip = ({ active, onClick, label, n, dot }) => (
  <button onClick={onClick} className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[13px] transition-colors ${active ? 'border-ink bg-ink text-white' : 'border-line text-[#444] hover:border-ink'}`}>
    {dot && <span className="h-1.5 w-1.5 rounded-full" style={{ background: dot }} />}{label}<span className={`tabular-nums ${active ? 'text-white/60' : 'text-mute'}`}>{n}</span>
  </button>
)

// ----------------------------------------------------------------------
function QuickAdd({ ctx, view, onCreate }) {
  const [title, setTitle] = useState('')
  const [assignee, setAssignee] = useState(view === 'mine' ? ctx.meEmail : LS.get('last-assignee', ctx.meEmail))
  const [project, setProject] = useState(LS.get('last-project', ''))
  const [type, setType] = useState('')
  const [due, setDue] = useState(todayKey())
  const [time, setTime] = useState('')
  const [urgent, setUrgent] = useState(false)
  const submit = (e) => {
    e.preventDefault()
    if (!title.trim()) return
    onCreate({ title: title.trim(), assignee, project, type, due: due || null, due_time: time || null, status: urgent ? 'urgent' : 'todo' })
    LS.set('last-assignee', assignee); LS.set('last-project', project)
    setTitle(''); setTime(''); setUrgent(false)
  }
  const forOther = assignee !== ctx.meEmail
  return (
    <form onSubmit={submit} className="mt-10">
      <div className="flex items-center gap-3 border-b border-ink pb-3">
        <Plus size={20} className="shrink-0" />
        <input id="quick-add" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder={forOther ? `ახალი დავალება: ${ctx.nameOf(assignee)}` : 'ახალი დავალება…'}
          className="min-w-0 flex-1 bg-transparent text-[19px] placeholder:text-[#b5b5b5]" />
        <button type="submit" disabled={!title.trim()} className="pill-solid disabled:opacity-30">{forOther ? 'დავალება' : 'დამატება'} <span className="text-white/50">↵</span></button>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px]">
        <Choice icon={User} value={assignee} options={ctx.profiles.map((p) => p.email)} onChange={setAssignee} render={(e) => (e === ctx.meEmail ? 'მე' : ctx.nameOf(e))} placeholder="ვის" />
        <Choice icon={FolderOpen} value={project} options={ctx.projects} onChange={setProject} placeholder="პროექტი" allowEmpty />
        <Choice icon={Tag} value={type} options={ctx.types} onChange={setType} placeholder="ტიპი" allowEmpty />
        <label className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-[3px] transition focus-within:border-ink hover:border-ink">
          <CalendarDays size={13} className="text-mute" />
          <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className="bg-transparent text-[13px]" />
        </label>
        <label className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-[3px] transition focus-within:border-ink hover:border-ink">
          <Clock size={13} className="text-mute" />
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="bg-transparent text-[13px]" />
        </label>
        <button type="button" onClick={() => setUrgent((u) => !u)} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 transition-colors ${urgent ? 'border-[#e5484d] bg-[#e5484d] text-white' : 'border-line text-[#c4262b] hover:border-[#e5484d]'}`}>
          <AlertTriangle size={13} /> სასწრაფო
        </button>
      </div>
    </form>
  )
}

// ----------------------------------------------------------------------
function TaskRow({ t, i, ctx, view, selected, onSelect, onUpdate }) {
  const overdue = isOverdue(t, ctx.now)
  const closed = !OPEN(t.status)
  const canStatus = ctx.isAdmin || t.assignee === ctx.meEmail || t.created_by === ctx.meEmail
  const mins = t.due_time && OPEN(t.status) && t.due === todayKey() ? Math.round((deadlineOf(t) - ctx.now) / 60000) : null
  const soon = mins !== null && mins > 0 && mins <= 60
  const who = view === 'mine' ? (t.created_by !== ctx.meEmail ? `დაავალა ${ctx.nameOf(t.created_by)}` : null) : view === 'given' ? `→ ${ctx.nameOf(t.assignee)}` : `${ctx.nameOf(t.created_by)} → ${ctx.nameOf(t.assignee)}`
  return (
    <li onClick={onSelect} style={{ animationDelay: `${Math.min(i, 10) * 20}ms` }}
      className={`group relative flex animate-fadeUp cursor-pointer items-center gap-4 border-b border-line py-4 pl-1 pr-2 transition-colors ${selected ? 'bg-soft' : 'hover:bg-[#fafafa]'} ${t._pending ? 'opacity-60' : ''}`}>
      {(overdue || t.status === 'urgent') && <span className="absolute left-[-14px] top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-full bg-[#e5484d]" />}
      <button disabled={!canStatus || t._pending} title={`შემდეგი სტატუსი: ${STATUSES[NEXT[t.status]].label}`} onClick={(e) => { e.stopPropagation(); onUpdate(t.id, { status: NEXT[t.status] }) }} className="group/st shrink-0 transition-transform active:scale-90">
        <StatusIcon status={t.status} />
      </button>
      <div className="min-w-0 flex-1">
        <div className={`line-clamp-2 text-[16px] ${closed ? 'text-mute' : ''} ${t.status === 'done' ? 'line-through decoration-[#bbb]' : ''} ${t.status === 'urgent' ? 'font-medium text-[#c4262b]' : ''}`}>{t.title}</div>
        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-mute">
          {who && <span className="inline-flex items-center gap-1 text-[#555]"><User size={12} />{who}</span>}
          {t.due && (
            <span className={`inline-flex items-center gap-1 ${overdue ? 'font-medium text-[#e5484d]' : soon ? 'text-[#c27c0e]' : ''}`}>
              <Clock size={12} />{overdue ? `ვადა გავიდა · ${relDue(t.due)}${t.due_time ? ' ' + hm(t.due_time) : ''}` : soon ? `${hm(t.due_time)} · დარჩა ${mins} წთ` : `${relDue(t.due)}${t.due_time ? ', ' + hm(t.due_time) : ''}`}
            </span>
          )}
          {t.project && <span>{t.project}</span>}
          {t.type && <span>{t.type}</span>}
          {t.comment_count > 0 && <span className="inline-flex items-center gap-1"><MessageSquare size={12} />{t.comment_count}</span>}
        </div>
      </div>
      {canStatus ? <StatusPicker value={t.status} onChange={(s) => onUpdate(t.id, { status: s })} /> : <span className={`rounded-full px-3 py-1 text-[12px] ${STATUSES[t.status].tone}`}>{STATUSES[t.status].label}</span>}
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
    <aside className="flex w-[440px] shrink-0 animate-slideIn flex-col border-l border-line bg-white">
      <div className="flex items-center justify-between px-7 pt-6">
        <span className="label">დავალება</span>
        <button onClick={onClose} className="grid h-8 w-8 place-items-center rounded-full text-mute transition hover:bg-soft hover:text-ink" title="დახურვა (Esc)"><X size={16} /></button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-7 pb-6">
        <textarea value={title} readOnly={!canEdit || pending} onChange={(e) => setTitle(e.target.value)} onBlur={saveTitle}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }} rows={2}
          className="mt-3 w-full resize-none bg-transparent text-[22px] font-medium leading-snug tracking-[-0.01em]" />
        <div className="flex items-center gap-2 text-[13px] text-mute">
          <Avatar name={ctx.nameOf(t.created_by)} size={20} /> {ctx.nameOf(t.created_by)} <span>→</span> <Avatar name={ctx.nameOf(t.assignee)} size={20} /> {ctx.nameOf(t.assignee)}
        </div>
        {overdue && <div className="mt-4 flex items-center gap-2 rounded-xl bg-[#fdeeee] px-3.5 py-2.5 text-[13px] text-[#c4262b]"><AlertTriangle size={14} />ვადა გავიდა და დავალება ჯერ არ არის შესრულებული</div>}

        <Section label="სტატუსი">
          <div className="grid grid-cols-2 gap-2">
            {STATUS_ORDER.map((k) => (
              <button key={k} disabled={!canStatus || pending} onClick={() => onUpdate(t.id, { status: k })}
                className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-[13px] transition disabled:opacity-50 ${t.status === k ? 'border-ink' : 'border-line text-[#555] hover:border-[#bbb]'}`}>
                <StatusIcon status={k} size={15} />{STATUSES[k].label}
              </button>
            ))}
          </div>
        </Section>

        <Section label="ვადა">
          <div className="grid grid-cols-2 gap-2">
            <label className="flex items-center gap-2 rounded-xl border border-line px-3 py-2 transition focus-within:border-ink">
              <CalendarDays size={14} className="text-mute" />
              <input type="date" disabled={!canStatus || pending} value={t.due || ''} onChange={(e) => onUpdate(t.id, { due: e.target.value || null })} className="w-full bg-transparent text-[13px]" />
            </label>
            <label className="flex items-center gap-2 rounded-xl border border-line px-3 py-2 transition focus-within:border-ink">
              <Clock size={14} className="text-mute" />
              <input type="time" disabled={!canStatus || pending} value={hm(t.due_time)} onChange={(e) => onUpdate(t.id, { due_time: e.target.value || null })} className="w-full bg-transparent text-[13px]" />
              {t.due_time && canStatus && <button onClick={() => onUpdate(t.id, { due_time: null })} className="text-mute hover:text-ink"><X size={13} /></button>}
            </label>
          </div>
          {canStatus && OPEN(t.status) && (
            <div className="mt-2 flex flex-wrap gap-2">
              {t.due !== todayKey() && <button className="pill-ghost border border-line" onClick={() => onUpdate(t.id, { due: todayKey() })}>დღეს</button>}
              <button className="pill-ghost border border-line" onClick={() => onUpdate(t.id, { due: addDays(todayKey(), 1) })}>ხვალ</button>
              <button className="pill-ghost border border-line" onClick={() => onUpdate(t.id, { due: addDays(todayKey(), 7) })}>ერთ კვირაში</button>
            </div>
          )}
        </Section>

        <Section label="დეტალები">
          <div className="flex flex-wrap gap-2">
            <Choice icon={User} disabled={!canEdit || pending} value={t.assignee} options={ctx.profiles.map((p) => p.email)} render={ctx.nameOf} onChange={(v) => onUpdate(t.id, { assignee: v })} placeholder="შემსრულებელი" />
            <Choice icon={FolderOpen} disabled={!canEdit || pending} value={t.project} options={ctx.projects} onChange={(v) => onUpdate(t.id, { project: v })} placeholder="პროექტი" allowEmpty />
            <Choice icon={Tag} disabled={!canEdit || pending} value={t.type} options={ctx.types} onChange={(v) => onUpdate(t.id, { type: v })} placeholder="ტიპი" allowEmpty />
          </div>
          <textarea value={details} readOnly={!canEdit || pending} onChange={(e) => setDetails(e.target.value)} onBlur={saveDetails} rows={3}
            placeholder={canEdit ? 'აღწერა, ნომრები, ბმულები…' : ''} className="mt-3 w-full resize-none rounded-xl border border-line px-3.5 py-2.5 text-[14px] leading-relaxed transition placeholder:text-[#b5b5b5] focus:border-ink" />
          {t.note && <p className="mt-2 rounded-xl bg-soft px-3.5 py-2.5 text-[13px]"><span className="text-mute">შენიშვნა: </span>{t.note}</p>}
        </Section>

        <Section label={`კომენტარები${comments?.length ? ` · ${comments.length}` : ''}`}>
          <div ref={listRef} className="space-y-2">
            {comments === null && <p className="text-[13px] text-mute">იტვირთება…</p>}
            {comments?.map((c) => {
              const mine = c.author === ctx.meEmail
              return (
                <div key={c.id} className={`group animate-fadeUp rounded-2xl px-4 py-3 ${mine ? 'ml-8 bg-ink text-white' : 'mr-8 bg-soft'} ${c._pending ? 'opacity-60' : ''}`}>
                  <div className={`flex items-center justify-between text-[11px] ${mine ? 'text-white/55' : 'text-mute'}`}>
                    <span>{mine ? 'მე' : ctx.nameOf(c.author)} · {fmtStamp(c.created_at)}</span>
                    {(mine || ctx.isAdmin) && !c._pending && <button onClick={() => delComment(c.id)} className="opacity-0 transition hover:text-[#e5484d] group-hover:opacity-100"><Trash2 size={12} /></button>}
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-[14px] leading-relaxed">{c.body}</p>
                </div>
              )
            })}
            {comments?.length === 0 && <p className="text-[13px] text-mute">კომენტარი ჯერ არ არის.</p>}
          </div>
          {!pending && (
            <div className="mt-3 flex items-end gap-2 rounded-2xl border border-line p-2 pl-4 transition focus-within:border-ink">
              <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={2} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }}
                placeholder="დაწერე კომენტარი… (Enter — გაგზავნა)" className="min-h-[44px] flex-1 resize-none bg-transparent py-1.5 text-[14px] placeholder:text-[#b5b5b5]" />
              <button onClick={send} disabled={!comment.trim()} className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ink text-white transition disabled:opacity-25"><Send size={14} /></button>
            </div>
          )}
        </Section>

        <div className="mt-8 space-y-1 border-t border-line pt-4 text-[12px] text-mute">
          <div>შექმნილია: {fmtStamp(t.created_at)}</div>
          {t.status === 'done' && t.done_at && <div>შესრულდა: {fmtStamp(t.done_at)}</div>}
          {t.updated_at && <div>ბოლო ცვლილება: {fmtStamp(t.updated_at)}</div>}
        </div>
      </div>
      <div className="flex items-center justify-between border-t border-line px-7 py-4">
        {canEdit && !pending ? (confirmDel ? (
          <div className="flex items-center gap-2 text-[13px]">
            <span>წავშალო?</span>
            <button onClick={() => onRemove(t.id)} className="rounded-full bg-[#e5484d] px-3.5 py-1.5 text-white">დიახ, წაშალე</button>
            <button onClick={() => setConfirmDel(false)} className="pill-ghost">გაუქმება</button>
          </div>
        ) : <button onClick={() => setConfirmDel(true)} className="pill-ghost hover:!text-[#e5484d]"><Trash2 size={14} /> წაშლა</button>) : <span />}
        {!confirmDel && canStatus && t.status !== 'done' && !pending && <button onClick={() => onUpdate(t.id, { status: 'done' })} className="pill-solid"><Check size={14} /> შესრულებულია</button>}
      </div>
    </aside>
  )
}
const Section = ({ label, children }) => <section className="mt-7"><div className="label mb-2.5">{label}</div>{children}</section>

// ======================================================================
function TeamView({ ctx, profiles, lists, reload, toast }) {
  const [editing, setEditing] = useState(null) // profile or {} for new
  const [accounts, setAccounts] = useState({})
  useEffect(() => { profiles.forEach((p) => api.hasAccount(p.email).then((v) => setAccounts((a) => ({ ...a, [p.email]: v }))).catch(() => {})) }, [profiles])
  return (
    <div className="mx-auto max-w-[960px] px-8 pb-24 pt-10">
      <div className="flex items-end justify-between">
        <div><div className="label">მხოლოდ ადმინისთვის</div><h1 className="mt-1 text-[44px] font-medium leading-[1.05] tracking-[-0.03em]">გუნდი</h1></div>
        <button className="pill-solid" onClick={() => setEditing({})}><UserPlus size={14} /> თანამშრომლის დამატება</button>
      </div>
      <ul className="mt-8 border-t border-line">
        {profiles.map((p) => (
          <li key={p.email} onClick={() => setEditing(p)} className={`flex cursor-pointer items-center gap-4 border-b border-line py-4 transition-colors hover:bg-[#fafafa] ${p.active ? '' : 'opacity-50'}`}>
            <Avatar name={p.name} size={34} />
            <div className="min-w-0 flex-1"><div className="text-[16px]">{p.name}</div><div className="text-[12px] text-mute">{p.email}</div></div>
            {p.role === 'admin' && <span className="rounded-full bg-ink px-3 py-1 text-[12px] text-white">ადმინი</span>}
            {!p.active && <span className="rounded-full bg-soft px-3 py-1 text-[12px] text-mute">გათიშული</span>}
            <span className={`rounded-full px-3 py-1 text-[12px] ${accounts[p.email] ? 'bg-[#ecf8f0] text-[#13803b]' : 'bg-[#fff4e5] text-[#a35a00]'}`}>{accounts[p.email] === undefined ? '…' : accounts[p.email] ? 'შემოსულია' : 'ჯერ არ შემოსულა'}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-[12px] text-mute">ახალი თანამშრომელი პირველად შესვლისას თავად ქმნის პაროლს („პირველად შედიხარ?“). პაროლის დავიწყების შემთხვევაში აქედან დაუყენებ ახალს.</p>

      <div className="mt-14 grid grid-cols-2 gap-10">
        <ListEditor title="პროექტები" kind="project" items={lists.filter((l) => l.kind === 'project')} reload={reload} toast={toast} />
        <ListEditor title="დავალების ტიპები" kind="type" items={lists.filter((l) => l.kind === 'type')} reload={reload} toast={toast} />
      </div>
      {editing && <ProfileModal p={editing} ctx={ctx} hasAccount={accounts[editing.email]} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload() }} toast={toast} />}
    </div>
  )
}

function ListEditor({ title, kind, items, reload, toast }) {
  const [v, setV] = useState('')
  const add = async (e) => { e.preventDefault(); const name = v.trim(); if (!name) return; setV(''); try { await api.addListItem(kind, name, items.length + 1); reload() } catch (e2) { toast(niceError(e2), 'alert') } }
  const del = async (name) => { try { await api.removeListItem(kind, name); reload() } catch (e) { toast(niceError(e), 'alert') } }
  return (
    <section>
      <div className="label mb-3">{title}</div>
      <div className="flex flex-wrap gap-2">
        {items.map((i) => (
          <span key={i.name} className="group inline-flex items-center gap-1.5 rounded-full border border-line py-1 pl-3 pr-1.5 text-[13px]">
            {i.name}<button onClick={() => del(i.name)} className="grid h-5 w-5 place-items-center rounded-full text-mute hover:bg-soft hover:text-[#e5484d]"><X size={12} /></button>
          </span>
        ))}
      </div>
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
