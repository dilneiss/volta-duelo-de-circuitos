/**
 * Tactical CPU. All actions go through the normal controller and combat rules.
 * Decisions are deliberately slower than movement steering. Memory belongs to
 * the match so seeded replays don't inherit anything from a previous round.
 */
import { fighters } from './fighters.js'

const styles = [
  null,
  { reaction: .32, shot: 1.16, dodge: .18, scan: 4.6, error: .18, unit: 17 },
  { reaction: .20, shot: .68, dodge: .48, scan: 3.2, error: .08, unit: 12 },
  { reaction: .12, shot: .37, dodge: .82, scan: 2.0, error: .03, unit: 8 },
]

const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y)
const cell = p => ({ x: Math.round(p.x), y: Math.round(p.y) })
const same = (a,b) => a && b && a.x === b.x && a.y === b.y
const free = p => ['idle', 'move', 'scan'].includes(p.state)
const loadout = p => p.kit && p.caps ? p : fighters[p.fighter]
const neutral = () => ({ x: 0, y: 0 })
const vector = (a, b) => {
  const len = distance(a, b)
  return len > .001 ? { x: (b.x - a.x) / len, y: (b.y - a.y) / len } : neutral()
}

function nearby(map, origin, range) {
  const { x, y } = cell(origin)
  const out = []
  for (let i = -range; i <= range; i++) {
    for (let j = -range; j <= range; j++) {
      if (!i && !j || Math.hypot(i, j) > range) continue
      const tile = map.at(x + i, y + j)
      if (tile && ['floor', 'ramp'].includes(tile.kind)) out.push(tile)
    }
  }
  return out
}

// Forecast sympathetic detonations using only our devices and revealed ones.
// Triggering a switch fires ALL of our armed remotes, including ones behind us.
function safeToTrigger(map, known, me, target) {
  const chain = new Set(known.filter(t => t.owner === me.id && t.armed && t.type === 'S'))
  const level = p => map.height(p.x, p.y)
  let hits = false
  for (const node of chain) {
    const radius = 'BT'.includes(node.type) ? 2 : 1.5
    const clear = p => map.sight(node.x,node.y,p.x,p.y)
    const near = p => distance(p, node) <= (node.type === 'T' ? 1.25 : radius) &&
      Math.abs(level(p) - level(node)) <= .55 && clear(p)
    if (near(me) && !me.shield && !me.invuln) return false
    if (near(target)) hits = true
    for (const next of known) {
      if (!chain.has(next) && next.armed && 'SBMT'.includes(next.type) &&
          distance(node,next) <= radius && level(node) === level(next) && clear(next)) chain.add(next)
    }
  }
  return hits
}

function canWalkStraight(map, p, dest, avoid = []) {
  let x = p.x, y = p.y
  const steps = Math.ceil(distance(p, dest) * 5)
  for (let i = 1; i <= steps; i++) {
    const nx = p.x + (dest.x - p.x) * i / steps
    const ny = p.y + (dest.y - p.y) * i / steps
    if (!map.canMove(x, y, nx, ny)) return false
    const tile = map.at(nx, ny)
    if (tile.kind === 'pad' || (avoid.length && avoid.some(t=>same(t,tile)))) return false
    x = nx
    y = ny
  }
  return true
}

function route(g, m, p, destination, avoid) {
  const goal = cell(destination)
  if (same(m.goal, goal) && g.t < m.pathUntil && m.route.length &&
      !avoid.some(t=>same(t,m.route[0]))) return
  m.goal = goal
  m.pathUntil = g.t + .54
  m.portal = false
  // A clear, short diagonal is both cheaper and smoother than pathfinding
  // through four cardinal turns. Never cut across a pad or revealed device.
  if (distance(p,destination) < 4 && canWalkStraight(g.map,p,destination,avoid)) {
    m.route = [{x:destination.x, y:destination.y}]
    return
  }
  m.route = g.map.path(p.x, p.y, goal.x, goal.y, avoid)
  if (!m.route.length && !same(goal, cell(p))) return
  // Don't cross an active portal by accident. Consider a deliberate jump
  // only if it beats the direct path by at least three tiles.
  if (!p.pad && m.route.length >= 8 && g.map.pads.length === 2) {
    for (const [i, entry] of g.map.pads.entries()) {
      const exit = g.map.pads[1-i]
      const minimum = distance(p, entry) + distance(exit, goal)
      if (minimum + 3 > m.route.length || avoid.some(t => distance(t, exit) < 1.25)) continue
      const approach = g.map.path(p.x,p.y,entry.x,entry.y,avoid)
      const escape = g.map.path(exit.x,exit.y,goal.x,goal.y,avoid)
      if (approach.length && approach.length + escape.length + 3 <= m.route.length) {
        m.portal = true
        m.route = approach
        break
      }
    }
  }
  for (let i=Math.min(m.route.length-1,3); i>0; i--) {
    if (canWalkStraight(g.map,p,m.route[i],avoid)) {
      m.route.splice(0,i)
      break
    }
  }
  const first = m.route[0]
  if (first && !g.map.canMove(p.x,p.y,first.x,first.y)) m.route.unshift(cell(p))
  if (!m.portal && !same(m.route.at(-1),destination)) m.route.push({x:destination.x,y:destination.y})
}

