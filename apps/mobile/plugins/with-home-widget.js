const fs = require('fs');
const path = require('path');
const { withDangerousMod, withXcodeProject } = require('expo/config-plugins');

const NAME = 'RereadWidget';
/** WidgetKit의 `privacySensitive`와 한 가지 색 모드를 쓴다 */
const TARGET_IOS = '16.4';

const groupOf = (config) => `group.${config.ios.bundleIdentifier}`;

/** 앱과 위젯이 함께 쓰는 것. 한쪽만 고치면 서로 못 읽는다 */
const SHARED = '../modules/garden-view/ios/HomeWidgetState.swift';

const sources = (root) => {
  const from = path.join(root, 'widget');
  const swift = fs
    .readdirSync(from)
    .filter((name) => name.endsWith('.swift'))
    .map((name) => path.join(from, name));
  return [...swift, path.join(from, SHARED)];
};
const images = (root) =>
  fs
    .readdirSync(path.join(root, 'widget/images'))
    .filter((name) => name.endsWith('.png'))
    .map((name) => path.join(root, 'widget/images', name));

/**
 * 홈 화면 위젯(`widget/`)을 앱에 넣는다. 앱과 위젯은 App Group 폴더 하나를 함께 쓰고,
 * 그 이름은 앱의 bundle id를 따라간다(`HomeWidgetState.folder`).
 */
module.exports = (config) => {
  const entitlements = {
    'com.apple.security.application-groups': [groupOf(config)],
  };
  config.ios.entitlements = { ...config.ios.entitlements, ...entitlements };
  declare(config, entitlements);
  config = withDangerousMod(config, ['ios', (mod) => (copy(mod), mod)]);
  return withXcodeProject(config, (mod) => (addTarget(mod), mod));
};

/**
 * `ios/`가 저장소에 없어서, EAS는 여기 적힌 것을 보고서야 위젯이 있는 줄 안다 — 프로파일을 준비하고
 * 빌드 번호를 앱과 똑같이 적는다.
 */
function declare(config, entitlements) {
  const eas = config.extra?.eas ?? {};
  const ios = eas.build?.experimental?.ios ?? {};
  const others = (ios.appExtensions ?? []).filter(
    (one) => one.targetName !== NAME,
  );
  const appExtensions = [
    ...others,
    {
      targetName: NAME,
      bundleIdentifier: `${config.ios.bundleIdentifier}.widget`,
      entitlements,
    },
  ];
  config.extra = {
    ...config.extra,
    eas: {
      ...eas,
      build: {
        ...eas.build,
        experimental: {
          ...eas.build?.experimental,
          ios: { ...ios, appExtensions },
        },
      },
    },
  };
}

function copy(config) {
  const { projectRoot, platformProjectRoot } = config.modRequest;
  const to = path.join(platformProjectRoot, NAME);
  fs.rmSync(to, { recursive: true, force: true });
  fs.mkdirSync(to, { recursive: true });
  for (const file of [...sources(projectRoot), ...images(projectRoot)])
    fs.copyFileSync(file, path.join(to, path.basename(file)));

  const plist = (body) =>
    `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
${body}
</dict>
</plist>
`;
  const pairs = {
    CFBundleDevelopmentRegion: 'ko',
    CFBundleDisplayName: config.name,
    CFBundleExecutable: '$(EXECUTABLE_NAME)',
    CFBundleIdentifier: '$(PRODUCT_BUNDLE_IDENTIFIER)',
    CFBundleInfoDictionaryVersion: '6.0',
    CFBundleName: '$(PRODUCT_NAME)',
    CFBundlePackageType: '$(PRODUCT_BUNDLE_PACKAGE_TYPE)',
    /** 스토어는 앱과 위젯의 버전이 같기를 바란다 */
    CFBundleShortVersionString: config.version,
    CFBundleVersion: config.ios.buildNumber ?? '1',
  };
  fs.writeFileSync(
    path.join(to, 'Info.plist'),
    plist(
      Object.entries(pairs)
        .map(
          ([key, value]) => `  <key>${key}</key>\n  <string>${value}</string>`,
        )
        .join('\n') +
        `
  <key>NSExtension</key>
  <dict>
    <key>NSExtensionPointIdentifier</key>
    <string>com.apple.widgetkit-extension</string>
  </dict>`,
    ),
  );
  fs.writeFileSync(
    path.join(to, `${NAME}.entitlements`),
    plist(`  <key>com.apple.security.application-groups</key>
  <array>
    <string>${groupOf(config)}</string>
  </array>`),
  );
}

function addTarget(config) {
  const project = config.modResults;
  if (project.pbxTargetByName(NAME)) return;
  const { projectRoot } = config.modRequest;
  const names = (files) => files.map((file) => path.basename(file));
  const code = names(sources(projectRoot));
  const pictures = names(images(projectRoot));

  /** 비어 있으면 addTarget이 앱과 위젯을 잇지 못한다(xcode 패키지) */
  const { objects } = project.hash.project;
  objects.PBXTargetDependency ??= {};
  objects.PBXContainerItemProxy ??= {};

  const group = project.addPbxGroup(
    [...code, ...pictures, 'Info.plist', `${NAME}.entitlements`],
    NAME,
    NAME,
  );
  project.addToPbxGroup(
    group.uuid,
    project.getFirstProject().firstProject.mainGroup,
  );

  const target = project.addTarget(
    NAME,
    'app_extension',
    NAME,
    `${config.ios.bundleIdentifier}.widget`,
  );
  project.addBuildPhase(code, 'PBXSourcesBuildPhase', 'Sources', target.uuid);
  project.addBuildPhase(
    [],
    'PBXFrameworksBuildPhase',
    'Frameworks',
    target.uuid,
  );
  project.addBuildPhase(
    pictures,
    'PBXResourcesBuildPhase',
    'Resources',
    target.uuid,
  );

  const settings = project.pbxXCBuildConfigurationSection();
  for (const item of Object.values(settings)) {
    if (item.buildSettings?.PRODUCT_NAME !== `"${NAME}"`) continue;
    Object.assign(item.buildSettings, {
      APPLICATION_EXTENSION_API_ONLY: 'YES',
      CODE_SIGN_ENTITLEMENTS: `${NAME}/${NAME}.entitlements`,
      CODE_SIGN_STYLE: 'Automatic',
      GENERATE_INFOPLIST_FILE: 'NO',
      INFOPLIST_FILE: `${NAME}/Info.plist`,
      IPHONEOS_DEPLOYMENT_TARGET: TARGET_IOS,
      SKIP_INSTALL: 'YES',
      SWIFT_VERSION: '5.0',
      TARGETED_DEVICE_FAMILY: '"1"',
      ...(config.ios.appleTeamId
        ? { DEVELOPMENT_TEAM: config.ios.appleTeamId }
        : {}),
    });
  }
}
