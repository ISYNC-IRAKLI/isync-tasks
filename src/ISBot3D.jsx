import React, { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

// ======================================================================
// ISBot-ის ნამდვილი 3D მოდელი (three.js). სირბილისას გვერდზე შეტრიალდება,
// თავს ატრიალებს, ხელ-ფეხს აქნევს, ჯდება. ემოციები ეკრანზე იხატება.

const GLOW = '#EAFBFF'
const K = 4 // ეკრანის ტექსტურის მასშტაბი (SVG კოორდინატები → პიქსელები)
const SCR = { x: 17, y: 15, w: 66, h: 52 }

// თვალები: იგივე ფორმები, რაც 2D ვერსიაში, ოღონდ canvas-ზე და ანიმაციით
function drawEyes(c, mood, t, blinkAt) {
  const W = SCR.w * K, H = SCR.h * K
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.clearRect(0, 0, W, H)
  // ეკრანის ფონი
  const g = c.createRadialGradient(W * 0.4, H * 0.3, 10, W * 0.4, H * 0.3, W * 0.8)
  g.addColorStop(0, '#2B2F34'); g.addColorStop(0.6, '#0D0E10'); g.addColorStop(1, '#030304')
  c.fillStyle = g; c.beginPath(); c.roundRect(0, 0, W, H, 18 * K); c.fill()
  // ბზინვა
  const gl = c.createLinearGradient(0, 0, 0, H * 0.5)
  gl.addColorStop(0, 'rgba(255,255,255,.22)'); gl.addColorStop(1, 'rgba(255,255,255,0)')
  c.fillStyle = gl; c.fill(new Path2D(`M${5 * K} ${11 * K} Q${7 * K} ${3 * K} ${19 * K} ${2 * K} L${41 * K} ${2 * K} Q${29 * K} ${4 * K} ${13 * K} ${19 * K} Q${7 * K} ${25 * K} ${5 * K} ${11 * K} Z`))

  c.setTransform(K, 0, 0, K, -SCR.x * K, -SCR.y * K)
  c.shadowColor = 'rgba(127,231,255,.9)'; c.shadowBlur = 14
  c.fillStyle = GLOW; c.strokeStyle = GLOW; c.lineWidth = 4; c.lineCap = 'round'; c.lineJoin = 'round'
  const P = (d) => new Path2D(d)
  const stroke = (d, w = 4) => { c.lineWidth = w; c.stroke(P(d)) }
  const rect = (x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); c.fill() }
  const pulse = (p) => 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * (Math.PI * 2) / p))
  switch (mood) {
    case 'happy': stroke('M30 45 Q38 34 46 45'); stroke('M54 45 Q62 34 70 45'); c.globalAlpha = 0.7; stroke('M26 50 l2 -2 M29 51 l2 -2', 1.6); stroke('M70 50 l2 -2 M73 51 l2 -2', 1.6); c.globalAlpha = 1; break
    case 'thinking': {
      rect(31, 36, 12, 12, 2.5)
      const lk = (t % 3) > 2.1 ? 2 : 0
      rect(56 + lk, 40 - lk, 13, 8, 2.5); stroke('M55 35 L70 33', 3)
      c.globalAlpha = pulse(1.4); c.beginPath(); c.arc(70, 24, 1.8, 0, 7); c.arc(75, 20, 2.4, 0, 7); c.fill(); c.globalAlpha = 1
      break
    }
    case 'excited': {
      c.lineWidth = 3.5
      for (const x of [38, 62]) { c.beginPath(); c.arc(x, 41, 9, 0, 7); c.stroke(); c.beginPath(); c.arc(x + 1, 41, 4, 0, 7); c.fill() }
      c.globalAlpha = pulse(1.4)
      c.fill(P('M75 25 l1.6 3.4 3.4 1.6 -3.4 1.6 -1.6 3.4 -1.6 -3.4 -3.4 -1.6 3.4 -1.6z')); c.fill(P('M25 52 l1 2 2 1 -2 1 -1 2 -1 -2 -2 -1 2 -1z'))
      c.globalAlpha = 1; stroke('M46 55 Q50 59 54 55', 2.5); break
    }
    case 'working': {
      stroke('M32 34 h-3.5 v15 h3.5 M42 34 h3.5 v15 h-3.5', 3); stroke('M58 34 h-3.5 v15 h3.5 M68 34 h3.5 v15 h-3.5', 3)
      const o = Math.sin(t * 7) * 1.5
      c.beginPath(); c.arc(37 + o, 41.5, 3.2, 0, 7); c.arc(63 + o, 41.5, 3.2, 0, 7); c.fill(); break
    }
    case 'sleep': {
      stroke('M30 41 Q38 48 46 41'); stroke('M54 41 Q62 48 70 41')
      const z = (t % 2.4) / 2.4
      c.globalAlpha = Math.sin(z * Math.PI); c.font = "700 8px 'Hanken Grotesk', sans-serif"; c.fillText('z', 66 + z * 4, 29 - z * 5)
      c.font = "700 10px 'Hanken Grotesk', sans-serif"; c.fillText('z', 72 + z * 4, 23 - z * 5); c.globalAlpha = 1; break
    }
    case 'tired': {
      stroke('M30 40 L46 40', 3); stroke('M54 40 L70 40', 3); rect(32, 41, 12, 6, 2.5); rect(56, 41, 12, 6, 2.5)
      const d = (t % 1.8) / 1.8; c.globalAlpha = Math.sin(d * Math.PI); c.fill(P(`M76 ${30 + d * 6} q2 4 0 6 q-2 -2 0 -6z`)); c.globalAlpha = 1; break
    }
    case 'angry':
      c.fillStyle = '#FFB4A8'; c.shadowColor = 'rgba(255,120,100,.9)'
      c.fill(P('M29 34 L47 39 L47 48 Q47 50 45 50 L31 50 Q29 50 29 48 Z')); c.fill(P('M71 34 L53 39 L53 48 Q53 50 55 50 L69 50 Q71 50 71 48 Z')); break
    case 'sad': {
      stroke('M30 37 L46 34', 3); stroke('M54 34 L70 37', 3); stroke('M31 47 Q38 41 45 47'); stroke('M55 47 Q62 41 69 47')
      const d = (t % 1.8) / 1.8; c.globalAlpha = Math.sin(d * Math.PI); c.fill(P(`M44 ${51 + d * 6} q2 4 0 6 q-2 -2 0 -6z`)); c.globalAlpha = 1; break
    }
    default: { // neutral, თვალის დახამხამებით
      const b = t - blinkAt, s = b > 0 && b < 0.16 ? Math.max(0.1, Math.abs(b - 0.08) / 0.08) : 1
      const h = 13 * s
      rect(31, 41.5 - h / 2, 13, h, Math.min(3, h / 2)); rect(56, 41.5 - h / 2, 13, h, Math.min(3, h / 2))
    }
  }
}