function steer(g, m, p) {
  // Aim through a turn by roughly the distance needed to brake. At narrow
  // ramp entrances keep the target on the centreline until the corner clears.
  const lead = Math.min(.065, Math.hypot(p.vx,p.vy) / 80)
  const predicted = {x:p.x + p.vx*lead, y:p.y + p.vy*lead}
  while (m.route.length && (distance(p,m.route[0]) < .12 ||
      (m.route.length > 1 && distance(predicted,m.route[0]) < .16 &&
       g.map.canMove(p.x,p.y,m.route[1].x,m.route[1].y)))) m.route.shift()
  if (!m.route.length) return neutral()
  const dir = vector(p, m.route[0])
  if (!g.map.canMove(p.x, p.y, p.x + dir.x * .1, p.y + dir.y * .1)) {
    // Recenter before turning a tight corner, including after knockback.
    m.pathUntil = 0
    return vector(p, cell(p))
  }
  return distance(p,m.route[0]) > .42 ? vector(predicted,m.route[0]) : dir
}

function threatened(g, p) {
  return g.shots.some(s => {
    if (s.owner === p.id || s.delay > 0 || distance(s, p) > (s.unit ? 6 : 4.5)) return false
    const dx = p.x - s.x, dy = p.y - s.y
    return dx * s.dx + dy * s.dy > 0 && Math.abs(dx * s.dy - dy * s.dx) < .72
  })
}

// Score reachable cover, side-steps and kiting positions. Avoid the rival's
// firing line while retaining our own line of sight if possible.
function flank(g, p, foe, m, avoid, retreat) {
  const toward = vector(p, foe)
  let best = null, bestScore = -Infinity
  for (const candidate of nearby(g.map, p, 3)) {
    if (avoid.some(a => same(a, candidate)) || !canWalkStraight(g.map, p, candidate)) continue
    const dx = candidate.x - p.x, dy = candidate.y - p.y
    const side = (toward.x * dy - toward.y * dx) * m.side
    const back = -dx * toward.x - dy * toward.y
    const sight = g.map.sight(candidate.x, candidate.y, foe.x, foe.y)
    const score = side + (retreat ? back * 1.7 : -.72 * Math.abs(back)) +
      (sight ? .6 : 0) - (distance(candidate, foe) < 1.3 ? 2 : 0)
    if (score > bestScore) {
      bestScore = score
      best = candidate
    }
  }
  return best || foe
}

// Build outwards from a landing trap. A spring must land three tiles back;
// a vortex needs to sit behind the trap so its pull crosses the target cell.
// Check each tile in the lane, including cells between the two devices.
function combination(g, here, foe, stocked, lanes, clear) {
  const recipes = ['MR','TR','PR','MV','TV','PV','MF','PF','TF','TB','SB','MB','PG']
  for (const [first, second] of recipes) {
    if (!stocked(first) || !stocked(second)) continue
    const span = second === 'R' ? 3 : second === 'F' ? 2 : 1
    const sign = second === 'V' ? -1 : 1
    let best = -Infinity, dest
    for (const lane of lanes) {
      const dx = lane.x-here.x, dy = lane.y-here.y
      const score = sign * (dx*(foe.x-here.x) + dy*(foe.y-here.y))
      if (score <= best || ('RFV'.includes(second) && score < span)) continue
      let n = 2
      while (n <= span && clear(g.map.at(here.x+n*dx,here.y+n*dy))) n++
      if (n <= span) continue
      best = score
      dest = {x:here.x+span*dx,y:here.y+span*dy}
    }
    if (dest) return {...here, first, second, dest, until:g.t + 2.7}
  }
}

