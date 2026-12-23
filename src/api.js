// Data layer. Talks to Supabase; falls back to an in-memory demo when no
// project is configured (or with ?demo in the URL) so the UI can be previewed.
import { createClient } from '@supabase/supabase-js'
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js'

const demoWanted = typeof location !== 'undefined' && /[?&]demo\b/.test(location.search)
export const isDemo = demoWanted || !SUPABASE_URL || !SUPABASE_ANON_KEY

const ERRORS = [
  [/Invalid login credentials/i, 'მეილი ან პაროლი არასწორია'],
  [/already registered|already been registered|User already exists/i, 'ამ მეილით ანგარიში უკვე არსებობს. უბრალოდ შედი პაროლით.'],
  [/Database error saving new user|გუნდის სიაში/i, 'ეს მეილი გუნდის სიაში არ არის. მიმართე ადმინს.'],
  [/Password should be at least|at least 6/i, 'პაროლი მინიმუმ 6 სიმბოლო უნდა იყოს'],
  [/Email not confirmed/i, 'მეილი არ არის დადასტურებული. მიმართე ადმინს.'],
  [/Failed to fetch|NetworkError|network/i, 'ინტერნეტთან კავშირი ვერ დამყარდა'],
  [/rate limit/i, 'ძალიან ბევრი მცდელობა. სცადე ცოტა ხანში.'],
]
export function niceError(e) {
  const m = String(e?.message || e || '')
  for (const [re, txt] of ERRORS) if (re.test(m)) return txt
  return m || 'შეცდომა'
}
const must = ({ data, error }) => { if (error) throw error; return data }
const norm = (e) => String(e || '').trim().toLowerCase()

// =====================================================================
function supabaseApi() {
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'isync-tasks-auth' } })
  const TASK_COLS = '*, comments(count)'
  const flat = (t) => ({ ...t, comment_count: t.comments?.[0]?.count ?? 0, comments: undefined })
  return {
    async session() { const { data } = await sb.auth.getSession(); return data.session ? norm(data.session.user.email) : null },
    onAuth(cb) { const { data } = sb.auth.onAuthStateChange((_e, s) => cb(s ? norm(s.user.email) : null)); return () => data.subscription.unsubscribe() },
    async signIn(email, password) { must(await sb.auth.signInWithPassword({ email: norm(email), password })) },
    async signUp(email, password) {
      const res = must(await sb.auth.signUp({ email: norm(email), password }))
      if (!res.session) must(await sb.auth.signInWithPassword({ email: norm(email), password }))
    },
    async signOut() { await sb.auth.signOut() },
    async changePassword(password) { must(await sb.auth.updateUser({ password })) },
    async loadAll() {
      const [profiles, lists, tasks] = await Promise.all([
        sb.from('profiles').select('*').order('name'),
        sb.from('lists').select('*').order('sort'),
        sb.from('tasks').select(TASK_COLS),
      ])
      return { profiles: must(profiles), lists: must(lists), tasks: must(tasks).map(flat) }
    },
    async loadTasks() { return must(await sb.from('tasks').select(TASK_COLS)).map(flat) },
    async insertTask(t) { return flat(must(await sb.from('tasks').insert(t).select(TASK_COLS).single())) },
    async updateTask(id, patch) { return flat(must(await sb.from('tasks').update(patch).eq('id', id).select(TASK_COLS).single())) },
    async deleteTask(id) { must(await sb.from('tasks').delete().eq('id', id)) },
    async comments(taskId) { return must(await sb.from('comments').select('*').eq('task_id', taskId).order('created_at')) },
    async addComment(task_id, author, body) { return must(await sb.from('comments').insert({ task_id, author, body }).select().single()) },
    async deleteComment(id) { must(await sb.from('comments').delete().eq('id', id)) },
    async saveProfile(p) { return must(await sb.from('profiles').upsert({ ...p, email: norm(p.email) }).select().single()) },
    async setPassword(email, password) { must(await sb.rpc('admin_set_password', { target_email: email, new_password: password })) },
    async hasAccount(email) { return must(await sb.rpc('has_account', { target_email: email })) },
    async addListItem(kind, name, sort) { must(await sb.from('lists').insert({ kind, name, sort })) },
    async removeListItem(kind, name) { must(await sb.from('lists').delete().eq('kind', kind).eq('name', name)) },
    async setListUrl(kind, name, url) { must(await sb.from('lists').update({ url }).eq('kind', kind).eq('name', name).select('name').single()) },
    async knowledge() { return must(await sb.from('bot_knowledge').select('*')) },
    async addKnowledge(row) { must(await sb.from('bot_knowledge').insert(row)) },
    async updateKnowledge(id, patch) { must(await sb.from('bot_knowledge').update(patch).eq('id', id).select('id').single()) },
    async deleteKnowledge(id) { must(await sb.from('bot_knowledge').delete().eq('id', id)) },
    async cases() { return must(await sb.from('experience').select('*')) },
    async updateCase(id, patch) { must(await sb.from('experience').update(patch).eq('id', id).select('id').single()) },
    async deleteCase(id) { must(await sb.from('experience').delete().eq('id', id)) },
    async chat(messages) {
      const { data, error } = await sb.functions.invoke('isbot-chat', { body: { messages } })
      if (!error) return { reply: data.reply, drafts: data.drafts || [], sources: data.sources || [], base: data.base || null }
      const said = await error.context?.json?.().catch(() => null)
      throw new Error(said?.error || 'ISBot ახლა ვერ პასუხობს. სცადე ცოტა ხანში.')
    },
    subscribe(onChange) {
      const ch = sb.channel('isync-tasks')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, (p) => onChange('tasks', p))
        .on('postgres_changes', { event: '*', schema: 'public', table: 'comments' }, (p) => onChange('comments', p))
        .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, (p) => onChange('profiles', p))
        .subscribe()
      return () => sb.removeChannel(ch)
    },
  }
}

