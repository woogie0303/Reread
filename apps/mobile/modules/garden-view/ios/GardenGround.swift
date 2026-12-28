import SceneKit
import UIKit

/** 땅: 책 한 권 위에 덮인 풀. 등은 x가 작은 쪽이라 처음에는 뒤에 있고 돌리면 보인다. */
enum GardenGround {
  private static let radius: CGFloat = 0.55

  static func make(size n: Int) -> SCNNode {
    let root = SCNNode()
    let side = CGFloat(n)
    root.addChildNode(slab(inset: 0, side, radius, top: 0, height: 0.16, GardenPaint.grass, chamfer: 0.03))
    root.addChildNode(lawn(n))
    root.addChildNode(fringe(n))

    /** 종이와 표지 */
    let height: CGFloat = 0.42
    root.addChildNode(slab(inset: 0.05, side, radius, top: -0.12, height: height, UIColor(hex: 0xFFF9EC)))
    for i in 1..<6 {
      root.addChildNode(
        slab(inset: 0.044, side, radius, top: -0.14 - CGFloat(i) * 0.062, height: 0.008, UIColor(hex: 0xE3D7BE)))
    }
    root.addChildNode(
      slab(inset: -0.09, side, radius + 0.05, top: -0.12 - height, height: 0.12, GardenPaint.accent, chamfer: 0.03))

    /** 책등과 꿀색 띠 */
    root.addChildNode(rod(radius: 0.23, length: side - radius * 1.5, z: side / 2, GardenPaint.accent))
    for z in [0.2, 0.8] { root.addChildNode(rod(radius: 0.236, length: 0.09, z: side * z, GardenPaint.honey)) }

    root.enumerateChildNodes { node, _ in node.castsShadow = false }
    return root
  }

  private static func outline(_ from: CGFloat, _ to: CGFloat, _ r: CGFloat) -> UIBezierPath {
    let p = UIBezierPath()
    p.move(to: CGPoint(x: from + r, y: from))
    p.addLine(to: CGPoint(x: to - r, y: from))
    p.addQuadCurve(to: CGPoint(x: to, y: from + r), controlPoint: CGPoint(x: to, y: from))
    p.addLine(to: CGPoint(x: to, y: to - r))
    p.addQuadCurve(to: CGPoint(x: to - r, y: to), controlPoint: CGPoint(x: to, y: to))
    p.addLine(to: CGPoint(x: from + r, y: to))
    p.addQuadCurve(to: CGPoint(x: from, y: to - r), controlPoint: CGPoint(x: from, y: to))
    p.addLine(to: CGPoint(x: from, y: from + r))
    p.addQuadCurve(to: CGPoint(x: from + r, y: from), controlPoint: CGPoint(x: from, y: from))
    p.close()
    p.flatness = 0.01
    return p
  }

  /** 둥근 네모의 둘레를 고르게 나눈 점들(시계 방향으로 x, z) */
  private static func ring(_ n: Int, spacing: Float) -> [SIMD2<Float>] {
    let s = Float(n), r = Float(radius)
    var dense: [SIMD2<Float>] = []
    func line(_ a: SIMD2<Float>, _ b: SIMD2<Float>) { for i in 0..<40 { dense.append(a + (b - a) * Float(i) / 40) } }
    func bend(_ a: SIMD2<Float>, _ c: SIMD2<Float>, _ b: SIMD2<Float>) {
      for i in 0..<14 {
        let t = Float(i) / 14, u = 1 - t
        dense.append(a * (u * u) + c * (2 * u * t) + b * (t * t))
      }
    }
    line(SIMD2(r, 0), SIMD2(s - r, 0))
    bend(SIMD2(s - r, 0), SIMD2(s, 0), SIMD2(s, r))
    line(SIMD2(s, r), SIMD2(s, s - r))
    bend(SIMD2(s, s - r), SIMD2(s, s), SIMD2(s - r, s))
    line(SIMD2(s - r, s), SIMD2(r, s))
    bend(SIMD2(r, s), SIMD2(0, s), SIMD2(0, s - r))
    line(SIMD2(0, s - r), SIMD2(0, r))
    bend(SIMD2(0, r), SIMD2(0, 0), SIMD2(r, 0))
    guard spacing > 0 else { return dense }
    var out: [SIMD2<Float>] = [], left: Float = 0
    for i in dense.indices {
      let a = dense[i], b = dense[(i + 1) % dense.count], l = simd_distance(a, b)
      while left < l {
        out.append(a + (b - a) * (left / l))
        left += spacing
      }
      left -= l
    }
    return out
  }

  private static func slab(
    inset: CGFloat, _ side: CGFloat, _ r: CGFloat, top: CGFloat, height: CGFloat, _ color: UIColor, chamfer: CGFloat = 0
  ) -> SCNNode {
    let shape = SCNShape(path: outline(inset, side - inset, r), extrusionDepth: height)
    shape.chamferRadius = chamfer
    shape.materials = [GardenPaint.lit(color)]
    let node = SCNNode(geometry: shape)
    node.eulerAngles.x = .pi / 2
    node.position.y = Float(top - height / 2)
    return node
  }

