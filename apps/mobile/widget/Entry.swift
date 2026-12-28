import AppIntents
import WidgetKit

struct Entry: TimelineEntry {
  var date: Date
  /** 없으면 앱을 아직 열지 않았거나 로그아웃한 뒤다 */
  var state: HomeWidgetState?
  var showsTitle = true
  /** 적어 둔 것을 아직 읽지 못한다. 책이 없는 것과 다르다 */
  var isLocked = false

  var isReadToday: Bool { state?.readOn == Entry.day(date) }

  static func now(showsTitle: Bool = true) -> Entry {
    let state = HomeWidgetState.read()
    return Entry(date: Date(), state: state, showsTitle: showsTitle, isLocked: state == nil && HomeWidgetState.isLocked())
  }

  /** 자정이 지나면 오늘 읽은 날의 얼굴과 말이 돌아온다. 읽지 못했으면 잠금이 풀렸을 때쯤 다시 읽는다 */
  static func timeline(showsTitle: Bool) -> Timeline<Entry> {
    var entries = [Entry.now(showsTitle: showsTitle)]
    let now = entries[0].date
    if entries[0].isLocked { return Timeline(entries: entries, policy: .after(now.addingTimeInterval(300))) }
    if entries[0].isReadToday,
      let midnight = Calendar.current.nextDate(after: now, matching: DateComponents(hour: 0, minute: 0), matchingPolicy: .nextTime)
    {
      entries.append(Entry(date: midnight, state: entries[0].state, showsTitle: showsTitle))
    }
    return Timeline(entries: entries, policy: .never)
  }

  private static func day(_ date: Date) -> String {
    let c = Calendar(identifier: .gregorian).dateComponents([.year, .month, .day], from: date)
    return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
  }
}

@available(iOS 17.0, *)
struct WidgetSettings: WidgetConfigurationIntent {
  static let title: LocalizedStringResource = "내 마당"

  @Parameter(title: "책 제목 보이기", default: true)
  var showsTitle: Bool
}

@available(iOS 17.0, *)
struct SettingsProvider: AppIntentTimelineProvider {
  func placeholder(in context: Context) -> Entry { Entry(date: Date()) }
  func snapshot(for settings: WidgetSettings, in context: Context) async -> Entry {
    Entry.now(showsTitle: settings.showsTitle)
  }
  func timeline(for settings: WidgetSettings, in context: Context) async -> Timeline<Entry> {
    Entry.timeline(showsTitle: settings.showsTitle)
  }
}

struct PlainProvider: TimelineProvider {
  func placeholder(in context: Context) -> Entry { Entry(date: Date()) }
  func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) {
    completion(Entry.now())
  }
  func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
    completion(Entry.timeline(showsTitle: true))
  }
}
