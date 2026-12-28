import Foundation

/** 마당의 칸. 뒤쪽 모서리가 (0, 0)이고 땅은 x와 z가 커지는 쪽으로만 넓어진다. */
struct Cell: Hashable {
  var x: Int
  var z: Int
}

/** 놓인 것 하나. 책장도 같은 모양으로 다룬다. */
struct GardenPiece: Equatable {
  static let shelfId = "shelf"

  var id: String
  var kind: String
  var x: Int
  var z: Int
  /** 0~3, 한 번에 90도 */
  var turn: Int

  var isShelf: Bool { id == GardenPiece.shelfId }
  /** 새싹이 밟고 지나가는 것 */
  var isFlat: Bool { kind == "stones" }
  /** 책장만 두 칸이다. 옆으로 돌리면 앞뒤로 두 칸 */
  static func span(isShelf: Bool, turn: Int) -> (Int, Int) {
    !isShelf ? (1, 1) : turn % 2 == 0 ? (2, 1) : (1, 2)
  }
  /** (x, z)는 덮는 칸 가운데 x와 z가 가장 작은 칸 */
  func cells(x: Int, z: Int, turn: Int) -> [Cell] {
    let (a, b) = GardenPiece.span(isShelf: isShelf, turn: turn)
    return (0..<a).flatMap { i in (0..<b).map { Cell(x: x + i, z: z + $0) } }
  }
  var cells: [Cell] { cells(x: x, z: z, turn: turn) }
  var angle: Float { Float(turn) * .pi / 2 }
  /** 물건이 서는 한가운데 */
  func middle(x: Int, z: Int, turn: Int) -> SIMD2<Float> {
    let (a, b) = GardenPiece.span(isShelf: isShelf, turn: turn)
    let r = Float(turn) * .pi / 2
    let forward: Float = isShelf ? 0.05 : 0
    return SIMD2(Float(x) + Float(a) / 2 + sin(r) * forward, Float(z) + Float(b) / 2 + cos(r) * forward)
  }
  var middle: SIMD2<Float> { middle(x: x, z: z, turn: turn) }
}

/** 무엇이 어느 칸에 있는지와, 새싹이 갈 수 있는 길. 그리는 일은 모른다. */
struct GardenLayout {
  /** 새싹이 갈 수 있는 칸이 이보다 적으면 갇힌 것으로 본다 */
  static let room = 6

  enum Refusal: String {
    case taken
    case trap
  }

  var size = 5
  private(set) var pieces: [String: GardenPiece] = [:]
  private var owner: [Cell: String] = [:]