function floorTexture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128
  const c = cv.getContext('2d'), g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, 'rgba(0,0,0,.30)'); g.addColorStop(0.55, 'rgba(0,0,0,.12)'); g.addColorStop(1, 'rgba(0,0,0,0)')
  c.fillStyle = g; c.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(cv)
}

function buildRobot() {
  const shell = new THREE.MeshPhysicalMaterial({ color: '#4F5357', roughness: 0.6, metalness: 0, clearcoat: 0.15, clearcoatRoughness: 0.6, sheen: 0.15, sheenRoughness: 0.8, sheenColor: '#c8ccd0' })
  const limbM = shell
  const glass = new THREE.MeshPhysicalMaterial({ color: '#050506', roughness: 0.08, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05 })

  const root = new THREE.Group()      // მთელი რობოტი (ტრიალი მარცხნივ/მარჯვნივ)
  const lean = new THREE.Group()      // წინ გადახრა სირბილისას
  root.add(lean)
  const torso = new THREE.Group(); lean.add(torso)

  // ტანი
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.2, 12, 32), shell)
  body.scale.set(1, 1, 0.85); body.position.y = 0.66; torso.add(body)

  // ხელები (საყრდენი მხრებზე)
  const capsule = (r, l) => new THREE.CapsuleGeometry(r, l, 8, 16)
  const mkArm = (side) => {
    const pivot = new THREE.Group(); pivot.position.set(0.4 * side, 0.86, 0)
    const m = new THREE.Mesh(capsule(0.1, 0.26), limbM); m.position.y = -0.2; pivot.add(m)
    pivot.rotation.z = 0.32 * side; torso.add(pivot); return pivot
  }
  const armL = mkArm(-1), armR = mkArm(1)

  // ფეხები (საყრდენი თეძოზე)
  const mkLeg = (side) => {
    const pivot = new THREE.Group(); pivot.position.set(0.17 * side, 0.4, 0)
    const m = new THREE.Mesh(capsule(0.14, 0.14), limbM); m.position.y = -0.22; pivot.add(m)
    lean.add(pivot); return pivot
  }
  const legL = mkLeg(-1), legR = mkLeg(1)

  // თავი
  const head = new THREE.Group(); head.position.y = 1.72; torso.add(head)
  const skull = new THREE.Mesh(new RoundedBoxGeometry(1.74, 1.46, 1.36, 10, 0.5), shell); head.add(skull)
  const earGeo = new RoundedBoxGeometry(0.16, 0.5, 0.36, 4, 0.07)
  for (const s of [-1, 1]) { const ear = new THREE.Mesh(earGeo, shell); ear.position.set(0.89 * s, 0.02, -0.08); head.add(ear) }
  const rr = (w, h, r) => { const sh = new THREE.Shape(), x = -w / 2, y = -h / 2
    sh.moveTo(x + r, y); sh.lineTo(x + w - r, y); sh.quadraticCurveTo(x + w, y, x + w, y + r); sh.lineTo(x + w, y + h - r); sh.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
    sh.lineTo(x + r, y + h); sh.quadraticCurveTo(x, y + h, x, y + h - r); sh.lineTo(x, y + r); sh.quadraticCurveTo(x, y, x + r, y); return sh }
  const scrGeo = new THREE.ExtrudeGeometry(rr(1.4, 1.1, 0.3), { depth: 0.04, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 6, curveSegments: 16 })
  const screen = new THREE.Mesh(scrGeo, glass); screen.position.z = 0.64; head.add(screen)
  const cv = document.createElement('canvas'); cv.width = SCR.w * K; cv.height = SCR.h * K
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 1.07), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }))
  face.position.z = 0.725; head.add(face)
  // ეკრანის ბზინვა (გამჭვირვალე ფენა ზემოთ)
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), new THREE.MeshBasicMaterial({ map: floorTexture(), transparent: true, depthWrite: false }))
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.001

  return { root, lean, torso, head, armL, armR, legL, legR, cv, tex, shadow }
}

