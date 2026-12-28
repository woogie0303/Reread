import SwiftUI
import UIKit

/** 앱이 찍어 둔 그림. 없으면 위젯에 든 첫 마당(책장과 새싹)을 쓴다. */
enum Picture {
  static func yard(_ state: HomeWidgetState?, _ shot: String, _ look: String, happy: Bool, width: CGFloat) -> UIImage? {
    let name = HomeWidgetState.photo(shot, look, happy: happy)
    if let photos = state?.photos, let made = load(HomeWidgetState.folder?.appendingPathComponent(photos).appendingPathComponent(name), width) {
      return made
    }
    return bundled(HomeWidgetState.photo(shot, look, happy: false), width)
  }

  static func cover(_ name: String?, width: CGFloat) -> UIImage? {
    name.flatMap { load(HomeWidgetState.folder?.appendingPathComponent($0), width) }
  }

  static func bundled(_ name: String, _ width: CGFloat) -> UIImage? {
    load(Bundle.main.resourceURL?.appendingPathComponent(name), width)
  }

  /** 위젯이 쓸 수 있는 그림의 넓이에는 한도가 있어서, 보일 크기로 줄여 준다 */
  private static func load(_ url: URL?, _ width: CGFloat) -> UIImage? {
    guard let url, let image = UIImage(contentsOfFile: url.path), image.size.width > 0 else { return nil }
    let pixels = min(width * UIScreen.main.scale, image.size.width)
    let size = CGSize(width: pixels, height: (image.size.height * pixels / image.size.width).rounded())
    return image.preparingThumbnail(of: size) ?? image
  }
}

extension Color {
  init(hex: UInt32) {
    self.init(red: Double(hex >> 16 & 255) / 255, green: Double(hex >> 8 & 255) / 255, blue: Double(hex & 255) / 255)
  }
}
