import ExpoModulesCore

struct PieceRecord: Record {
  @Field var id = ""
  @Field var kind = ""
  @Field var x = 0
  @Field var z = 0
  @Field var turn = 0
}

struct InsetsRecord: Record {
  @Field var top = 0.0
  @Field var bottom = 0.0
}

/** 홈의 마당. JS는 무엇이 어느 칸에 있는지만 주고, 여기서는 손짓의 결과만 돌려준다. */
public class GardenViewModule: Module {
  public func definition() -> ModuleDefinition {
    Name("GardenView")

    View(GardenExpoView.self) {
      Events("onPress", "onPlace", "onRefuse", "onMove", "onHold", "onTouch", "onLook")

      Prop("size") { (view: GardenExpoView, size: Int) in view.size = size }
      Prop("pieces") { (view: GardenExpoView, pieces: [PieceRecord]) in
        view.pieces = pieces.map {
          GardenPiece(id: $0.id, kind: $0.kind, x: $0.x, z: $0.z, turn: (($0.turn % 4) + 4) % 4)
        }
      }
      Prop("insets") { (view: GardenExpoView, insets: InsetsRecord) in
        view.yard.insets = UIEdgeInsets(top: insets.top, left: 0, bottom: insets.bottom, right: 0)
      }
      Prop("editing") { (view: GardenExpoView, on: Bool) in view.yard.isEditing = on }
      Prop("choice") { (view: GardenExpoView, kind: String?) in view.yard.choice = kind }
      Prop("liftable") { (view: GardenExpoView, on: Bool) in view.yard.canLift = on }
      Prop("talking") { (view: GardenExpoView, on: Bool) in view.yard.isTalking = on }
      Prop("asleep") { (view: GardenExpoView, on: Bool) in view.yard.isAsleep = on }
      Prop("still") { (view: GardenExpoView, on: Bool) in view.yard.isStill = on }
      Prop("paused") { (view: GardenExpoView, on: Bool) in view.yard.isPaused = on }
      Prop("names") { (view: GardenExpoView, names: [String: String]) in view.yard.names = names }
      Prop("sky") { (view: GardenExpoView, colors: [UIColor]) in view.yard.sky = colors }

      OnViewDidUpdateProps { $0.apply() }

      AsyncFunction("cheer") { (view: GardenExpoView) in view.yard.cheer() }
      AsyncFunction("comeBack") { (view: GardenExpoView) in view.yard.comeBack() }
    }
  }
}

final class GardenExpoView: ExpoView, GardenYardDelegate {
  let yard = GardenYard()
  var size = 5
  var pieces: [GardenPiece] = []
  private var applied: (Int, [GardenPiece])?

  let onPress = EventDispatcher()
  let onPlace = EventDispatcher()
  let onRefuse = EventDispatcher()
  let onMove = EventDispatcher()
  let onHold = EventDispatcher()
  let onTouch = EventDispatcher()
  let onLook = EventDispatcher()

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    clipsToBounds = true
    yard.delegate = self
    addSubview(yard)
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    yard.frame = bounds
  }

  func apply() {
    guard !pieces.isEmpty, applied?.0 != size || applied?.1 != pieces else { return }
    applied = (size, pieces)
    yard.set(size: size, pieces: pieces)
  }

  func yardTapped(_ what: String, id: String?, at x: CGFloat) {
    onPress(["what": what, "id": id as Any, "x": x])
  }
  func yardPlaced(x: Int, z: Int, turn: Int) { onPlace(["x": x, "z": z, "turn": turn]) }
  func yardRefused(_ why: String) { onRefuse(["why": why]) }
  func yardMoved(_ p: GardenPiece) { onMove(["id": p.id, "x": p.x, "z": p.z, "turn": p.turn]) }
  func yardHolding(_ id: String?) { onHold(["id": id as Any]) }
  func yardTouched() { onTouch() }
  func yardLooked(sprout: CGPoint, isMoved: Bool) { onLook(["x": sprout.x, "y": sprout.y, "moved": isMoved]) }
}
