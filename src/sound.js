// VOLTA • score and foley. All voices synthesized locally, no media downloads.
const hz = midi => 440 * 2 ** ((midi - 69) / 12)
const clamp = n => Number.isFinite(n) ? Math.max(0, Math.min(n, 1)) : 0
const bpm = { menu: 106, battle: 144, win: 122 }
const chords = [
  [42, 54, 57, 61, 68], // F#m9
  [38, 54, 57, 61, 64], // Dmaj9
  [45, 52, 57, 59, 61], // Aadd9
  [40, 52, 56, 59, 66], // Eadd9
  [35, 54, 57, 59, 62], // Bm7
]
const form = {
  menu:   [0, 0, 1, 1, 2, 2, 3, 3],
  battle: [0, 0, 1, 3, 0, 2, 1, 3, 4, 1, 0, 3, 4, 1, 3, 3],
  win:    [2, 3, 0, 1, 2, 3, 1, 3],
}
const phrases = [
  [73, 0, 0, 69, 0, 0, 76, 0, 78, 0, 0, 0, 0, 73, 0, 0],
  [69, 0, 0, 73, 0, 0, 76, 0, 74, 0, 0, 0, 0, 0, 71, 0],
  [73, 0, 0, 0, 76, 0, 78, 0, 0, 0, 81, 0, 0, 76, 0, 0],
  [71, 0, 0, 0, 0, 68, 0, 0, 73, 0, 0, 71, 0, 0, 0, 0],
  [71, 0, 0, 0, 0, 69, 0, 0, 66, 0, 0, 69, 0, 0, 74, 0],
]
const cooldown = {
  hit: .105, poison: .38, explosion: .058, nav: .045, scan: .22, shoot: .05, plant: .07,
  impact: .052, spring: .11, force: .085, coil: .14, vortex: .17, land: .12, wallHit: .12, chainEnd: .5,
  blastLaunch: .11, blastBoost: .06,
}
const cues = {
  nav: [79], confirm: [69, 76, 81], back: [73, 66], pause: [73, 69, 66],
  pickup: [78, 81, 88, 90], disarm: [74, 81, 86], count: [76], go: [81, 88],
  lose: [66, 64, 61, 59, 54],
}
// In fighter order. Keep physical and electronic signatures consistent
// through firing, hitting a surface and reloading.
const weapons = ['pistol', 'shotgun', 'ion', 'dual', 'bow', 'disc', 'burst', 'cannon', 'pulse']
function shot(v, gun, ratio) {
  switch (gun) {
    case 'pistol':
      v(0, .082, .38, 'noise', 6200, 790, .001)
      v(0, .21, .31, 'triangle', 252 * ratio, 49, .001)
      v(.012, .135, .25, 'noise', 1180, 185)
      v(.063, .09, .079, 'triangle', 1165 * ratio, 492)
      break
    case 'shotgun':
      // Broad muzzle report, then the pump slides back and locks.
      v(0, .14, .5, 'noise', 3900, 500, .001)
      v(.006, .42, .56, 'noise', 1040, 108)
      v(0, .32, .38, 'triangle', 155 * ratio, 39)
      v(.235, .21, .22, 'noise', 940, 4900, .047)
      v(.347, .115, .3, 'noise', 3550, 550)
      v(.348, .14, .145, 'triangle', 463, 182)
      break
    case 'ion':
      v(0, .09, .165, 'noise', 7400, 1250)
      v(0, .19, .23, 'triangle', 346 * ratio, 101)
      v(.006, .21, .12, 'sine', 1560 * ratio, 314)
      v(.01, .185, .085, 'sine', 381 * ratio, 1900, .042)
      break
    case 'dual':
      v(0, .097, .28, 'noise', 5900, 830, .001)
      v(0, .17, .22, 'triangle', 327 * ratio, 81)
      v(.012, .104, .29, 'noise', 3800, 760, .001)
      v(.012, .18, .235, 'triangle', 245 * ratio, 62)
      v(.053, .089, .115, 'noise', 4750, 1050)
      break
    case 'bow':
      // Flex, plucked string with inharmonic partial, fletching hiss.
      v(0, .078, .25, 'noise', 2900, 480, .001)
      v(0, .36, .215, 'triangle', 198 * ratio, 117)
      v(.002, .245, .086, 'sine', 615 * ratio, 459)
      v(.013, .3, .25, 'noise', 1050, 6500, .055)
      break
    case 'disc':
      v(0, .094, .22, 'noise', 5500, 960)
      v(0, .19, .19, 'triangle', 255 * ratio, 75)
      v(.004, .23, .098, 'sawtooth', 367 * ratio, 980, .023, 1570)
      v(.005, .26, .07, 'sine', 741 * ratio, 2010, .023)
      break
    case 'burst':
      // Match the simulation's four ticks between rounds.
      for (let i = 0; i < 3; i++) {
        const at = i * 4 / 60
        v(at, .064, .25, 'noise', 5400 - i * 280, 680, .001)
        v(at, .131, .225, 'triangle', (318 - i * 14) * ratio, 84)
        v(at + .006, .08, .081, 'sawtooth', 993 * ratio, 377, .001, 2070)
      }
      break
    case 'cannon':
      v(0, .14, .42, 'noise', 2680, 350, .001)
      v(0, .31, .24, 'triangle', 185 * ratio, 44)
      v(.005, .55, .405, 'sine', 95 * ratio, 31)
      v(.023, .59, .48, 'noise', 830, 121, .013)
      v(.182, .49, .145, 'noise', 4400, 460, .057)
      break
    case 'pulse':
      v(0, .145, .21, 'noise', 4200, 440)
      v(0, .254, .24, 'sine', 274 * ratio, 64)
      v(0, .297, .104, 'triangle', 910 * ratio, 237)
      v(.004, .318, .1, 'sine', 937 * ratio, 181)
      break
  }
}

