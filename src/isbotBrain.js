// ISBot-ის „ტვინი“ გარე AI-ს გარეშე: ქართულ წინადადებას წესებით არჩევს. ლექსიკონი: isbotWords.js, შემოწმება: node --test
// რასაც ვერ ცნობს, სათაურში ტოვებს: ტექსტი ჩუმად არ უნდა დაიკარგოს.
import { WEEKDAYS, toKey, fromKey, addDays, relDue, hm, OPEN, bucketOf, isOverdue, sortTasks } from './lib.js'
import { NICKNAMES, ASSIGN, CREATE, URGENT, TYPE_HINTS, FILLER } from './isbotWords.js'

const MAX_DRAFTS = 8, MAX_LIST = 8
const pad = (n) => String(n).padStart(2, '0')
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const rx = (body, flags = 'iu') => new RegExp(`(?<![\\p{L}\\d])(?:${body})(?![\\p{L}\\d])`, flags) // \b ქართულზე არ მუშაობს
const anyOf = (words) => rx(words.map(esc).join('|'))
const has = (text, body) => rx(body).test(text)
const words = (text) => [...text.matchAll(/[\p{L}\d]+/gu)].map((m) => ({ w: m[0].toLowerCase(), at: m.index, end: m.index + m[0].length }))
const cut = (text, at, end) => text.slice(0, at) + ' ' + text.slice(end)
const tidy = (s) => s.replace(/[ \t]+/g, ' ').replace(/\s+([,.:;!?])/g, '$1').trim()

// ---------------------------------------------------------------- ვადა
const NUM = { ერთ: 1, ორ: 2, სამ: 3, ოთხ: 4, ხუთ: 5, ექვს: 6, შვიდ: 7, რვა: 8, ცხრა: 9, ათ: 10, თერთმეტ: 11, თორმეტ: 12 }
const N = `(\\d{1,3}|${Object.keys(NUM).join('|')})`
const num = (s) => NUM[s] ?? Number(s)
const BY = '(?:მდე|ამდე|სთვის|ისთვის|სათვის|ისათვის)'
const MONTH = ['იანვა?რ', 'თებერვა?ლ', 'მარტ', 'აპრილ', 'მაის', 'ივნის', 'ივლის', 'აგვისტო?', 'სექტემბე?რ', 'ოქტომბე?რ', 'ნოემბე?რ', 'დეკემბე?რ']
const DAY = WEEKDAYS.map((d) => d.replace(/ი$/, ''))
const NEXT = '(?:შემდეგ|მომავალ|მომდევნო|მომავალი|შემდეგი)'

function dayKey(y, m, d) { const x = new Date(y, m - 1, d); return x.getMonth() === m - 1 && x.getDate() === d ? toKey(x) : null }

