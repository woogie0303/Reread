import SceneKit

func nearest(_ a: Float, _ b: Float) -> Float {
  var d = (a - b).truncatingRemainder(dividingBy: .pi * 2)
  if d > .pi { d -= .pi * 2 }
  if d < -.pi { d += .pi * 2 }
  return d
}

/** 새싹. 칸을 따라 물건을 돌아 걷고, 가끔 멈춰 보는 사람을 본다. */
final class GardenSprout {
  static let name = "sprout"
  let node = SCNNode()
  private let lifted = SCNNode()
  private let body = SCNNode()
  private let shade = GardenPaint.shadeNode(width: 0.95, depth: 0.95)

  private(set) var cell = Cell(x: 3, z: 3)
  private(set) var at = SIMD2<Float>(3.5, 3.5)
  private var way: [Cell] = []
  private var direction: Float = .pi / 4
  private var face: Float = .pi / 4
  private var wait: Double = 0
  private var turnAt: Double = 0
  private var step: Double = 0
  private var blink: Double = 0
  private var hop: Double = 0
  private var gladUntil: Double = 0
  private var seeing: Cell?
  private var after: Cell?
  private var rush = false
  private var shown = ""

  var isAsleep = false
  /** 다시 걷기까지 쉬는 시간의 배수 */
  var patience: Double = 1
  /** 말하는 동안, 물건을 들고 있는 동안에는 선다 */
  var isHeld = false
  private(set) var isWalking = false
  /** 폴짝이거나 기뻐하는 중 — 조금 더 자주 그린다 */
  var isLively: Bool { isWalking || hop > 0 }

  init() {
    lifted.addChildNode(body)
    node.addChildNode(lifted)
    node.addChildNode(shade)
    node.scale = SCNVector3(0.8, 0.8, 0.8)
    look("awake")
  }

  func touchable() {
    body.name = GardenSprout.name
    body.categoryBitMask = GardenYard.touchable
  }

  private func look(_ mood: String) {
    guard mood != shown else { return }
    shown = mood
    body.geometry = GardenModels.shared.geometry(mood)
  }

  func home(_ c: Cell) {
    cell = c
    at = SIMD2(Float(c.x) + 0.5, Float(c.z) + 0.5)
    way = []
  }

  func cheer(_ t: Double, still: Bool) {
    hop = still ? 0 : 1
    gladUntil = t + 1.5
  }

  /** 새로 놓인 것을 보러 간다 */
  func visit(_ c: Cell) { seeing = c }

  /** 선 칸이나 가던 칸에 물건이 놓였으면 비켜난다 */
  func leave(_ layout: GardenLayout, still: Bool) {
    if layout.isSolid(cell) {
      let near = layout.next(cell)
      if let c = near.first(where: { layout.hasRoom($0) }) ?? near.first {
        if still { home(c) } else { go([c]) }
      } else if let c = (0..<layout.size).lazy.flatMap({ x in (0..<layout.size).lazy.map { Cell(x: x, z: $0) } })
        .first(where: { layout.hasRoom($0) }) {
        home(c)
      }
    } else if way.contains(where: { layout.isSolid($0) }) {
      go([cell])
    }
  }

  private func go(_ cells: [Cell]) {
    way = cells
    wait = 0
    rush = true
  }

  private func wander(_ layout: GardenLayout, to target: Cell? = nil) {
    let (order, before) = layout.reach(from: cell)
    func gap(_ a: Cell, _ b: Cell) -> Float { simd_length(SIMD2(Float(a.x - b.x), Float(a.z - b.z))) }
    var c = target.map { t in order.min { gap($0, t) < gap($1, t) }! }
      ?? order.filter { gap($0, cell) > 0.5 && gap($0, cell) < 4.3 }.randomElement()
    way = []
    while let here = c, here != cell {
      way.insert(here, at: 0)
      c = before[here]
    }
  }

  func tick(_ t: Double, _ dt: Double, yaw: Float, layout: GardenLayout, still: Bool) {
    isWalking = false
    if wait == 0 && way.isEmpty { wait = t + 1.6 }
    if still {
      way = []
      seeing = nil
      face = yaw - 0.15
      home(cell)
    } else if isAsleep {
      way = []
    } else if let c = way.first, !isHeld || rush {
      let goal = SIMD2(Float(c.x) + 0.5, Float(c.z) + 0.5), d = goal - at, l = simd_length(d), v = Float((rush ? 2.1 : 0.72) * dt)
      isWalking = true
      if l > 0.001 { face = atan2(d.x, d.y) }
      if l <= v {
        at = goal
        cell = c
        way.removeFirst()
        if way.isEmpty {
          rush = false
          wait = t + (1.8 + .random(in: 0...3.8)) * patience
          turnAt = t + 0.5
        } else if layout.isSolid(way[0]) {
          way = []
        }
      } else {
        at += d * (v / l)
      }
    } else if !isHeld, t > wait {
      wander(layout, to: seeing)
      after = seeing
      seeing = nil
      if way.isEmpty { wait = t + 2.5 }
    }
    /** 멈추면 새로 놓인 것을 보거나, 보는 사람 쪽을 본다 */
    if !isWalking, !still {
      if let c = after, way.isEmpty {
        face = atan2(Float(c.x) + 0.5 - at.x, Float(c.z) + 0.5 - at.y)
        if t > turnAt + 0.7 {
          after = nil
          cheer(t, still: still)
        }
      } else if isHeld || t > turnAt {
        face = yaw - 0.15
      }
      if seeing != nil, way.isEmpty { wait = min(wait, t + 0.25) }
    }
    direction += nearest(face, direction) * (still ? 1 : Float(1 - exp(-dt * 7)))

    var y: Double = 0, squash: Double = 1, tilt: Double = 0
    if isWalking {
      step += dt * (rush ? 17 : 10.5)
      let s = abs(sin(step))
      y = s * 0.085
      squash = 0.955 + s * 0.06
      tilt = sin(step) * 0.055
    } else if !still {
      squash = 1 + sin(t / (isAsleep ? 0.9 : 0.52)) * 0.013
    }
    if hop > 0 {
      hop = max(0, hop - dt * 1.5)
      let s = abs(sin(hop * .pi * 2))
      y += s * 0.24
      squash += s * 0.05
    }
    node.position = SCNVector3(at.x, 0, at.y)
    node.eulerAngles.y = direction
    lifted.position.y = Float(y)
    let wide = Float(1 / squash.squareRoot())
    lifted.scale = SCNVector3(wide, Float(squash), wide)
    lifted.eulerAngles.z = Float(tilt)
    let f = Float(1 - y * 1.1)
    shade.scale = SCNVector3(f, f, f)
    if !still, t > blink { blink = t + 2.6 + .random(in: 0...3.2) }
    look(isAsleep ? "sleep" : gladUntil > t ? "happy" : !still && blink - t < 0.13 ? "sleep" : "awake")
  }
}