function impact(v, gun, event) {
  const { kind, unit } = event
  if (kind === 'shield') {
    v(0, .14, .16, 'noise', 4200, 1250)
    v(0, .31, .14, 'sine', 544, 945)
    v(.013, .36, .08, 'sine', 826, 1450)
    return
  }
  if (kind === 'bounce') {
    v(0, .085, .28, 'noise', 6350, 910, .001)
    v(0, .33, .103, 'sine', 2140, 741)
    v(.007, .25, .082, 'triangle', 1220, 469)
    return
  }
  // Pilot hits already have a body thud and damage cue.
  if (kind === 'pilot') v(0, .12, .14, 'noise', 5800, 1600)
  else if (kind === 'ground') v(0, .235, .29, 'noise', 1060, 85)
  else {
    v(0, .118, .205, 'noise', 3710, 493, .001)
    v(.009, .19, .061, 'triangle', 774, 715)
  }
  if (unit || gun === 'cannon') {
    v(.006, .39, .28, 'sine', unit ? 199 : 117, 35)
    v(.01, .38, .34, 'noise', 1450, 147)
  } else if (gun === 'ion' || gun === 'pulse') {
    v(0, .175, .105, 'sine', gun === 'ion' ? 1610 : 803, 140)
  } else if (gun === 'bow') {
    v(0, .217, .165, 'triangle', 165, 105)
    v(.009, .22, .069, 'sine', 473, 396)
  } else if (gun === 'disc') {
    v(0, .17, .082, 'triangle', 1527, 360)
  } else {
    v(.01, .105, .16, 'noise', gun === 'shotgun' ? 2150 : 5740, 565)
  }
}

// F# minor pentatonic. Ascend to each eighth contact, then stay in a
// comfortable register even if a custom course runs for another 50 tiles.
const runNotes = [
  54, 57, 61, 64, 66,                 // contacts 4–8
  61, 64, 66, 69, 73, 69, 73, 78,    // 9–16
  69, 73, 76, 78, 73, 76, 81, 78,    // 17+ repeats this phrase
]
function chainSound(v, type, count) {
  const drive = clamp((count - 4) / 20)
  if (type === 'chainEnd') {
    if (count < 8) return
    // Resolve on actual expiry, never on a timer during a long slide.
    const cadence = count >= 16 ? [78, 76, 73, 66] : [73, 69, 66]
    const gap = .069 - .019 * drive
    cadence.forEach((n, i) => v(i * gap, .43, .107, 'sine', hz(n)))
    const end = gap * (cadence.length - 1)
    v(end, .55, .143, 'triangle', hz(54))
    v(end, .58, .166, 'sine', hz(42), hz(30))
    if (count >= 24) v(end + .026, .7, .069, 'sine', hz(85))
    return
  }
  const note = hz(runNotes[count <= 16 ? count - 4 : 13 + (count - 17) % 8])
  if (type === 'wallHit') {
    v(.008, .42, .172, 'sine', 126 + drive * 56, 36)
    v(.026, .37, .106, 'triangle', note, note * .5)
    return
  }
  // Shorten both the air rush and the interval between the attack and
  // its harmonic. The pickup lands before the next panel even at 150 ms.
  const spring = type === 'spring'
  const gap = .088 - .051 * drive
  if (spring || type === 'force') {
    const speed = 1 - drive * .32
    v(0, .185, spring ? .197 : .163, 'triangle', 156 + 42 * drive, 54)
    v(.005, (spring ? .39 : .26) * speed, .21 - .056 * drive, 'noise',
      spring ? 817 : 365, spring ? 5310 : 3870, gap * .57)
    v(.006, (spring ? .33 : .22) * speed, .124, 'triangle', note * (spring ? .79 : .5), note * 1.5, .009)
  }
  const accent = count % 4 === 0
  v(gap, accent ? .335 : .245, accent ? .138 : .112, 'sine', note, note, .007)
  if (accent) v(gap + .027, .32, .085, 'triangle', note * .5)
  if (count % 8 === 0) v(.012, .39, .155, 'sine', 144, 42)
}

