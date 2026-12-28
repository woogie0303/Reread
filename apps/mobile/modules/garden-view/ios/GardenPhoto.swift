import SceneKit
import UIKit

/**
 * 위젯에 쓰는 마당 그림. 위젯은 3D를 그릴 수 없어서 앱이 미리 찍어 둔다.
 *
 * 낮과 밤을 따로 찍는다 — 낮 그림을 어둡게 덮으면 새싹까지 흐려진다. 밤에는 땅이 가라앉고
 * 새싹이 밝고, 가로등과 창에 불이 켜진다. `mono`는 iOS가 색을 지우는 화면(한 가지 색, 잠금
 * 화면)에 쓴다. 그때 남는 것은 투명도뿐이라 밝기를 투명도로 옮겨 둔다.
 */
final class GardenPhoto {
  enum Look: String, CaseIterable {
    case day, night, mono
  }
  enum Shot: String, CaseIterable {
    /** 새싹 가까이 */
    case near
    /** 마당 전체 */
    case full

    var size: CGSize { self == .near ? CGSize(width: 176, height: 176) : CGSize(width: 364, height: 276) }
  }

  private let layout: GardenLayout
  private let root = SCNScene()
  private let eye = SCNNode()
  private let sun = SCNNode()
  private let sprout = SCNNode()
  private let cell: Cell
  private let renderer: SCNRenderer
  private var paints: [(node: SCNNode, kind: String, plain: [SCNMaterial])] = []
  private let glow = SCNNode()

  init?(size: Int, pieces: [GardenPiece]) {
    guard let device = MTLCreateSystemDefaultDevice(), GardenModels.shared.has("awake") else { return nil }
    var made = GardenLayout()
    made.size = max(1, size)
    made.set(pieces)
    layout = made
    cell = GardenPhoto.stand(made)
    renderer = SCNRenderer(device: device, options: nil)
    renderer.scene = root
    renderer.autoenablesDefaultLighting = false
    root.background.contents = UIColor.clear

    let c = SCNCamera()
    c.usesOrthographicProjection = true
    c.zNear = 0.1
    c.zFar = 120
    eye.camera = c
    root.rootNode.addChildNode(eye)
    renderer.pointOfView = eye
    sun.light = GardenSun.make()
    root.rootNode.addChildNode(sun)

    add(GardenGround.make(size: made.size), "ground")
    for piece in made.pieces.values where GardenModels.shared.has(piece.kind) {
      add(GardenPieceNode(piece), piece.kind)
      let m = piece.middle
      if piece.kind == "lamp" { warm(SIMD2(m.x, m.y), 3.4) }
      /** 집의 앞과 옆 창 아래 */
      if piece.kind == "house" { warm(SIMD2(m.x + sin(piece.angle) * 0.55, m.y + cos(piece.angle) * 0.55), 1.9) }
    }
    root.rootNode.addChildNode(glow)

    sprout.simdPosition = SIMD3(Float(cell.x) + 0.5, 0, Float(cell.z) + 0.5)
    sprout.simdEulerAngles.y = GardenCamera.front - 0.15
    sprout.simdScale = SIMD3(repeating: 0.8)
    let body = SCNNode()
    body.name = "body"
    sprout.addChildNode(body)
    sprout.addChildNode(GardenPaint.shadeNode(width: 0.95, depth: 0.95))
    root.rootNode.addChildNode(sprout)
  }

  func shoot(_ shot: Shot, look: Look, happy: Bool, scale: CGFloat = 3) -> UIImage? {
    var camera = GardenCamera()
    camera.land = Float(layout.size)
    camera.at = camera.home
    let w = Float(shot.size.width), h = Float(shot.size.height)
    if shot == .near {
      /** 한 칸이 늘 같은 크기로 보인다. 새싹은 가운데보다 조금 아래 */
      camera.frame = .init(x: w / 2, y: h / 2, width: 58 * camera.land * Float(2).squareRoot(), height: 10_000)
      camera.at = SIMD3(Float(cell.x) + 0.38, 0.42, Float(cell.z) + 0.38)
    } else {
      camera.frame = .init(x: w / 2, y: h / 2 + 2, width: w - 18, height: h - 14)
    }
    GardenSun.fit(sun, land: layout.size)
    GardenSun.place(sun, for: camera)
    camera.apply(to: eye, size: shot.size)

    sun.light?.color = look == .night ? UIColor(hex: 0xAFC0F4) : UIColor(hex: 0xFFF6E6)
    sun.light?.intensity = look == .day ? 660 : look == .night ? 210 : 0
    sun.light?.castsShadow = look != .mono
    glow.isHidden = look != .night
    sprout.childNodes.last?.isHidden = look == .mono

    for paint in paints {
      paint.node.geometry?.materials = look == .day ? paint.plain : paint.plain.map { GardenPhoto.paint($0, look, paint.kind) }
    }
    if let body = sprout.childNode(withName: "body", recursively: false),
      let made = GardenModels.shared.geometry(happy ? "happy" : "awake")?.copy() as? SCNGeometry
    {
      if look != .day { made.materials = made.materials.map { GardenPhoto.paint($0, look, "sprout") } }
      body.geometry = made
      body.simdPosition = GardenPhoto.seat(happy)
    }

    let pixels = CGSize(width: shot.size.width * scale, height: shot.size.height * scale)
    let image = renderer.snapshot(atTime: 0, with: pixels, antialiasingMode: .multisampling4X)
    return look == .mono ? GardenPhoto.veil(image) : image
  }