function planTrap(g, p, foe, m, known, danger) {
  const here = cell(p)
  if (g.map.at(p.x, p.y).kind !== 'floor' || known.some(t => same(t, here))) return null
  const f = loadout(p), own = known.filter(t => t.owner === p.id)
  const stocked = type => {
    const i = f.kit.indexOf(type)
    return i >= 0 && p.stock[i] && own.filter(t => t.type === type).length < f.caps[i]
  }
  if (m.relay && same(here,m.relay.dest) && stocked(m.relay.second)) return m.relay.second
  if (g.t < m.plantAt || distance(p, foe) < 1.7 || distance(p, foe) > 9 ||
      own.some(t => distance(here, t) < 1.55)) return null
  const clear = t => t?.kind === 'floor' && t.z === g.map.at(here.x,here.y).z &&
    !known.some(a => same(t,a)) && !danger.some(a => same(t,a))
  const candidates = nearby(g.map, p, 1).filter(t => clear(t) && canWalkStraight(g.map, p, t))
  const choke = candidates.length <= 2 || g.map.pads.some(t => distance(t, p) < 2)
  if (!choke && g.random() > .48) return null
  if (!m.combo || g.random() < .65) {
    m.relay = combination(g,here,foe,stocked,candidates,clear)
    if (m.relay) return m.relay.first
  }
  const pool = f.kit.filter(type => type !== 'B' && stocked(type))
  return pool[Math.floor(g.random() * pool.length)]
}

function install(g, p, foe, m, type, known) {
  const i = loadout(p).kit.indexOf(type)
  m.scanUntil = 0
  m.route = []
  if (p.slot !== i) {
    m.equip = type
    m.next = g.t + .075
    return { ...neutral(), [(i + 3 - p.slot) % 3 === 1 ? 'next' : 'prev']: true }
  }
  m.equip = null
  m.plantAt = g.t + 2.8 + g.random() * 2.1
  const anchor = m.relay?.second === type ? m.relay : null
  if (anchor) {
    m.relay = null
    m.combo = true
  }
  m.retreat = g.t + (type === 'G' ? 1.85 : 1.18)
  const here = cell(p)
  const mine = anchor || known.find(t => t.owner === p.id && 'MPT'.includes(t.type) &&
    (t.x === here.x || t.y === here.y) && (type !== 'R' || distance(here,t) === 3) &&
    canWalkStraight(g.map,here,t))
  const direction = 'FR'.includes(type) && mine ? vector(here,mine) : vector(foe,p)
  return {...direction, plant:true}
}

function loot(g,p,m,avoid) {
  const needsHealing = p.hp < p.maxHp * .84
  let best = null, value = 0
  for (const item of g.items) {
    const worth = { heal: needsHealing ? 13 : 0, shield: 10, unit: 8, speed: 5,
      trap: p.stock.some((n,i) => n < loadout(p).caps[i]) ? 6 : 0 }
    // A pickup directly across an impassable ledge can be many cells away.
    // Score actual walking cost and keep a margin for the current objective
    // so the pilot won't alternate targets as a detour temporarily widens.
    if (!worth[item.type] || avoid.some(a => same(a, item))) continue
    const budget = worth[item.type] + (item.id === m.pickup ? 3 : 0)
    if (distance(p,item) > budget) continue
    const score = budget - g.map.path(p.x,p.y,item.x,item.y,avoid).length
    if (score > value) { best = item; value = score }
  }
  m.pickup = best?.id
  return best
}

