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
  todo: { label: 'შესასრულებელი', dot: '#9a9a9a', tone: 'text-[#555] bg-[#f1f1f1]' },
  urgent: { label: 'სასწრაფო', dot: '#e5484d', tone: 'text-white bg-[#e5484d]' },
  progress: { label: 'მიმდინარე', dot: '#2f6bff', tone: 'text-[#1f4fd1] bg-[#eef3ff]' },
  postponed: { label: 'გადადებული', dot: '#8b5cf6', tone: 'text-[#6d3fd6] bg-[#f3efff]' },
  done: { label: 'შესრულებული', dot: '#17a34a', tone: 'text-[#13803b] bg-[#ecf8f0]' },
  blocked: { label: 'ვერ სრულდება', dot: '#d97706', tone: 'text-[#a35a00] bg-[#fff4e5]' },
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
export const initials = (name = '') => name.replace(/\([^)]*\)/g, '').split(/\s+/).filter((w) => /\p{L}/u.test(w)).slice(0, 2).map((w) => w.match(/\p{L}/u)[0]).join('')