  mutating func set(_ list: [GardenPiece]) {
    pieces = Dictionary(list.map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a })
    index()
  }

  mutating func move(_ id: String, x: Int, z: Int, turn: Int) {
    pieces[id]?.x = x
    pieces[id]?.z = z
    pieces[id]?.turn = turn
    index()
  }

  private mutating func index() {
    owner.removeAll(keepingCapacity: true)
    for piece in pieces.values { for cell in piece.cells { owner[cell] = piece.id } }
  }

  func contains(_ c: Cell) -> Bool { c.x >= 0 && c.z >= 0 && c.x < size && c.z < size }
  func piece(at c: Cell) -> GardenPiece? { owner[c].flatMap { pieces[$0] } }

  /** 새싹이 못 지나는 칸. `without`은 지금 들고 있는 것이라 없는 것으로 친다. */
  func isSolid(_ c: Cell, without: String? = nil, blocked: Set<Cell> = []) -> Bool {
    guard contains(c), !blocked.contains(c) else { return true }
    guard let piece = piece(at: c), piece.id != without else { return false }
    return !piece.isFlat
  }

  /** 옆 칸으로. 모서리를 스치지 않게, 비스듬히는 양옆이 다 비었을 때만 간다. */
  func next(_ c: Cell, without: String? = nil, blocked: Set<Cell> = []) -> [Cell] {
    func open(_ dx: Int, _ dz: Int) -> Bool {
      !isSolid(Cell(x: c.x + dx, z: c.z + dz), without: without, blocked: blocked)
    }
    var out: [Cell] = []
    for (dx, dz) in [(1, 0), (-1, 0), (0, 1), (0, -1)] where open(dx, dz) {
      out.append(Cell(x: c.x + dx, z: c.z + dz))
    }
    for (dx, dz) in [(1, 1), (1, -1), (-1, 1), (-1, -1)] where open(dx, dz) && open(dx, 0) && open(0, dz) {
      out.append(Cell(x: c.x + dx, z: c.z + dz))
    }
    return out
  }

  /** 가까운 칸부터 넓혀 간다. 값은 그 칸에 닿기 바로 앞 칸. */
  func reach(
    from start: Cell, most: Int = .max, without: String? = nil, blocked: Set<Cell> = []
  ) -> (order: [Cell], before: [Cell: Cell]) {
    var order = [start], before: [Cell: Cell] = [:], seen: Set<Cell> = [start], i = 0
    while i < order.count, order.count < most {
      for c in next(order[i], without: without, blocked: blocked) where seen.insert(c).inserted {
        before[c] = order[i]
        order.append(c)
      }
      i += 1
    }
    return (order, before)
  }

  func hasRoom(_ c: Cell, without: String? = nil, blocked: Set<Cell> = []) -> Bool {
    reach(from: c, most: GardenLayout.room, without: without, blocked: blocked).order.count >= GardenLayout.room
  }

  /** `piece`를 여기에 둘 수 있는가. 제가 지금 덮은 칸은 빈 칸으로 친다. */
  func refusal(_ piece: GardenPiece, x: Int, z: Int, turn: Int, sprout: Cell) -> Refusal? {
    let cells = piece.cells(x: x, z: z, turn: turn)
    for c in cells {
      if !contains(c) { return .taken }
      if let there = owner[c], there != piece.id { return .taken }
    }
    if piece.isFlat { return nil }
    let blocked = Set(cells)
    let starts = blocked.contains(sprout) ? next(sprout, without: piece.id, blocked: blocked) : [sprout]
    return starts.contains { hasRoom($0, without: piece.id, blocked: blocked) } ? nil : .trap
  }

  /** 둘 수 있는 모든 자리(가장 작은 칸) */
  func spots(for piece: GardenPiece, turn: Int, sprout: Cell) -> Set<Cell> {
    var out: Set<Cell> = []
    for x in 0..<size {
      for z in 0..<size where refusal(piece, x: x, z: z, turn: turn, sprout: sprout) == nil {
        out.insert(Cell(x: x, z: z))
      }
    }
    return out
  }

  /** 누른 칸을 덮는 자리 가운데 되는 곳 */
  func spot(covering c: Cell, for piece: GardenPiece, turn: Int, sprout: Cell) -> Result<Cell, RefusalError> {
    var why = Refusal.taken
    for offset in piece.cells(x: 0, z: 0, turn: turn) {
      let x = c.x - offset.x, z = c.z - offset.z
      guard let no = refusal(piece, x: x, z: z, turn: turn, sprout: sprout) else { return .success(Cell(x: x, z: z)) }
      why = no
    }
    return .failure(RefusalError(why: why))
  }

  struct RefusalError: Error { let why: Refusal }

  /** 다음 방향. 책장은 돌리면 덮는 칸이 바뀌어서, 막히면 그다음 방향으로 넘어간다. */
  func turned(_ piece: GardenPiece, sprout: Cell) -> GardenPiece? {
    for step in 1...3 {
      let turn = (piece.turn + step) % 4
      for c in piece.cells {
        guard case .success(let spot) = self.spot(covering: c, for: piece, turn: turn, sprout: sprout) else { continue }
        var next = piece
        next.x = spot.x
        next.z = spot.z
        next.turn = turn
        /** 반 바퀴는 제자리에서 돈다 */
        if step == 2, next.x != piece.x || next.z != piece.z { continue }
        return next
      }
    }
    return nil
  }
}
