import SwiftUI
import WidgetKit

struct WidgetScene: View {
  let entry: Entry
  @Environment(\.widgetFamily) private var family
  @Environment(\.widgetRenderingMode) private var mode
  @Environment(\.colorScheme) private var scheme

  private var state: HomeWidgetState? { entry.state }
  private var book: HomeWidgetState.Book? { state?.book }
  /** iOS가 색을 지운다 — 밝기만으로 나뉘는 그림을 쓴다 */
  private var isMono: Bool { mode != .fullColor }
  private var isDark: Bool { scheme == .dark }
  private var look: String { isMono ? "mono" : isDark ? "night" : "day" }
  /** 마당을 끈 서버에서는 책만 보인다. 아직 아무것도 모르면 첫 마당 */
  private var hasYard: Bool { state?.garden ?? true }

  private var line: String {
    guard let book else { return entry.isLocked ? "Reread 열기" : "읽을 책 고르기" }
    let place = book.page > 0 ? "\(book.page)쪽" : "첫 쪽"
    return entry.isReadToday && book.page > 0 ? "\(place)까지 읽었어요" : "\(place)에서 기다려요"
  }
  private var title: String? { entry.showsTitle ? book?.title : nil }

  private var lineColor: Color { isMono ? .primary : isDark ? Color(hex: 0xC4DDAA) : Color(hex: 0x3E7240) }
  private var ink: Color { isMono ? .primary : isDark ? Color(hex: 0xF4EFE4) : Color(hex: 0x1C1915) }
  private var quiet: Color { isMono ? .secondary : isDark ? Color(hex: 0xCFCBC2) : Color(hex: 0x5F584E) }

  var body: some View {
    content
      .dynamicTypeSize(...DynamicTypeSize.xLarge)
      .widgetURL(URL(string: book.map { "reread://book/\($0.id)?from=widget" } ?? "reread://"))
      .accessibilityElement(children: .ignore)
      .accessibilityLabel([line, family == .accessoryRectangular ? nil : title].compactMap { $0 }.joined(separator: ", "))
      .accessibilityAddTraits(.isButton)
  }

  @ViewBuilder private var content: some View {
    switch family {
    case .accessoryRectangular: lock.background(for: .clear)
    case .systemMedium: medium.background(for: sky)
    case .systemLarge: large.background(for: sky)
    default: small.background(for: sky)
    }
  }

  private var sky: LinearGradient {
    let colors: [UInt32] = isDark ? [0x1D2439, 0x2A3A50] : hasYard ? [0xF1F3E6, 0xDEEBCB] : [0xFDFBF7, 0xF6F0E4]
    return LinearGradient(colors: colors.map { Color(hex: $0) }, startPoint: .top, endPoint: .bottom)
  }

  // MARK: 크기마다

