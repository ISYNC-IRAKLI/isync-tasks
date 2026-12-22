export const MONTHS = ['იანვარი', 'თებერვალი', 'მარტი', 'აპრილი', 'მაისი', 'ივნისი', 'ივლისი', 'აგვისტო', 'სექტემბერი', 'ოქტომბერი', 'ნოემბერი', 'დეკემბერი']
export const WEEKDAYS = ['კვირა', 'ორშაბათი', 'სამშაბათი', 'ოთხშაბათი', 'ხუთშაბათი', 'პარასკევი', 'შაბათი']
const pad = (n) => String(n).padStart(2, '0')
export const toKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const fromKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d) }
export const todayKey = () => toKey(new Date())
export const addDays = (k, n) => { const d = fromKey(k); d.setDate(d.getDate() + n); return toKey(d) }
export const fmtDay = (k) => { const d = fromKey(k); return `${d.getDate()} ${MONTHS[d.getMonth()]}` }
export const fmtStamp = (iso) => { if (!iso) return ''; const d = new Date(iso); return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}, ${pad(d.getHours())}:${pad(d.getMinutes())}` }
export const nowHM = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}` }
export const hm = (t) => (t ? String(t).slice(0, 5) : '')
export function relDue(k) {
  if (!k) return ''
  const t = todayKey()
  if (k === t) return 'დღეს'
  if (k === addDays(t, 1)) return 'ხვალ'
  if (k === addDays(t, -1)) return 'გუშინ'
  return fmtDay(k)
}

export const STATUSES = {
  todo: { label: 'შესასრულებელი', dot: '#A3A3A3', tone: 'text-[#3F3F3F] bg-[#F4F4F4] ring-1 ring-inset ring-[#E8E8E8]' },
  urgent: { label: 'სასწრაფო', dot: '#DC2626', tone: 'text-white bg-[#DC2626]' },
  progress: { label: 'მიმდინარე', dot: '#2563EB', tone: 'text-[#1D4ED8] bg-[#EFF6FF] ring-1 ring-inset ring-[#BFDBFE]' },
  postponed: { label: 'გადადებული', dot: '#7C3AED', tone: 'text-[#6D28D9] bg-[#F5F3FF] ring-1 ring-inset ring-[#DDD6FE]' },
  done: { label: 'შესრულებული', dot: '#16A34A', tone: 'text-[#15803D] bg-[#F0FDF4] ring-1 ring-inset ring-[#BBF7D0]' },
  blocked: { label: 'ვერ სრულდება', dot: '#EA580C', tone: 'text-[#C2410C] bg-[#FFF7ED] ring-1 ring-inset ring-[#FED7AA]' },
}
export const STATUS_ORDER = ['todo', 'urgent', 'progress', 'postponed', 'done', 'blocked']
export const OPEN = (s) => s === 'todo' || s === 'urgent' || s === 'progress' || s === 'postponed'

export function deadlineOf(t) {
  if (!t.due) return null
  const d = fromKey(t.due)
  if (t.due_time) { const [h, m] = hm(t.due_time).split(':').map(Number); d.setHours(h, m, 0, 0) } else d.setHours(23, 59, 59, 0)
  return d
}
export const isOverdue = (t, now = new Date()) => OPEN(t.status) && !!t.due && deadlineOf(t) < now

// sections for the list
export function bucketOf(t, today = todayKey()) {
  if (!OPEN(t.status)) return 'closed'
  if (!t.due) return 'nodue'
  if (t.due < today || isOverdue(t)) return 'overdue'
  if (t.due === today) return 'today'
  if (t.due === addDays(today, 1)) return 'tomorrow'
  return 'later'
}
export const BUCKETS = [
  ['overdue', 'ვადაგასული'], ['today', 'დღეს'], ['tomorrow', 'ხვალ'], ['later', 'მოგვიანებით'], ['nodue', 'ვადის გარეშე'], ['closed', 'დასრულებული'],
]
const rank = { urgent: 0, progress: 1, todo: 2, postponed: 3, done: 4, blocked: 5 }
export function sortTasks(list) {
  return [...list].sort((a, b) => {
    if (rank[a.status] !== rank[b.status] && (OPEN(a.status) || OPEN(b.status))) return rank[a.status] - rank[b.status]
    const da = (a.due || '9999') + (hm(a.due_time) || '99'), db = (b.due || '9999') + (hm(b.due_time) || '99')
    if (!OPEN(a.status) && !OPEN(b.status)) return (b.done_at || b.updated_at || '') > (a.done_at || a.updated_at || '') ? 1 : -1
    if (da !== db) return da < db ? -1 : 1
    return (a.created_at || '') < (b.created_at || '') ? -1 : 1
  })
}
// ISBot-ის დილის შეჯამება: ჩემი ღია დავალებებიდან, AI-ს გარეშე
export function dayBrief(open, now = new Date()) {
  const today = toKey(now), late = sortTasks(open.filter((t) => isOverdue(t, now))), todays = sortTasks(open.filter((t) => t.due === today && !isOverdue(t, now)))
  const urgent = sortTasks(open.filter((t) => t.status === 'urgent' && !late.includes(t) && !todays.includes(t)))
  const list = (label, arr, when) => (arr.length ? [`${label} (${arr.length}):`, ...arr.slice(0, 6).map((t) => `• ${t.title}${when(t) ? ` · ${when(t)}` : ''}`), ...(arr.length > 6 ? [`და კიდევ ${arr.length - 6}.`] : [])].join('\n') : '')
  const parts = [list('ვადაგასული', late, (t) => relDue(t.due)), list('დღეს', todays, (t) => hm(t.due_time)), list('სასწრაფო', urgent, (t) => relDue(t.due))].filter(Boolean)
  const count = [late.length && `${late.length} ვადაგასული`, todays.length && `${todays.length} დღევანდელი`, urgent.length && `${urgent.length} სასწრაფო`].filter(Boolean).join(', ')
  return { count, text: parts.length ? parts.join('\n\n') : 'დღეს ვადიანი დავალება არ გაქვს.' }
}
export const initials = (name = '') => name.replace(/\([^)]*\)/g, '').split(/\s+/).filter((w) => /\p{L}/u.test(w)).slice(0, 2).map((w) => w.match(/\p{L}/u)[0]).join('')