export class Sound {
  constructor() {
    this.mode = 'off'
    this.fxLevel = .78
    this.musicLevel = .62
    this.last = new Map()
    this.flights = new Map()
    this.heat = 0
    this.loadout([0, 1])
    this.focus = () => this.output?.gain.setTargetAtTime(1, this.ctx.currentTime, .018)
    this.blur = () => this.output?.gain.setTargetAtTime(0, this.ctx.currentTime, .018)
    this.onVisibility = () => {
      const c = this.ctx
      if (document.hidden && c?.state === 'running') {
        c.suspend().then(() => {
          if (!document.hidden && c === this.ctx) this.start()
        }).catch(() => {})
      }
      else if (!document.hidden) this.start()
    }
  }

  // Call from a trusted pointer or key event. An unavailable audio device is
  // never a reason to interrupt a round.
  start() {
    if (!this.ctx) {
      const Context = globalThis.AudioContext || globalThis.webkitAudioContext
      if (!Context || this.disabled) return
      try {
        const c = this.ctx = new Context({ latencyHint: 'interactive' })
        const limiter = c.createDynamicsCompressor()
        limiter.threshold.value = -13
        limiter.knee.value = 12
        limiter.ratio.value = 5
        limiter.attack.value = .003
        limiter.release.value = .16
        // Keep the normal mix linear. Soften the rare transient that escapes
        // the compressor when several traps and the finishing hit coincide.
        const ceiling = c.createWaveShaper()
        ceiling.curve = Float32Array.from({ length: 2049 }, (_, i) => {
          const x = i / 1024 - 1
          const over = Math.abs(x) - .72
          return over <= 0 ? x : Math.sign(x) * (.72 + .23 * Math.tanh(over / .23))
        })
        limiter.connect(ceiling)
        this.output = this.gain(c.destination)
        ceiling.connect(this.output)
        this.fx = this.gain(limiter, this.fxLevel)
        this.score = this.gain(limiter, this.musicLevel)
        this.duck = this.gain(this.score)
        this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)
        const data = this.noise.getChannelData(0)
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
        document.addEventListener('visibilitychange', this.onVisibility)
        window.addEventListener('blur', this.blur)
        window.addEventListener('focus', this.focus)
        this.arrange()
      } catch {
        this.dispose()
        this.disabled = true
        return
      }
    }
    if (this.ctx.state !== 'running' && !document.hidden && !this.resuming) {
      this.resuming = true
      this.ctx.resume().catch(() => {}).finally(() => { this.resuming = false })
    }
  }

  dispose() {
    clearInterval(this.timer)
    if (!this.ctx) return
    document.removeEventListener('visibilitychange', this.onVisibility)
    window.removeEventListener('blur', this.blur)
    window.removeEventListener('focus', this.focus)
    this.ctx.close().catch(() => {})
    this.output = this.shutdown = null
    this.ctx = this.band = this.fx = this.score = this.duck = this.noise = null
    this.last.clear()
    this.flights.clear()
  }

  volume(sfx, music) {
    this.fxLevel = clamp(sfx)
    this.musicLevel = clamp(music)
    if (!this.ctx) return
    const t = this.ctx.currentTime
    this.fx.gain.setTargetAtTime(this.fxLevel, t, .015)
    this.score.gain.setTargetAtTime(this.musicLevel, t, .015)
  }

  tension(value) { this.heat = clamp(value) }
  loadout(picks) { this.guns = picks.map(id => weapons[id] ?? weapons[0]) }

  gain(target, value = 1) {
    const gain = this.ctx.createGain()
    gain.gain.value = value
    gain.connect(target)
    return gain
  }

  pan(target, value) {
    if (!this.ctx.createStereoPanner) return target
    const pan = this.ctx.createStereoPanner()
    pan.pan.value = value
    pan.connect(target)
    return pan
  }

  // Every voice owns a finite envelope and stop time, including filtered
  // sweeps. There are no persistent oscillators or feedback loops.
  voice(out, t, length, level, wave, start, end = start, attack = .003, cutoff = 0) {
    const c = this.ctx
    const env = this.gain(out, 0)
    const a = env.gain
    a.setValueAtTime(0, t)
    a.linearRampToValueAtTime(level, t + attack)
    a.exponentialRampToValueAtTime(.0001, t + length)
    a.linearRampToValueAtTime(0, t + length + .01)
    const noise = wave === 'noise'
    let pitch
    let input = env
    if (noise || cutoff) {
      input = c.createBiquadFilter()
      input.type = noise ? 'bandpass' : 'lowpass'
      input.Q.value = noise ? .83 : 1.3
      input.connect(env)
      if (noise) pitch = input.frequency
      else {
        input.frequency.setValueAtTime(cutoff, t)
        input.frequency.exponentialRampToValueAtTime(Math.max(start * 1.4, cutoff * .16), t + length * .72)
      }
    }
    const src = noise ? c.createBufferSource() : c.createOscillator()
    if (noise) src.buffer = this.noise
    else {
      src.type = wave
      pitch = src.frequency
    }
    pitch.setValueAtTime(start, t)
    if (end !== start) pitch.exponentialRampToValueAtTime(end, t + length * .7)
    src.connect(input)
    if (noise) src.start(t, Math.random() * .4)
    else src.start(t)
    src.stop(t + length + .012)
    src.onended = () => src.disconnect()
  }

  // An explosion owns the transient. Only its moving air follows the pilot.
  // Cut the tail on actual contact, including short arcs and 2× test runs.
  endFlight(id, t) {
    const flight = this.flights.get(id)
    if (!flight) return
    flight.bus.gain.setTargetAtTime(0, t, .009)
    this.flights.delete(id)
  }

  launch(event, side, dx, t, chain) {
    const id = event.target
    this.endFlight(id, t)
    const flight = this.gain(this.fx)
    const start = side * .55 - dx * .27
    const air = this.pan(flight, start)
    this.flights.set(id, { bus: flight, pan: air.pan })
    const drive = clamp((chain - 1) / 23)
    const crest = .245 - drive * .066
    if (air.pan) {
      air.pan.setValueAtTime(start, t)
      air.pan.linearRampToValueAtTime((id === 1 ? .15 : -.15) + dx * .54, t + crest + .16)
    }
    // Alternate the resonance slightly as speed builds. Keep the emphasis
    // in the middle of the arc, leaving room for both impact transients.
    const pitch = (event.deviceType === 'M' ? 1.08 : 1) * (1 + .32 * drive + .05 * (chain % 3))
    this.voice(air, t + .054, .43, .208, 'noise', 520 * pitch, 3190, crest - .054)
    this.voice(air, t + .082, .435, .075, 'sine', 332 * pitch, 124 * pitch, crest - .082)
    this.voice(air, t + crest, .331, .162, 'noise', 2090 * pitch, 225, .114)
  }

  boost(event, dx, t, count) {
    const flight = this.flights.get(event.target)
    const side = event.target === 1 ? .065 : -.065
    // The long rush follows the resulting trajectory. The short accent
    // points along the planted impulse, including a braking counterthrust.
    const x = event.tx - event.x, y = event.ty - event.y
    const distance = Math.hypot(x, y)
    if (flight?.pan?.cancelAndHoldAtTime && Number.isFinite(distance)) {
      flight.pan.cancelAndHoldAtTime(t)
      flight.pan.setTargetAtTime(side + .54 * x / Math.max(distance, .01), t, .042)
    }
    const pan = this.pan(flight?.bus ?? this.fx, side - dx * .24)
    // Up to four impulses may occur on one tick. Stagger the crests and
    // trim later accents instead of duplicating the bomb's bass transient.
    const at = t + .021 + (count - 1) * .009
    const gain = 1 / Math.sqrt(count)
    // A replay can carry just the new destination and two-tile impulse.
    const dy = event.dy ?? 0
    const prevX = x - 2 * dx, prevY = y - 2 * dy
    const dot = event.alignment ?? (prevX * dx + prevY * dy) / Math.hypot(prevX, prevY)
    const alignment = Number.isFinite(dot) ? Math.max(-1, Math.min(1, dot)) : 0
    if (pan.pan) {
      pan.pan.setValueAtTime(side - dx * .24, at)
      pan.pan.linearRampToValueAtTime(side + dx * .61, at + .079)
    }
    this.voice(pan, at, .215, .16 * gain, 'noise', 2250 - 1430 * alignment, 2410 + 1910 * alignment, .046)
    this.voice(pan, at + .009, .207, .068 * gain, 'triangle', 405 - 132 * alignment, 403 + 284 * alignment, .035)
  }

  play(type, owner = 0, depth = 0, event = {}) {
    if (type === 'lose') this.stopKnockout()
    if (!this.ctx || !this.fxLevel || document.hidden || type === 'notice') return
    const chain = Number.isInteger(event.chain) ? event.chain : 0
    if (type === 'chainEnd' && chain < 8) return
    // On a rebound the landing and next launch arrive in the same tick.
    // Separate their attacks so the floor strike is not masked by the blast.
    const rebound = chain > 1 && (type === 'blastLaunch' || (type === 'explosion' && event.blast))
    const t = this.ctx.currentTime + (rebound ? .033 : .005)
    // Coalesce scatter pellets, preserving a distinct hit after a ricochet.
    let channel = type === 'land' && event.blast ? 'blastLand' : type
    if (type === 'impact') {
      if (event.kind === 'bounce') channel = 'rebound'
      if (event.kind === 'pilot' || event.kind === 'shield') channel = 'contact'
    }
    const boost = type === 'blastBoost'
    const count = boost ? Math.max(1, Math.min(4, event.count | 0)) : 0
    if (boost) channel += count
    const actor = type === 'blastLaunch' || boost ? event.target : owner
    const pilot = actor === 1 ? 'B' : 'A'
    // A mine under the landing point already has both the floor strike
    // and the new explosion. Avoid a third full-strength hit on that beat.
    if (type === 'hit' && event.source === 'Mina' && t - (this.last.get('blastLand' + pilot) ?? -1) < .016) return
    const key = channel + pilot
    if (t - (this.last.get(key) ?? -1) < (cooldown[type] ?? .035)) return
    this.last.set(key, t)
    const cue = Object.hasOwn(cues, type) && cues[type]
    const center = (cue && type !== 'pickup' && type !== 'disarm') || type === 'end'
    const side = owner === 1 ? .29 : -.29
    const dx = Number.isFinite(event.dx) ? Math.max(-1, Math.min(1, event.dx)) : 0
    if (type === 'blastLaunch') return this.launch(event, side, dx, t, chain)
    if (boost) return this.boost(event, dx, t, count)
    const bus = center ? this.fx : this.pan(this.fx, type === 'impact' ? side * .5 + dx * .46 : side)
    if (bus.pan && dx && ['spring', 'force', 'vortex', 'shoot'].includes(type)) {
      bus.pan.setValueAtTime(side, t)
      bus.pan.linearRampToValueAtTime(side + dx * (type === 'shoot' ? .25 : .62), t + .115)
    }
    const gun = weapons[event.weapon] ?? this.guns[owner] ?? weapons[0]
    const ratio = owner === 1 ? .89 : 1
    const v = (delay, ...args) => this.voice(bus, t + delay, ...args)
    if (cue) {
      const rate = type === 'lose' ? .16 : type === 'confirm' ? .046 : .064
      const short = type === 'nav'
      const strong = type === 'count' || type === 'go' || type === 'lose'
      cue.forEach((n, i) => {
        const f = hz(n)
        v(rate * i, short ? .08 : strong ? .55 : .26, short ? .095 : strong ? .22 : .14, 'sine', f)
        v(rate * i, .085, .046, 'triangle', f * 2)
        if (strong) v(rate * i, .38, .12, 'triangle', f / 2)
      })
      if (type === 'go') v(0, .42, .43, 'sine', 155, 36)
      return
    }
    if (chain >= 4) {
      if (type === 'force' || type === 'spring' || type === 'chainEnd') return chainSound(v, type, chain)
      if (['wallHit', 'vortex', 'pit', 'coil', 'explosion'].includes(type)) chainSound(v, type, chain)
    }
    switch (type) {
      case 'plant':
        v(0, .10, .23, 'noise', 2100, 400)
        v(.055, .14, .21, 'triangle', 420, 108)
        v(.095, .12, .084, 'sine', 1244 * ratio)
        break
      case 'explosion': {
        const n = Math.min(8, Math.max(depth, 0))
        const mine = event.device === 'M', remote = event.device === 'S'
        const drive = event.blast ? clamp((chain - 1) / 23) : 0
        const power = (event.blast ? .82 - .16 * drive : 1) / (1 + .07 * n)
        const tail = event.blast ? .69 - .11 * drive : 1
        v(0, .13, .44 * power, 'noise', mine ? 7210 - 1920 * drive : 4800, 560)
        v(.008, (mine ? .57 : .82) * tail, .78 * power, 'noise', mine ? 1250 : 760, 72, .012)
        v(0, .56 * tail, .52 * power, 'sine', (mine ? 144 : 104) + 10 * n + 33 * drive, 27)
        if (remote) v(0, .175, event.blast ? .085 : .147, 'triangle', 1450, 354)
        else v(.048, .58 * tail, .21 * power, 'triangle', 84, 40)
        if (n && !event.blast) v(.025, .32, .15, 'triangle', hz(58 + n * 2))
        this.accent(t)
        break
      }
      case 'shoot':
        shot(v, gun, ratio)
        break
      case 'impact':
        impact(v, gun, event)
        break
      case 'land':
        if (event.blast) {
          this.endFlight(owner, t)
          v(0, .122, .19, 'triangle', 228, 62, .001)
          v(0, .085, .248, 'noise', 1840, 362, .001)
          v(.007, .18, .164, 'sine', 109, 41)
          break
        }
        v(0, .255, .255, 'sine', 120, 39)
        v(0, .178, .31, 'noise', 923, 153)
        v(.047, .19, .121, 'noise', 3370, 784)
        break
      case 'wallHit':
        v(0, .28, .265, 'triangle', 176, 43)
        v(0, .2, .305, 'noise', 2960, 246)
        v(.019, .35, .09, 'sine', 461, 399)
        v(.056, .24, .117, 'noise', 1410, 195)
        break
      case 'melee':
        v(0, .21, .39, 'noise', 310, 4100, .058)
        v(.06, .24, .4, 'sine', 174, 39)
        v(.067, .30, .092, 'triangle', 618, 480)
        v(.07, .21, .054, 'sine', 1291, 1198)
        break
      case 'hit':
        v(0, .105, .31, 'noise', 2300, 310)
        v(.004, .17, .23, 'square', 191, 54, .002, 960)
        break
      case 'poison':
        v(0, .19, .081, 'triangle', 460, 176)
        v(.015, .17, .069, 'noise', 2800, 920)
        break
      case 'unit':
        v(0, .47, .38, 'noise', 1800, 140, .023)
        v(0, .55, .31, 'sawtooth', 620 * ratio, 62, .012, 2600)
        v(.052, .59, .39, 'sine', 142, 35)
        for (let i = 0; i < 4; i++) v(.037 * i, .37, .13, 'sine', 1720 * ratio, 240)
        this.accent(t)
        break
      case 'scan':
        v(0, .39, .10, 'noise', 1200, 5700, .031)
        for (let i = 0; i < 3; i++) v(.115 * i, .52, .095 / (i + 1), 'sine', 1175 * ratio, 1290 * ratio, .009)
        break
      case 'fail':
        v(0, .22, .15, 'square', 233, 146, .003, 1500)
        v(.135, .36, .15, 'square', 184, 82, .003, 1100)
        break
      case 'gas':
        v(0, 1.27, .25, 'noise', 4400, 720, .1)
        for (let i = 0; i < 6; i++) v(i * .088, .14, .071, 'sine', 140 + i * 32, 500 + i * 24)
        break
      case 'spring':
        v(0, .17, .32, 'noise', 2160, 290)
        v(0, .23, .25, 'triangle', 129, 63)
        v(.014, .42, .135, 'triangle', 316 * ratio, 835, .038)
        v(.027, .39, .29, 'noise', 680, 5800, .074)
        break
      case 'coil':
        v(0, .41, .16, 'sawtooth', 145 * ratio, 78, .002, 1450)
        for (const at of [0, .051, .143]) {
          v(at, .103, .221, 'noise', 7550, 930, .001)
          v(at, .097, .091, 'square', 830 * ratio, 210, .001, 2410)
        }
        break
      case 'vortex':
        v(0, .59, .32, 'noise', 4150, 262, .245)
        v(0, .466, .16, 'triangle', 517 * ratio, 85, .203)
        v(.218, .46, .31, 'sine', 102, 39)
        break
      case 'force':
        v(0, .4, .24, 'noise', 340, 6200, .045)
        v(0, .34, .22, 'triangle', 104, 830)
        break
      case 'pit':
        v(0, .52, .26, 'triangle', 496, 54)
        v(.05, .69, .28, 'noise', 1450, 96)
        break
      case 'teleport':
        for (let i = 0; i < 4; i++) {
          v(.034 * i, .26, .13, 'sine', 260, 1980 * ratio)
          v(.19 + .034 * i, .34, .11, 'sine', 1980 * ratio, 260)
        }
        break
      case 'reload':
        if (gun === 'ion' || gun === 'pulse') {
          v(0, .23, .092, 'sine', 215, 951, .065)
          v(.097, .154, .115, 'noise', 5520, 1450)
          break
        }
        if (gun === 'bow') {
          v(0, .255, .177, 'noise', 1100, 4350, .085)
          v(.109, .145, .075, 'triangle', 241, 225)
          break
        }
        for (const delay of [0, .09]) {
          v(delay, .11, .13, 'noise', 5100, 950)
          v(delay, .077, .088, 'triangle', delay ? 870 : 480, 270)
        }
        break
      case 'end':
        v(0, .92, .39, 'sine', 101, 30)
        v(0, .78, .32, 'noise', 4600, 180)
        this.accent(t)
    }
  }

  accent(t) {
    const a = this.duck.gain
    a.cancelScheduledValues(t)
    a.setTargetAtTime(.55, t, .012)
    a.setTargetAtTime(1, t + .095, .13)
  }

  stopKnockout() {
    if (!this.shutdown) return
    this.shutdown.gain.setTargetAtTime(0, this.ctx.currentTime, .015)
    this.shutdown = null
  }

  // The 3.6 s shutdown is timed against the same real-time beats as the
  // falling rig. One bus allows a skip to cancel even future impacts.
  knockout(owner) {
    this.music('off', .105)
    if (!this.ctx || document.hidden) return
    const c = this.ctx, t = c.currentTime + .004
    for (const id of this.flights.keys()) this.endFlight(id, t)
    const master = this.shutdown = this.gain(this.fx)
    const side = owner === -1 ? 0 : owner === 1 ? .24 : -.24
    const body = this.pan(master, side)
    const room = this.pan(master, -side * 1.65)
    const v = (at, ...args) => this.voice(body, t + at, ...args)
    const echo = (at, ...args) => this.voice(room, t + at, ...args)

    // A failing motor loses revolutions in steps as the bearings seize.
    const motor = (out, wave, factor, level) => {
      const src = c.createOscillator()
      const env = this.gain(out, 0)
      src.type = wave
      src.connect(env)
      for (const [at, pitch, gain] of [
        [0, 415, 0], [.055, 510, .62], [.18, 453, .95], [.70, 221, .64],
        [.745, 126, .12], [.92, 197, .48], [1.08, 198, .50], [1.58, 94, .88],
        [1.635, 76, .16], [1.91, 145, .47], [2.26, 86, .23], [2.6, 29, 0],
      ]) {
        src.frequency.linearRampToValueAtTime(pitch * factor, t + at)
        env.gain.linearRampToValueAtTime(gain * level, t + at)
      }
      src.start(t)
      src.stop(t + 2.61)
      src.onended = () => src.disconnect()
    }
    motor(body, 'triangle', .5, .155)
    motor(body, 'sine', 1.006, .081)
    motor(room, 'sine', 2.012, .032)

    // Shock, brief static arcs, then bending actuators.
    v(0, .84, .29, 'sine', 81, 36)
    v(.024, .43, .24, 'noise', 4450, 315)
    echo(.04, 1.34, .062, 'sine', 2165, 2090, .044)
    v(.21, .62, .16, 'noise', 3230, 330, .25)
    for (const at of [.09, .124, .29, .87, .936, 1.92, 2.03, 2.39]) {
      v(at, .083, .105, 'noise', 7800, 1700)
      v(at, .067, .043, 'triangle', 1570, 548)
    }

    // Each contact has a close metal strike, a flexing plate, and a quieter
    // reflected sound. Body mass goes to the center of the stereo image.
    const impact = (at, level, tone) => {
      this.voice(master, t + at, .59, .47 * level, 'sine', tone * .37, 31)
      v(at, .145, .35 * level, 'noise', 3840, 281)
      v(at + .006, .38, .21 * level, 'triangle', tone, tone * .64)
      v(at + .014, .28, .087 * level, 'sine', tone * 3.15, tone * 3.12)
      echo(at + .069, .63, .147 * level, 'noise', 1450, 214)
      echo(at + .095, .83, .06 * level, 'sine', tone * 1.84, tone * 1.78)
    }
    impact(.74, .7, 312)
    impact(.805, .37, 329)
    v(1.09, .63, .25, 'noise', 2100, 332, .46)
    impact(1.63, 1, 231)
    impact(1.76, .62, 459)
    impact(1.95, .28, 317)
    impact(2.15, .15, 398)

    // Dying indicator, steam release and a single distant relay click.
    for (const [at, f] of [[1.94, 988], [2.15, 740], [2.41, 494]]) {
      v(at, .32, .073, 'sine', f, f * .94)
    }
    echo(2.13, 1.32, .19, 'noise', 3600, 640, .29)
    v(2.565, .127, .143, 'noise', 2800, 419)
    v(2.59, .94, .19, 'triangle', 117, 35)
    echo(2.65, .79, .045, 'sine', 370, 362)
  }

  music(mode, fade = .036) {
    this.stopKnockout()
    if (!Object.hasOwn(bpm, mode)) mode = 'off'
    if (mode === this.mode) return
    this.mode = mode
    this.heat = 0
    if (this.ctx) this.arrange(fade)
  }

  arrange(fade = .036) {
    clearInterval(this.timer)
    const now = this.ctx.currentTime
    if (this.band) {
      this.band.mix.gain.setTargetAtTime(0, now, fade)
      this.band = null
    }
    if (this.mode === 'off') return
    const mix = this.gain(this.duck)
    this.band = { mix, l: this.pan(mix, -.48), r: this.pan(mix, .48) }
    this.next = now + .02
    this.tick = 0
    this.schedule()
    this.timer = setInterval(() => this.schedule(), 36)
  }

  // The transport follows the sample clock, not RAF. Skip stale notes after
  // a long page stall instead of replaying the backlog in a single burst.
  schedule() {
    if (!this.band || this.ctx.state !== 'running' || document.hidden) return
    const now = this.ctx.currentTime
    const dt = 15 / bpm[this.mode]
    if (this.next < now) {
      if (this.tick) this.tick += Math.floor((now - this.next) / dt)
      this.next = now + .008
    }
    while (this.next < now + .155) {
      if (this.musicLevel) this.sixteenth(this.next, this.tick, dt)
      this.next += dt
      this.tick++
    }
  }

  sixteenth(t, tick, dt) {
    const { mix, l, r } = this.band
    const battle = this.mode === 'battle'
    const menu = this.mode === 'menu'
    const win = this.mode === 'win'
    const bar = Math.floor(tick / 16)
    const step = tick % 16
    const order = form[this.mode]
    const index = order[bar % order.length]
    const [root, ...chord] = chords[index]
    const phraseEnd = bar % 4 === 3
    const lift = battle && (bar % 16 >= 8 || this.heat > .65)
    const breakBar = battle && bar % 16 === 7 && !lift
    const side = (tick >> 1) % 2 ? l : r
    const swing = step % 2 ? dt * .088 : 0
    const drum = (dur, level, ...args) => this.voice(mix, t + swing, dur, menu ? level * .62 : level, ...args)
    if (win && tick < 16) {
      const note = [69, 73, 76, 81, 85, 88, 90, 93][step / 2]
      if (note) {
        this.voice(side, t, .62, .18, 'triangle', hz(note))
        this.voice(mix, t, .7, .09, 'sawtooth', hz(note - 12), hz(note - 12), .012, 2200)
      }
    }

    // Suspended stereo voicings anchor the opening of each measure.
    if (!step) {
      chord.forEach((n, i) => {
        const f = hz(n) * (i % 2 ? 1.002 : .998)
        this.voice(i % 2 ? r : l, t + i * .014, dt * 22, menu ? .089 : .061, 'triangle', f, f, dt * 1.8)
      })
      if (bar % 4 === 0) this.voice(r, t, 1.28, .102, 'noise', 8600, 4400, .008)
    }

    const kick = menu ? [0, 6, 10] : win ? [0, 4, 8, 12]
      : bar % 2 ? [0, 3, 7, 10, 14] : [0, 6, 8, 11]
    if (kick.includes(step) && (!breakBar || step === 0)) {
      drum(.096, .20, 'sine', 166, 54)
      drum(.34, .41, 'sine', 66, 39)
      drum(.046, .107, 'noise', 4500, 1150)
    }
    const snare = step === 4 || step === 12
    const ghost = (lift && step === 9) || (battle && phraseEnd && [13, 14, 15].includes(step))
    if ((snare && !breakBar) || ghost) {
      drum(.236, snare ? .29 : .11, 'noise', 2850, 1400)
      drum(.135, snare ? .18 : .067, 'triangle', 237, 145)
      this.voice(l, t + .016, .174, snare ? .09 : .043, 'noise', 6300, 2600)
    }
    if (!breakBar && (step % 2 === 0 || (lift && step % 4 === 3))) {
      const open = step === 14 || (lift && step === 6)
      this.voice(side, t + swing, open ? .19 : .066, step % 4 === 2 ? .116 : .058, 'noise', 9800, 6000)
    }
    if (battle && phraseEnd && step === 12) {
      this.voice(r, t, dt * 4.9, .133, 'noise', 430, 7100, dt * 3.7)
    }

    const bassPattern = menu ? [0, 6, 10] : [0, 3, 6, 8, 10, 14]
    if (bassPattern.includes(step) && (!breakBar || step < 8)) {
      const f = hz(root + (step === 14 ? 7 : step === 3 || step === 10 ? 12 : 0))
      const duration = dt * (menu ? 6 : 3.1)
      this.voice(mix, t + swing, duration, .204, 'sine', f, f, .012)
      this.voice(mix, t + swing, duration, menu ? .055 : .118, 'sawtooth', f, f, .008, lift ? 1280 : 740)
    }

    if ((battle && step % 2 === 0) || (menu && step % 4 === 2) || (lift && step % 4 === 3)) {
      const f = hz(chord[[0, 2, 1, 3, 2, 0, 3, 1][step >> 1]] + (step % 2 ? 24 : 12))
      this.voice(side, t + swing, .29, .055, 'triangle', f)
      this.voice(side === l ? r : l, t + swing + dt * 3, .32, .024, 'sine', f)
    }

    const n = phrases[index][step]
    if (n && ((win && bar > 0) || (menu && bar % 2 === 1) || (battle && bar % 8 >= 4 && !breakBar))) {
      const f = hz(n)
      this.voice(mix, t + swing, .57, .11, 'triangle', f, f, .013)
      this.voice(side, t + swing, .34, .037, 'sawtooth', f * 1.004, f, .012, 2300)
      this.voice(side === l ? r : l, t + swing + dt * 3, .46, .033, 'sine', f)
    }
  }
}
