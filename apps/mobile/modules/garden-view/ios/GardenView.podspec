Pod::Spec.new do |s|
  s.name           = 'GardenView'
  s.version        = '1.0.0'
  s.summary        = '홈의 마당을 그리고 손짓을 받는다'
  s.description    = 'SceneKit으로 땅과 물건과 새싹을 그린다. 칸, 물건, 방향만 주고받는다.'
  s.license        = 'UNLICENSED'
  s.author         = 'Reread'
  s.homepage       = 'https://github.com/woogie0303'
  s.platforms      = { :ios => '15.1' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'SceneKit', 'WidgetKit'

  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '*.swift'
  # podspec이 있는 폴더 밖의 파일은 CocoaPods가 조용히 건너뛴다
  s.resource_bundles = { 'GardenView' => ['*.bin'] }
end
