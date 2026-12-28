import CryptoKit
import ExpoModulesCore
import WidgetKit

struct WidgetBookRecord: Record {
  @Field var id = ""
  @Field var title = ""
  @Field var author = ""
  @Field var page = 0
  /** 표지가 바뀌면 달라지는 글자. `HomeWidgetCover`가 찍어 둔 것과 맞춘다 */
  @Field var look = ""
}

struct WidgetRecord: Record {
  @Field var reader = ""
  @Field var readOn: String?
  @Field var garden = false
  @Field var book: WidgetBookRecord?
  /** 아직 못 받았으면 비어 있다. 그때는 전에 찍은 마당을 그대로 둔다 */
  @Field var size: Int?
  @Field var pieces: [PieceRecord] = []
}

/** 홈 화면 위젯에 보일 것을 공유 폴더에 적고 지운다. */
public class HomeWidgetModule: Module {
  public func definition() -> ModuleDefinition {
    Name("HomeWidget")

    AsyncFunction("save") { (record: WidgetRecord) in HomeWidgetStore.shared.save(record) }
    /** 앱을 켤 때 부른다. 적힌 것이 다른 독자의 것이면 지운다 */
    AsyncFunction("claim") { (reader: String) in HomeWidgetStore.shared.claim(reader) }
    AsyncFunction("clear") { (promise: Promise) in HomeWidgetStore.shared.clear { promise.resolve() } }

    View(HomeWidgetCoverView.self) {
      ViewName("Cover")
      /** 제목이 적힌 것(`cover`)과 글자 없는 것(`art`)을 하나씩 찍는다 */
      AsyncFunction("shoot") { (view: HomeWidgetCoverView, name: String, look: String) in
        guard let data = view.png() else { return }
        HomeWidgetStore.shared.keep(data, as: HomeWidgetStore.file(name, look))
      }
    }
  }
}

/** 화면 밖에 세워 두고 표지를 찍는 틀 */
final class HomeWidgetCoverView: ExpoView {
  func png() -> Data? {
    guard bounds.width > 0, bounds.height > 0 else { return nil }
    layoutIfNeeded()
    let format = UIGraphicsImageRendererFormat()
    format.scale = 3
    format.opaque = false
    return UIGraphicsImageRenderer(bounds: bounds, format: format).pngData { context in layer.render(in: context.cgContext) }
  }
}

/**
 * 공유 폴더. 모든 일이 한 줄로 서서 차례대로 간다 — 로그아웃한 뒤에 앞의 그림이 늦게 적히면
 * 남의 마당이 위젯에 남는다. `turn`이 바뀌었으면 하던 일을 버린다.
 */
final class HomeWidgetStore {
  static let shared = HomeWidgetStore()

  private let queue = DispatchQueue(label: "reread.home-widget", qos: .utility)
  private let lock = NSLock()
  private var turn = 0
  private let files = FileManager.default

  static func file(_ name: String, _ look: String) -> String { "\(name)-\(hash(look)).png" }

  private static func hash(_ text: String) -> String {
    SHA256.hash(data: Data(text.utf8)).prefix(8).map { String(format: "%02x", $0) }.joined()
  }

  private func current() -> Int {
    lock.lock()
    defer { lock.unlock() }
    return turn
  }

  func clear(then done: @escaping () -> Void) {
    lock.lock()
    turn += 1
    lock.unlock()
    queue.async { [self] in
      if let folder = HomeWidgetState.folder, files.fileExists(atPath: folder.path) {
        try? files.removeItem(at: folder)
        reload()
      }
      done()
    }
  }

  func claim(_ reader: String) {
    if let old = HomeWidgetState.read(), old.reader != HomeWidgetStore.hash(reader) { clear {} }
  }

  func keep(_ data: Data, as name: String) {
    let mine = current()
    queue.async { [self] in
      guard mine == current(), let folder = open() else { return }
      try? data.write(to: folder.appendingPathComponent(name), options: .atomic)
    }
  }