export function parseDue(input, now = new Date()) {
  let text = input, due = null, time = null, hint = ''
  const today = toKey(now), dow = now.getDay()
  const take = (re, fn) => {
    const m = re.exec(text); if (!m) return false
    if (fn(m) === false) return false
    text = cut(text, m.index, m.index + m[0].length); return true
  }
  const near = (m, d) => { const k = dayKey(now.getFullYear(), m, d); return k && k < today ? dayKey(now.getFullYear() + 1, m, d) : k }

  // „2 საათში“
  take(rx(`${N}\\s*-?\\s*საათში`), (m) => { const t = new Date(now.getTime() + num(m[1]) * 3600e3); due = toKey(t); time = `${pad(t.getHours())}:${pad(t.getMinutes())}` })
  if (!due) {
    const rules = [
      [`(?:დღეს|დღესვე|დღეისთვის|დღემდე|დღის ბოლომდე)(?:\\s+დღის ბოლომდე)?`, () => today],
      [`(?:ხვალ|ხვალვე|ხვალამდე|ხვალისთვის|ხვალისათვის)`, () => addDays(today, 1)],
      [`(?:ზეგ|ზეგამდე|ზეგისთვის)`, () => addDays(today, 2)],
      [`(?:მაზეგ|მაზეგამდე|მაზეგისთვის)`, () => addDays(today, 3)],
      [`${N}\\s*-?\\s*დღეში`, (m) => addDays(today, num(m[1]))],
      [`${N}\\s*-?\\s*კვირაში`, (m) => addDays(today, 7 * num(m[1]))],
      [`${N}\\s*-?\\s*თვეში`, (m) => { const t = new Date(now); const d = t.getDate(); t.setDate(1); t.setMonth(t.getMonth() + num(m[1])); t.setDate(Math.min(d, new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate())); return toKey(t) }],
      [`(?:ამ\\s+)?თვის\\s+ბოლო(?:მდე|ს|სთვის)`, () => toKey(new Date(now.getFullYear(), now.getMonth() + 1, 0))],
      [`(?:ამ\\s+)?კვირის\\s+ბოლო(?:მდე|ს|სთვის)|ამ\\s+კვირა(?:ში|ს)`, () => addDays(today, dow <= 5 && dow ? 5 - dow : 0)],
      [`(\\d{1,2})\\s*[./]\\s*(\\d{2})(?:[./](\\d{4}|\\d{2}))?(?:\\s*-?\\s*(?:ში|ს|${BY}))?(?:\\s*წელს)?`, (m) => { const y = m[3] && (m[3].length === 2 ? 2000 + +m[3] : +m[3]); return y ? dayKey(y, +m[2], +m[1]) : near(+m[2], +m[1]) }],
      ...MONTH.map((mo, i) => [`(\\d{1,2})(?:\\s*-?\\s*ე)?\\s*${mo}(?:ი|ს|${BY})?`, (m) => near(i + 1, +m[1])]),
      ...DAY.map((d, i) => [i ? `(?:(ამ)\\s+|(${NEXT})\\s+(?:კვირის\\s+)?)?${d}(?:ს|ამდე|ისთვის|ისათვის)` : `(?:კვირას|კვირამდე|კვირისთვის|კვირა\\s+დღეს)`, (m) => {
        const ahead = (i - dow + 7) % 7
        if (m[2]) return addDays(today, 7 - ((dow + 6) % 7) + ((i + 6) % 7)) // შემდეგი კალენდარული კვირა
        return addDays(today, ahead || (m[1] ? 0 : 7))
      }]),
    ]
    const vague = rx(`${NEXT}\\s+(?:კვირა(?:ში|ს|მდე)|თვე(?:ში|ს|მდე)|კვირისთვის|თვისთვის)`).exec(text)
    if (vague) hint = `„${vague[0]}“ ზუსტ დღედ ვერ ვაქციე, ამიტომ ვადა ცარიელია.`
    else for (const [body, fn] of rules) if (take(rx(body), (m) => { const k = fn(m); if (!k) return false; due = k })) break
  }

  if (!time) {
    const part = '(?:(დილის|დილით|დღის|შუადღის|საღამოს|ღამის)\\s+)?'
    const set = (p, h, min = 0) => {
      if (h > 24 || min > 59) return false
      if (/^(დღის|შუადღის|საღამოს|ღამის)$/.test(p || '') && h < 12 && !(p === 'ღამის' && h < 6)) h += 12
      else if (!p && h >= 1 && h <= 7) h += 12 // სამუშაო საათები: „3-ზე“ ნიშნავს 15:00-ს
      time = `${pad(h % 24)}:${pad(min)}`
    }
    const range = /\d{1,2}[:.]\d{2}\s*[-–]\s*\d{1,2}[:.]\d{2}/.exec(text)
    const clock = (sep) => take(rx(`${part}(\\d{1,2})${sep}(\\d{2})(?:\\s*-?\\s*(?:ზე|ისთვის|სთვის|მდე|საათზე|საათამდე))?`), (m) => {
      if (m[2] === '1' && sep === ':') return false // 1:50 მასშტაბია და არა დრო
      if (set(m[1], +m[2], +m[3]) === false) return false
      if (range) { return false } // „10:00-12:00“: დაწყებას ვიღებთ, ტექსტს ვტოვებთ
    })
    clock(':') || time ||
      take(rx(`${part}${N}\\s*-?\\s*ის\\s+ნახევა?რ(?:ზე|ამდე|ისთვის)`), (m) => set(m[1], num(m[2]) - 1, 30)) ||
      take(rx(`${part}${N}(?:\\s*-?\\s*)საათ(?:ზე|ამდე|ისთვის|ისათვის)`), (m) => set(m[1], num(m[2]))) ||
      take(rx(`(დილის|დღის|შუადღის|საღამოს|ღამის)\\s+(\\d{1,2})\\s*-?\\s*(?:ზე|მდე|ამდე|ისთვის)`), (m) => set(m[1], +m[2])) ||
      take(rx(`(\\d{1,2})[.:](\\d{2})\\s*-?\\s*(?:ზე|მდე|საათზე|საათამდე)`), (m) => (+m[1] === 1 ? false : set('', +m[1], +m[2]))) ||
      (due && take(rx(`(\\d{1,2})\\s*-?\\s*(?:ზე|მდე|ამდე)`), (m) => set('', +m[1])))
  }
  // „25-ში“, „25-მდე“: თვის რიცხვი
  if (!due && !time) take(rx(`(\\d{1,2})\\s*-?\\s*(ში|მდე|ამდე)`), (m) => {
    const d = +m[1]; if (!d || d > 31 || (m[2] !== 'ში' && d <= 12)) return false // „5-მდე“ საათიც შეიძლება იყოს
    let k = dayKey(now.getFullYear(), now.getMonth() + 1, d)
    if (!k || k < today) { const x = new Date(now.getFullYear(), now.getMonth() + 1, 1); k = dayKey(x.getFullYear(), x.getMonth() + 1, d) }
    if (!k) return false
    due = k
  })
  if (time && !due) due = time > `${pad(now.getHours())}:${pad(now.getMinutes())}` ? today : addDays(today, 1)
  if (due && due > addDays(today, 180)) hint = `ვადა ${due.slice(0, 4)} წელია, გადაამოწმე.`
  return { text, due, due_time: time, hint }
}