  private static func rod(radius: CGFloat, length: CGFloat, z: CGFloat, _ color: UIColor) -> SCNNode {
    let g = SCNCylinder(radius: radius, height: length)
    g.radialSegmentCount = 28
    g.materials = [GardenPaint.lit(color)]
    let node = SCNNode(geometry: g)
    node.eulerAngles.x = .pi / 2
    node.scale = SCNVector3(0.5, 1, 1)
    node.position = SCNVector3(0.03, -0.42, Float(z))
    return node
  }

  private static func lawn(_ n: Int) -> SCNNode {
    let edge = ring(n, spacing: 0), s = Float(n), h: Float = 0.002
    var points = [SCNVector3(s / 2, h, s / 2)], uv = [CGPoint(x: 0.5, y: 0.5)], index: [UInt16] = []
    for (i, p) in edge.enumerated() {
      points.append(SCNVector3(p.x, h, p.y))
      uv.append(CGPoint(x: CGFloat(p.x / s), y: CGFloat(p.y / s)))
      index += [0, UInt16((i + 1) % edge.count + 1), UInt16(i + 1)]
    }
    let g = SCNGeometry(
      sources: [
        SCNGeometrySource(vertices: points),
        SCNGeometrySource(normals: Array(repeating: SCNVector3(0, 1, 0), count: points.count)),
        SCNGeometrySource(textureCoordinates: uv),
      ], elements: [SCNGeometryElement(indices: index, primitiveType: .triangles)])
    let m = GardenPaint.lit(texture(n))
    m.diffuse.mipFilter = .linear
    m.diffuse.maxAnisotropy = 4
    g.materials = [m]
    return SCNNode(geometry: g)
  }

  private static func hash(_ n: Int) -> Int {
    var x = UInt32(truncatingIfNeeded: n) &* 2_654_435_761
    x ^= x >> 15
    x = x &* 2_246_822_519
    x ^= x >> 13
    return Int(x)
  }

  private static func texture(_ n: Int) -> UIImage {
    let k = CGFloat(min(160, 1536 / n)), side = k * CGFloat(n)
    return UIGraphicsImageRenderer(size: CGSize(width: side, height: side), format: .one).image { context in
      let c = context.cgContext
      c.setFillColor(UIColor(hex: 0xB0D987).cgColor)
      c.fill(CGRect(x: 0, y: 0, width: side, height: side))
      c.setFillColor(UIColor(hex: 0xFFFFDC).withAlphaComponent(0.17).cgColor)
      for i in 0..<n { for j in 0..<n where (i + j) % 2 == 1 { c.fill(CGRect(x: CGFloat(i) * k, y: CGFloat(j) * k, width: k, height: k)) } }
      c.setStrokeColor(UIColor(hex: 0x5C9442).withAlphaComponent(0.42).cgColor)
      c.setLineWidth(k * 0.018)
      c.setLineCap(.round)
      let e = k * 0.035
      for i in 0..<(n * n * 3) {
        let x = CGFloat(hash(i * 3 + 1) % 1000) / 1000 * side, y = CGFloat(hash(i * 7 + 2) % 1000) / 1000 * side
        for s in [-1, 0, 1] as [CGFloat] {
          c.move(to: CGPoint(x: x, y: y))
          c.addLine(to: CGPoint(x: x + s * e + e * 0.4, y: y - e * (s == 0 ? 1.5 : 1)))
        }
      }
      c.strokePath()
    }
  }

  /** 옆으로 흘러내린 풀. 아래로 볼록한 반쪽 공들을 한 덩어리로 만든다 */
  private static func fringe(_ n: Int) -> SCNNode {
    let around = 8, down = 4
    var points: [SCNVector3] = [], normals: [SCNVector3] = [], index: [UInt16] = []
    for (i, p) in ring(n, spacing: 0.15).enumerated() where points.count < 60_000 {
      let long = (0.1 + Float(hash(i + 3) % 45) / 420) * 1.15, wide: Float = 0.09, base = UInt16(points.count)
      for d in 0...down {
        let v = Float(d) / Float(down) * .pi / 2
        for a in 0..<around {
          let u = Float(a) / Float(around) * 2 * .pi
          let q = SIMD3(cos(v) * cos(u), -sin(v), cos(v) * sin(u))
          points.append(SCNVector3(p.x + q.x * wide, -0.09 + q.y * long, p.y + q.z * wide))
          let m = simd_normalize(SIMD3(q.x / wide, q.y / long, q.z / wide))
          normals.append(SCNVector3(m.x, m.y, m.z))
          guard d < down else { continue }
          let b = (a + 1) % around, row = UInt16(d * around)
          let c0 = base + row + UInt16(a), c1 = base + row + UInt16(b)
          index += [c0, c1, c0 + UInt16(around), c1, c1 + UInt16(around), c0 + UInt16(around)]
        }
      }
    }
    let g = SCNGeometry(
      sources: [SCNGeometrySource(vertices: points), SCNGeometrySource(normals: normals)],
      elements: [SCNGeometryElement(indices: index, primitiveType: .triangles)])
    g.materials = [GardenPaint.lit(GardenPaint.grass)]
    return SCNNode(geometry: g)
  }
}