  /** 잠금 화면의 새싹 하나. 위젯에 넣어 두는 그림(`widget/images`)을 만들 때만 쓴다 */
  static func portrait(happy: Bool) -> UIImage? {
    guard let photo = GardenPhoto(size: 5, pieces: []) else { return nil }
    for paint in photo.paints { paint.node.isHidden = true }
    let size = CGSize(width: 38, height: 50)
    var camera = GardenCamera()
    camera.land = 5
    camera.tilt = .pi / 15
    camera.frame = .init(x: 19, y: 25, width: 40 * camera.land * Float(2).squareRoot(), height: 10_000)
    camera.at = SIMD3(Float(photo.cell.x) + 0.5, 0.1, Float(photo.cell.z) + 0.5)
    camera.apply(to: photo.eye, size: size)
    photo.sun.light?.intensity = 0
    photo.sprout.childNodes.last?.isHidden = true
    guard let body = photo.sprout.childNode(withName: "body", recursively: false),
      let made = GardenModels.shared.geometry(happy ? "happy" : "awake")?.copy() as? SCNGeometry
    else { return nil }
    made.materials = made.materials.map { paint($0, .mono, "sprout") }
    body.geometry = made
    body.simdPosition = seat(happy)
    return veil(photo.renderer.snapshot(atTime: 0, with: CGSize(width: 152, height: 200), antialiasingMode: .multisampling4X))
  }

  // MARK: 꾸미기

  /** 웃는 모양은 폴짝 뛴 자세로 만들어졌다. 멈춘 그림에서는 땅에 앉힌다 */
  private static func seat(_ happy: Bool) -> SIMD3<Float> { happy ? SIMD3(-0.02, -0.089, 0) : .zero }

  /** 화면에 떠 있는 마당의 재질을 바꾸지 않게 모양을 베껴 쓴다 */
  private func add(_ node: SCNNode, _ kind: String) {
    node.enumerateHierarchy { one, _ in
      guard let made = one.geometry?.copy() as? SCNGeometry else { return }
      one.geometry = made
      paints.append((one, kind, made.materials))
    }
    root.rootNode.addChildNode(node)
  }

  /** 땅에 번지는 불빛 */
  private func warm(_ at: SIMD2<Float>, _ wide: CGFloat) {
    let plane = SCNPlane(width: wide, height: wide)
    plane.materials = [GardenPhoto.pool]
    let node = SCNNode(geometry: plane)
    node.eulerAngles.x = -.pi / 2
    node.simdPosition = SIMD3(at.x, 0.01, at.y)
    node.renderingOrder = 12
    node.castsShadow = false
    glow.addChildNode(node)
  }

  private static let pool: SCNMaterial = {
    let image = UIGraphicsImageRenderer(size: CGSize(width: 128, height: 128), format: .one).image { context in
      let c = UIColor(hex: 0xFFC76B)
      let g = CGGradient(
        colorsSpace: CGColorSpaceCreateDeviceRGB(),
        colors: [0.62, 0.26, 0].map { c.withAlphaComponent($0).cgColor } as CFArray, locations: [0, 0.45, 1])!
      let mid = CGPoint(x: 64, y: 64)
      context.cgContext.drawRadialGradient(g, startCenter: mid, startRadius: 0, endCenter: mid, endRadius: 64, options: [])
    }
    let m = GardenPaint.flat(image, opacity: 1)
    m.blendMode = .alpha
    return m
  }()

