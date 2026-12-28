const fs = require('fs');
const path = require('path');
const { withFinalizedMod } = require('expo/config-plugins');

/** expo-splash-screen이 붙이는 이름 */
const FROM = 'SplashScreenLogo';
/** 시작 화면의 그림을 바꿀 때마다 이 이름도 바꾼다 */
const TO = 'SplashSprout';

/**
 * iOS는 시작 화면의 그림을 이름으로 기억한다. 같은 이름으로 그림만 바꾸면 업데이트한 기기에서
 * 앞 버전의 그림이 먼저 보였다가 새 그림으로 바뀐다. 이름이 새것이면 그 자리가 잠깐 비어
 * 있다가 새 그림이 나온다. 새로 설치하면 처음부터 새 그림이다. 버전을 올리거나 storyboard의
 * 이름을 바꾸는 것으로는 풀리지 않았다(iOS 시뮬레이터에서 확인).
 */
module.exports = (config) =>
  withFinalizedMod(config, [
    'ios',
    (mod) => {
      const root = mod.modRequest.platformProjectRoot;
      const app = path.join(root, mod.modRequest.projectName);
      const storyboard = path.join(app, 'SplashScreen.storyboard');
      const images = path.join(app, 'Images.xcassets');

      const from = path.join(images, `${FROM}.imageset`);
      const to = path.join(images, `${TO}.imageset`);

      /** prebuild는 그림을 늘 옛 이름으로 새로 만든다. 네이티브 폴더가 남아 있어도 새 그림이 이긴다 */
      if (fs.existsSync(from)) {
        fs.rmSync(to, { recursive: true, force: true });
        fs.renameSync(from, to);
      }
      const xml = fs.readFileSync(storyboard, 'utf8').replaceAll(FROM, TO);
      if (!xml.includes(TO) || !fs.existsSync(to))
        throw new Error(`시작 화면에서 ${FROM}을 찾지 못했어요.`);
      fs.writeFileSync(storyboard, xml);
      return mod;
    },
  ]);
