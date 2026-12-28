import SceneKit
import UIKit

/**
 * 끌 수 없는 사람을 위한 길. 마당·새싹·물건이 하나씩 읽히고, 물건마다 옮기기와 돌리기가 동작으로 붙는다.
 * 상점에서 물건을 고르면 놓을 수 있는 칸이 하나씩 읽히고, 두 번 누르면 거기에 놓인다.
 */
enum GardenVoice {
  static func refresh(_ yard: GardenYard) {
    guard UIAccessibility.isVoiceOverRunning || UIAccessibility.isSwitchControlRunning else {
      yard.voice = nil
      return
    }
    yard.voice = elements(yard)
  }

  private static func elements(_ yard: GardenYard) -> [UIAccessibilityElement] {
    let ground = Spot(yard) { $0.bounds.inset(by: $0.insets) }
    ground.accessibilityLabel = "마당"
    ground.accessibilityValue = yard.layout.pieces.count > 1 ? "물건 \(yard.layout.pieces.count - 1)개" : "책장과 새싹만 있어요"
    ground.accessibilityCustomActions = [
      action("왼쪽으로 돌려 보기", yard) { $0.nudge(yaw: 0.52) },
      action("오른쪽으로 돌려 보기", yard) { $0.nudge(yaw: -0.52) },
      action("위에서 보기", yard) { $0.nudge(tilt: 0.35) },
      action("옆에서 보기", yard) { $0.nudge(tilt: -0.35) },
      action("확대", yard) { $0.nudge(zoom: 1.4) },
      action("축소", yard) { $0.nudge(zoom: 1 / 1.4) },
      action("처음 모습으로", yard) { $0.comeBack() },
    ]

    if let choice = yard.choice {
      let piece = GardenPiece(id: "", kind: choice, x: 0, z: 0, turn: 0)
      let spots = yard.layout.spots(for: piece, turn: 0, sprout: yard.sprout.cell).sorted { ($0.z, $0.x) < ($1.z, $1.x) }
      return [ground] + spots.map { c in
        let e = Spot(yard) { square($0, SIMD3(Float(c.x) + 0.5, 0, Float(c.z) + 0.5), 0) }
        e.accessibilityLabel = "빈 칸, \(where_(c))"
        e.accessibilityHint = "두 번 누르면 여기에 놓아요"
        e.accessibilityTraits = .button
        e.act = { [weak yard] in yard?.place(at: c) }
        return e
      }
    }

    let sprout = Spot(yard) { square($0, SIMD3($0.sprout.at.x, 0, $0.sprout.at.y), 0.9) }
    sprout.accessibilityLabel = yard.isAsleep ? "자고 있는 새싹" : "새싹"
    sprout.accessibilityTraits = .button
    if !yard.isEditing { sprout.act = { [weak yard] in yard?.report("sprout", id: nil) } }

    let pieces = yard.layout.pieces.values
      /** 홈에서는 물건을 하나씩 읽지 않는다 — 스무 개를 넘겨야 탭 막대에 닿는다. 옮기는 일은 상점에서 한다. */
      .filter { GardenModels.shared.has($0.kind) && ($0.isShelf || yard.isEditing) }
      .sorted { ($0.isShelf ? 0 : 1, $0.z, $0.x) < ($1.isShelf ? 0 : 1, $1.z, $1.x) }
      .map { piece in
        let id = piece.id
        let e = Spot(yard) { yard in
          guard let m = yard.layout.pieces[id]?.middle else { return .zero }
          return square(yard, SIMD3(m.x, 0, m.y), 0.8)
        }
        e.accessibilityLabel = yard.names[piece.kind] ?? (piece.isShelf ? "책장" : "물건")
        e.accessibilityValue = where_(Cell(x: piece.x, z: piece.z))
        if piece.isShelf, !yard.isEditing { e.accessibilityTraits = .button }
        if piece.isShelf, !yard.isEditing { e.act = { [weak yard] in yard?.report("shelf", id: id) } }
        guard yard.canLift else { return e }
        /** 막힌 칸은 건너뛰어 그쪽의 다음 빈자리로 간다 */
        func go(_ name: String, _ dx: Int, _ dz: Int) -> UIAccessibilityCustomAction {
          action(name, yard) { yard in
            guard let p = yard.layout.pieces[id] else { return false }
            for step in 1..<max(2, yard.layout.size) {
              let c = Cell(x: p.x + dx * step, z: p.z + dz * step)
              guard yard.layout.contains(c) else { break }
              if yard.layout.refusal(p, x: c.x, z: c.z, turn: p.turn, sprout: yard.sprout.cell) == nil {
                _ = yard.move(id, to: c)
                say("\(where_(c))으로 옮겼어요")
                return true
              }
            }
            say("그쪽에는 자리가 없어요")
            return false
          }
        }
        e.accessibilityCustomActions = [
          go("오른쪽으로 옮기기", 1, 0), go("왼쪽으로 옮기기", -1, 0), go("앞으로 옮기기", 0, 1), go("뒤로 옮기기", 0, -1),
          action("돌리기", yard) { yard in
            let ok = yard.turn(id)
            say(ok ? "돌렸어요" : "돌릴 자리가 없어요")
            return ok
          },
        ]
        return e
      }
    return [ground, sprout] + pieces
  }

  private static func where_(_ c: Cell) -> String { "뒤에서 \(c.z + 1)번째 줄, 왼쪽에서 \(c.x + 1)번째 칸" }

  private static func say(_ text: String) {
    /** 동작의 이름을 다 읽은 뒤에 말한다 */
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) {
      UIAccessibility.post(notification: .announcement, argument: text)
    }
  }

  private static func square(_ yard: GardenYard, _ at: SIMD3<Float>, _ height: Float) -> CGRect {
    let a = yard.camera.point(at), b = yard.camera.point(at + SIMD3(0, height, 0)), side: CGFloat = 44
    return CGRect(x: a.x - side / 2, y: min(a.y, b.y) - 8, width: side, height: max(side, abs(a.y - b.y) + 20))
  }

  private static func action(_ name: String, _ yard: GardenYard, _ run: @escaping (GardenYard) -> Void)
    -> UIAccessibilityCustomAction
  { action(name, yard) { run($0); return true } }

  private static func action(_ name: String, _ yard: GardenYard, _ run: @escaping (GardenYard) -> Bool)
    -> UIAccessibilityCustomAction
  {
    UIAccessibilityCustomAction(name: name) { [weak yard] _ in yard.map(run) ?? false }
  }

  /** 마당이 돌면 자리도 따라 바뀐다 */
  private final class Spot: UIAccessibilityElement {
    private weak var yard: GardenYard?
    private let area: (GardenYard) -> CGRect
    var act: (() -> Void)?

    init(_ yard: GardenYard, _ area: @escaping (GardenYard) -> CGRect) {
      self.yard = yard
      self.area = area
      super.init(accessibilityContainer: yard)
    }
    override var accessibilityFrame: CGRect {
      get { yard.map { UIAccessibility.convertToScreenCoordinates(area($0).intersection($0.bounds), in: $0) } ?? .zero }
      set {}
    }
    override func accessibilityActivate() -> Bool {
      /** 아니라고 답하면 iOS가 그 자리를 대신 눌러 상점이 닫힌다 */
      act?()
      return true
    }
  }
}