const lerp = (a, b, k) => a + (b - a) * k
// კადრის სიხშირისგან დამოუკიდებელი რბილი მიახლოება (60Hz-ზეც და 240Hz-ზეც ერთნაირად)
const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt))

// props: mood, moving, running, sitting, facing (-1 მარცხნივ, 1 მარჯვნივ)
export default function ISBot3D({ mood = 'neutral', moving, running, sitting, facing = 0, size = 76, onFail }) {
  const host = useRef(null)
  const props = useRef({}); props.current = { mood, moving, running, sitting, facing }

  useEffect(() => {
    const el = host.current
    let renderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' })
    } catch { onFail?.(); return }
    const W = size, H = Math.round(size * 1.1)
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
    renderer.setSize(W, H)
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95
    renderer.outputColorSpace = THREE.SRGBColorSpace
    el.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const pm = new THREE.PMREMGenerator(renderer)
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environment = env; scene.environmentIntensity = 0.45
    scene.add(new THREE.HemisphereLight('#ffffff', '#6b7075', 0.5))
    const key = new THREE.DirectionalLight('#ffffff', 1.5); key.position.set(-2, 4, 3); scene.add(key)
    const rim = new THREE.DirectionalLight('#dff6ff', 0.8); rim.position.set(3, 2, -3); scene.add(rim)

    const camera = new THREE.PerspectiveCamera(24, W / H, 0.1, 50)
    camera.position.set(0, 1.9, 7.4); camera.lookAt(0, 1.18, 0)

    const r = buildRobot()
    scene.add(r.root); scene.add(r.shadow)
    const c2 = r.cv.getContext('2d')

    const st = { walk: 0, run: 0, yaw: 0, headYaw: 0, headPitch: 0, sit: 0, lean: 0, phase: 0, look: 0, lookUntil: 0, blinkAt: 2, lastMood: '', drawT: 0 }
    const clock = new THREE.Clock()
    let raf, alive = true
    const frame = () => {
      if (!alive) return
      raf = requestAnimationFrame(frame)
      const dt = Math.min(0.05, clock.getDelta()), t = clock.elapsedTime
      const p = props.current
      const walking = p.moving && !p.sitting

      // ტრიალი: სიარულისას გვერდზე (თითქმის პროფილი), გაჩერებისას კამერისკენ
      const yawT = walking ? p.facing * (p.running ? 1.35 : 1.15) : 0
      st.yaw = damp(st.yaw, yawT, 7, dt)
      r.root.rotation.y = st.yaw

      // თავის მოტრიალება: სიარულისას ცოტა კამერისკენ იყურება, დგომისას დროდადრო აქეთ-იქით
      if (t > st.lookUntil) { st.look = walking ? -p.facing * 0.35 : (Math.random() < 0.55 ? 0 : (Math.random() - 0.5) * 1.1); st.lookUntil = t + 1.5 + Math.random() * 3 }
      const headT = walking ? -p.facing * (p.running ? 0.15 : 0.45) : st.look
      st.headYaw = damp(st.headYaw, headT, 4.5, dt)
      r.head.rotation.y = st.headYaw
      const pitchT = p.mood === 'thinking' ? -0.2 : p.mood === 'sleep' || p.mood === 'tired' ? 0.22 : p.mood === 'sad' ? 0.16 : p.mood === 'excited' || p.mood === 'happy' ? -0.08 : 0
      st.headPitch = damp(st.headPitch, pitchT, 4.5, dt)
      r.head.rotation.x = st.headPitch
      const rollT = p.mood === 'thinking' ? 0.16 + Math.sin(t * 0.8) * 0.04 : p.mood === 'excited' ? Math.sin(t * 2.2) * 0.12 : p.mood === 'sleep' || p.mood === 'tired' ? 0.2 : p.mood === 'sad' ? -0.1 : walking ? 0 : Math.sin(t * 0.5) * 0.04
      r.head.rotation.z = damp(r.head.rotation.z, rollT, 5, dt)

      // სიარული: ფეხ-ხელის ქნევა და ტანის რწევა
      const spd = 8.5 + 6.5 * st.run
      st.phase += dt * spd
      st.walk = damp(st.walk, walking ? 1 : 0, 10, dt)
      st.run = damp(st.run, p.running ? 1 : 0, 8, dt)
      const sw = Math.sin(st.phase) * st.walk
      const amp = 0.5 + 0.25 * st.run
      st.lean = damp(st.lean, walking ? (p.running ? 0.22 : 0.08) : 0, 8, dt)
      r.lean.rotation.x = st.lean

      // ჯდომა
      st.sit = damp(st.sit, p.sitting ? 1 : 0, 4.5, dt)
      r.legL.rotation.x = lerp(sw * amp, -1.45, st.sit)
      r.legR.rotation.x = lerp(-sw * amp, -1.45, st.sit)
      const bob = Math.abs(Math.sin(st.phase)) * (0.05 + 0.04 * st.run) * st.walk + Math.sin(t * 2.1) * 0.015 * (1 - st.walk)
      r.lean.position.y = bob - st.sit * 0.3
      r.torso.rotation.z = Math.sin(st.phase) * 0.04 * st.walk

      // ხელები: სიარულისას ქნევა, სიხარულისას ხელის დაქნევა
      const still = !p.sitting && !walking
      const cheer = still && p.mood === 'happy', wave = still && p.mood === 'excited'
      const chin = still && p.mood === 'thinking', point = still && p.mood === 'working'
      const ease = (o, k, v) => { o[k] = damp(o[k], v, 11, dt) }
      ease(r.armL.rotation, 'x', walking ? -sw * amp * 0.9 : chin ? -1.9 : 0)
      ease(r.armL.rotation, 'z', cheer ? -2.5 + Math.sin(t * 10) * 0.2 : chin ? 0.6 : -0.3 - st.sit * 0.35)
      ease(r.armR.rotation, 'x', walking ? sw * amp * 0.9 : point ? -1.3 + Math.sin(t * 6) * 0.12 : 0)
      ease(r.armR.rotation, 'z', cheer ? 2.5 - Math.sin(t * 10) * 0.2 : wave ? 2.3 + Math.sin(t * 9) * 0.35 : 0.3 + st.sit * 0.35)

      // ჩრდილი
      const sh = 1 - Math.min(0.4, bob * 3)
      r.shadow.scale.set(sh * (1 + st.sit * 0.15), sh, 1)

      // ეკრანი: მხოლოდ საჭიროებისას ვხატავთ თავიდან
      if (t > st.blinkAt + 0.2) st.blinkAt = t + 2.5 + Math.random() * 3.5
      const animated = p.mood !== 'happy' && p.mood !== 'angry'
      if (p.mood !== st.lastMood || animated) {
        drawEyes(c2, p.mood, t, st.blinkAt); r.tex.needsUpdate = true; st.lastMood = p.mood; st.drawT = t
      }
      renderer.render(scene, camera)
    }
    frame()
    const onVis = () => { if (document.visibilityState === 'visible') clock.getDelta() }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      alive = false; cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', onVis)
      scene.traverse((o) => { o.geometry?.dispose(); const m = o.material; if (m) { m.map?.dispose(); m.dispose() } })
      env.dispose(); pm.dispose(); renderer.dispose(); renderer.domElement.remove()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size])

  return <div ref={host} style={{ width: size, height: Math.round(size * 1.1) }} aria-hidden="true" />
}
