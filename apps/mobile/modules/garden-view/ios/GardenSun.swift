import SceneKit
import UIKit

/** 해. 홈의 마당과 위젯에 쓰는 그림이 같은 빛을 쓴다. */
enum GardenSun {
  static func make() -> SCNLight {
    let light = SCNLight()
    light.type = .directional
    light.color = UIColor(hex: 0xFFF6E6)
    light.intensity = 660
    light.castsShadow = true
    light.shadowMode = .forward
    light.shadowColor = UIColor.black.withAlphaComponent(0.62)
    light.shadowMapSize = CGSize(width: 2048, height: 2048)
    light.shadowRadius = 3
    light.shadowSampleCount = 8
    light.shadowBias = 3
    light.automaticallyAdjustsShadowProjection = false
    return light
  }

  static func fit(_ sun: SCNNode, land: Int) {
    let r = Double(land) * 0.78 + 0.8
    sun.light?.orthographicScale = CGFloat(r)
    sun.light?.zNear = 0.1
    sun.light?.zFar = CGFloat(r * 5)
  }

  static func place(_ sun: SCNNode, for camera: GardenCamera) {
    let s = camera.yaw - 0.5
    sun.simdPosition = camera.home + SIMD3(sin(s) * cos(0.8), sin(0.8), cos(s) * cos(0.8)) * (camera.land * 1.6 + 2)
    sun.simdLook(at: camera.home)
  }
}
