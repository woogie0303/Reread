import SwiftUI
import WidgetKit

@main
struct RereadWidgets: WidgetBundle {
  var body: some Widget { RereadWidget() }
}

/** 읽던 책이 기다리는 마당. 보이는 것은 모두 앱이 적어 둔 것이다(`HomeWidgetState`). */
struct RereadWidget: Widget {
  var body: some WidgetConfiguration {
    configuration
      .configurationDisplayName("내 마당")
      .description("읽던 자리와 마당을 보여줘요")
      .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryRectangular])
      .contentMarginsDisabled()
  }

  /** 제목을 숨기는 설정은 iOS 17부터 있다 */
  private var configuration: some WidgetConfiguration {
    if #available(iOS 17.0, *) {
      return AppIntentConfiguration(kind: HomeWidgetState.kind, intent: WidgetSettings.self, provider: SettingsProvider()) {
        WidgetScene(entry: $0)
      }
    } else {
      return StaticConfiguration(kind: HomeWidgetState.kind, provider: PlainProvider()) { WidgetScene(entry: $0) }
    }
  }
}