// ---------------------------------------------------------------- ადამიანები
const CASES = [['dat', 'ს|საც'], ['for', 'სთვის|ისთვის|სათვის|ისათვის'], ['erg', 'მ|მა|მაც|მაა'], ['nom', '|ც'], ['other', 'ის|სთან|თან|ისგან|სგან|ზე|ისკენ|სკენ|ისა|სა|მდე']]
function caseOf(word, name) {
  const n = name.toLowerCase(), stems = n.endsWith('ი') ? [n, n.slice(0, -1)] : [n]
  for (const [kind, ends] of CASES) for (const s of stems) if (s.length > 1 && word.startsWith(s) && ends.split('|').includes(word.slice(s.length)) && !(kind === 'nom' && s !== n && !n.endsWith('ი'))) return kind
  return null
}
const partsOf = (p) => p.name.replace(/\([^)]*\)/g, '').trim().split(/\s+/)

function findPeople(text, people, fixed = {}) {
  const ws = words(text), out = []
  for (let i = 0; i < ws.length; i++) {
    const { w, at } = ws[i]
    let hits = people.map((p) => ({ p, k: caseOf(w, partsOf(p)[0]) })).filter((h) => h.k), end = ws[i].end, last = false
    if (!hits.length) for (const [nick, full] of Object.entries(NICKNAMES)) {
      const k = caseOf(w, nick); if (k) hits = people.filter((p) => full.includes(partsOf(p)[0])).map((p) => ({ p, k })); if (hits.length) break
    }
    if (!hits.length) { hits = people.map((p) => ({ p, k: partsOf(p)[1] && caseOf(w, partsOf(p)[1]) })).filter((h) => h.k); last = hits.length > 0 }
    if (!hits.length) continue
    if (!last && ws[i + 1]) {
      const full = hits.map((h) => ({ p: h.p, k: partsOf(h.p)[1] && caseOf(ws[i + 1].w, partsOf(h.p)[1]) })).filter((h) => h.k)
      if (full.length) { hits = full; end = ws[i + 1].end; i++ }
    }
    if (hits.length > 1 && fixed[w]) hits = hits.filter((h) => h.p.email === fixed[w])
    out.push({ key: w, at, end, kind: hits[0].k, who: hits.map((h) => h.p) })
  }
  return out
}

// ---------------------------------------------------------------- პროექტი და ტიპი
const ENDS = ['', 'ი', 'ს', 'ის', 'ში', 'ზე', 'თან', 'სთან', 'ისთვის', 'სთვის', 'დან', 'იდან', 'მა', 'ით', 'მდე', 'ამდე', 'ა', 'ას', 'აში', 'აზე', 'ასთან', 'ისკენ', 'სკენ', 'ელი', 'ის', 'ისა']
const stem = (w) => w.toLowerCase().replace(/(ი|ა|ე|ო|ს|ის)$/u, '')
export function findProject(text, projects) {
  const ws = words(text).map((x) => x.w)
  const scored = projects.map((name) => ({ name, n: words(name).map((x) => x.w).filter((w) => w.length > 3 && w !== 'ზოგადი')
    .filter((p) => ws.some((w) => w === p || (w.startsWith(stem(p)) && ENDS.includes(w.slice(stem(p).length))))).length })).filter((s) => s.n)
  const top = Math.max(0, ...scored.map((s) => s.n)), best = scored.filter((s) => s.n === top).map((s) => s.name)
  return { project: best.length === 1 ? best[0] : '', maybe: best.length > 1 ? best : [] }
}
const findType = (text, types) => types.find((t) => (TYPE_HINTS[t] || [t]).some((h) => words(text).some((x) => x.w.startsWith(h)))) || ''

// ---------------------------------------------------------------- დავალება
const JUNK = new RegExp(`^(?:[\\s,.:;!?–—•*-]+|(?:${FILLER.map(esc).join('|')})(?![\\p{L}\\d]))+`, 'iu')
const JUNK_END = new RegExp(`(?:[\\s,:;?–—-]+|(?<![\\p{L}\\d])(?:${FILLER.map(esc).join('|')}))+$`, 'iu')
const cleanTitle = (s) => tidy(s).replace(JUNK, '').replace(JUNK_END, '').replace(/([^.])\.$/, '$1').trim()

