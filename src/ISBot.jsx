import React, { useCallback, useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import ISBot3D from './ISBot3D.jsx'
import ISBotChat from './ISBotChat.jsx'
import { dayBrief, todayKey } from './lib.js'

// ======================================================================
// ISBot: ISync-ის პატარა რობოტი. ეკრანზე თვალებით გამოხატავს ემოციებს,
// ქვედა ზოლზე დადის და დარბის, სიხარულისას ხტუნავს და მოვლენებზე რეაგირებს.
//
// აპის ნებისმიერი ადგილიდან: botSay('done') / botSay('error') და ა.შ.
export const botSay = (kind, data) => window.dispatchEvent(new CustomEvent('isbot', { detail: { kind, data } }))

const pick = (a) => a[Math.floor(Math.random() * a.length)]
const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const BOT_W = 76
const SIDEBAR = 232

const LINES = {
  done: ['ყოჩაღ! კიდევ ერთი გავაკეთეთ!', 'ეეე! ასე გააგრძელე!', 'სუპერ! ერთით ნაკლები!', 'ვაშა! შესრულებულია!', 'აი, ეს მომწონს!'],
  allDone: ['ყველაფერი გაკეთებულია! ყავის დროა.', 'ცარიელი სია! დღეს ჩემპიონი ხარ.'],
  sent: ['გავგზავნე! ახლა მისი ჯერია.', 'დავალება გზაშია!'],
  created: ['ჩავინიშნე! არ დაგავიწყდება.', 'დაემატა. აბა, დავიწყოთ?'],
  progress: ['წავედით! შენ შეძლებ.', 'მუშაობის რეჟიმი ჩართულია!'],
  received: ['ახალი დავალება მოგივიდა! აბა ვნახოთ!', 'ვაჰ, ახალი საქმე! შეხედე სიას.'],
  overdue: (n) => [`${n} ვადაგასული დავალება გელოდება! მოდი, მოვაგვაროთ.`, `ჰეი! ${n} დავალებას ვადა გაუვიდა. ჯერ ის გავაკეთოთ?`],
  run: ['ვერ დამიჭერ!', 'ჰი-ჰი, გავრბივარ!', 'აქეთ ვარ, აქეთ!', 'ცოტას გავირბენ!'],
  tired: ['უფ, დავიღალე... ცოტას ჩამოვჯდები.', 'ერთი წუთით ჩამოვჯდები, მერე ისევ საქმეს!', 'ფეხები მტკივა... შესვენება!'],
  error: ['უი, რაღაც ვერ გამოვიდა. კიდევ ვცადოთ?', 'ეჰ... კავშირი შეწყდა თითქოს.'],
  removed: ['წაიშალა. ნახვამდის, დავალებავ!', 'ერთი ნაკლები, სუფთა სიაა!'],
  wake: ['ოჰ! დაბრუნდი? მოდი, გავაგრძელოთ.', 'ჰა? არ მეძინა, უბრალოდ ვფიქრობდი!'],
  ask: ['როგორ მიდის, აბა, საქმე?', 'რას შვრები? რამე საინტერესო?', 'დახმარება ხომ არ გჭირდება?', 'თუ რამე გაგიჭირდა, ჰკითხე შენს მეგობრებს. გუნდი გვერდითაა.', 'პატარა შესვენება, წყალი და ისევ საქმეს!', 'დღეს რა არის მთავარი? ჯერ ის გააკეთე.'],
}
const REPLIES = { good: ['ყოჩაღ! ასე გააგრძელე.', 'სუპერ! მე აქ ვარ, თუ დაგჭირდი.'] }

// ---------- სახე: თვალები ეკრანზე ----------
const GLOW = '#EAFBFF'
function Eyes({ mood }) {
  const s = { fill: 'none', stroke: GLOW, strokeWidth: 4, strokeLinecap: 'round', strokeLinejoin: 'round' }
  switch (mood) {
    case 'happy':
      return <g><path d="M30 45 Q38 34 46 45" {...s} /><path d="M54 45 Q62 34 70 45" {...s} /></g>
    case 'thinking':
      return (
        <g>
          <rect x="31" y="36" width="12" height="12" rx="2.5" fill={GLOW} />
          <rect x="56" y="40" width="13" height="8" rx="2.5" fill={GLOW} className="isbot-look" />
          <path d="M55 35 L70 33" {...s} strokeWidth="3" />
          <g className="isbot-dots" fill={GLOW}><circle cx="70" cy="24" r="1.8" /><circle cx="75" cy="20" r="2.4" /></g>
        </g>
      )
    case 'excited':
      return (
        <g>
          <circle cx="38" cy="41" r="9" {...s} strokeWidth="3.5" /><circle cx="39" cy="41" r="4" fill={GLOW} />
          <circle cx="62" cy="41" r="9" {...s} strokeWidth="3.5" /><circle cx="63" cy="41" r="4" fill={GLOW} />
          <g className="isbot-spark" fill={GLOW}>
            <path d="M75 25 l1.6 3.4 3.4 1.6 -3.4 1.6 -1.6 3.4 -1.6 -3.4 -3.4 -1.6 3.4 -1.6z" />
            <path d="M25 52 l1 2 2 1 -2 1 -1 2 -1 -2 -2 -1 2 -1z" />
          </g>
        </g>
      )
    case 'working':
      return (
        <g {...s} strokeWidth="3">
          <path d="M32 34 h-3.5 v15 h3.5 M42 34 h3.5 v15 h-3.5" /><path d="M58 34 h-3.5 v15 h3.5 M68 34 h3.5 v15 h-3.5" />
          <g className="isbot-scan" stroke="none" fill={GLOW}><circle cx="37" cy="41.5" r="3.2" /><circle cx="63" cy="41.5" r="3.2" /></g>
        </g>
      )
    case 'sleep':
      return (
        <g>
          <path d="M30 41 Q38 48 46 41" {...s} /><path d="M54 41 Q62 48 70 41" {...s} />
          <g className="isbot-zz" fill={GLOW} fontFamily="'Hanken Grotesk', sans-serif" fontWeight="700">
            <text x="66" y="29" fontSize="8">z</text><text x="72" y="23" fontSize="10">z</text>
          </g>
        </g>
      )
    case 'tired':
      return (
        <g>
          <path d="M30 40 L46 40" {...s} strokeWidth="3" /><path d="M54 40 L70 40" {...s} strokeWidth="3" />
          <rect x="32" y="41" width="12" height="6" rx="2.5" fill={GLOW} /><rect x="56" y="41" width="12" height="6" rx="2.5" fill={GLOW} />
          <path d="M76 30 q2 4 0 6 q-2 -2 0 -6z" fill={GLOW} className="isbot-tear" />
        </g>
      )
    case 'angry':
      return (
        <g fill="#FFB4A8">
          <path d="M29 34 L47 39 L47 48 Q47 50 45 50 L31 50 Q29 50 29 48 Z" />
          <path d="M71 34 L53 39 L53 48 Q53 50 55 50 L69 50 Q71 50 71 48 Z" />
        </g>
      )
    case 'sad':
      return (
        <g>
          <path d="M30 37 L46 34" {...s} strokeWidth="3" /><path d="M54 34 L70 37" {...s} strokeWidth="3" />
          <path d="M31 47 Q38 41 45 47" {...s} /><path d="M55 47 Q62 41 69 47" {...s} />
          <path d="M44 51 q2 4 0 6 q-2 -2 0 -6z" fill={GLOW} className="isbot-tear" />
        </g>
      )
    default: // neutral
      return (
        <g className="isbot-blink" style={{ transformOrigin: '50px 42px' }}>
          <rect x="31" y="35" width="13" height="13" rx="3" fill={GLOW} />
          <rect x="56" y="35" width="13" height="13" rx="3" fill={GLOW} />
        </g>
      )
  }
}

let FIG_ID = 0
// 3D იერი: რადიალური გრადიენტები (სინათლე ზემოდან-მარცხნიდან), კიდის ჩრდილები, ეკრანის ბზინვა და მსუბუქი რბილი ჩრდილი იატაკზე.
export function ISBotFigure({ mood = 'neutral', moving, sitting, size = BOT_W }) {
  const [u] = useState(() => 'isb' + ++FIG_ID)
  const id = (n) => `${u}-${n}`, url = (n) => `url(#${u}-${n})`
  const wave = !sitting && (mood === 'happy' || mood === 'excited')
  const dy = sitting ? 9 : 0
  return (
    <svg width={size} height={size * 1.1} viewBox="0 0 100 110" aria-hidden="true" className="overflow-visible">
      <defs>
        <radialGradient id={id('shell')} cx=".32" cy=".25" r=".9"><stop offset="0" stopColor="#B9BDC1" /><stop offset=".45" stopColor="#8A8E92" /><stop offset="1" stopColor="#4E5256" /></radialGradient>
        <radialGradient id={id('limb')} cx=".3" cy=".3" r=".9"><stop offset="0" stopColor="#A4A8AC" /><stop offset="1" stopColor="#55595D" /></radialGradient>
        <linearGradient id={id('ear')} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#5A5E62" /><stop offset=".45" stopColor="#9DA1A5" /><stop offset="1" stopColor="#56595D" /></linearGradient>
        <linearGradient id={id('bezel')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#4A4D51" /><stop offset="1" stopColor="#C4C8CC" /></linearGradient>
        <radialGradient id={id('screen')} cx=".4" cy=".3" r=".85"><stop offset="0" stopColor="#2B2F34" /><stop offset=".6" stopColor="#0D0E10" /><stop offset="1" stopColor="#030304" /></radialGradient>
        <linearGradient id={id('gloss')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".28" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
        <radialGradient id={id('floor')} cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#000" stopOpacity=".22" /><stop offset="1" stopColor="#000" stopOpacity="0" /></radialGradient>
        <filter id={id('glow')} x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.6" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
        <filter id={id('soft')} x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="2" stdDeviation="2" floodColor="#000" floodOpacity=".18" /></filter>
      </defs>
      {/* მსუბუქი ჩრდილი იატაკზე */}
      <ellipse cx="50" cy="105" rx={sitting ? 30 : 26} ry="5" fill={url('floor')} className="isbot-shadow" />
      <g filter={url('soft')}>
        {/* ფეხები */}
        {sitting ? null : (
          <g fill={url('limb')}>
            <rect x="38" y="91" width="10" height="14" rx="5" className={moving ? 'isbot-legL' : ''} style={{ transformOrigin: '43px 92px' }} />
            <rect x="52" y="91" width="10" height="14" rx="5" className={moving ? 'isbot-legR' : ''} style={{ transformOrigin: '57px 92px' }} />
          </g>
        )}
        <g transform={`translate(0 ${dy})`}>
          {/* მკლავები */}
          <rect x="24" y="75" width="9" height="17" rx="4.5" fill={url('limb')} transform={`rotate(${sitting ? 34 : 18} 28 78)`} />
          <g className={wave ? 'isbot-wave' : ''} style={{ transformOrigin: '70px 78px' }}>
            <rect x="67" y="75" width="9" height="17" rx="4.5" fill={url('limb')} transform={`rotate(${sitting ? -34 : -18} 72 78)`} />
          </g>
          {/* ტანი */}
          <rect x="31" y="69" width="38" height="29" rx="14.5" fill={url('shell')} />
          <ellipse cx="44" cy="76" rx="8" ry="3.5" fill="#fff" opacity=".18" />
          {/* ყურები */}
          <rect x="2" y="25" width="12" height="26" rx="5.5" fill={url('ear')} />
          <rect x="86" y="25" width="12" height="26" rx="5.5" fill={url('ear')} />
          {/* თავი */}
          <rect x="9" y="5" width="82" height="69" rx="27" fill={url('shell')} />
          <rect x="9" y="5" width="82" height="69" rx="27" fill="none" stroke="#000" strokeOpacity=".12" strokeWidth="1" />
          <path d="M22 9 Q50 3 78 9" stroke="#fff" strokeOpacity=".45" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          {/* ეკრანის ჩარჩო (ჩაღრმავება) და ეკრანი */}
          <rect x="15.5" y="13.5" width="69" height="55" rx="19.5" fill={url('bezel')} />
          <rect x="17" y="15" width="66" height="52" rx="18" fill={url('screen')} />
          <path d="M22 26 Q24 18 36 17 L58 17 Q46 19 30 34 Q24 40 22 26 Z" fill={url('gloss')} />
          <g filter={url('glow')}><Eyes mood={mood} /></g>
        </g>
        {sitting && (
          <g fill={url('limb')}>
            <ellipse cx="38" cy="102" rx="9.5" ry="5.5" /><ellipse cx="62" cy="102" rx="9.5" ry="5.5" />
            <ellipse cx="35" cy="100" rx="4" ry="1.6" fill="#fff" opacity=".25" /><ellipse cx="59" cy="100" rx="4" ry="1.6" fill="#fff" opacity=".25" />
          </g>
        )}
      </g>
    </svg>
  )
}

// ---------- ქცევა ----------
export default function ISBot({ name, me, open = [], overdue, openCount, enabled = true, demo, nameOf, onCreate, onChange }) {
  const [mood, setMood] = useState(demo?.mood || 'neutral')
  const [msg, setMsg] = useState(demo?.msg ?? null)
  const [ask, setAsk] = useState(!!demo?.ask)
  const [x, setX] = useState(() => (demo?.x ?? Math.max(SIDEBAR + 24, window.innerWidth - BOT_W - 28)))
  const [face, setFace] = useState(-1) // -1 მარცხნივ, 1 მარჯვნივ
  const [act, setAct] = useState(demo?.act || '') // walk | run | jump | shake
  const [sit, setSit] = useState(!!demo?.sit)
  const [no3d, setNo3d] = useState(false)
  const [chat, setChat] = useState(false)
  const [offer, setOffer] = useState(false) // ბუშტში დილის შეჯამების ღილაკი
  const [brief, setBrief] = useState(null)
  const openTasks = useRef(open); openTasks.current = open
  const bubble = useRef(null); bubble.current = msg
  const chatOpen = useRef(false); chatOpen.current = chat
  const busy = useRef(false), timers = useRef([]), lastActive = useRef(Date.now())
  const st = useRef({ x, mood, sit }); st.current = { x, mood, sit }

  const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.current.push(t); return t }
  const clearAll = () => { timers.current.forEach(clearTimeout); timers.current = [] }
  useEffect(() => clearAll, [])

  const bounds = () => [SIDEBAR + 24, Math.max(SIDEBAR + 24, window.innerWidth - BOT_W - 28)]
  const home = () => bounds()[1]
  // მოძრაობა: requestAnimationFrame + transform (GPU), ეკრანის სიხშირით, რბილი დაძვრით და გაჩერებით
  const wrap = useRef(null), pos = useRef(x), anim = useRef(0)
  const place = (v) => { pos.current = v; if (wrap.current) wrap.current.style.transform = `translate3d(${v}px,0,0)` }
  useEffect(() => () => cancelAnimationFrame(anim.current), [])
  const walkTo = useCallback((nx, pxPerSec = 70) => {
    const [a, b] = bounds(); nx = Math.min(b, Math.max(a, nx))
    const from = pos.current, d = Math.abs(nx - from); if (d < 4) return 0
    setSit(false)
    // გზის დასაწყისსა და ბოლოში ნელდება, ამიტომ ხანგრძლივობა ოდნავ მეტია
    const ms = reduceMotion() ? 0 : Math.round((d / pxPerSec) * 1000 * 1.15 + 120)
    setFace(nx > from ? 1 : -1); setAct(pxPerSec > 150 ? 'run' : 'walk'); setX(nx)
    cancelAnimationFrame(anim.current)
    if (!ms) place(nx)
    else {
      const t0 = performance.now()
      const ease = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2) * 0.35 + (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2) * 0.65
      const step = (now) => { const u = Math.min(1, (now - t0) / ms); place(from + (nx - from) * ease(u)); if (u < 1) anim.current = requestAnimationFrame(step) }
      anim.current = requestAnimationFrame(step)
    }
    later(() => setAct((v) => (v === 'walk' || v === 'run' ? '' : v)), Math.max(0, ms - 80))
    return ms
  }, [])

  const say = useCallback((m, text, { hold = 9000, asking = false } = {}) => {
    if (chatOpen.current) return
    setMood(m); setMsg(text); setAsk(asking); setOffer(false)
    later(() => { setMsg((v) => (v === text ? null : v)); setMood((v) => (v === m && m !== 'sleep' ? 'neutral' : v)) }, hold)
  }, [])

  const celebrate = useCallback((text) => {
    if (chatOpen.current) return
    clearAll(); setSit(false); busy.current = true; say('happy', text, { hold: 7000 })
    if (reduceMotion()) { busy.current = false; return }
    const [a, b] = bounds(), cx = pos.current
    const far = cx - a > b - cx ? Math.max(a, cx - 260) : Math.min(b, cx + 260)
    setAct('jump')
    later(() => { const t1 = walkTo(far, 320); later(() => { setAct('jump'); later(() => { const t2 = walkTo(home(), 320); later(() => { setAct('jump'); later(() => { setAct(''); busy.current = false }, 900) }, t2) }, 900) }, t1) }, 900)
  }, [say, walkTo])

  // ცელქობა: ახტება, მეორე მხარეს გაირბენს და ხან უკანაც ბრუნდება
  const prank = useCallback((talk) => {
    if (chatOpen.current || busy.current || reduceMotion()) return
    clearAll(); busy.current = true; setSit(false); setAct('jump'); setMsg(null); setAsk(false); setOffer(false)
    if (talk) say('excited', pick(LINES.run), { hold: 4000 })
    else { setMood('excited'); later(() => setMood((v) => (v === 'excited' ? 'neutral' : v)), 5000) }
    const [a, b] = bounds(), cx = pos.current, near = Math.random() * Math.min(160, (b - a) / 3)
    const stop = () => { setAct('jump'); later(() => { setAct(''); busy.current = false }, 900) }
    later(() => {
      const t = walkTo(cx - a > b - cx ? a + near : b - near, 420)
      later(() => (Math.random() < 0.5 ? stop() : later(stop, walkTo(home(), 420) + 100)), t + 100)
    }, 450)
  }, [say, walkTo])

  const angry = useCallback((text) => {
    if (chatOpen.current) return
    clearAll(); setSit(false); setAct('shake'); say('angry', text, { hold: 9000 }); later(() => setAct(''), 900)
  }, [say])

  // მოვლენები აპიდან
  useEffect(() => {
    if (!enabled || demo) return
    const on = (e) => {
      const { kind, data } = e.detail || {}
      lastActive.current = Date.now()
      if (kind === 'done') celebrate(data?.allDone ? pick(LINES.allDone) : pick(LINES.done))
      else if (kind === 'received') { setAct('jump'); say('excited', pick(LINES.received)); later(() => setAct(''), 900) }
      else if (kind === 'saving') { setMood('working'); later(() => setMood((v) => (v === 'working' ? 'neutral' : v)), 2500) }
      else if (kind === 'sent') say('happy', pick(LINES.sent), { hold: 5000 })
      else if (kind === 'created') say('happy', pick(LINES.created), { hold: 4500 })
      else if (kind === 'progress') say('working', pick(LINES.progress), { hold: 4500 })
      else if (kind === 'removed') say('thinking', pick(LINES.removed), { hold: 4500 })
      else if (kind === 'error') { setAct('shake'); say('sad', pick(LINES.error)); later(() => setAct(''), 900) }
    }
    window.addEventListener('isbot', on); return () => window.removeEventListener('isbot', on)
  }, [enabled, demo, celebrate, say])

  // დილის შეჯამება: დღეში ერთხელ, 7:00-დან 14:00-მდე, პირველივე გამოჩენაზე (აპი დღეებით ღიაც რომ იყოს)
  const briefKey = `isbot-brief-${me}`
  const briefDue = () => { const h = new Date().getHours(); if (h < 7 || h >= 14) return false; try { return localStorage.getItem(briefKey) !== todayKey() } catch { return false } }
  useEffect(() => {
    if (!enabled || demo) return
    const tell = () => {
      if (!briefDue() || chatOpen.current || busy.current || document.visibilityState !== 'visible') return
      const { count } = dayBrief(openTasks.current)
      try { localStorage.setItem(briefKey, todayKey()) } catch {}
      if (st.current.mood === 'sleep') lastActive.current = Date.now()
      say('happy', count ? `დილა მშვიდობის, ${name}! ${count}. ჩამოგითვალო?` : `დილა მშვიდობის, ${name}! დღეს ვადიანი დავალება არ გაქვს.`, { hold: 60000 })
      setOffer(!!count)
    }
    const t = setTimeout(tell, 4000), iv = setInterval(tell, 60000)
    return () => { clearTimeout(t); clearInterval(iv) }
  }, [enabled, demo, name, briefKey, say])

  // ვადაგასული: ბრაზდება (გამოჩენისას და როცა რიცხვი იზრდება)
  const prevOver = useRef(null)
  useEffect(() => {
    if (!enabled || demo) return
    const p = prevOver.current; prevOver.current = overdue
    if (p === null && briefDue()) return // ვადაგასულს დილის შეჯამებაც ახსენებს
    if (overdue > 0 && (p === null || overdue > p)) { const t = setTimeout(() => angry(pick(LINES.overdue(overdue))), p === null ? 8000 : 500); return () => clearTimeout(t) }
  }, [overdue, enabled, demo, angry])

  // სეირნობა, ძილი, დროდადრო კითხვა
  useEffect(() => {
    if (!enabled || demo) return
    const markActive = () => {
      const was = Date.now() - lastActive.current; lastActive.current = Date.now()
      if (st.current.mood === 'sleep' && was > 1000) { setAct('jump'); say('excited', pick(LINES.wake), { hold: 5000 }); later(() => setAct(''), 900) }
    }
    window.addEventListener('mousemove', markActive); window.addEventListener('keydown', markActive)
    const iv = setInterval(() => {
      if (busy.current || document.visibilityState !== 'visible') return
      const idle = Date.now() - lastActive.current
      if (idle > 4 * 60000) { if (st.current.mood !== 'sleep') { walkTo(home(), 60); say('sleep', 'ხრრ... ცოტას წავუძინებ.', { hold: 6000 }); setMood('sleep') } return }
      if (st.current.mood === 'sleep' || st.current.sit) return
      const r = Math.random()
      if (r < 0.12) { setSit(true); say('tired', pick(LINES.tired), { hold: 6000 }); later(() => setMood((v) => (v === 'tired' ? 'neutral' : v)), 6000); later(() => { setSit(false); setAct('jump'); later(() => setAct(''), 900) }, 25000 + Math.random() * 20000) }
      else if (r < 0.32) { const [a, b] = bounds(); walkTo(a + Math.random() * (b - a), 70) }
      else if (r < 0.4) walkTo(home(), 70)
      else if (r < 0.55 && !bubble.current) prank(Math.random() < 0.35)
    }, 15000)
    let qt
    const nextQ = () => { qt = setTimeout(() => { if (!busy.current && document.visibilityState === 'visible' && st.current.mood !== 'sleep') say('thinking', pick(LINES.ask), { hold: 25000, asking: true }); nextQ() }, (20 + Math.random() * 25) * 60000) }
    const first = setTimeout(() => {
      const h = new Date().getHours()
      const opts = [...LINES.ask]
      if (h < 11) opts.push(`დილა მშვიდობის, ${name}! დღეს რას დავამარცხებთ?`)
      if (h >= 18) opts.push('დღეს კარგად იმუშავე. ხვალისთვის რამე დარჩა?')
      if (!openCount) opts.push(pick(LINES.allDone))
      if (!busy.current) say('thinking', pick(opts), { hold: 25000, asking: true })
    }, 90000)
    nextQ()
    const onResize = () => { const [a, b] = bounds(); const v = Math.min(b, Math.max(a, pos.current)); place(v); setX(v) }
    window.addEventListener('resize', onResize)
    return () => { clearInterval(iv); clearTimeout(qt); clearTimeout(first); window.removeEventListener('mousemove', markActive); window.removeEventListener('keydown', markActive); window.removeEventListener('resize', onResize) }
  }, [enabled, demo, name, openCount, say, walkTo, prank])

  // დაჭერაზე ჩათი იხსნება; სანამ ღიაა, ბოტი თავის კუთხეში დგას და თავისით არ ლაპარაკობს
  const openChat = () => { clearAll(); busy.current = true; setMsg(null); setAsk(false); setOffer(false); setSit(false); setMood('happy'); walkTo(home(), 420); setChat(true) }
  const closeChat = () => { clearAll(); busy.current = false; setAct(''); setMood('neutral'); setChat(false); chatOpen.current = false; later(() => prank(true), 500) }
  const showBrief = () => { setBrief(dayBrief(openTasks.current)); openChat() }
  const answer = (k) => { setAsk(false); say('happy', pick(REPLIES[k]), { hold: 7000 }) }

  if (!enabled) return null
  const onRight = x > window.innerWidth / 2
  return (<>
    {!demo && <ISBotChat open={chat} brief={brief} nameOf={nameOf} onCreate={onCreate} onChange={onChange} onMood={(m) => chatOpen.current && setMood(m)} onClose={closeChat} />}
    <div ref={wrap} className="pointer-events-none fixed bottom-3 left-0 z-[80]" style={{ width: BOT_W, transform: `translate3d(${pos.current}px,0,0)`, willChange: 'transform' }}>
      {msg && (
        <div className={`pointer-events-auto absolute bottom-full mb-2 w-[270px] animate-fadeUp rounded-2xl border border-line bg-white px-4 py-3 shadow-pop ${onRight ? 'right-0 rounded-br-md' : 'left-0 rounded-bl-md'}`} role="status">
          <button onClick={() => { setMsg(null); setAsk(false) }} aria-label="დახურვა" className="absolute right-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-full text-mute hover:bg-soft hover:text-ink"><X size={14} /></button>
          <div className="font-logo text-[13px] text-ink">ISBot</div>
          <p className="mt-1 pr-4 text-[14px] leading-snug text-ink">{msg}</p>
          {offer && <button onClick={showBrief} className="btn mt-2.5 h-8 px-3 text-[12px]">მაჩვენე</button>}
          {ask && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              <button onClick={() => answer('good')} className="btn h-8 px-3 text-[12px]">კარგად!</button>
              <button onClick={openChat} className="btn h-8 px-3 text-[12px]">დახმარება მინდა</button>
            </div>
          )}
        </div>
      )}
      <button onClick={() => { if (!demo) chat ? closeChat() : openChat() }} aria-expanded={chat} aria-label="ISBot-თან ჩათი" title="მისწერე ISBot-ს" className="pointer-events-auto block cursor-pointer focus:outline-none">
        <div className={act === 'jump' ? 'isbot-jump' : act === 'shake' ? 'isbot-shake' : ''}>
          {no3d ? <ISBotFigure mood={mood} sitting={sit} moving={act === 'walk' || act === 'run'} />
            : <ISBot3D mood={mood} sitting={sit} moving={act === 'walk' || act === 'run'} running={act === 'run'} facing={face} onFail={() => setNo3d(true)} />}
        </div>
      </button>
    </div>
  </>)
}

// მხოლოდ დემო რეჟიმში (?demo&botgallery): ყველა ემოცია ერთად, სქრინშოტებისთვის
const GALLERY = [
  ['neutral', 'ჩვეულებრივი'], ['happy', 'გახარებული'], ['thinking', 'ფიქრობს'], ['excited', 'აღფრთოვანებული'],
  ['working', 'მუშაობს'], ['sleep', 'სძინავს'], ['angry', 'გაბრაზებული'], ['sad', 'დაღონებული'],
  ['tired', 'დაიღალა და ჩამოჯდა', true], ['excited', 'გარბის მარცხნივ', false, true, -1], ['happy', 'მიდის მარჯვნივ', false, true, 1, true],
]
export function ISBotGallery() {
  return (
    <div className="grid grid-cols-4 items-start gap-5 bg-[#F4F4F4] p-10">
      {GALLERY.map(([m, l, sitting, moving, facing = 0, walk]) => (
        <div key={l} className="flex flex-col items-center gap-3 rounded-3xl bg-white p-6">
          <ISBot3D mood={m} size={150} sitting={sitting} moving={moving} running={moving && !walk} facing={facing} />
          <div className="text-[14px] text-sub">{l}</div>
        </div>
      ))}
    </div>
  )
}