  func save(_ record: WidgetRecord) {
    let mine = current()
    queue.async { [self] in
      guard mine == current(), let folder = open() else { return }
      let old = HomeWidgetState.read()
      func has(_ name: String) -> String? { files.fileExists(atPath: folder.appendingPathComponent(name).path) ? name : nil }

      var state = HomeWidgetState(
        reader: HomeWidgetStore.hash(record.reader), readOn: record.readOn,
        book: record.book.map { .init(id: $0.id, title: $0.title, author: $0.author, page: $0.page) },
        garden: record.garden,
        photos: old?.reader == HomeWidgetStore.hash(record.reader) ? old?.photos : nil,
        cover: record.book.flatMap { has(HomeWidgetStore.file("cover", $0.look)) },
        art: record.book.flatMap { has(HomeWidgetStore.file("art", $0.look)) })
      put(state, over: old)

      if record.garden, let size = record.size {
        let pieces = record.pieces.map {
          GardenPiece(id: $0.id, kind: $0.kind, x: $0.x, z: $0.z, turn: (($0.turn % 4) + 4) % 4)
        }
        let name = "yard-" + HomeWidgetStore.hash(HomeWidgetStore.describe(size, pieces))
        if has(name) == nil { shoot(size, pieces, to: folder.appendingPathComponent(name), while: { mine == self.current() }) }
        guard mine == current() else { return }
        if has(name) != nil {
          let before = state
          state.photos = name
          put(state, over: before)
        }
      }
      sweep(folder, keeping: [state.photos, state.cover, state.art, "state.json"].compactMap { $0 })
    }
  }

  /** 그림을 바꾸면 앞의 번호를 올린다 — 같은 마당도 새로 찍는다 */
  private static func describe(_ size: Int, _ pieces: [GardenPiece]) -> String {
    "1:\(size):" + pieces.map { "\($0.kind),\($0.x),\($0.z),\($0.turn)" }.sorted().joined(separator: ";")
  }

  /** 앱이 뒤로 가면 GPU를 쓸 수 없다. 다 찍은 것만 제자리에 둔다 — 다음에 앱을 열면 다시 찍는다 */
  private func shoot(_ size: Int, _ pieces: [GardenPiece], to place: URL, while isWanted: () -> Bool) {
    let rough = place.appendingPathExtension("part")
    try? files.removeItem(at: rough)
    guard isActive(), let photo = GardenPhoto(size: size, pieces: pieces),
      (try? files.createDirectory(at: rough, withIntermediateDirectories: true)) != nil
    else { return }
    for shot in GardenPhoto.Shot.allCases {
      for look in GardenPhoto.Look.allCases {
        for happy in [false, true] {
          let made: Bool = autoreleasepool {
            guard isWanted(), isActive(), let data = photo.shoot(shot, look: look, happy: happy)?.pngData() else { return false }
            let name = HomeWidgetState.photo(shot.rawValue, look.rawValue, happy: happy)
            return (try? data.write(to: rough.appendingPathComponent(name))) != nil && isActive()
          }
          guard made else {
            try? files.removeItem(at: rough)
            return
          }
        }
      }
    }
    try? files.moveItem(at: rough, to: place)
  }

  private func isActive() -> Bool { DispatchQueue.main.sync { UIApplication.shared.applicationState != .background } }

  private func open() -> URL? {
    guard var folder = HomeWidgetState.folder else { return nil }
    if !files.fileExists(atPath: folder.path) {
      try? files.createDirectory(at: folder, withIntermediateDirectories: true)
      var values = URLResourceValues()
      values.isExcludedFromBackup = true
      try? folder.setResourceValues(values)
    }
    return folder
  }

  private func put(_ state: HomeWidgetState, over old: HomeWidgetState?) {
    guard state != old, (try? state.write()) != nil else { return }
    reload()
  }

  private func reload() { WidgetCenter.shared.reloadTimelines(ofKind: HomeWidgetState.kind) }

  private func sweep(_ folder: URL, keeping names: [String]) {
    for name in (try? files.contentsOfDirectory(atPath: folder.path)) ?? [] where !names.contains(name) {
      try? files.removeItem(at: folder.appendingPathComponent(name))
    }
  }
}
