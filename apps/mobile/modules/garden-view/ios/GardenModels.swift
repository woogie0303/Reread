import SceneKit
import UIKit

/**
 * 물건의 모양. `garden-models.bin` 하나에 모두 들어 있다.
 *
 * 앞 4바이트가 목차(JSON)의 길이고, 그 뒤가 목차, 그 뒤가 점과 면이다. 점 하나는 16바이트 —
 * 자리(1/4096칸, Int16 셋), 빈칸, 면의 방향(Int8 셋), 빈칸, 색(sRGB, UInt8 셋), 빈칸.
 */
final class GardenModels {
  static let shared = GardenModels()

  private struct Entry: Decodable {
    let v: Int
    let vn: Int
    let i: Int
    let `in`: Int
  }

  private let data: Data
  private let entries: [String: Entry]
  private let start: Int
  private var cache: [String: SCNGeometry] = [:]
  /** 위젯 그림은 뒤에서 만든다(`GardenPhoto`) */
  private let lock = NSLock()

  private init() {
    let bundles = [Bundle.main, Bundle(for: GardenModels.self)]
    let nested = bundles.compactMap { $0.url(forResource: "GardenView", withExtension: "bundle") }.compactMap(Bundle.init(url:))
    guard let url = (nested + bundles).lazy.compactMap({ $0.url(forResource: "garden-models", withExtension: "bin") }).first,
      let data = try? Data(contentsOf: url), data.count > 4
    else {
      /** 빌드에 파일이 빠지면 물건만 비어 보인다 — 개발 중에 바로 드러나게 한다 */
      assertionFailure("garden-models.bin이 앱에 없다")
      data = Data()
      entries = [:]
      start = 0
      return
    }
    let length = data.withUnsafeBytes { Int($0.loadUnaligned(as: UInt32.self)) }
    self.data = data
    start = 4 + length
    entries = (try? JSONDecoder().decode([String: Entry].self, from: data.subdata(in: 4..<start))) ?? [:]
  }

  func has(_ name: String) -> Bool { entries[name] != nil }

  func geometry(_ name: String) -> SCNGeometry? {
    lock.lock()
    defer { lock.unlock() }
    if let made = cache[name] { return made }
    guard let e = entries[name] else { return nil }
    var points = [SCNVector3](), normals = [SCNVector3](), colors = [SIMD4<Float>](), index = [UInt16]()
    points.reserveCapacity(e.vn)
    normals.reserveCapacity(e.vn)
    colors.reserveCapacity(e.vn)
    data.withUnsafeBytes { raw in
      for n in 0..<e.vn {
        let at = start + e.v + n * 16
        func p(_ k: Int) -> Float { Float(raw.loadUnaligned(fromByteOffset: at + k * 2, as: Int16.self)) / 4096 }
        func d(_ k: Int) -> Float { Float(raw.loadUnaligned(fromByteOffset: at + 8 + k, as: Int8.self)) / 127 }
        func c(_ k: Int) -> Float { linear(Float(raw[at + 12 + k]) / 255) }
        points.append(SCNVector3(p(0), p(1), p(2)))
        normals.append(SCNVector3(d(0), d(1), d(2)))
        colors.append(SIMD4(c(0), c(1), c(2), 1))
      }
      index = (0..<e.in).map { raw.loadUnaligned(fromByteOffset: start + e.i + $0 * 2, as: UInt16.self) }
    }
    let made = SCNGeometry(
      sources: [SCNGeometrySource(vertices: points), SCNGeometrySource(normals: normals), .colors(colors)],
      elements: [SCNGeometryElement(indices: index, primitiveType: .triangles)])
    made.materials = [GardenPaint.lit(UIColor.white)]
    cache[name] = made
    return made
  }
}

extension SCNGeometrySource {
  /** 점의 색. SceneKit은 이 값을 선형 공간의 색으로 읽는다. */
  static func colors(_ list: [SIMD4<Float>]) -> SCNGeometrySource {
    SCNGeometrySource(
      data: list.withUnsafeBufferPointer { Data(buffer: $0) }, semantic: .color, vectorCount: list.count,
      usesFloatComponents: true, componentsPerVector: 4, bytesPerComponent: 4, dataOffset: 0,
      dataStride: MemoryLayout<SIMD4<Float>>.stride)
  }
}