function parseTask(raw, ctx, fixed) {
  let text = raw, urgent = false
  if (!has(text, 'არ(?:ა|\\s+არის)?\\s+სასწრაფო')) { const m = anyOf(URGENT).exec(text); if (m) { urgent = true; text = cut(text, m.index, m.index + m[0].length) } }
  const d = parseDue(text, ctx.now); text = d.text

  let cmd = null
  const a = anyOf(ASSIGN).exec(text), c = a ? null : anyOf(CREATE).exec(text), hit = a || c
  if (hit) { cmd = a ? 'assign' : 'create'; text = text.slice(0, hit.index) + '\u0001' + text.slice(hit.index + hit[0].length) }
  // თავად სიტყვა „დავალება“ ზედმეტია მხოლოდ ბრძანების გვერდით ან თავში
  const noun = /(?:^|\u0001)\s*(?:(?:ერთი|ახალი|კიდევ)\s+)*დავალება[დც]?(?![\p{L}\d])/iu.exec(text) || /(?<![\p{L}\d])(?:ახალი\s+)?დავალება\s*(?=\u0001)/iu.exec(text)
  if (noun) { cmd ??= 'create'; text = text.slice(0, noun.index) + '\u0001\u0002' + text.slice(noun.index + noun[0].length) }

  const found = findPeople(text, ctx.profiles, fixed), before = (f) => text.slice(0, f.at)
  const lead = (f) => !cleanTitle(before(f).replace(/[\u0001\u0002]/g, ' '))
  const nearCmd = (f) => /[\u0001\u0002]\s*$/.test(before(f)) || /^\s*\u0001/.test(text.slice(f.end))
  let first = null, ask = null
  if (cmd === 'assign') first = found.find((f) => f.kind === 'dat') || found.find((f) => f.kind === 'for') || found.find((f) => f.kind === 'erg')
  else if (cmd === 'create') first = found.find((f) => nearCmd(f) && (f.kind === 'for' || (f.kind === 'dat' && /\u0002\s*$/.test(before(f)))))
  if (!first) first = found.find((f) => lead(f) && ((!cmd && f.kind === 'erg') || (['dat', 'nom', 'for'].includes(f.kind) && /^\s*[:–—-]/.test(text.slice(f.end)))))
  if (!first && !cmd) { const f = found.find((x) => lead(x) && x.kind === 'dat'); if (f) ask = f }

  const chosen = first ? [first] : []
  if (first) for (const f of found.slice(found.indexOf(first) + 1)) { // „ნიკას და მარიამს“
    const prev = chosen[chosen.length - 1]
    if (f.kind === first.kind && /^\s*(?:,|და|,\s*და)\s*$/.test(text.slice(prev.end, f.at))) chosen.push(f); else break
  }
  const everyone = cmd === 'assign' && !first && has(text, 'ყველას')
  for (const f of [...chosen].reverse()) text = cut(text, f.at, f.end)
  if (chosen.length > 1) text = text.replace(/ (?:\s*(?:,|და)\s*)+ /u, ' ')
  text = text.replace(/[\u0001\u0002]/g, ' ')
  return {
    cmd, title: cleanTitle(text), people: chosen, everyone, ask, hint: d.hint, due: d.due, due_time: d.due_time, urgent,
    ...findProject(raw, ctx.projects), type: findType(text, ctx.types),
  }
}

const EXAMPLES = '• ნიკას დაავალე ტოპოგრაფიის გადამოწმება ხვალ 15:00-მდე\n• ჩამინიშნე შეხვედრა პარასკევს 3-ზე\n• რა მაქვს დღეს?\n• ვის აგვიანებს?'
const say = (reply, more = {}) => ({ reply, drafts: [], ...more })
const who = (ctx, email) => ctx.profiles.find((p) => p.email === email)?.name || email

