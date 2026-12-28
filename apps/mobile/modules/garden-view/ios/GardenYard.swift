import SceneKit
import UIKit

protocol GardenYardDelegate: AnyObject {
  /** 새싹·책장·물건을 눌렀다. what: sprout, shelf, item, ground. x는 그것이 화면에 선 가로 자리 */
  func yardTapped(_ what: String, id: String?, at x: CGFloat)
  /** 고른 물건을 놓을 자리를 골랐다 */
  func yardPlaced(x: Int, z: Int, turn: Int)
  func yardRefused(_ why: String)
  /** 놓인 것을 옮기거나 돌렸다 */
  func yardMoved(_ piece: GardenPiece)
  /** 들고 있거나, 옮기려고 골라 둔 물건이 있는가 */
  func yardHolding(_ id: String?)
  func yardTouched()
  /** 새싹의 머리 위와, 처음 모습에서 벗어났는지 */
  func yardLooked(sprout: CGPoint, isMoved: Bool)
}

/** 놓인 것 하나를 그리는 노드 */
final class GardenPieceNode: SCNNode {
  let piece: String
  let kind: String
  let body: SCNNode
  private let shade: SCNNode?
  var goal: (at: SIMD2<Float>, turn: Float)?
  var born: Double?

  init(_ piece: GardenPiece) {
    self.piece = piece.id
    kind = piece.kind
    body = SCNNode(geometry: GardenModels.shared.geometry(piece.kind))
    body.categoryBitMask = GardenYard.touchable
    body.name = piece.id
    shade = GardenPaint.shadeNode(for: piece.kind)
    super.init()
    addChildNode(body)
    shade.map(addChildNode)
    seat(piece)
  }
  required init?(coder: NSCoder) { fatalError() }

  func seat(_ p: GardenPiece) {
    let m = p.middle
    simdPosition = SIMD3(m.x, 0, m.y)
    simdEulerAngles = SIMD3(0, p.angle, 0)
    goal = nil
  }
  /** 물건이 들려도 발치의 그늘은 땅에 남는다 */
  func settleShade() { shade?.simdPosition.y = GardenPaint.shadeHeight - simdPosition.y }
}

/** 마당. 칸·물건·방향만 받아 그리고, 손짓의 결과도 그것으로만 알린다. 상점과 서버는 모른다. */
final class GardenYard: UIView, GardenTouchesDelegate, UIGestureRecognizerDelegate {
  static let touchable = 1 << 1

  weak var delegate: GardenYardDelegate?

  // MARK: 밖에서 정하는 것

  /** 알약 줄이나 창이 가리는 위아래 */
  var insets = UIEdgeInsets.zero { didSet { if insets != oldValue { place() } } }
  /** 상점이 열려 있다. 짧은 누름은 밖에서 정한다 */
  var isEditing = false {
    didSet {
      guard isEditing != oldValue else { return }
      showTurn(for: nil)
      if isEditing { comeBack(turning: false) }
      refreshAccessibility()
    }
  }
  /** 놓으려고 고른 물건 */
  var choice: String? {
    didSet {
      guard choice != oldValue else { return }
      showTurn(for: nil)
      paintFree()
      wake()
      refreshAccessibility()
      if voice != nil { UIAccessibility.post(notification: .layoutChanged, argument: voice?.dropFirst().first) }
    }
  }
  var canLift = true { didSet { if canLift != oldValue { refreshAccessibility() } } }
  var isTalking = false { didSet { rest() } }
  var isAsleep = false { didSet { sprout.isAsleep = isAsleep; wake(); refreshAccessibility() } }
  /** 움직임 줄이기 */
  var isStill = false { didSet { if isStill != oldValue { wake() } } }
  /** 안 보이는 동안에는 그리지 않는다 */
  var isPaused = false { didSet { updateRunning() } }
  var names: [String: String] = [:]
  /** 바탕의 위와 아래 색. 마당이 바탕까지 그려야 가장자리가 매끈하다 */
  var sky: [UIColor] = [] { didSet { if sky != oldValue { paintSky() } } }

  // MARK: 그리는 것

  let scene = SCNView()
  private let root = SCNScene()
  private let eye = SCNNode()
  private let sun = SCNNode()
  private let things = SCNNode()
  private var soil: SCNNode?
  private(set) var layout = GardenLayout()
  private(set) var camera = GardenCamera()
  private var nodes: [String: GardenPieceNode] = [:]
  let sprout = GardenSprout()
  private let free = SCNNode()
  private let bars = SCNNode()
  private let spot = SCNNode()
  private let turnButton = UIButton(type: .system)
  private let tapped = UIImpactFeedbackGenerator(style: .light)