func linear(_ v: Float) -> Float { v <= 0.04045 ? v / 12.92 : pow((v + 0.055) / 1.055, 2.4) }

extension UIColor {
  convenience init(hex: UInt32) {
    self.init(
      red: CGFloat(hex >> 16 & 255) / 255, green: CGFloat(hex >> 8 & 255) / 255, blue: CGFloat(hex & 255) / 255, alpha: 1)
  }
}

/** 재질과 빛. 시안(three.js)과 같은 빛이 되도록 하늘빛과 땅빛은 셰이더에서 더한다. */
enum GardenPaint {
  static let accent = UIColor(hex: 0x5A6E9C)
  static let honey = UIColor(hex: 0xF4C766)
  static let grass = UIColor(hex: 0x93C56F)

  private static let sky: String = {
    func f(_ hex: UInt32, _ k: Float) -> String {
      let c = [16, 8, 0].map { linear(Float(hex >> $0 & 255) / 255) * k }
      return "float3(\(c[0]), \(c[1]), \(c[2]))"
    }
    return """
      float3 up = normalize((scn_frame.inverseViewTransform * float4(_surface.normal, 0.0)).xyz);
      float3 fill = \(f(0xFFE9D6, 0.42)) + mix(\(f(0xCFE0B0, 0.4)), \(f(0xEAF1FF, 0.4)), up.y * 0.5 + 0.5);
      _output.color.rgb += _surface.diffuse.rgb * fill;
      """
  }()

  static func lit(_ contents: Any) -> SCNMaterial {
    let m = SCNMaterial()
    m.lightingModel = .lambert
    m.diffuse.contents = contents
    m.ambient.contents = UIColor.black
    m.locksAmbientWithDiffuse = false
    m.shaderModifiers = [.fragment: sky]
    return m
  }

  static func flat(_ contents: Any, opacity: CGFloat) -> SCNMaterial {
    let m = SCNMaterial()
    m.lightingModel = .constant
    m.diffuse.contents = contents
    m.transparency = opacity
    m.writesToDepthBuffer = false
    m.isDoubleSided = true
    return m
  }

  /** 발치의 옅은 그늘 — 땅에 붙어 보이게 한다 */
  static let shade: SCNMaterial = {
    let size = CGSize(width: 128, height: 128)
    let image = UIGraphicsImageRenderer(size: size, format: .one).image { context in
      let c = UIColor(hex: 0x2E4E28)
      let g = CGGradient(
        colorsSpace: CGColorSpaceCreateDeviceRGB(),
        colors: [0.42, 0.2, 0].map { c.withAlphaComponent($0).cgColor } as CFArray, locations: [0, 0.55, 1])!
      let mid = CGPoint(x: 64, y: 64)
      context.cgContext.drawRadialGradient(g, startCenter: mid, startRadius: 4, endCenter: mid, endRadius: 64, options: .drawsBeforeStartLocation)
    }
    let m = flat(image, opacity: 1)
    m.blendMode = .alpha
    return m
  }()

  private static let feet: [String: Float] = [
    "tree1": 1, "tree2": 1, "tree3": 0.85, "flowers1": 0.95, "flowers2": 0.95, "lamp": 0.6, "bench": 1, "books": 1,
    "house": 1.25, "tuft": 0.4, "pond": 1.05,
  ]

  static func shadeNode(for kind: String) -> SCNNode? {
    if kind == GardenPiece.shelfId { return shadeNode(width: 2, depth: 1) }
    return feet[kind].map { shadeNode(width: $0, depth: $0) }
  }

  static func shadeNode(width: Float, depth: Float) -> SCNNode {
    let plane = SCNPlane(width: CGFloat(width), height: CGFloat(depth))
    plane.materials = [shade]
    let node = SCNNode(geometry: plane)
    node.eulerAngles.x = -.pi / 2
    node.position.y = shadeHeight
    node.renderingOrder = 10
    node.castsShadow = false
    return node
  }
  static let shadeHeight: Float = 0.006
}

extension UIGraphicsImageRendererFormat {
  static var one: UIGraphicsImageRendererFormat {
    let f = UIGraphicsImageRendererFormat()
    f.scale = 1
    return f
  }
}
