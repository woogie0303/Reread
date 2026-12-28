import UIKit
import UIKit.UIGestureRecognizerSubclass

protocol GardenTouchesDelegate: AnyObject {
  func touchesDown(_ points: [CGPoint])
  func touchesMoved(_ points: [CGPoint], from old: [CGPoint], dt: Double)
  func touchesTapped(_ point: CGPoint)
  func touchesHeld(_ point: CGPoint) -> Bool
  func touchesCarried(_ point: CGPoint)
  func touchesDropped(cancelled: Bool)
  func touchesEnded(resting: Bool)
}

/**
 * 마당 위의 손짓을 한곳에서 가른다. 한 손가락으로 끌기는 돌리기, 두 손가락은 확대와 옮기기,
 * 0.4초 누르면 들기. 손이 닿는 순간 시작한 것으로 해서 화면 밀기가 가져가지 못한다.
 */
final class GardenTouches: UIGestureRecognizer {
  static let hold = 0.4
  static let slop: CGFloat = 7

  weak var garden: GardenTouchesDelegate?
  private var fingers: [UITouch] = []
  private var last: [CGPoint] = []
  private var start = CGPoint.zero
  private var time: TimeInterval = 0
  private var isMoved = false
  /** 물건을 든 손가락 */
  private var carrier: UITouch?
  private var press: DispatchWorkItem?

  private var points: [CGPoint] { fingers.map { $0.location(in: view) } }

  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) {
    let first = fingers.isEmpty
    fingers += touches.filter { fingers.count < 2 && !fingers.contains($0) }.prefix(2 - min(2, fingers.count))
    for t in touches where !fingers.contains(t) { ignore(t, for: event) }
    if first { state = .began }
    if carrier != nil { return }
    press?.cancel()
    last = points
    garden?.touchesDown(last)
    guard fingers.count == 1 else {
      isMoved = true
      return
    }
    start = last[0]
    isMoved = false
    let finger = fingers[0], at = start
    let work = DispatchWorkItem { [weak self] in
      guard let self, self.fingers == [finger], !self.isMoved, self.garden?.touchesHeld(at) == true else { return }
      self.isMoved = true
      self.carrier = finger
    }
    press = work
    DispatchQueue.main.asyncAfter(deadline: .now() + GardenTouches.hold, execute: work)
  }

  override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent) {
    if let carrier {
      if touches.contains(carrier) { garden?.touchesCarried(carrier.location(in: view)) }
      return
    }
    let now = points
    guard !now.isEmpty else { return }
    if !isMoved {
      guard hypot(now[0].x - start.x, now[0].y - start.y) >= GardenTouches.slop else { return }
      isMoved = true
      press?.cancel()
    }
    state = .changed
    if now.count == last.count { garden?.touchesMoved(now, from: last, dt: event.timestamp - time) }
    last = now
    time = event.timestamp
  }

  override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent) { lift(touches, event, cancelled: false) }
  override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent) { lift(touches, event, cancelled: true) }

  private func lift(_ touches: Set<UITouch>, _ event: UIEvent, cancelled: Bool) {
    press?.cancel()
    let was = fingers.count
    fingers.removeAll(where: touches.contains)
    last = points
    if let held = carrier, touches.contains(held) {
      carrier = nil
      garden?.touchesDropped(cancelled: cancelled)
    } else if carrier == nil, was > 0 {
      if !isMoved, !cancelled { garden?.touchesTapped(start) }
      garden?.touchesEnded(resting: cancelled || was > 1 || event.timestamp - time > 0.06)
    }
    if fingers.isEmpty { state = cancelled ? .cancelled : .ended }
  }

  override func reset() {
    press?.cancel()
    if carrier != nil { garden?.touchesDropped(cancelled: true) }
    carrier = nil
    fingers = []
    last = []
  }
}