function decide(g, p, foe, m, style) {
  const d = distance(p, foe), t = g.t, f = fighters[p.fighter]
  const known = g.traps.filter(a => a.owner === p.id || a.visibleUntil > t)
  const enemyDevices = known.filter(a => a.owner !== p.id)
  const avoid = [...enemyDevices]
  if (t % 10 >= 7) avoid.push(...g.map.hazards)
  for (const cloud of g.clouds) avoid.push(cell(cloud), ...nearby(g.map, cloud, 2))
  const los = g.map.sight(p.x, p.y, foe.x, foe.y)
  const vulnerable = !foe.invuln && foe.state !== 'down' && !foe.shield
  const urgent = ['disarm','charge','plant','trapped','stun','pull'].includes(foe.state)
  const melee = d <= f.range
  const rush = (p.fighter === 5 || p.fighter === 8) && (t + p.id) % 5 < 2.4
  const inRange = d <= f.gunRange - .25
  const gun = los && !p.cooldown && vulnerable && ((inRange && p.ammo) || melee)
  const routeTo = target => {
    route(g, m, p, target, avoid)
    return { ...steer(g,m,p), scan: t < m.scanUntil }
  }
  m.next = t + style.reaction * (.85 + g.random() * .3)
  if (t >= m.turnAt) {
    m.side = -m.side
    m.turnAt = t + 1.3 + 1.7 * g.random()
  }
  if (vulnerable && safeToTrigger(g.map, known, p, foe)) return { ...neutral(), switch: true }
  if (avoid.some(a => same(a, cell(p))) || (threatened(g, p) && g.random() < style.dodge)) {
    m.pathUntil = 0
    return routeTo(flank(g, p, foe, m, avoid, d < 3))
  }
  if (gun && (urgent || melee || (t >= m.fireAt && t >= m.retreat &&
      !m.relay && !m.equip && !(rush && d < 3.6)))) {
    m.fireAt = t + style.shot * (.84 + g.random() * .45)
    return { ...neutral(), shoot: true }
  }
  if (!p.cooldown && vulnerable && los && d > 1.6 && d < 9 && p.units && t >= m.unitAt) {
    m.unitAt = t + style.unit * (.85 + g.random() * .3)
    return { ...neutral(), unit: true }
  }
  if (m.relay) {
    const {first,dest,until} = m.relay
    const started = known.some(a => a.owner === p.id && same(a,m.relay) && a.type === first)
    if (until < t || known.some(a => same(a,dest)) || avoid.some(a => same(a,dest)) ||
        (!started && (m.equip !== first || !same(cell(p),m.relay)))) {
      m.relay = m.equip = null
    } else if (started && !same(cell(p),dest)) return routeTo(dest)
  }
  if (t < m.retreat && !m.relay) return routeTo(flank(g, p, foe, m, avoid, true))
  if ((!los || d > 6) && !p.poison && enemyDevices.some(a =>
      distance(a,p) <= 1.2 && g.map.sight(p.x,p.y,a.x,a.y))) {
    m.scanUntil = 0
    return { ...neutral(), scan: !p.keys.scan }
  }
  const item = loot(g,p,m,avoid)
  if (!m.relay && !m.equip && item) return routeTo(item)
  const trap = m.equip || planTrap(g, p, foe, m, known, avoid)
  if (trap) return install(g, p, foe, m, trap, known)
  if (t >= m.scanAt && !known.some(a => distance(a,p) <= 1.25) && d < 11 && d > 2) {
    m.scanUntil = t + .44
    m.scanAt = t + style.scan
  }
  const preferredRange = rush ? f.range : Math.min(4.8,f.gunRange*.43)
  if (!los || d > preferredRange || (p.shield && !melee)) return routeTo(foe)
  return routeTo(flank(g, p, foe, m, avoid, p.reload > .1 || d < 2.1))
}

export function botInput(g, id, level) {
  const style = styles[level]
  if (!style || g.result) return neutral()
  const p = g.players[id], foe = g.players[1-id]
  g.bots ??= {}
  const m = g.bots[id] ??= {
    side: id ? 1 : -1, turnAt: 1, next: .18, scanAt: 1.4, scanUntil: 0, plantAt: .8,
    unitAt: style.unit * .57, fireAt: .85, retreat: 0, pathUntil: 0, route: []
  }
  if (m.portal && p.pad > 0) {
    m.route = []
    m.portal = false
    m.next = 0
  }
  if (p.qte) {
    if (g.t < m.next) return neutral()
    m.next = g.t + style.reaction + .16
    const command = p.qte.seq[p.qte.index]
    const error = g.random() < style.error
    return { ...neutral(), [error ? command === 'shoot' ? 'plant' : 'shoot' : command]: true }
  }
  if (p.state === 'charge') return { ...neutral(), unit: true }
  if (!free(p)) {
    if (['down','slide','air','pull','stun','trapped'].includes(p.state)) {
      m.relay = m.equip = null
      m.pathUntil = m.retreat = 0
      m.route = []
    }
    return neutral()
  }
  if (g.t >= m.next) return decide(g, p, foe, m, style)
  return { ...steer(g, m, p), scan: m.scanUntil > g.t && p.state === 'scan' }
}
