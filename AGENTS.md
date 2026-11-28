# StarCube 开发规范（AGENTS.md）

本项目已全面转为**全力专注离线 Android App（基于 Capacitor 7）单主线开发**，不再单独维护桌面/网页端单文件兼容与双端隔离架构。

---

## 1. 项目定位与开发路线

- **唯一核心产品**：离线 Android App（`.apk`，包名 `com.starcube.timer`，由 GitHub Actions 自动编译正式签名包并发布至 Releases）。
- **单一验收标准**：一切页面布局、触控手感、手势交互、状态反馈与功能验收，均以**手机端真机体验**为唯一准绳。
- **单工作目录 + 单主线**：
  - 唯一工作目录：`F:\StarCube`
  - 唯一开发主线：`main`（不再使用双 worktree 或 `mobile/dev` 双端并行分支）。

---

## 2. 技术架构与自由迭代原则

- **基于现有 Capacitor 7 + 离线前端底座**：
  - 前端核心与界面：`src/`（模板 `src/template.html`、主逻辑 `src/app.js`、魔方打乱与求解 `src/puzzles.js` / `src/cross-solver.js` / `src/solver.bundle.js`、公式库 `src/formulas.js` / `src/formula-catalog.js` / `src/formula-moves.js`、复盘与数据 `src/review.js` / `src/store.js` / `src/backup.js` 等）
  - 安卓原生外壳与桥接：`mobile/`（`capacitor.config.json`、`package.json`、`src/android-bridge.js`、`src/android-styles.css`、`android-overrides/MainActivity.java`、`scripts/prepare-web.cjs`、`scripts/configure-android.cjs`）
- **解除网页端束缚**：
  - 不再受「桌面/网页端单文件兼容」和「安卓样式/逻辑必须外置隔离」的限制；
  - 可直接在 `src/` 与 `mobile/` 中围绕手机端原生体验自由演进，并按需引入 Capacitor 原生插件、手势、震动反馈、系统能力与原生控件。
- **离线可用 & 数据无损兼容**：
  - 保持 100% 离线核心能力（本地打乱求解、本地计时、本地记录存储），安装后飞行模式即可使用；
  - 保持 `localStorage` 键名与 JSON 备份格式向后兼容，确保覆盖升级后历史成绩、分组与设置无损保留。

---

## 3. 正式签名证书与安全规范

- **永久正式签名证书本机存放位置（仓库外安全目录）**：
  - 证书路径：`C:\Users\YDN\StarCube-Signing\starcube-release.jks`
  - 格式与别名：PKCS12，Key Alias 为 `starcube`
  - SHA-256 指纹：`4A:B0:C8:A2:4F:C0:87:22:8D:8F:C7:FD:AB:3F:51:88:6E:17:BF:06:7F:63:8F:DA:73:FC:7E:15:57:7B:E4:86`
  - 备份与口令说明：同目录 `C:\Users\YDN\StarCube-Signing\README-KEEP-SAFE.txt`（证书与说明均已开启只读保护 `+R`）
- **GitHub Actions 签名 Secrets**：
  - 仓库 `Huaxiyao/StarCube` 已配置 `ANDROID_KEYSTORE_BASE64`、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`、`ANDROID_KEY_PASSWORD`。
- **仓库清洁红线**：
  - **严禁**将 `*.jks`、`*.keystore`、私钥、密码、Token 或构建缓存目录（`_build/`、`mobile/android/`、`mobile/www/`、`mobile/node_modules/`）提交到 Git 仓库。

---

## 4. 构建、测试与发版规范

1. **本地构建与全量验证**：
   - 每次修改完成后在 `F:\StarCube` 运行：
     ```sh
     npm run build && npm test
     ```
   - 确保所有核心算法、回归与移动端打包配置测试全部通过后再提交。
2. **版本号与正式发版（强制正式签名）**：
   - 发版前同步更新 `mobile/package.json` 中的 `version`（例如 `2.3.0`），并推送对应的 `v<version>` Git 标签（例如 `v2.3.0`）。
   - `.github/workflows/android-apk.yml` 在 `v*` 标签构建时强制校验必须处于 `release` 签名模式，并通过 `apksigner verify` 校验签名有效后才会发布到 GitHub Releases，保证用户手机端应用内热更新可以直接无损覆盖安装。