// =====================================================================
// Demo backend (no network) — for previews and screenshots.
function demoApi() {
  const KEY = 'isync-tasks-demo'
  const today = new Date(); const k = (n) => { const d = new Date(today); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10) }
  const iso = (h) => new Date(Date.now() - h * 3600e3).toISOString()
  const seed = () => ({
    me: null,
    profiles: [
      { email: 'admin@demo.ge', name: 'ირაკლი (დემო)', role: 'admin', active: true },
      { email: 'giorgi@demo.ge', name: 'გიორგი ბერიძე', role: 'admin', active: true },
      { email: 'mariam@demo.ge', name: 'მარიამ კაპანაძე', role: 'user', active: true },
      { email: 'nika@demo.ge', name: 'ნიკა ლომიძე', role: 'user', active: true },
      { email: 'sopo@demo.ge', name: 'სოფო მაისურაძე', role: 'user', active: true },
    ],
    lists: [
      ...['დასარეკი', 'გასაგზავნი', 'გადასამოწმებელი', 'მოსამზადებელი', 'შეხვედრა', 'სხვა'].map((name, i) => ({ kind: 'type', name, sort: i })),
      ...['ბაღდათის პარკი', 'საჩხერეს ჩიხურა', 'ზესტაფონის კომპლექსი', 'პროკურატურა', 'ზოგადი'].map((name, i) => ({ kind: 'project', name, sort: i })),
    ],
    tasks: [
      { id: 'd1', title: 'მერიასთან დარეკვა ნებართვის თაობაზე', details: 'გავარკვიოთ, რა ეტაპზეა განცხადება.', type: 'დასარეკი', project: 'ბაღდათის პარკი', assignee: 'admin@demo.ge', created_by: 'giorgi@demo.ge', created_at: iso(30), due: k(-1), due_time: null, status: 'todo', note: '', updated_at: iso(30) },
      { id: 'd2', title: 'კონსტრუქტორს ნახაზების გაგზავნა', details: '', type: 'გასაგზავნი', project: 'საჩხერეს ჩიხურა', assignee: 'admin@demo.ge', created_by: 'admin@demo.ge', created_at: iso(5), due: k(0), due_time: '17:00', status: 'urgent', note: '', updated_at: iso(5) },
      { id: 'd3', title: 'ხარჯთაღრიცხვის გადამოწმება', details: 'მე-3 ეტაპი, ფასები 2026 წლის.', type: 'გადასამოწმებელი', project: 'ზესტაფონის კომპლექსი', assignee: 'admin@demo.ge', created_by: 'admin@demo.ge', created_at: iso(3), due: k(0), due_time: null, status: 'progress', note: '', updated_at: iso(3) },
      { id: 'd4', title: 'პრეზენტაცია დამკვეთისთვის', details: '', type: 'მოსამზადებელი', project: 'პროკურატურა', assignee: 'admin@demo.ge', created_by: 'giorgi@demo.ge', created_at: iso(2), due: k(2), due_time: '11:00', status: 'todo', note: '', updated_at: iso(2) },
      { id: 'd5', title: 'ოფისის ინტერნეტის საკითხი', details: '', type: 'სხვა', project: 'ზოგადი', assignee: 'admin@demo.ge', created_by: 'admin@demo.ge', created_at: iso(50), due: null, due_time: null, status: 'todo', note: '', updated_at: iso(50) },
      { id: 'd6', title: 'გეოლოგიის ანგარიშის მიღება', details: '', type: 'გადასამოწმებელი', project: 'საჩხერეს ჩიხურა', assignee: 'admin@demo.ge', created_by: 'admin@demo.ge', created_at: iso(70), due: k(-1), due_time: null, status: 'done', done_at: iso(20), note: '', updated_at: iso(20) },
      { id: 'd7', title: 'რენდერების მომზადება ფასადისთვის', details: '3 ხედი, საღამოს განათებით.', type: 'მოსამზადებელი', project: 'ზესტაფონის კომპლექსი', assignee: 'mariam@demo.ge', created_by: 'admin@demo.ge', created_at: iso(6), due: k(1), due_time: null, status: 'progress', note: '', updated_at: iso(6) },
      { id: 'd8', title: 'ტოპოგრაფიის გადამოწმება', details: '', type: 'გადასამოწმებელი', project: 'ბაღდათის პარკი', assignee: 'nika@demo.ge', created_by: 'admin@demo.ge', created_at: iso(8), due: k(0), due_time: '15:00', status: 'todo', note: '', updated_at: iso(8) },
      { id: 'd9', title: 'მოსაპირკეთებელი მასალების სია', details: '', type: 'მოსამზადებელი', project: 'პროკურატურა', assignee: 'sopo@demo.ge', created_by: 'admin@demo.ge', created_at: iso(26), due: k(-1), due_time: null, status: 'blocked', note: '', updated_at: iso(4) },
    ],
    comments: [
      { id: 'c1', task_id: 'd1', author: 'giorgi@demo.ge', body: 'ნომერი: 032 2 00 00 00, დილით სჯობს.', created_at: iso(29) },
      { id: 'c2', task_id: 'd7', author: 'mariam@demo.ge', body: 'პირველი ხედი მზადაა, ხვალ დანარჩენი.', created_at: iso(2) },
      { id: 'c3', task_id: 'd9', author: 'sopo@demo.ge', body: 'მომწოდებელი ფასებს ორშაბათამდე ვერ მოგვცემს.', created_at: iso(4) },
    ],
  })
  let db
  try { db = JSON.parse(localStorage.getItem(KEY)) || seed() } catch { db = seed() }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)) } catch {} }
  const wait = (v) => new Promise((r) => setTimeout(() => r(v), 120))
  const withCount = (t) => ({ ...t, comment_count: db.comments.filter((c) => c.task_id === t.id).length })
  const me = () => db.profiles.find((p) => p.email === db.me)
  const visible = (t) => me()?.role === 'admin' || t.assignee === db.me || t.created_by === db.me
  const listeners = new Set()
  const emit = (table) => listeners.forEach((f) => f(table, {}))
  return {
    async session() { return db.me },
    onAuth() { return () => {} },
    async signIn(email, password) {
      if (!db.profiles.some((p) => p.email === norm(email)) || !password) throw new Error('Invalid login credentials')
      db.me = norm(email); save(); return wait()
    },
    async signUp(email, password) { return this.signIn(email, password) },
    async signOut() { db.me = null; save() },
    async changePassword() { return wait() },
    async loadAll() { return wait({ profiles: db.profiles, lists: db.lists, tasks: db.tasks.filter(visible).map(withCount) }) },
    async loadTasks() { return wait(db.tasks.filter(visible).map(withCount)) },
    async insertTask(t) {
      const row = { id: 'd' + Date.now(), details: '', type: '', project: '', note: '', due: null, due_time: null, status: 'todo', ...t, created_by: db.me, created_at: new Date().toISOString(), updated_at: new Date().toISOString() }
      db.tasks.push(row); save(); emit('tasks'); return wait(withCount(row))
    },
    async updateTask(id, patch) {
      const t = db.tasks.find((x) => x.id === id); Object.assign(t, patch, { updated_at: new Date().toISOString() })
      if (patch.status) t.done_at = patch.status === 'done' ? new Date().toISOString() : null
      save(); emit('tasks'); return wait(withCount(t))
    },
    async deleteTask(id) { db.tasks = db.tasks.filter((t) => t.id !== id); save(); emit('tasks'); return wait() },
    async comments(taskId) { return wait(db.comments.filter((c) => c.task_id === taskId)) },
    async addComment(task_id, author, body) { const c = { id: 'c' + Date.now(), task_id, author, body, created_at: new Date().toISOString() }; db.comments.push(c); save(); emit('comments'); return wait(c) },
    async deleteComment(id) { db.comments = db.comments.filter((c) => c.id !== id); save(); emit('comments'); return wait() },
    async saveProfile(p) { const i = db.profiles.findIndex((x) => x.email === norm(p.email)); const row = { active: true, role: 'user', ...(db.profiles[i] || {}), ...p, email: norm(p.email) }; if (i >= 0) db.profiles[i] = row; else db.profiles.push(row); save(); return wait(row) },
    async setPassword() { return wait() },
    async hasAccount(email) { return wait(email !== 'sopo@demo.ge') },
    async addListItem(kind, name, sort) { db.lists.push({ kind, name, sort }); save(); return wait() },
    async removeListItem(kind, name) { db.lists = db.lists.filter((l) => !(l.kind === kind && l.name === name)); save(); return wait() },
    async setListUrl(kind, name, url) { db.lists.find((l) => l.kind === kind && l.name === name).url = url; save(); return wait() },
    async knowledge() { return wait([...(db.knowledge ||= [{ id: 'k1', question: 'ითვლება თუ არა აივანი კ1-ში?', answer: 'დემო პასუხი: აქ ბოტის ნაპოვნი განმარტება ეწერება.', sources: [{ url: 'https://matsne.gov.ge', title: 'მაცნე (დემო)' }], checked: false, expires: k(180), created_by: 'nika@demo.ge', created_at: iso(3) }])]) },
    async addKnowledge(row) { db.knowledge.push({ id: 'k' + Date.now(), sources: [], expires: null, created_by: db.me, created_at: new Date().toISOString(), ...row }); save(); return wait() },
    async updateKnowledge(id, patch) { Object.assign(db.knowledge.find((x) => x.id === id), patch); save(); return wait() },
    async deleteKnowledge(id) { db.knowledge = db.knowledge.filter((x) => x.id !== id); save(); return wait() },
    // დავალებებიდან ამოკრება (learn) ჯერ მხოლოდ დემოშია
    async cases() {
      db.cases ||= [
        { id: 's1', problem: 'პარაპეტთან წყალი ჩადიოდა ბოლო სართულზე', solution: 'ჰიდროიზოლაცია პარაპეტზე 30 სმ-ით ავწიეთ და ქუდი შიდა მხარეს დავახარეთ. (გამოგონილი მაგალითი)', why: 'წყალი ჰორიზონტალურ ნაკერში აღარ დგებოდა.', project: 'ზესტაფონის კომპლექსი', expert: 'mariam@demo.ge', task_id: 'x1', checked: true, created_at: iso(700) },
        { id: 's2', problem: 'მომწოდებელმა მოსაპირკეთებელი მასალა დააგვიანა', solution: 'სპეციფიკაციაში წინასწარ ორი ალტერნატივა ჩავწერეთ და დამკვეთს ერთად დავამტკიცებინეთ. (გამოგონილი მაგალითი)', why: 'შეცვლას ახალი შეთანხმება აღარ დასჭირდა.', project: 'პროკურატურა', expert: 'sopo@demo.ge', task_id: 'x2', checked: true, created_at: iso(300) },
      ]
      return wait(db.cases.filter((c) => c.checked || me()?.role === 'admin' || c.expert === db.me))
    },
    async updateCase(id, patch) { Object.assign(db.cases.find((c) => c.id === id), patch); save(); return wait() },
    async deleteCase(id) { db.cases = db.cases.filter((c) => c.id !== id); save(); return wait() },
    async learn() {
      await this.cases(); await new Promise((r) => setTimeout(r, 900))
      const found = db.tasks.filter((t) => t.status === 'done' && t.assignee !== t.created_by && !db.cases.some((c) => c.task_id === t.id))
        .flatMap((t) => { const said = db.comments.filter((c) => c.task_id === t.id && c.author === t.assignee); return said.length ? [{ t, said }] : [] })
      for (const { t, said } of found) db.cases.push({ id: 's' + t.id, problem: t.title, solution: said.map((c) => c.body).join('\n'), why: '', project: t.project, expert: t.assignee, task_id: t.id, checked: false, created_at: new Date().toISOString() })
      save(); return found.length
    },
    async chat(messages) {
      const asked = messages[messages.length - 1].content
      const stems = (s) => s.toLowerCase().split(/[^\p{L}]+/u).filter((w) => w.length > 4).map((w) => w.slice(0, 5))
      if (/დაიმახსოვრე|ჩაიწერე გამოცდილება/.test(asked)) {
        await this.cases(); await new Promise((r) => setTimeout(r, 900))
        const [problem, ...rest] = asked.replace(/^.*?(დაიმახსოვრე|ჩაიწერე გამოცდილება)[\s,:]*/s, '').split(/[.?!]\s+/)
        const row = { problem, law: '', solution: rest.join('. ') || problem, why: '', caution: '', project: '' }
        db.cases.push({ id: 's' + Date.now(), ...row, expert: db.me, checked: false, created_at: new Date().toISOString() }); save()
        return { drafts: [], reply: `მადლობა, ბარათად ჩავიწერე.\n\nპრობლემა: ${row.problem}\nჩვენ ასე ვიყენებთ: ${row.solution}\n\nადმინის დადასტურების შემდეგ მთელი გუნდი დაინახავს. (დემო პასუხი, AI-ს გარეშე)` }
      }
      const known = /დაამატე|შექმენი|ჩანიშნე|დაავალე|დასრულებულად|გადაიტანე/.test(asked) ? null : (await this.cases()).find((c) => c.checked && stems(c.problem).filter((w) => stems(asked).includes(w)).length > 1)
      if (known) {
        await new Promise((r) => setTimeout(r, 900))
        return { drafts: [], base: { checked: true, ours: true, saved: known.created_at.slice(0, 10) }, reply: `ეს უკვე გვქონია${known.project ? ` (${known.project})` : ''}.\n\n${known.solution}${known.why ? `\n\nრატომ იმუშავა: ${known.why}` : ''}\n\nმეტი იცის: ${db.profiles.find((p) => p.email === known.expert)?.name}. (დემო პასუხი, AI-ს გარეშე)` }
      }
      if (/დაამატე|შექმენი|ჩანიშნე|დაავალე/.test(asked)) {
        await new Promise((r) => setTimeout(r, 900))
        const who = db.profiles.find((p) => p.email !== db.me && asked.includes(p.name.split(' ')[0].slice(0, -1))) || me()
        const title = asked.split(':').pop().trim()
        return { reply: 'შეამოწმე და დააჭირე „შექმნას“. (დემო პასუხი, AI-ს გარეშე)', drafts: [{ title, details: '', assignee: who.email, project: db.lists.find((l) => l.kind === 'project' && asked.includes(l.name))?.name || '', type: '', due: asked.includes('ხვალ') ? k(1) : null, due_time: null, status: 'todo' }] }
      }
      if (/დასრულებულად|გადაიტანე/.test(asked)) {
        await new Promise((r) => setTimeout(r, 900))
        const t = db.tasks.filter(visible).find((x) => x.status !== 'done' && x.title.split(' ').some((w) => w.length > 4 && asked.includes(w.slice(0, 6))))
        if (!t) return { reply: 'ასეთი დავალება ვერ ვიპოვე. (დემო პასუხი, AI-ს გარეშე)', drafts: [] }
        return { reply: 'შეამოწმე და დაადასტურე. (დემო პასუხი, AI-ს გარეშე)', drafts: [{ id: t.id, title: t.title, assignee: t.assignee, was: { due: t.due, due_time: t.due_time }, patch: asked.includes('გადაიტანე') ? { due: k(1), due_time: t.due_time } : { status: 'done' } }] }
      }
      const mine = db.tasks.filter((t) => t.assignee === db.me && ['todo', 'urgent', 'progress', 'postponed'].includes(t.status))
      const line = (label, arr) => (arr.length ? `${label}:\n${arr.map((t) => '• ' + t.title).join('\n')}\n\n` : '')
      await new Promise((r) => setTimeout(r, 900))
      return { drafts: [], reply: line('ვადაგასული', mine.filter((t) => t.due && t.due < k(0))) + line('დღეს', mine.filter((t) => t.due === k(0))) + '(დემო პასუხი, AI-ს გარეშე)' }
    },
    subscribe(cb) { listeners.add(cb); return () => listeners.delete(cb) },
  }
}

export const api = isDemo ? demoApi() : supabaseApi()
