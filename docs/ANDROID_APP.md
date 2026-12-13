# StarCube 安卓离线 App 打包与安装指南

StarCube 是离线 Android 应用，包名为 `com.starcube.timer`。Capacitor 7 将本地页面、求解器和安卓原生桥接打入同一 APK。安装后计时、公式、复盘和导出备份都可断网使用。

## 安卓版包含的原生增强

- **100% 离线运行**：内置完整随机状态打乱求解器与本地存储，安装后开飞行模式即可使用。
- **原生文件导出（SAF）**：导出 JSON 备份与 CSV 成绩时直接调起安卓系统「保存文件」窗口，无需敏感存储权限，支持直接存到「下载 / Downloads」或任意目录。
- **练习时屏幕常亮**：打开计时器自动保持亮屏，避免观察或思考期间自动息屏。
- **系统状态栏与安全区适配**：切换纯净纸白 / 复古暖纸 / 极简曜黑三套主题时，自动同步系统状态栏与导航栏底色及深浅图标，并兼容 Android 15+ Edge-to-Edge 挖孔屏与底部手势条安全区。
- **返回键防误退**。按返回键逐层关闭弹窗、取消观察或从复盘切回计时。按住准备、等待另一只手、计时、停表尚未抬手或正在导入备份时，返回键不会触发退出。计时页空闲时 2 秒内连按两次退出。
- **独立数据与高清图标**：成绩独立保存在 App 内部，清理系统浏览器缓存不会丢失记录；内置 StarCube 3D 魔方矢量自适应图标。
- **手机布局与触控**由 `src/template.html` 和 `src/styles/` 统一管理。打包时，`mobile/scripts/prepare-web.cjs` 将 `mobile/src/android-styles.css` 内联到安卓页面，补充 WebView 的计时触控行为与曜黑主题选中色。

## 安装与升级

1. 日常使用从 [GitHub Releases](https://github.com/Huaxiyao/StarCube/releases/latest) 下载正式版 `StarCube-<版本>-release.apk`。试用候选版时，从 [Build Android APK](https://github.com/Huaxiyao/StarCube/actions/workflows/android-apk.yml) 选中对应提交，下载 `StarCube-android-<版本>-release` 并解压。
2. 在原 App「设置 → 本机数据」导出 JSON。记下训练组、成绩数、代表性的 PB、笔记、公式收藏和当前设置。打开文件管理器，确认备份找得到。
3. 保留原 App 和数据，点开新 APK 覆盖安装。若系统提示签名不一致或版本过低，请先核对安装包与旧版本，不要卸载旧版或清除数据。JSON 包含训练数据及公式进度，设备偏好单独留在本机。
4. 覆盖后核对原数据。2.7.0 和更早版本没有保存练习类型，升级时统一按整拧显示。若确认某条是专项，打开三阶或单手的成绩详情，选择正确的练习类型。可随时改回，原始用时、罚时和打乱保持不变。

## 真机验收清单

- [ ] 用上一正式版留下一组已备份的数据，覆盖安装候选包。重启后核对各组成绩、分段、笔记、公式抽测、主题和设置。
- [ ] 开启飞行模式，冷启动、换打乱、按住准备和轻拍停表。检查观察倒计时、8 秒与 12 秒提示、双手起表、系统返回键与切换后台。
- [ ] 分别轻拍应用四角、顶部菜单、底部导航和改判按钮所在位置。双指同拍只记一把，抬手后仍停留在计时页，成绩不应被误改或删除。开启四段计时，确认前三拍记分段、第四拍停表。
- [ ] 同组交替完成整拧和纯 PLL。切换打乱时检查计时页的次数、PB、Ao5、Ao12，核对今日练习量。检查二阶和单手不会刷新三阶纪录。
- [ ] 在记录和复盘切换类型，检查原序号与平均明细。重测一条专项，待新打乱生成后右滑改判、左滑删除并撤销，确认只影响屏幕上的那把。
- [ ] 用系统大字号检查计时页、记录详情、公式和底部导航。用中文输入法写笔记，先改判并查看 Ao5，返回后核对草稿。点「保存笔记」并重启确认文字仍在。检查震动、亮屏、音效与屏幕安全区。
- [ ] 用系统文件选择器分别保存 JSON、记录页本组 CSV、复盘筛选后的 CSV 和海报。另用测试数据验证导入合并，不清空日常数据。

## 候选包与正式发布

- 推送 `main` 上的应用代码会触发构建。默认版本名取自 `mobile/package.json`，例如 `3.0.0-rc.2`。版本号 `versionCode` 取该工作流的运行序号。主线构建仅提供 Actions 产物。
- 同一包名的覆盖升级需要沿用原正式签名。工作流从仓库 Secrets 读取现有签名材料。签名材料缺失时普通构建可能生成 debug 包，这类包不能拿来做正式版覆盖升级。
- 验收通过后，在 `mobile/package.json` 写入正式版本，执行根目录的构建和全量测试。发布时使用与正式版本一致的 `v<版本>` 标签。推送标签会触发签名检查、APK 校验和 GitHub Release 发布。
- 证书、密码、令牌、应用数据和构建缓存不得进入 Git。可用 Android SDK 中的 `apksigner verify --verbose --print-certs <APK>` 校验签名并比对已发布版本的证书 SHA-256。

## 本地构建（仅当本机已安装 Android Studio / JDK 21 时）

```sh
npm run build
cd mobile
npm install
npm run prepare:web
npx cap add android
npm run configure:android
cd android
./gradlew assembleDebug
```

仅在首次生成安卓工程时运行 `npx cap add android`。已有工程修改页面后用 `npm run sync:android` 同步。调试包位于 `mobile/android/app/build/outputs/apk/debug/app-debug.apk`，仅供独立测试设备使用。
