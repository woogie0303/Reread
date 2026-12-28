import ExpoModulesCore
import UIKit

/// 앱의 첫 화면이 만들어질 때 멈춘 시작 그림을 뛰는 그림으로 바꾼다.
///
/// 걷는 일은 하지 않는다. expo-splash-screen이 덮어 둔 화면 안에 들어가 있어서, JS가
/// `SplashScreen.hideAsync()`를 부르면 뛰던 중이라도 그 화면과 함께 사라진다.
public class LaunchHopSubscriber: ExpoAppDelegateSubscriber {
  public func customizeRootView(_ rootView: UIView) {
    // expo-splash-screen도 이 순간에 화면을 덮는다. 누가 먼저 불리든 덮인 다음에 찾는다
    DispatchQueue.main.async { [weak rootView] in
      guard let rootView, !UIAccessibility.isReduceMotionEnabled,
        let still = Self.stillImage(in: rootView), let cover = still.superview,
        let hop = LaunchHopView.make()
      else { return }  // 하나라도 없으면 멈춘 그림으로 남는다

      hop.translatesAutoresizingMaskIntoConstraints = false
      cover.addSubview(hop)
      NSLayoutConstraint.activate([
        hop.centerXAnchor.constraint(equalTo: still.centerXAnchor),
        hop.centerYAnchor.constraint(equalTo: still.centerYAnchor),
        hop.widthAnchor.constraint(equalToConstant: LaunchHopView.board),
        hop.heightAnchor.constraint(equalToConstant: LaunchHopView.board),
      ])
      still.isHidden = true
      hop.start()
    }
  }

  /// 시작 화면(SplashScreen.storyboard)의 그림. 크기까지 같아야 우리 그림이다
  private static func stillImage(in view: UIView) -> UIImageView? {
    let board = CGSize(width: LaunchHopView.board, height: LaunchHopView.board)
    if let image = view as? UIImageView, image.image?.size == board { return image }
    for child in view.subviews {
      if let found = stillImage(in: child) { return found }
    }
    return nil
  }
}
