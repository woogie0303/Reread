import SceneKit
import simd

/** 보는 자리. 원근이 없어서 화면의 점과 땅의 칸을 곱셈만으로 오간다. */
struct GardenCamera {
  static let front: Float = .pi / 4
  static let pitch: Float = .pi / 6
  /** 거의 옆, 거의 위. 0보다 크니 땅의 밑면은 보이지 않는다 */
  static let low: Float = .pi / 15
  static let high: Float = .pi * 80 / 180

  /** 마당이 놓일 자리: 가운데와, 들어갈 폭과 높이 */
  struct Frame: Equatable {
    var x: Float = 0
    var y: Float = 0
    var width: Float = 300
    var height: Float = 300
  }

  var yaw = front
  var tilt = pitch
  var zoom: Float = 1
  var at = SIMD3<Float>(2.5, 0, 2.5)
  var frame = Frame()
  var land: Float = 5

  var home: SIMD3<Float> { SIMD3(land / 2, 0, land / 2) }
  /** 땅에서 보는 사람 쪽으로 */
  var toward: SIMD3<Float> { SIMD3(sin(yaw) * cos(tilt), sin(tilt), cos(yaw) * cos(tilt)) }
  private var right: SIMD3<Float> { SIMD3(cos(yaw), 0, -sin(yaw)) }
  private var up: SIMD3<Float> { SIMD3(-sin(yaw) * sin(tilt), cos(tilt), -cos(yaw) * sin(tilt)) }
  /** 폭과 높이에 모두 들어가는 크기. 위에서 볼수록 마당이 높아진다 */
  private var base: Float {
    let across = land * Float(2).squareRoot()
    return max(1, min(frame.width / across, frame.height / (across * sin(tilt) + 2.3 * cos(tilt))))
  }
  private var scale: Float { base * zoom }
  private var center: SIMD2<Float> { SIMD2(frame.x, frame.y + 0.45 * cos(tilt) * base) }

  func point(_ p: SIMD3<Float>) -> CGPoint {
    let r = p - at
    return CGPoint(
      x: CGFloat(center.x + simd_dot(r, right) * scale), y: CGFloat(center.y - simd_dot(r, up) * scale))
  }

  /** 화면의 점 아래에 있는 땅 */
  func floor(_ p: CGPoint) -> SIMD2<Float> {
    let d = toward
    let o = at + right * ((Float(p.x) - center.x) / scale) - up * ((Float(p.y) - center.y) / scale)
    let hit = o - d * (o.y / d.y)
    return SIMD2(hit.x, hit.z)
  }

  /** `from`에 있던 땅을 `to`로 옮기며 k배 확대한다. 보는 가운데는 늘 땅 위에 남는다 */
  mutating func slide(by k: Float, from: CGPoint, to: CGPoint) {
    let before = floor(from)
    zoom = simd_clamp(zoom * k, 1, 3)
    let moved = before - floor(to)
    let edge = land * 0.36 * simd_clamp((zoom - 1) / 0.6, 0, 1)
    let low = home - SIMD3(edge, 0, edge), high = home + SIMD3(edge, 0, edge)
    at = simd_clamp(at + SIMD3(moved.x, 0, moved.y), low, high)
  }

  /** 처음 모습에서 벗어났는가 */
  var isMoved: Bool {
    zoom > 1.04 || abs(nearest(yaw, GardenCamera.front)) > 0.06 || abs(tilt - GardenCamera.pitch) > 0.05
  }
  /** 지금 보는 쪽에서 앞모습이 보이는 방향 */
  var facing: Int { ((Int(((yaw - GardenCamera.front) / (.pi / 2)).rounded()) % 4) + 4) % 4 }

  /** 화면 가운데가 마당 자리에 오도록 카메라를 옆으로 옮겨 둔다 */
  func apply(to node: SCNNode, size: CGSize) {
    let w = Float(size.width), h = Float(size.height)
    node.simdPosition = at + toward * 50 + right * ((w / 2 - center.x) / scale) + up * ((center.y - h / 2) / scale)
    node.simdTransform = simd_float4x4(
      SIMD4(right, 0), SIMD4(up, 0), SIMD4(toward, 0), SIMD4(node.simdPosition, 1))
    node.camera?.orthographicScale = Double(h / 2 / scale)
  }
}