  // MARK: 움직임

  private var link: CADisplayLink?
  private var clock: Double = 0
  private var lastTick: CFTimeInterval = 0
  private var spin: Float = 0
  private var rise: Float = 0
  private var toYaw: Float?
  private var toTilt: Float?
  private var toZoom: Float?
  private var toAt: SIMD3<Float>?
  private var toFrame: GardenCamera.Frame?
  /** 손가락을 벌린 만큼. 1~3을 벗어난 만큼도 기억해야 돌아올 때 튀지 않는다 */
  private var pinch: Float = 1
  private var isTouching = false
  private var activeUntil: Double = 0
  private var touchedAt: Double = 0

  private struct Lift {
    let id: String
    let offset: CGPoint
    let spots: Set<Cell>
    var finger: CGPoint
    var x: Int
    var z: Int
    var isGood = true
  }
  private var lifted: Lift?
  private var justMoved: String?
  private var justUntil: Double = 0
  private var waiting: (Int, [GardenPiece])?
  private var told = (sprout: CGPoint.zero, moved: false)
  private var isSet = false

  // MARK: 만들기

  override init(frame: CGRect) {
    super.init(frame: frame)
    clipsToBounds = true
    backgroundColor = .clear
    scene.backgroundColor = .clear
    scene.isOpaque = false
    scene.antialiasingMode = .multisampling4X
    scene.scene = root
    scene.isUserInteractionEnabled = false
    scene.preferredFramesPerSecond = 60
    scene.autoenablesDefaultLighting = false
    root.background.contents = UIColor.clear
    addSubview(scene)

    let c = SCNCamera()
    c.usesOrthographicProjection = true
    c.zNear = 0.1
    c.zFar = 120
    eye.camera = c
    root.rootNode.addChildNode(eye)
    scene.pointOfView = eye

    sun.light = GardenSun.make()
    root.rootNode.addChildNode(sun)

    for (node, order) in [(free, 20), (bars, 20), (spot, 21)] {
      node.renderingOrder = order
      node.castsShadow = false
      root.rootNode.addChildNode(node)
    }
    free.position.y = 0.012
    bars.position.y = 0.012
    spot.position.y = 0.016
    root.rootNode.addChildNode(things)
    sprout.touchable()
    things.addChildNode(sprout.node)

    let touches = GardenTouches(target: nil, action: nil)
    touches.garden = self
    touches.delegate = self
    touches.delaysTouchesBegan = false
    touches.cancelsTouchesInView = false
    addGestureRecognizer(touches)

    turnButton.setImage(
      UIImage(systemName: "arrow.clockwise", withConfiguration: UIImage.SymbolConfiguration(pointSize: 17, weight: .semibold)),
      for: .normal)
    turnButton.tintColor = GardenPaint.accent
    turnButton.backgroundColor = UIColor(hex: 0xFFFDF8)
    turnButton.frame = CGRect(x: 0, y: 0, width: 44, height: 44)
    turnButton.layer.cornerRadius = 22
    turnButton.layer.shadowColor = UIColor(hex: 0x4A3F2A).cgColor
    turnButton.layer.shadowOpacity = 0.18
    turnButton.layer.shadowRadius = 6
    turnButton.layer.shadowOffset = CGSize(width: 0, height: 2)
    turnButton.accessibilityLabel = "돌리기"
    turnButton.isHidden = true
    turnButton.addTarget(self, action: #selector(turnHeld), for: .touchUpInside)
    addSubview(turnButton)

    for name in [
      UIApplication.didEnterBackgroundNotification, UIApplication.willEnterForegroundNotification,
      UIApplication.didBecomeActiveNotification,
    ] {
      NotificationCenter.default.addObserver(self, selector: #selector(appMoved), name: name, object: nil)
    }
    for name in [Notification.Name.NSProcessInfoPowerStateDidChange, ProcessInfo.thermalStateDidChangeNotification] {
      NotificationCenter.default.addObserver(self, selector: #selector(powerChanged), name: name, object: nil)
    }
    powerChanged()
    NotificationCenter.default.addObserver(
      self, selector: #selector(voiceChanged), name: UIAccessibility.voiceOverStatusDidChangeNotification, object: nil)
  }
  required init?(coder: NSCoder) { fatalError() }
  deinit { link?.invalidate() }

  override func layoutSubviews() {
    super.layoutSubviews()
    guard scene.frame != bounds else { return }
    scene.frame = bounds
    place(now: true)
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    updateRunning()
  }

  override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
    let hit = super.hitTest(point, with: event)
    return hit === turnButton ? hit : hit == nil ? nil : self
  }

  /** 돌리기 버튼 위의 손은 마당의 손짓이 아니다 */
  func gestureRecognizer(_ g: UIGestureRecognizer, shouldReceive touch: UITouch) -> Bool {
    turnButton.isHidden || !turnButton.frame.insetBy(dx: -4, dy: -4).contains(touch.location(in: self))
  }

  // MARK: 마당 받기

  func set(size: Int, pieces: [GardenPiece]) {
    if lifted != nil {
      waiting = (size, pieces)
      return
    }
    let first = !isSet
    isSet = true
    let old = layout
    layout.size = max(1, size)
    layout.set(pieces)

    if first || old.size != layout.size {
      soil?.removeFromParentNode()
      let made = GardenGround.make(size: layout.size)
      soil = made
      root.rootNode.addChildNode(made)
      camera.land = Float(layout.size)
      if first { camera.at = camera.home } else { toAt = camera.home; toZoom = 1 }
      GardenSun.fit(sun, land: layout.size)
    }
    for (id, node) in nodes where layout.pieces[id]?.kind != node.kind {
      node.removeFromParentNode()
      nodes[id] = nil
      if justMoved == id { showTurn(for: nil) }
    }
    for piece in layout.pieces.values {
      if let node = nodes[piece.id] {
        guard old.pieces[piece.id] != piece else { continue }
        node.goal = (piece.middle, piece.angle)
      } else if GardenModels.shared.has(piece.kind) {
        /** 모르는 물건은 그리지 않는다. 칸은 차 있다 */
        let node = GardenPieceNode(piece)
        nodes[piece.id] = node
        things.addChildNode(node)
        if !first {
          sprout.visit(Cell(x: piece.x, z: piece.z))
          if !isStill {
            node.born = clock + (piece.cells.contains(sprout.cell) && !piece.isFlat ? 0.52 : 0)
            node.simdScale = SIMD3(repeating: 0.001)
          }
        }
      }
    }
    if first { appear() }
    if first { settleSprout() } else { sprout.leave(layout, still: isStill) }
    paintFree()
    wake()
    refreshAccessibility()
  }

  /** 처음 그리기는 1초쯤 걸린다. 화면을 멈추지 않게 뒤에서 준비하고, 다 되면 떠오른다 */
  private func appear() {
    scene.alpha = 0
    let show = { [weak self] in
      guard let self, self.scene.alpha == 0 else { return }
      UIView.animate(withDuration: self.isStill ? 0 : 0.3) { self.scene.alpha = 1 }
    }
    scene.prepare([root]) { _ in DispatchQueue.main.async(execute: show) }
    /** 준비가 끝났다는 답이 안 와도 빈 채로 두지 않는다 */
    DispatchQueue.main.asyncAfter(deadline: .now() + 4, execute: show)
  }

  /** 처음 열 때는 물건을 피해 앉힌다 */
  private func settleSprout() {
    let mid = Cell(x: min(3, layout.size - 1), z: min(3, layout.size - 1))
    sprout.home(mid)
    sprout.leave(layout, still: true)
  }

  func cheer() {
    sprout.cheer(clock, still: isStill)
    wake()
  }

  func comeBack(turning: Bool = true) {
    toZoom = 1
    toAt = camera.home
    spin = 0
    rise = 0
    if turning {
      toYaw = camera.yaw - nearest(camera.yaw, GardenCamera.front)
      toTilt = GardenCamera.pitch
    } else if camera.tilt < GardenCamera.pitch {
      /** 너무 눕혀 보면 칸을 누르기 어렵다 */
      toTilt = GardenCamera.pitch
    }
    wake()
  }

  /** 손짓 없이 돌리고 확대하기 (VoiceOver) */
  func nudge(yaw: Float = 0, tilt: Float = 0, zoom: Float = 1) {
    if yaw != 0 { toYaw = (toYaw ?? camera.yaw) + yaw }
    if tilt != 0 { toTilt = simd_clamp((toTilt ?? camera.tilt) + tilt, GardenCamera.low, GardenCamera.high) }
    if zoom != 1 {
      toZoom = simd_clamp((toZoom ?? camera.zoom) * zoom, 1, 3)
      if toZoom == 1 { toAt = camera.home }
    }
    wake()
  }

  private func paintSky() {
    scene.isOpaque = !sky.isEmpty
    scene.backgroundColor = sky.first ?? .clear
    guard sky.count > 1 else {
      root.background.contents = sky.first ?? .clear
      return
    }
    let size = CGSize(width: 4, height: 512)
    root.background.contents = UIGraphicsImageRenderer(size: size, format: .one).image { c in
      let g = CGGradient(colorsSpace: CGColorSpace(name: CGColorSpace.sRGB), colors: sky.map(\.cgColor) as CFArray, locations: nil)!
      c.cgContext.drawLinearGradient(g, start: .zero, end: CGPoint(x: 0, y: size.height), options: [])
    }
    wake()
  }

  private func place(now: Bool = false) {
    guard bounds.width > 0, bounds.height > 0 else { return }
    let room = max(110, bounds.height - insets.top - insets.bottom - 8)
    let f = GardenCamera.Frame(
      x: Float(bounds.midX), y: Float(insets.top + room / 2), width: Float(bounds.width - 36), height: Float(room))
    if now || isStill {
      camera.frame = f
      toFrame = nil
    } else {
      toFrame = f
    }
    wake()
  }

  // MARK: 칸 칠하기

  private func paintFree() {
    guard let choice, lifted == nil else { return paint(nil) }
    let piece = GardenPiece(id: "", kind: choice, x: 0, z: 0, turn: 0)
    paint(layout.spots(for: piece, turn: 0, sprout: sprout.cell))
  }

  private func paint(_ open: Set<Cell>?, bars shown: Bool = false) {
    free.geometry = open.flatMap { GardenCells.geometry($0, half: 0.42, radius: 0.16, .white, 0.5) }
    guard shown, let open else {
      bars.geometry = nil
      return
    }
    let all = (0..<layout.size).flatMap { x in (0..<layout.size).map { Cell(x: x, z: $0) } }
    bars.geometry = GardenCells.geometry(Set(all).subtracting(open), half: 0.42, radius: 0.16, GardenCells.no, 0.44)
  }

  // MARK: 고르고 돌리기

  private func showTurn(for id: String?) {
    justMoved = id
    justUntil = clock + 4
    turnButton.isHidden = id == nil
  }

  @objc private func turnHeld() {
    guard let id = justMoved else { return }
    if !turn(id) { delegate?.yardRefused(GardenLayout.Refusal.taken.rawValue) }
    showTurn(for: id)
  }

  @discardableResult
  func turn(_ id: String) -> Bool {
    guard let piece = layout.pieces[id], let next = layout.turned(piece, sprout: sprout.cell) else { return false }
    seat(next)
    return true
  }

  /** 누른 칸으로 옮긴다. 안 되면 까닭을 준다 */
  func move(_ id: String, to c: Cell) -> GardenLayout.Refusal? {
    guard let piece = layout.pieces[id] else { return .taken }
    switch layout.spot(covering: c, for: piece, turn: piece.turn, sprout: sprout.cell) {
    case .failure(let no): return no.why
    case .success(let s):
      var next = piece
      next.x = s.x
      next.z = s.z
      seat(next)
      sprout.visit(c)
      return nil
    }
  }

  private func seat(_ next: GardenPiece) {
    layout.move(next.id, x: next.x, z: next.z, turn: next.turn)
    nodes[next.id]?.goal = (next.middle, next.angle)
    if !next.isFlat { sprout.leave(layout, still: isStill) }
    delegate?.yardMoved(next)
    wake()
    refreshAccessibility()
  }

  // MARK: 손짓

  func touchesDown(_ points: [CGPoint]) {
    isTouching = true
    spin = 0
    rise = 0
    toYaw = nil
    toTilt = nil
    pinch = camera.zoom
    showTurn(for: nil)
    delegate?.yardTouched()
    wake()
  }

  func touchesMoved(_ now: [CGPoint], from old: [CGPoint], dt: Double) {
    if now.count == 1 {
      let turn = Float(old[0].x - now[0].x) * 0.0085, lean = Float(now[0].y - old[0].y) * 0.0065
      camera.yaw += turn
      camera.tilt = simd_clamp(camera.tilt + lean, GardenCamera.low, GardenCamera.high)
      let frames = Float(max(0.004, dt) * 60)
      spin += (turn / frames - spin) * 0.5
      rise += (lean / frames - rise) * 0.5
    } else {
      func span(_ p: [CGPoint]) -> CGFloat { max(1, hypot(p[0].x - p[1].x, p[0].y - p[1].y)) }
      func mid(_ p: [CGPoint]) -> CGPoint { CGPoint(x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2) }
      pinch *= Float(span(now) / span(old))
      toAt = nil
      toZoom = nil
      camera.slide(by: simd_clamp(pinch, 1, 3) / camera.zoom, from: mid(old), to: mid(now))
    }
    wake()
  }

  func touchesEnded(resting: Bool) {
    isTouching = false
    if resting || isStill {
      spin = 0
      rise = 0
    }
    wake()
  }

  private func hit(_ p: CGPoint) -> (what: String, id: String?, cell: Cell?) {
    let f = camera.floor(p), c = Cell(x: Int(f.x.rounded(.down)), z: Int(f.y.rounded(.down)))
    let cell = layout.contains(c) ? c : nil
    let found = scene.hitTest(
      p, options: [.categoryBitMask: GardenYard.touchable, .rootNode: things, .searchMode: SCNHitTestSearchMode.closest.rawValue]
    ).first?.node.name
    /** 납작한 것은 칸으로 찾는다 */
    let id = found ?? cell.flatMap { layout.piece(at: $0)?.id }
    switch id {
    case nil: return ("ground", nil, cell)
    case GardenSprout.name: return ("sprout", nil, cell)
    case GardenPiece.shelfId: return ("shelf", id, cell)
    default: return ("item", id, cell)
    }
  }

  func report(_ what: String, id: String?) {
    let at = what == "sprout" ? SIMD3(sprout.at.x, 0, sprout.at.y) : id.flatMap { nodes[$0]?.simdPosition }
    delegate?.yardTapped(what, id: id, at: at.map { camera.point($0).x } ?? bounds.midX)
  }

  func touchesTapped(_ p: CGPoint) {
    let h = hit(p)
    if choice != nil, let c = h.cell { place(at: c) } else { report(h.what, id: h.id) }
  }

  /** 고른 물건을 여기에 놓는다. 씨앗이 있는지는 밖에서 본다 */
  func place(at c: Cell) {
    guard let choice else { return }
    let turn = camera.facing, piece = GardenPiece(id: "", kind: choice, x: c.x, z: c.z, turn: turn)
    if let no = layout.refusal(piece, x: c.x, z: c.z, turn: turn, sprout: sprout.cell) {
      delegate?.yardRefused(no.rawValue)
    } else {
      tapped.impactOccurred()
      delegate?.yardPlaced(x: c.x, z: c.z, turn: turn)
    }
  }

  // MARK: 꾹 눌러 들기

  func touchesHeld(_ p: CGPoint) -> Bool {
    guard canLift else { return false }
    let h = hit(p)
    guard h.what != "sprout", let id = h.id, let piece = layout.pieces[id], let node = nodes[id] else { return false }
    showTurn(for: nil)
    let from = camera.point(node.simdPosition)
    let spots = layout.spots(for: piece, turn: piece.turn, sprout: sprout.cell).union([Cell(x: piece.x, z: piece.z)])
    lifted = Lift(
      id: id, offset: CGPoint(x: from.x - p.x, y: from.y - p.y), spots: spots, finger: p, x: piece.x, z: piece.z)
    toAt = nil
    toFrame.map { camera.frame = $0 }
    toFrame = nil
    toZoom = nil
    node.goal = nil
    rest()
    delegate?.yardHolding(id)
    paint(spots.reduce(into: Set<Cell>()) { $0.formUnion(piece.cells(x: $1.x, z: $1.z, turn: piece.turn)) }, bars: true)
    carry(p)
    tapped.impactOccurred()
    wake()
    return true
  }

  func touchesCarried(_ p: CGPoint) {
    carry(p)
    wake()
  }

  /** 손가락 아래의 칸으로. 땅 밖으로 끌면 가장 가까운 끝 칸에 머문다 */
  private func carry(_ p: CGPoint) {
    guard var l = lifted, let piece = layout.pieces[l.id] else { return }
    let (a, b) = GardenPiece.span(isShelf: piece.isShelf, turn: piece.turn)
    let f = camera.floor(CGPoint(x: p.x + l.offset.x, y: p.y + l.offset.y))
    let x = max(0, min(layout.size - a, Int((f.x - Float(a) / 2).rounded())))
    let z = max(0, min(layout.size - b, Int((f.y - Float(b) / 2).rounded())))
    let isNew = spot.geometry == nil || x != l.x || z != l.z
    l.finger = p
    l.x = x
    l.z = z
    l.isGood = l.spots.contains(Cell(x: x, z: z))
    lifted = l
    guard isNew else { return }
    spot.geometry = GardenCells.geometry(
      Set(piece.cells(x: x, z: z, turn: piece.turn)), half: 0.47, radius: 0.18, l.isGood ? GardenCells.yes : GardenCells.no, 0.85)
  }

  func touchesDropped(cancelled: Bool) {
    isTouching = false
    guard let l = lifted else { return }
    lifted = nil
    spot.geometry = nil
    paintFree()
    rest()
    if let (size, pieces) = waiting {
      /** 들고 있는 사이 마당이 새로 왔다. 그것을 먼저 따른다 */
      waiting = nil
      set(size: size, pieces: pieces)
    }
    guard let piece = layout.pieces[l.id], let node = nodes[l.id] else {
      delegate?.yardHolding(nil)
      return
    }
    var next = piece
    next.x = l.x
    next.z = l.z
    let good = l.isGood && !cancelled && layout.refusal(piece, x: l.x, z: l.z, turn: piece.turn, sprout: sprout.cell) == nil
    delegate?.yardHolding(nil)
    if good, next != piece {
      tapped.impactOccurred(intensity: 0.7)
      seat(next)
      sprout.visit(Cell(x: next.x, z: next.z))
    } else {
      node.goal = (piece.middle, piece.angle)
      if !good, !cancelled { delegate?.yardRefused(GardenLayout.Refusal.taken.rawValue) }
    }
    if good || next == piece { showTurn(for: l.id) }
    wake()
  }

  private func rest() {
    sprout.isHeld = isTalking || lifted != nil
    wake()
  }

  // MARK: 시계

  /** 움직일 것이 있는 동안에만 돈다 */
  private func wake() {
    activeUntil = clock + 0.25
    if window != nil, !isPaused { link?.isPaused = false }
  }

  /** `willEnterForeground`에서는 `applicationState`가 아직 `.background`라 알림의 이름으로 안다 */
  private var isAway = UIApplication.shared.applicationState == .background
  @objc private func appMoved(_ note: Notification) {
    isAway = note.name == UIApplication.didEnterBackgroundNotification
    updateRunning()
  }

  private func updateRunning() {
    let runs = window != nil && !isPaused && !isAway
    scene.isPlaying = false
    guard runs else {
      link?.invalidate()
      link = nil
      return
    }
    guard link == nil else { return }
    let l = CADisplayLink(target: GardenTicker(self), selector: #selector(GardenTicker.tick))
    l.add(to: .main, forMode: .common)
    link = l
    lastTick = 0
    wake()
  }

  /** 만지는 동안 60, 걷는 동안 30, 숨만 쉴 때 12. 배터리를 아낄 때는 더 낮춘다 */
  private var pace: Float {
    if isTouching || lifted != nil || clock < activeUntil { return isSaving ? 30 : 60 }
    if sprout.isLively { return isSaving ? 20 : 30 }
    return isSaving ? 6 : 12
  }

  /** 저전력 모드이거나 기기가 뜨겁다 */
  private var isSaving = false
  @objc private func powerChanged() {
    let info = ProcessInfo.processInfo
    let saves = info.isLowPowerModeEnabled || info.thermalState.rawValue >= ProcessInfo.ThermalState.serious.rawValue
    /** 알림은 아무 스레드에서나 온다 */
    DispatchQueue.main.async { [weak self] in self?.isSaving = saves }
  }

  fileprivate func tick(_ l: CADisplayLink) {
    let dt = lastTick == 0 ? 1 / 60 : min(0.05, l.timestamp - lastTick)
    lastTick = l.timestamp
    clock += dt
    let isMoving = step(Float(dt))
    if isMoving { activeUntil = clock + 0.1 }
    if isTouching || lifted != nil { touchedAt = clock }
    /** 켜 둔 채 보고만 있으면 덜 돌아다닌다 */
    sprout.patience = isSaving ? 4 : clock - touchedAt > 60 ? 2.5 : 1
    if !turnButton.isHidden, clock > justUntil { showTurn(for: nil) }
    let p = pace
    if scene.preferredFramesPerSecond != Int(p) { scene.preferredFramesPerSecond = Int(p) }
    l.preferredFrameRateRange = CAFrameRateRange(minimum: p == 60 ? 30 : p, maximum: p, preferred: p)
    if isStill, !isTouching, lifted == nil, clock > activeUntil, turnButton.isHidden {
      lastTick = 0
      l.isPaused = true
    }
  }

  private func step(_ dt: Float) -> Bool {
    var moving = false
    let e: Float = isStill ? 1 : 1 - exp(-dt * 7)

    if let to = toFrame {
      let f = camera.frame
      camera.frame = GardenCamera.Frame(
        x: f.x + (to.x - f.x) * e, y: f.y + (to.y - f.y) * e, width: f.width + (to.width - f.width) * e,
        height: f.height + (to.height - f.height) * e)
      if abs(camera.frame.y - to.y) + abs(camera.frame.height - to.height) + abs(camera.frame.width - to.width) < 0.2 {
        camera.frame = to
        toFrame = nil
      }
      moving = true
    }
    func ease(_ value: inout Float, _ goal: inout Float?) {
      guard let g = goal else { return }
      value += (g - value) * e
      if abs(value - g) < 0.001 {
        value = g
        goal = nil
      }
      moving = true
    }
    ease(&camera.zoom, &toZoom)
    ease(&camera.yaw, &toYaw)
    ease(&camera.tilt, &toTilt)
    if let to = toAt {
      camera.at += (to - camera.at) * e
      if simd_distance(camera.at, to) < 0.002 {
        camera.at = to
        toAt = nil
      }
      moving = true
    }
    if !isTouching, abs(spin) + abs(rise) > 0.0004 {
      camera.yaw += spin * dt * 60
      camera.tilt = simd_clamp(camera.tilt + rise * dt * 60, GardenCamera.low, GardenCamera.high)
      spin *= exp(-dt * 3.2)
      rise *= exp(-dt * 5)
      moving = true
    }
    if let l = lifted {
      pushEdges(l.finger, dt)
      carry(l.finger)
      moving = true
    }
    if movePieces(dt) { moving = true }
    if let g = free.geometry?.firstMaterial, lifted != nil || choice != nil {
      g.transparency = isStill ? 0.5 : CGFloat(0.5 + sin(clock / 0.42) * 0.06)
      bars.geometry?.firstMaterial?.transparency = 0.44
    }

    sprout.tick(clock, Double(dt), yaw: camera.yaw, layout: layout, still: isStill)
    camera.apply(to: eye, size: bounds.size)
    /** 해는 보는 사람을 따라 돈다 — 어느 쪽에서 봐도 왼쪽 위 앞에서 비친다 */
    GardenSun.place(sun, for: camera)
    tell()
    return moving
  }

  /** 확대했을 때 가장자리로 끌면 마당이 따라 밀린다 */
  private func pushEdges(_ p: CGPoint, _ dt: Float) {
    guard camera.zoom > 1.02 else { return }
    let edge: CGFloat = 46
    func push(_ v: CGFloat, _ a: CGFloat, _ b: CGFloat) -> CGFloat {
      v < a + edge ? 1 - max(0, v - a) / edge : v > b - edge ? -1 + max(0, b - v) / edge : 0
    }
    let far = 330 * CGFloat(dt)
    let x = push(p.x, 0, bounds.width) * far, y = push(p.y, insets.top, bounds.height - insets.bottom) * far
    guard x != 0 || y != 0 else { return }
    let mid = CGPoint(x: bounds.midX, y: bounds.midY)
    camera.slide(by: 1, from: mid, to: CGPoint(x: mid.x + x, y: mid.y + y))
  }

  private func movePieces(_ dt: Float) -> Bool {
    var moving = false
    let e: Float = isStill ? 1 : 1 - exp(-dt * 18)
    for node in nodes.values {
      if let born = node.born {
        let p = Float(simd_clamp((clock - born) / 0.62, 0, 1)), q = p - 1
        node.simdScale = SIMD3(repeating: p <= 0 ? 0.001 : p >= 1 ? 1 : max(0.001, 1 + 2.4 * q * q * q + 1.4 * q * q))
        if p >= 1 { node.born = nil }
        moving = true
      }
      let up = lifted?.id == node.piece
      var to = node.goal
      if up, let l = lifted, let piece = layout.pieces[l.id] {
        to = (piece.middle(x: l.x, z: l.z, turn: piece.turn), piece.angle)
      }
      guard let to else { continue }
      let goal = SIMD3(to.at.x, up ? 0.3 : 0, to.at.y), off = nearest(to.turn, node.simdEulerAngles.y)
      node.simdPosition += (goal - node.simdPosition) * e
      node.simdEulerAngles = SIMD3(0, node.simdEulerAngles.y + off * e, 0)
      if !up, simd_distance(goal, node.simdPosition) + abs(off) < 0.003 {
        node.simdPosition = goal
        node.simdEulerAngles = SIMD3(0, to.turn, 0)
        node.goal = nil
      }
      node.settleShade()
      moving = true
    }
    return moving
  }

  /** 말풍선과 버튼이 따라갈 자리를 알린다. 바뀌었을 때만 */
  private func tell() {
    if let id = justMoved, !turnButton.isHidden, let node = nodes[id] {
      let p = camera.point(SIMD3(node.simdPosition.x, 0, node.simdPosition.z)), drop: CGFloat = id == GardenPiece.shelfId ? 34 : 20
      turnButton.frame.origin = CGPoint(
        x: min(bounds.width - 54, max(10, p.x - 22)),
        y: min(bounds.height - insets.bottom - 48, max(insets.top, p.y + drop)))
    }
    let head = camera.point(SIMD3(sprout.at.x, 1.02, sprout.at.y)), moved = camera.isMoved && toYaw == nil && toZoom == nil
    guard hypot(head.x - told.sprout.x, head.y - told.sprout.y) > 0.5 && (isTalking || told.sprout == .zero) || moved != told.moved
    else { return }
    told = (head, moved)
    delegate?.yardLooked(sprout: head, isMoved: moved)
  }

  // MARK: VoiceOver

  var voice: [UIAccessibilityElement]?
  private func refreshAccessibility() { GardenVoice.refresh(self) }
  @objc private func voiceChanged() { refreshAccessibility() }

  override var isAccessibilityElement: Bool { get { false } set {} }
  override var accessibilityElements: [Any]? {
    get {
      if voice == nil { refreshAccessibility() }
      return voice.map { $0 + (turnButton.isHidden ? [] : [turnButton]) }
    }
    set {}
  }
}

/** CADisplayLink가 마당을 붙잡아 두지 않게 한다 */
private final class GardenTicker {
  private weak var yard: GardenYard?
  init(_ yard: GardenYard) { self.yard = yard }
  @objc func tick(_ link: CADisplayLink) {
    guard let yard else { return link.invalidate() }
    yard.tick(link)
  }
}

/** 땅 위에 칠하는 칸 */
enum GardenCells {
  static let no = UIColor(hex: 0xE5806A)
  static let yes = UIColor(hex: 0xFFF6D2)

  static func geometry(_ cells: Set<Cell>, half: Float, radius: Float, _ color: UIColor, _ opacity: CGFloat) -> SCNGeometry? {
    guard !cells.isEmpty else { return nil }
    let round: [SIMD2<Float>] = (0..<4).flatMap { side in
      (0...5).map { i in
        let a = (Float(side) + Float(i) / 5) * .pi / 2, q = Float(side) * .pi / 2 + .pi / 4
        let c = SIMD2(cos(q) > 0 ? half - radius : radius - half, sin(q) > 0 ? half - radius : radius - half)
        return c + SIMD2(cos(a), sin(a)) * radius
      }
    }
    var points: [SCNVector3] = [], index: [UInt16] = []
    for c in cells {
      let base = UInt16(points.count), mid = SIMD2(Float(c.x) + 0.5, Float(c.z) + 0.5)
      points.append(SCNVector3(mid.x, 0, mid.y))
      for (i, p) in round.enumerated() {
        points.append(SCNVector3(mid.x + p.x, 0, mid.y + p.y))
        index += [base, base + UInt16((i + 1) % round.count) + 1, base + UInt16(i) + 1]
      }
    }
    let g = SCNGeometry(
      sources: [SCNGeometrySource(vertices: points)], elements: [SCNGeometryElement(indices: index, primitiveType: .triangles)])
    g.materials = [GardenPaint.flat(color, opacity: opacity)]
    return g
  }
}
