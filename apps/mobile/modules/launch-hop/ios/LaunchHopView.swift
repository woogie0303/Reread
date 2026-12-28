import UIKit

/// 새싹이 'Reread'의 글자를 하나씩 밟고 d까지 갔다가 돌아온다.
///
/// 한 바퀴를 미리 셈해 Core Animation에 넘긴다. JS를 읽느라 메인 스레드가 바빠도 끊기지 않는다.
/// 첫 모습은 멈춘 시작 그림(`assets/images/icons/splash-icon.png`)과 화소까지 같다. 그 그림은
/// 여기의 두 그림(launch-letters, launch-sprout)을 겹친 것이라, 하나를 바꾸면 셋을 함께 바꾼다.
final class LaunchHopView: UIView {
  /// 시작 그림의 크기. `app.json`의 imageWidth와 같다
  static let board: CGFloat = 200

  /// 글자마다 그림에서 차지하는 칸(left~right)과 새싹의 발이 닿는 자리(foot)
  private struct Letter {
    let left, right: CGFloat
    let foot: CGPoint
  }

  private static let letters = [
    Letter(left: 26, right: 55, foot: CGPoint(x: 40, y: 85)),
    Letter(left: 55, right: 81, foot: CGPoint(x: 66.9, y: 92.6)),
    Letter(left: 81, right: 97, foot: CGPoint(x: 88.1, y: 92.6)),
    Letter(left: 97, right: 122, foot: CGPoint(x: 109.4, y: 92.6)),
    Letter(left: 122, right: 147, foot: CGPoint(x: 134.5, y: 92.6)),
    Letter(left: 147, right: 174, foot: CGPoint(x: 168.9, y: 84.8)),
  ]
  /// 밟힌 글자는 밑줄을 붙박고 눌린다
  private static let baseline: CGFloat = 116.35
  private static let sproutSize: CGFloat = 36

  // 시간은 모두 밀리초다
  private static let hop = 300.0
  private static let rest = 70.0
  /// 양 끝(R, d)에서 더 쉬는 시간
  private static let end = 650.0
  /// 뛰기 전에 웅크리는 시간
  private static let crouch = 60.0
  private static let height = 30.0
  /// 밟는 차례
  private static let order = [0, 1, 2, 3, 4, 5, 4, 3, 2, 1]
  private static let lap = Double(order.count) * (hop + rest) + 2 * end
  /// 멈춘 그림처럼 R 위에 가만히 선 순간. 여기서 이어서 곧 뛴다
  private static let begin = end + rest - 300

  private let letterLayers: [CALayer]
  private let sprout = CALayer()

  /// 그림을 찾지 못하면 nil
  static func make() -> LaunchHopView? {
    guard let letters = image("launch-letters"), let body = image("launch-sprout")
    else { return nil }
    return LaunchHopView(letters: letters, body: body)
  }

  private init(letters: CGImage, body: CGImage) {
    letterLayers = Self.letters.map { letter in
      let layer = CALayer()
      layer.contents = letters
      layer.contentsRect = CGRect(
        x: letter.left / Self.board, y: 0,
        width: (letter.right - letter.left) / Self.board, height: 1)
      layer.anchorPoint = CGPoint(x: 0.5, y: Self.baseline / Self.board)
      layer.frame = CGRect(
        x: letter.left, y: 0, width: letter.right - letter.left, height: Self.board)
      return layer
    }
    super.init(frame: CGRect(x: 0, y: 0, width: Self.board, height: Self.board))

    sprout.contents = body
    sprout.anchorPoint = CGPoint(x: 0.5, y: 1)
    sprout.bounds = CGRect(x: 0, y: 0, width: Self.sproutSize, height: Self.sproutSize)
    sprout.position = Self.letters[0].foot
    letterLayers.forEach(layer.addSublayer)
    layer.addSublayer(sprout)

    isUserInteractionEnabled = false
    accessibilityElementsHidden = true
  }

  required init?(coder: NSCoder) { fatalError("코드로만 만든다") }

  func start() {
    let steps = Int(Self.lap / 1000 * 120)
    let poses = (0...steps).map { Self.pose(at: Self.lap * Double($0) / Double(steps)) }

    sprout.add(
      Self.loop("transform", poses.map { NSValue(caTransform3D: $0.sprout) }), forKey: "hop")
    for (index, letter) in letterLayers.enumerated() {
      let scales = poses.map { NSNumber(value: $0.pressed == index ? 1 - 0.09 * $0.land : 1) }
      letter.add(Self.loop("transform.scale.y", scales), forKey: "press")
    }
  }

  private static func image(_ name: String) -> CGImage? {
    guard let url = Bundle(for: LaunchHopView.self).url(forResource: "LaunchHop", withExtension: "bundle")
    else { return nil }
    return UIImage(named: name, in: Bundle(url: url), compatibleWith: nil)?.cgImage
  }

  private static func loop(_ keyPath: String, _ values: [Any]) -> CAKeyframeAnimation {
    let animation = CAKeyframeAnimation(keyPath: keyPath)
    animation.values = values
    animation.duration = lap / 1000
    animation.timeOffset = begin / 1000
    animation.repeatCount = .infinity
    // 켜는 중에 나갔다 돌아와도 굳지 않는다
    animation.isRemovedOnCompletion = false
    return animation
  }

  /// 땅에 닿은 뒤의 눌림. 1에서 0으로 줄어드는 물결이다
  private static func squash(_ ms: Double) -> Double {
    ms > 240 ? 0 : exp(-ms / 70) * cos(ms / 38)
  }

  private static func pose(at time: Double) -> (sprout: CATransform3D, pressed: Int, land: Double) {
    var ms = time.truncatingRemainder(dividingBy: lap)
    var step = 0
    var wait = rest + end
    while ms >= wait + hop, step < order.count - 1 {
      ms -= wait + hop
      step += 1
      wait = rest + (order[step] == 0 || order[step] == 5 ? end : 0)
    }
    let start = letters[0].foot
    let from = letters[order[step]].foot
    let to = letters[order[(step + 1) % order.count]].foot
    let land = squash(ms)

    var x = Double(from.x - start.x)
    var y = Double(from.y - start.y)
    var scaleX = 1.0
    var scaleY = 1.0
    var tilt = 0.0
    if ms < wait {
      let bend = max(0, (ms - wait + crouch) / crouch) * 0.13
      scaleX = 1 + 0.16 * land + 0.8 * bend
      scaleY = 1 - 0.2 * land - bend
    } else {
      let k = (ms - wait) / hop
      let speed = abs(1 - 2 * k)
      x += Double(to.x - from.x) * k
      y += Double(to.y - from.y) * k - height * 4 * k * (1 - k)
      scaleX = 1 - 0.08 * speed
      scaleY = 1 + 0.12 * speed
      tilt = (to.x > from.x ? 7 : -7) * sin(.pi * k) * .pi / 180
    }
    var transform = CATransform3DMakeTranslation(CGFloat(x), CGFloat(y), 0)
    transform = CATransform3DRotate(transform, CGFloat(tilt), 0, 0, 1)
    transform = CATransform3DScale(transform, CGFloat(scaleX), CGFloat(scaleY), 1)
    return (transform, order[step], land)
  }
}