function toDrafts(t, ctx, raw, fixed) {
  const unclear = t.people.find((f) => f.who.length > 1)
  if (unclear) return say('რომელს გულისხმობ?', { options: unclear.who.map((p) => p.name), pending: { kind: 'who', raw, fixed, key: unclear.key, emails: unclear.who.map((p) => p.email) } })
  if (t.everyone) return say('ყველას ერთად ვერ დავავალებ. ჩამომიწერე სახელები, მაგალითად: „ნიკას და მარიამს დაავალე…“')
  const emails = [...new Set(t.forced || t.people.map((f) => f.who[0].email))]
  if (t.cmd === 'assign' && !emails.length) return say('ვის დავავალო? სახელი გუნდის სიაში ვერ ვიპოვე.', { pending: { kind: 'assignee', raw, fixed } })
  const assignees = emails.length ? emails : [ctx.me]
  if (!t.title) return say(emails.length ? `რა დავავალო? (${assignees.map((e) => who(ctx, e)).join(', ')})` : 'რა ჩავინიშნო?', { pending: { kind: 'title', base: { ...t, forced: assignees } } })
  const drafts = assignees.slice(0, MAX_DRAFTS).map((assignee) => ({ title: t.title, details: t.details || '', assignee, project: t.project, type: t.type, due: t.due, due_time: t.due_time, status: t.urgent ? 'urgent' : 'todo' }))
  const notes = [t.hint, t.maybe.length ? `პროექტი ვერ დავადგინე: ${t.maybe.join(' თუ ')}?` : ''].filter(Boolean)
  return say(['შეამოწმე და დააჭირე „შექმნას“.', ...notes].join(' '), { drafts })
}

function create(raw, ctx, fixed = {}) {
  const lines = raw.split('\n').map((l) => l.trim()).filter(Boolean)
  const bullet = /^(?:[-–•*]|\d{1,2}[.)](?!\d))\s*/
  const items = lines.filter((l) => bullet.test(l))
  if (items.length > 1) { // „დაავალე ნიკას:“ და ქვემოთ სია
    const head = parseTask(lines.filter((l) => !bullet.test(l)).join(' '), ctx, fixed)
    const res = items.map((l) => {
      const t = parseTask(l.replace(bullet, ''), ctx, fixed)
      return toDrafts({ ...t, cmd: t.cmd || head.cmd, people: t.people.length ? t.people : head.people, due: t.due || head.due, due_time: t.due ? t.due_time : head.due_time, urgent: t.urgent || head.urgent, project: t.project || head.project, maybe: [] }, ctx, raw, fixed)
    })
    const stop = res.find((r) => r.pending); if (stop) return stop.pending.kind === 'title' ? say('სიის ერთი ხაზი ვერ გავიგე. დაწერე ცალ-ცალკე.') : stop
    const all = res.flatMap((r) => r.drafts)
    return say(all.length > MAX_DRAFTS ? `ერთ ჯერზე ${MAX_DRAFTS} ბარათს ვაჩვენებ, დანარჩენი ცალკე მომწერე.` : 'შეამოწმე და დააჭირე „შექმნას“.', { drafts: all.slice(0, MAX_DRAFTS) })
  }
  const t = parseTask(lines[0] || '', ctx, fixed), rest = lines.slice(1).join('\n')
  if (rest) { if (t.title) t.details = rest; else return toDrafts({ ...t, ...pickFields(parseTask(rest, ctx, fixed), t) }, ctx, raw, fixed) }
  return toDrafts(t, ctx, raw, fixed)
}
// ახალი პასუხიდან ველები, რომლებიც ძველს ავსებს
const pickFields = (n, o) => ({ title: n.title, due: n.due || o.due, due_time: n.due ? n.due_time : o.due_time || n.due_time, urgent: n.urgent || o.urgent, project: n.project || o.project, maybe: n.project || o.project ? [] : n.maybe, type: n.type || o.type, hint: n.hint || o.hint })

// ---------------------------------------------------------------- კითხვები
const Q = 'რა|რას|რამდენი|რამე|რომელი|რომელია|ვის|ვინ|ვისი|როდის|როდისაა|როდისთვის|სად|მაჩვენე|მაჩვენეთ|მითხარი|ჩამომითვალე|ჩამომიწერე|აჩვენე'
const KNOWN = new RegExp(`^(?:${Q}|მაქვს|აქვს|აქვთ|გვაქვს|გასაკეთებელ.*|გასაკეთებლ.*|დავალებ.*|საქმე.*|საქმი.*|არის|არიან|ხდება|ჩემ.*|მე|დღეს|დღევანდელ.*|ხვალ|ხვალინდელ.*|ვადა.*|ვადის|გარეშე|აგვიან.*|დაგვიან.*|დააგვიან.*|გადაცილებ.*|სასწრაფო.*|მიმდინარე.*|გადადებულ.*|შესრულებულ.*|დასრულებულ.*|ღია|სულ|ყველა.*|გუნდ.*|კვირა.*|კვირის|ამ|ახლა|კიდევ|დარჩ.*|უნდა|ვაკეთ.*|აკეთებ.*|გავაკეთ.*|გააკეთ.*|შევასრულ.*|შეასრულ.*|დავასრულ.*|დაასრულ.*|თუ|და|სია|პროექტ.*|შესახებ|ეტაპზე|ეტაპზეა|გთხოვ|მდგომარეობა|სტატუსი)$`, 'u')

