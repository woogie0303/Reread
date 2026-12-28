Pod::Spec.new do |s|
  s.name           = 'LaunchHop'
  s.version        = '1.0.0'
  s.summary        = '앱이 열리는 동안 새싹이 이름 위를 뛴다'
  s.description    = 'expo-splash-screen이 덮어 둔 화면 위에서 Core Animation으로 움직인다.'
  s.license        = 'UNLICENSED'
  s.author         = 'Reread'
  s.homepage       = 'https://github.com/woogie0303'
  s.platforms      = { :ios => '15.1' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '*.swift'
  s.resource_bundles = { 'LaunchHop' => ['*.png'] }
end