  private static func paint(_ plain: SCNMaterial, _ look: Look, _ kind: String) -> SCNMaterial {
    guard let m = plain.copy() as? SCNMaterial else { return plain }
    /** 발치의 그늘. 한 가지 색에서는 얼룩으로 보인다 */
    guard plain.lightingModel == .lambert else {
      if look == .mono { m.transparency = 0 }
      return m
    }
    m.shaderModifiers = [.fragment: look == .night ? night(kind) : mono(kind)]
    return m
  }

  private static let normal = "float3 up = normalize((scn_frame.inverseViewTransform * float4(_surface.normal, 0.0)).xyz);\n"

  private static func night(_ kind: String) -> String {
    let fill = kind == "sprout" ? "float3(0.88, 0.83, 0.76)" : kind == "ground" ? "float3(0.1, 0.16, 0.24)" : "float3(0.24, 0.29, 0.42)"
    return normal + """
      float3 base = _surface.diffuse.rgb;
      _output.color.rgb += base * \(fill) * (0.82 + 0.18 * up.y);
      """
      /** 불이 켜지는 것은 유리의 색(#FFE39A)뿐이다 */
      + (kind == "lamp" || kind == "house"
        ? "\nfloat lit = 1.0 - smoothstep(0.03, 0.09, distance(base, float3(1.0, 0.766, 0.323)));\n_output.color.rgb = mix(_output.color.rgb, float3(1.0, 0.74, 0.32), lit);"
        : "")
  }

  /** 땅은 어둡게, 물건은 중간, 새싹이 가장 밝게 */
  private static func mono(_ kind: String) -> String {
    let value =
      kind == "sprout" ? "smoothstep(0.02, 0.3, tone)" : kind == "ground" ? "0.03 + tone * 0.06" : "0.1 + tone * 0.34"
    return normal + """
      float tone = dot(_surface.diffuse.rgb, float3(0.3, 0.59, 0.11));
      float side = 0.72 + 0.28 * dot(up, normalize(float3(0.2, 0.8, 0.6)));
      _output.color.rgb = float3((\(value)) * side) * _output.color.a;
      """
  }

  /** 밝기를 투명도로 */
  private static func veil(_ image: UIImage) -> UIImage? {
    guard let cg = image.cgImage else { return nil }
    let w = cg.width, h = cg.height
    var bytes = [UInt8](repeating: 0, count: w * h * 4)
    let info = CGImageAlphaInfo.premultipliedLast.rawValue
    guard let space = CGColorSpace(name: CGColorSpace.sRGB) else { return nil }
    return bytes.withUnsafeMutableBytes { raw -> UIImage? in
      guard
        let c = CGContext(
          data: raw.baseAddress, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: space, bitmapInfo: info)
      else { return nil }
      c.draw(cg, in: CGRect(x: 0, y: 0, width: w, height: h))
      for i in stride(from: 0, to: raw.count, by: 4) {
        let v = raw[i]
        raw[i + 1] = v
        raw[i + 2] = v
        raw[i + 3] = v
      }
      return c.makeImage().map { UIImage(cgImage: $0) }
    }
  }

  /** 새싹이 설 칸: 앞이 가려지지 않고, 곁에 물건이 많은 곳 */
  private static func stand(_ layout: GardenLayout) -> Cell {
    let n = layout.size, mid = Cell(x: min(3, n - 1), z: min(3, n - 1))
    func solid(_ c: Cell) -> Bool { layout.contains(c) && layout.isSolid(c) }
    func worth(_ c: Cell) -> Float {
      var v = -simd_length(SIMD2(Float(c.x - mid.x), Float(c.z - mid.z))) * 0.35
      /** 카메라 쪽 칸에 물건이 서 있으면 새싹을 가린다 */
      for (dx, dz, cost) in [(1, 1, 9), (2, 2, 4), (1, 0, 2), (0, 1, 2), (2, 1, 3), (1, 2, 3)] as [(Int, Int, Float)]
      where solid(Cell(x: c.x + dx, z: c.z + dz)) { v -= cost }
      for dx in -2...2 { for dz in -2...2 where solid(Cell(x: c.x + dx, z: c.z + dz)) { v += dx + dz <= 0 ? 0.9 : 0.3 } }
      if c.x == 0 || c.z == 0 || c.x == n - 1 || c.z == n - 1 { v -= 1.5 }
      return v
    }
    let open = (0..<n).flatMap { x in (0..<n).map { Cell(x: x, z: $0) } }.filter { !layout.isSolid($0) }
    return open.max { worth($0) < worth($1) } ?? mid
  }
}