  @ViewBuilder private var small: some View {
    if hasYard {
      GeometryReader { room in
        yard("near", room.size.width).scaledToFill().frame(width: room.size.width, height: room.size.height)
      }
    } else {
      VStack(alignment: .leading, spacing: 9) {
        cover(62)
        lineText.lineLimit(2)
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
      .padding(16)
    }
  }

  private var medium: some View {
    GeometryReader { room in
      ZStack(alignment: .topLeading) {
        if hasYard {
          yard("full", room.size.width * 0.66)
            .frame(width: room.size.width * 0.66)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .trailing)
            .offset(x: 6, y: 3)
        } else {
          cover(82).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .trailing).padding(.trailing, 24)
        }
        VStack(alignment: .leading, spacing: 5) {
          lineText.lineLimit(2)
          /** 마당의 왼쪽 모서리 앞에서 줄을 바꾼다. 작은 아이폰의 낮은 위젯은 글자도 조금 작다 */
          if hasYard {
            let width = room.size.width * 0.38 - 18
            titleText(Self.sizeFitting(title ?? "", width, most: room.size.height < 156 ? 17 : 19)).lineLimit(3)
              .frame(width: width, alignment: .leading)
          } else {
            titleText(19).lineLimit(3)
          }
        }
        .frame(width: room.size.width * (hasYard ? 0.42 : 0.58), alignment: .leading)
        .padding(18)
      }
    }
  }

  @ViewBuilder private var large: some View {
    if hasYard {
      GeometryReader { room in
        ZStack(alignment: .bottom) {
          yard("full", room.size.width)
            .frame(width: room.size.width)
            .frame(maxHeight: .infinity, alignment: .top)
          card.padding(12)
        }
      }
    } else {
      VStack(alignment: .leading, spacing: 18) {
        cover(132)
        words
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
      .padding(24)
    }
  }

  private var card: some View {
    HStack(spacing: 14) {
      cover(48)
      words
      Spacer(minLength: 0)
    }
    .padding(.horizontal, 14)
    .frame(height: 98)
    .background(
      RoundedRectangle(cornerRadius: 18, style: .continuous)
        .fill(isMono ? Color.white.opacity(0.12) : isDark ? Color(hex: 0x1F2639) : Color(hex: 0xFFFEFA)))
  }

  private var words: some View {
    VStack(alignment: .leading, spacing: 2) {
      titleText(19).lineLimit(2)
      if title != nil, let author = book?.author, !author.isEmpty {
        Text(author).font(.system(size: 12)).foregroundColor(quiet).lineLimit(1).privacySensitive()
      }
      lineText.lineLimit(1).padding(.top, title == nil ? 0 : 4)
    }
  }

  /** 잠긴 화면은 남도 본다 — 책 제목은 적지 않는다 */
  private var lock: some View {
    HStack(spacing: 9) {
      if hasYard, let image = Picture.bundled("sprout\(entry.isReadToday ? "-happy" : "").png", 38) {
        Image(uiImage: image).resizable().scaledToFit().frame(width: 38)
      }
      Text(line).font(.system(size: 16, weight: .semibold)).lineLimit(2).minimumScaleFactor(0.8)
      Spacer(minLength: 0)
    }
    .frame(maxHeight: .infinity)
  }

  // MARK: 조각

  private var lineText: some View {
    Text(line).font(.system(size: 15, weight: .semibold)).foregroundColor(lineColor).minimumScaleFactor(0.8)
      .fixedSize(horizontal: false, vertical: true)
  }

  @ViewBuilder private func titleText(_ size: CGFloat) -> some View {
    if let title {
      Text(title).font(Self.titleFont(title, size)).foregroundColor(ink).minimumScaleFactor(0.8).privacySensitive()
    }
  }

  /** 가장 긴 영어 낱말이 줄 중간에서 끊기지 않는 크기. 한글은 글자 사이에서도 줄이 바뀐다 */
  private static func sizeFitting(_ title: String, _ width: CGFloat, most: CGFloat) -> CGFloat {
    let words = title.split(whereSeparator: { !$0.isLetter && $0 != "'" && $0 != "’" })
    let longest = words.filter { $0.range(of: "\\p{Hangul}", options: .regularExpression) == nil }.map(\.count).max() ?? 0
    return longest == 0 ? most : max(12, min(most, width / (CGFloat(longest) * 0.58)))
  }

  /** 책에서 온 영어만 세리프로 쓴다 */
  private static func titleFont(_ title: String, _ size: CGFloat) -> Font {
    title.range(of: "\\p{Hangul}", options: .regularExpression) != nil
      ? .system(size: size - 2, weight: .semibold) : .custom("IowanOldStyle-Bold", fixedSize: size)
  }

  @ViewBuilder private func yard(_ shot: String, _ width: CGFloat) -> some View {
    if let image = Picture.yard(state, shot, look, happy: entry.isReadToday, width: width) {
      Image(uiImage: image).resizable().aspectRatio(contentMode: .fit)
    }
  }

  /** 표지. 제목을 숨기면 글자 없는 그림 표지로 바뀐다 */
  @ViewBuilder private func cover(_ width: CGFloat) -> some View {
    let size = CGSize(width: width, height: width * 1.54), shape = RoundedRectangle(cornerRadius: width * 0.1, style: .continuous)
    if book == nil {
      shape.strokeBorder(lineColor.opacity(0.5), style: StrokeStyle(lineWidth: 1.5, dash: [5, 4]))
        .overlay(Image(systemName: "plus").font(.system(size: width * 0.34, weight: .medium)).foregroundColor(lineColor))
        .frame(width: size.width, height: size.height)
    } else if let image = Picture.cover(entry.showsTitle ? state?.cover : state?.art, width: width) {
      Image(uiImage: image).resizable().desaturatedWhenTinted().scaledToFill()
        .frame(width: size.width, height: size.height)
        .clipShape(shape)
        .privacySensitive()
    } else {
      shape.fill(isMono ? Color.white.opacity(0.3) : Color(hex: 0x5A6E9C)).frame(width: size.width, height: size.height)
    }
  }
}

extension Image {
  /** 한 가지 색에서 표지가 하얀 네모가 되지 않게 밝기를 남긴다 */
  @ViewBuilder fileprivate func desaturatedWhenTinted() -> some View {
    if #available(iOS 18.0, *) { widgetAccentedRenderingMode(.desaturated) } else { self }
  }
}

extension View {
  @ViewBuilder fileprivate func background<S: ShapeStyle>(for style: S) -> some View {
    if #available(iOS 17.0, *) {
      containerBackground(style, for: .widget)
    } else {
      frame(maxWidth: .infinity, maxHeight: .infinity).background(Rectangle().fill(style))
    }
  }
}