function answer(raw, ctx) {
  const text = raw.toLowerCase(), h = (b) => has(text, b), today = toKey(ctx.now)
  const people = findPeople(raw, ctx.profiles)
  if (people[0]?.who.length > 1) return say('რომელს გულისხმობ?', { options: people[0].who.map((p) => p.name), pending: { kind: 'askwho', raw, at: people[0].at, end: people[0].end, emails: people[0].who.map((p) => p.email) } })
  const person = people[0]?.who[0], { project } = findProject(raw, ctx.projects)
  const all = !person && h('ვის|ვინ|ვისი|ყველას|გუნდ\\p{L}*')
  const done = h('შესრულებულ\\p{L}*|დასრულებულ\\p{L}*|გავაკეთე\\p{L}*|გააკეთა|შევასრულე\\p{L}*|შეასრულა|დავასრულე\\p{L}*|დაასრულა')
  const d = parseDue(raw, ctx.now)
  const week = h('ამ\\s+კვირა\\p{L}*|კვირის\\s+ბოლომდე')
  const filters = []
  if (done) filters.push([h('დღეს') ? 'დღეს შესრულებული' : 'ბოლო 7 დღეში შესრულებული', (t) => t.status === 'done' && t.done_at && toKey(new Date(t.done_at)) >= (h('დღეს') ? today : addDays(today, -6))])
  else {
    if (h('ვადაგასულ\\p{L}*|ვადაგადაცილებ\\p{L}*|აგვიან\\p{L}*|დაგვიან\\p{L}*|დააგვიან\\p{L}*|გადაცილებ\\p{L}*|ვადა\\s+გა\\p{L}*')) filters.push(['ვადაგასული', (t) => bucketOf(t, today) === 'overdue'])
    else if (h('ვადის\\s+გარეშე|უვადო')) filters.push(['ვადის გარეშე', (t) => !t.due])
    else if (week) { const end = addDays(today, (7 - ctx.now.getDay()) % 7); filters.push(['ამ კვირის', (t) => t.due && t.due >= today && t.due <= end]) }
    else if (h('დღეს|დღევანდელ\\p{L}*')) filters.push(['დღევანდელი', (t) => t.due === today && !isOverdue(t, ctx.now)])
    else if (h('ხვალინდელ\\p{L}*')) filters.push(['ხვალინდელი', (t) => t.due === addDays(today, 1)])
    else if (d.due) filters.push([`${relDue(d.due)}:`.replace(':', ''), (t) => t.due === d.due])
    if (h('სასწრაფო\\p{L}*')) filters.push(['სასწრაფო', (t) => t.status === 'urgent'])
    if (h('მიმდინარე\\p{L}*')) filters.push(['მიმდინარე', (t) => t.status === 'progress'])
    if (h('გადადებულ\\p{L}*')) filters.push(['გადადებული', (t) => t.status === 'postponed'])
    filters.push(['', (t) => OPEN(t.status)])
  }
  if (project) filters.push([project, (t) => t.project === project])

  const spans = people.map((p) => [p.at, p.end]), used = project ? words(project).map((x) => stem(x.w)) : []
  const keys = words(d.text).map((x) => x.w).filter((w) => w.length > 3 && !KNOWN.test(w) && !spans.some(([a, b]) => raw.toLowerCase().slice(a, b).includes(w)) && !used.some((s) => w.startsWith(s)))
  const known = filters.some(([l]) => l) || person || h('მაქვს|აქვს|აქვთ|გვაქვს|ჩემ\\p{L}*|დავალებ\\p{L}*|საქმე\\p{L}*|ვაკეთ\\p{L}*|აკეთებს|უნდა|გასაკეთებელ\\p{L}*|ღია')
  let pool = ctx.tasks.filter((t) => filters.every(([, f]) => f(t))), label = filters.map(([l]) => l).filter(Boolean).join(', ')
  const byKeys = keys.length ? pool.filter((t) => { const s = `${t.title} ${t.details || ''}`.toLowerCase(); return keys.some((w) => s.includes(w.slice(0, Math.max(4, w.length - 3)))) }) : []
  const search = byKeys.length > 0
  if (!search && (!known || (keys.length && all && !label))) return keys.length && (all || h('როდის\\p{L}*|სად')) ? say(`„${keys.join(' ')}“ შენთვის ხილულ ღია დავალებებში ვერ ვიპოვე.`) : null
  const everyone = all || (search && !person && !h('მაქვს|ჩემ\\p{L}*')) || (project && !person && !h('მაქვს|ჩემ\\p{L}*|ვაკეთ\\p{L}*'))
  if (search) pool = byKeys
  if (!everyone) { const e = person?.email || ctx.me; pool = pool.filter((t) => t.assignee === e) }

  const head = [everyone ? 'გუნდი' : person ? person.name : 'შენ', label, search ? `„${keys.join(' ')}“` : ''].filter(Boolean).join(' · ')
  const limits = everyone || (person && person.email !== ctx.me) ? '\nსხვების პირად დავალებებს ვერ ვხედავ.' : ''
  const late = !everyone && !person && !done && label === 'დღევანდელი' ? ctx.tasks.filter((t) => t.assignee === ctx.me && bucketOf(t, today) === 'overdue').length : 0
  const lateNote = late ? `\nკიდევ ${late} ვადაგასულია.` : ''
  if (!pool.length) return say(`${head}: არაფერია.${lateNote}${limits}`)
  if (all && h('ვის|ვინ') && !search) { // „ვის აგვიანებს?“: ხალხის მიხედვით
    const count = {}; for (const t of pool) count[t.assignee] = (count[t.assignee] || 0) + 1
    return say(`${head}: ${pool.length}\n${Object.entries(count).sort((a, b) => b[1] - a[1]).map(([e, n]) => `• ${who(ctx, e)}: ${n}`).join('\n')}${limits}`)
  }
  const line = (t) => `• ${t.title}` + [everyone ? who(ctx, t.assignee) : '', done || !t.due ? '' : relDue(t.due) + (t.due_time ? ' ' + hm(t.due_time) : ''), project ? '' : t.project].filter(Boolean).map((x) => ` · ${x}`).join('')
  const shown = sortTasks(pool).slice(0, MAX_LIST)
  return say(`${head}: ${pool.length}\n${shown.map(line).join('\n')}${pool.length > shown.length ? `\nდა კიდევ ${pool.length - shown.length}.` : ''}${lateNote}${limits}`)
}

