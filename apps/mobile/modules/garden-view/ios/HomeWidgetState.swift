import Foundation

/**
 * 앱이 위젯에 남기는 것. 앱과 위젯이 함께 쓰는 파일이다(`plugins/with-home-widget.js`가 위젯에도 넣는다).
 *
 * 위젯은 서버에 묻지 않고 로그인 정보도 모른다. 앱이 공유 폴더에 적어 둔 이것과 그림만 읽는다.
 */
struct HomeWidgetState: Codable, Equatable {
  struct Book: Codable, Equatable {
    var id: String
    var title: String
    var author: String
    var page: Int
  }

  /** 누구의 것인지 견주기만 하는 값. 독자 번호 그대로는 적지 않는다 */
  var reader: String
  /** 마지막으로 읽은 날(YYYY-MM-DD). 오늘이면 새싹이 웃는다 */
  var readOn: String?
  var book: Book?
  /** 서버가 마당을 켰는가. 꺼졌으면 책만 보인다 */
  var garden: Bool
  /** 마당 그림이 든 폴더 */
  var photos: String?
  /** 표지 그림. `art`는 제목을 숨길 때 쓰는, 글자 없는 그림 표지 */
  var cover: String?
  var art: String?

  static let kind = "RereadWidget"
  private static let file = "state.json"

  /** 앱과 위젯은 `group.<앱의 bundle id>`를 함께 쓴다. 개발용 bundle id로 지어도 맞는다 */
  static let folder: URL? = {
    guard var id = Bundle.main.bundleIdentifier else { return nil }
    if Bundle.main.bundleURL.pathExtension == "appex" { id = id.split(separator: ".").dropLast().joined(separator: ".") }
    return FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: "group." + id)?
      .appendingPathComponent("widget", isDirectory: true)
  }()

  static func read() -> HomeWidgetState? {
    guard let url = folder?.appendingPathComponent(file), let data = try? Data(contentsOf: url) else { return nil }
    return try? JSONDecoder().decode(HomeWidgetState.self, from: data)
  }

  /** 적어 둔 것이 있는데 읽지 못하는가. 아이폰을 다시 켜고 잠금을 처음 풀기 전에는 파일이 잠겨 있다 */
  static func isLocked() -> Bool {
    guard let url = folder?.appendingPathComponent(file) else { return false }
    do {
      _ = try Data(contentsOf: url)
      return false
    } catch CocoaError.fileReadNoSuchFile, CocoaError.fileNoSuchFile {
      return false
    } catch {
      return true
    }
  }

  func write() throws {
    guard let folder = HomeWidgetState.folder else { return }
    try JSONEncoder().encode(self).write(to: folder.appendingPathComponent(HomeWidgetState.file), options: .atomic)
  }

  static func photo(_ shot: String, _ look: String, happy: Bool) -> String { "\(shot)-\(look)\(happy ? "-happy" : "").png" }
}