// ---------------------------------------------------------------- მთავარი
// ctx: { me, profiles, projects, types, tasks, now }. last: ბოტის წინა შეტყობინება (ღია კითხვით ან ბარათით)
// აბრუნებს { reply, drafts, options?, pending?, replaces? }
export function think(raw, context, last) {
  const ctx = { now: new Date(), ...context }, body = raw.trim(), text = body.toLowerCase(), p = last?.pending
  const people = findPeople(body, ctx.profiles)
  const command = anyOf(ASSIGN).test(text) || anyOf(CREATE).test(text) || /^(?:ახალი\s+)?დავალება(?![\p{L}\d])/u.test(text)

  if (p && !command) {
    if (/^(არა|გააუქმე|არ მინდა|არაფერი|დაივიწყე)[.!]*$/u.test(text)) return say('კარგი, აღარ ვნიშნავ.')
    const named = people.flatMap((f) => f.who.map((x) => x.email))
    if (p.kind === 'who' || p.kind === 'askwho') {
      const pick = p.emails.filter((e) => who(ctx, e) === body), left = pick.length ? pick : p.emails.filter((e) => named.includes(e))
      if (left.length === 1) return p.kind === 'who' ? create(p.raw, ctx, { ...p.fixed, [p.key]: left[0] }) : answer(p.raw.slice(0, p.at) + who(ctx, left[0]) + p.raw.slice(p.end), { ...ctx, profiles: ctx.profiles.filter((x) => x.email === left[0] || !p.emails.includes(x.email)) }) || say(`ვერ გავიგე. სცადე ასე:\n${EXAMPLES}`)
    }
    if (p.kind === 'assignee' && people.length && words(body).length <= 3) {
      if (named.length > 1) return say('რომელს გულისხმობ?', { options: people[0].who.map((x) => x.name), pending: { ...p } })
      return toDrafts({ ...parseTask(p.raw.split('\n')[0], ctx, p.fixed), forced: named, details: p.raw.split('\n').slice(1).join('\n') }, ctx, p.raw, p.fixed)
    }
    if (p.kind === 'title' && !/\?\s*$/.test(body)) { const n = parseTask(body, ctx, {}); return toDrafts({ ...p.base, ...pickFields(n, p.base) }, ctx, body, {}) }
    if (p.kind === 'whose') {
      if (/^(ჩემი|ჩემია|მე)[.!]*$/u.test(text)) return toDrafts({ ...parseTask(p.raw, ctx, {}), forced: [ctx.me] }, ctx, p.raw, {})
      if (body === p.other || people.length) return create(`დაავალე ${p.raw}`, ctx)
    }
    if (p.kind === 'confirm' && /^(კი|დიახ|ჰო|ხო|ჩაინიშნე|მიდი|კარგი|ოკ|ok)[.!]*$/iu.test(text)) return toDrafts(parseTask(p.raw, ctx, {}), ctx, p.raw, {})
  }

  if (/^(მადლობა|გმადლობ|მადლობთ|დიდი მადლობა|ყოჩაღ|სუპერ|კარგი|ოკ|ok|გასაგებია)[\s.!]*$/iu.test(text)) return say('არაფრის! თუ რამეა, აქ ვარ.')
  if (/^(გამარჯობა|სალამი|გაგიმარჯოს|დილა მშვიდობისა|hi|hello|როგორ ხარ)[\p{L}\s,.!?]{0,12}$/iu.test(text) && !command) return say(`გამარჯობა! მაგალითად, მომწერე:\n${EXAMPLES}`)
  if (/^(დახმარება|help|რა შეგიძლია|რა იცი|რას აკეთებ|როგორ მუშაობ|ვინ ხარ)[\s?.!]*$/iu.test(text)) return say(`დავალებებს ვნიშნავ და სიას გაჩვენებ. მომწერე ასე:\n${EXAMPLES}\nარსებულ დავალებას ვერ ვცვლი: ეგ სიიდან გააკეთე.`)

  // ჯერ შეუქმნელი ბარათის შესწორება: „არა, ზეგ“, „მარიამს“, „სასწრაფოა“
  const open = (last?.drafts || []).filter((d) => d.state === 'new')
  if (open.length === 1 && !/\?\s*$/.test(body)) {
    const t = parseTask(body.replace(rx('არა|ოღონდ|იყოს|შეცვალე|გადაიტანე|გადადე|გახადე|ჯობია|უკეთესია|შეასწორე|დაავალე|პროექტი|პროექტია|ვადა', 'giu'), ' '), ctx, {})
    const f = findPeople(t.title, ctx.profiles)[0], person = f || t.people[0] || t.ask, projectOnly = t.project && words(t.title).every((x) => words(t.project).some((y) => x.w.startsWith(stem(y.w))))
    const rest = person ? cleanTitle(t.title.split(/\s+/).filter((w) => !findPeople(w, person.who).length).join(' ')) : t.title
    if ((person || t.due || t.urgent || t.project) && (!rest || projectOnly)) {
      if (person?.who.length > 1) return say(`რომელს გულისხმობ? მომწერე სახელი და გვარი: ${person.who.map((x) => x.name).join(', ')}.`, { keep: true })
      const { state, ...old } = open[0]
      const keepDay = t.due_time && old.due && !parseDue(body.replace(/\d{1,2}[:.]\d{2}/g, ''), ctx.now).due
      return say(['შევასწორე.', t.hint].filter(Boolean).join(' '), { replaces: true, drafts: [{ ...old, assignee: person ? person.who[0].email : old.assignee, due: keepDay ? old.due : t.due || old.due, due_time: t.due_time || (t.due ? old.due_time : old.due_time), project: t.project || old.project, status: t.urgent ? 'urgent' : old.status }] })
    }
  }

  if (command) return create(body, ctx)
  const first = words(text)
  if (/^(წაშალე|წამიშალე|შეცვალე|შემიცვალე|გადაიტანე|გადამიტანე|გადადე|დახურე|დაასრულე|მონიშნე|გააუქმე)$/u.test(first[0]?.w || '')) return say('არსებულ დავალებას ვერ ვცვლი და ვერ ვშლი. სიაში დააჭირე დავალებას და იქ შეცვალე.')
  const asks = /\?/.test(text) || first.slice(0, 2).some((x) => new RegExp(`^(?:${Q})$`, 'u').test(x.w)) || (has(text, 'დავალებები|დავალებების|საქმეები') && first.length <= 5) || (first.length <= 2 && has(text, 'ვადაგასულ\\p{L}*|დღევანდელ\\p{L}*|ხვალინდელ\\p{L}*|სასწრაფოები|მიმდინარე'))
  if (asks) return answer(body, ctx) || say(`ეს ვერ გავიგე. მე მხოლოდ დავალებებზე გპასუხობ, მაგალითად:\n${EXAMPLES}`)

  const t = parseTask(body.split('\n')[0], ctx, {})
  if (t.ask && t.title) { const other = t.ask.who.length === 1 ? t.ask.who[0].name : 'სხვისი'; return say('ეს ვისი დავალებაა?', { options: ['ჩემი', other], pending: { kind: 'whose', raw: body, other } }) }
  if (t.people.length || (t.title && (t.due || t.type || t.urgent)) || /\n\s*[-•*\d]/.test(body)) return create(body, ctx)
  if (t.title && first.length > 1) return say(`დავალებად ჩავინიშნო: „${t.title}“?`, { options: ['კი', 'არა'], pending: { kind: 'confirm', raw: body } })
  return say(`ეს ვერ გავიგე. მომწერე ასე:\n${EXAMPLES}`)
}
