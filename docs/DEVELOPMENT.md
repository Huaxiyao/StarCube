# 开发与验证

## 修改与构建

根目录构建和回归需要 Node.js 22 或更高版本，无需安装 npm 依赖。Android 工程使用独立的 `mobile/package.json`，详见[打包与真机验收指南](ANDROID_APP.md)。

```sh
npm run build
npm test
node scripts/test-browser.cjs --check
```

`scripts/app-sources.cjs` 定义离线脚本和样式的加载顺序。构建、构建测试和应用回归共用这一清单。新增文件时把它放在依赖之后、使用方之前。`scripts/build.cjs` 将清单中的源码和求解器内联到 `src/template.html`，生成纳入版本控制的 `starcube.html`。安卓打包脚本再注入原生桥接和 WebView 专用样式。

### 界面代码入口

| 职责 | `src/` 下的文件 |
| --- | --- |
| 启动、应用状态、计时状态机、页面切换与原生返回键 | `app.js` |
| 打乱生成和预取、打乱与展开图显示、触控与双手起表 | `scramble-engine.js`、`scramble-view.js`、`timer-gestures.js` |
| 练习类型、组内原序号、同项目跨组最佳与平均窗口 | `stat-scopes.js`、`stats.js` |
| 统计和记录列表、复盘图表与训练建议、记录和平均值详情 | `record-views.js`、`review-view.js`、`record-details.js` |
| 分组管理、设置、导入导出与备份、应用更新 | `training-groups.js`、`preferences.js`、`data-transfer.js`、`app-update.js` |
| 底部抽屉和对话框手势、短提示与 PB 庆祝 | `mobile-sheets.js`、`ui-feedback.js` |

界面模块通过 `create(el, options)` 接入，共用同一份 `session`，通过回调向计时状态机提交操作。成绩或分组变化后由 `dataChanged()` 更新当前组记录及 `dataVersion`，供列表、图表和详情刷新。持久化键与数据校验仍由原有存储模块维护。

颜色、字号、尺寸和动效变量在 `src/template.html`。公共控件和导航在 `src/styles/base.css`，页面样式按计时、记录、复盘、公式拆分。弹窗与抽屉共用 `sheets.css`，减少动态效果的规则在最后加载的 `motion.css`。

`src/worker-entry.js` 是内置求解器的可编辑 Worker 入口。修改它后，先执行 `node scripts/sync-solver.cjs`，再构建与测试。同步脚本检查并保留已有 cubejs 依赖部分，不重新下载依赖。

本地回归覆盖统计、平均明细、观察提示音、备份提醒、复盘模型、存储与迁移、领域规则与求解器、应用状态和构建一致性。运行器输出各套件与总检查数；测试使用合成记录，不读取日常浏览器的数据。

### 练习类型与数据边界

- `stat-scopes.js` 在内存中按训练组、练习类型和数据版本缓存统计。没有 `subset` 的成绩视为整拧。五个专项值为 `f2l`、`lsll`、`ll`、`zbll`、`pll`。`all` 只用于浏览。单条类型纠正沿用原 UID 和时间，改回整拧时移除 `subset`。
- 计时页以正在使用的打乱为准。重测结束后即使自动切换了下一条打乱，也要在当前显示的成绩上执行罚时、删除和撤销。快划按下时记住 UID，抬手时核对目标。
- 记录页与复盘页共用临时类型选择。训练组或计时类型改变时重新跟随计时页。图表、历史、平均明细、海报和快照沿用全组序号。同项目最佳只在相同项目中跨组比较。
- 分组、练习类型和日期是不同维度。历史和趋势先筛选类型再套用日期。今日练习量使用全组有效成绩，达标率和分段分析只使用整拧。单次详情中的 Ao5 取该次结束的同类窗口。
- 停表先由 `store.put()` 同步写入并校验成绩，再按 UID 更新内存、刷新 `dataVersion`。时间倒序时重新排序。存在外部变更或数据异常时重新加载本地库。存储失败会明确提示，并允许从内存导出备份。
- 安卓页面在计时中将计时区的触控范围扩展到整个应用画面。落指时记分段或停表，等同一拍的手指全部抬起才恢复下方按钮的点击。失焦、切换后台和系统取消触摸时清理触点，已开始的计时继续运行。
- 复盘笔记草稿按成绩 UID 保存在内存中。改判、切换练习类型和进出平均明细均保留草稿，只有点保存或在输入法完成选词后按回车才更新成绩。未提交的草稿不进入 JSON 备份。
- 备份始终包含全部训练组。应用采用替换记录对象的更新方式，条数与上次导出不同时可推迟计算内容指纹。计数相同仍需核对笔记、罚时、练习类型、公式进度等内容，导出时以当次快照为准。

平均值明细从 Ao5 / Ao12 进入，展示最近 N 次成绩。`StarCubeStats.averageDetails` 按有效用时从两端各去掉 5%（向上取整），同分按原序稳定去尾，明细保持原顺序；保留项含 DNF 时平均为 DNF，总和为空。

`averageDetails(records, n, endUid)` 可固定历史窗口的结束成绩；`bestAo5Details(records)` 返回最早的最佳有效窗口。明细与单次详情共用返回路径，只显示一个原生弹窗，返回时恢复焦点与弹窗滚动位置。删除导致父窗口不足 N 次或结束记录不存在时，跳过已失效的父窗口。从计时页打开时保存根视图与页面滚动，「继续计时」清空详情栈并聚焦计时区，不修改组、打乱或计时状态。鼠标/触摸点击根层关闭（click.detail > 0）也回计时区；键盘/辅助技术点击与 Esc 保持返回入口的语义。

日期复盘支持 `today`、`7days` 和 `30days`。调用 `Review.build(records, limit, now)` 时，`now` 可以是日期或毫秒时间戳。当前时段从本地自然日零点算到现在，前期取紧邻的完整 1、7 或 30 天。计算按日历加减，排除未来记录。`shown` 是当前时段的总次数，`points` 至多包含最近 100 条，保留全组序号。`plotTruncated` 标记曲线是否截断。

复盘页的历史和 CSV 共用 `Review.filterHistory(records, limit, now)` 的筛选结果。日期范围按天分段，近 50 次、近 100 次和全部成绩模式保留本组所选类型的完整历史，每次加载 50 条。记录页的「导出本组 CSV」始终导出当前训练组。`Review.historyCsv(entries)` 按倒序写入记录时间、原始用时、状态和打乱公式，沿用 UTF-8 BOM 和 CRLF。导出 CSV 不影响全量 JSON 备份提醒。

两期有效平均和总体标准差只包含有效用时（+2 已计入），标准差采用 Welford 算法且至少需 2 次。DNF 率以全部次数为分母。无数据返回 null，有效次数少于 5 标记小样本，差值为当前减前期。缓存包含数据版本、当前分钟与时区偏移。前台复盘页按分钟同步今日进度与公式到期状态，折叠图表时继续更新。离开复盘或进入后台时取消定时器，回到前台重新校验。窗口内历史修改、删除和撤销复用数据版本更新机制。

范围偏好保存在现有 `starcube.settings.v1.reviewRange`，仅接受字符串 `50`、`100`、`today`、`7days`、`30days`、`all`，旧或非法值回退到 50 次，保留观察及提示音设置。范围改变会重置历史分页与滚动；「全部历史」将范围设为 50。偏好不保存某个绝对日期，重开页面仍进入计时页，日期范围按当前时间重新计算；写入失败沿用已有存储提示，本页筛选继续工作。

删除后撤销使用 `store.remove(uid)` 返回的唯一 `token`，再调用 `store.restore(uid, token)`。恢复标记只确认对应的那次删除，不改写原记录；更晚的删除使旧撤销失效。应用监听 `keys.restoredPrefix` 以同步其他标签页。撤销栈只保留在当前页面，普通导入仍尊重未撤销的删除；存储失败须显示失败且保留可重试的撤销。旧版已打开页面不识别恢复标记，需要刷新到新版。

`StarCubeCoach.build(records, options)` 接收当前组按时间升序排列的成绩及本地学习记录。近 50 把有效整拧用于目标、波动和分段分析，最近两个不重叠的五把窗口用于比较趋势。CFOP 分段超出基准的秒数按各段均时减去整拧原始均时乘以基准占比计算，+2 只计入最终成绩。公式处方复用抽测引擎的 `dueAt` 和权重，选定最多五个同系列题号，评完一题就从本轮移除。

新专项成绩可含 `subset` 字段，沿用 v3 JSON 备份与原存储键。未标记专项的旧成绩指纹保持不变。目标、音效与当日盲拧进度随 `starcube.settings.v1` 留在设备上。计时把数和各专项完成量直接从成绩重算，改判、删除或撤销后会同步变化。

`audio.js` 使用 Web Audio 离线合成。通过用户手势解锁，观察计时在 8 秒和 12 秒提示。显式目标启用配速时，`startPace(seconds)` 和 `updatePace(elapsedMs)` 共用主计时时钟。普通帧仅判断阈值，停表先清除配速音，再按同类单次纪录决定是否播放和弦。

`scene.enqueueTurn('R', 100)` 每次接收一个转动记号，第二个参数是毫秒。积压超过 8 步时立即结算最旧的转动，保持最终贴纸顺序。`scene.flushTurns()` 同步完成所有待转动的步骤并返回 54 个贴纸的状态。`show()` 和 `rotate()` 会接管场景并放弃尚未落位的动画。减少动态效果开启时，队列直接落位。

`backup.js` 按全部训练组的成绩总数判断提醒：自上次导出或「稍后提醒」起净新增 100 条后提醒，首次已有至少 100 条也提醒。导出记录的是发起下载的时点，不能视为确认文件落盘；提醒状态只保存在本机。

`tests/fixtures/legacy-store-v2.js` 保留升级前的存储实现，用于验证迁移后的记录身份。它是测试夹具，不是应用运行时模块。

## 浏览器回归

浏览器测试通过 Chrome DevTools Protocol 操作浏览器，使用 Node.js 内置 WebSocket。必须使用**独立测试配置**：测试会清空该配置中的 StarCube 记录。

先启动已安装的 Chromium 浏览器，开启本地调试端口并指定专用配置目录。下面是 Windows PowerShell 示例，Chrome 路径可按本机安装位置调整：

```powershell
$profilePath = Join-Path (Get-Location).Path 'test-results\chrome-profile'
$chromeArguments = @(
    '--headless=new',
    '--remote-debugging-port=0',
    ('--user-data-dir="' + $profilePath + '"'),
    '--no-first-run',
    '--no-default-browser-check',
    'about:blank'
)
$browserProcess = Start-Process 'C:\Program Files\Google\Chrome\Application\chrome.exe' `
    -ArgumentList $chromeArguments -WindowStyle Hidden -PassThru

# 等待启动生成 DevToolsActivePort 后执行：
$endpointParts = Get-Content (Join-Path $profilePath 'DevToolsActivePort')
$cdpUrl = 'ws://127.0.0.1:' + $endpointParts[0] + $endpointParts[1]
node scripts/test-browser.cjs $cdpUrl all

# 验证完成后只关闭刚启动的测试进程。
$browserProcess | Stop-Process
```

也可用浏览器 `/json/version` 返回的 `webSocketDebuggerUrl` 运行单套：

```sh
node scripts/test-browser.cjs '<isolated-browser-CDP-WebSocket-URL>' existing
```

支持 `existing`、`training`、`review`、`layout`、`usability`、`theme`、`redesign`、`polish`、`enhancements`、`formulas`、`coach`、`mobile` 和 `all`。`all` 顺序执行所有套件，任意一套失败即返回非零退出码。实际检查数以运行报告为准。

`mobile` 在独立浏览器环境中断网加载 `mobile/www/index.html`，模拟原生宿主，使用触摸事件操作四个页面、底部抽屉和对话框。覆盖 320、360、390、430 像素视口、纸白／暖纸／曜黑、44 像素触控区、可计算文字对比度、长打乱、大字号、双手起表和系统减少动态效果的实时切换。还会交替录入整拧与专项，检查类型纠正、平均明细、各项目最佳、海报以及 200% 字号下的文字重叠。原生下拉框通过命中测试和模拟选择事件验证，系统弹窗需在手机上实测。截图与各界面的尺寸检查结果在 `test-results/browser/mobile/`。正式验收仍需安卓真机检查手势、系统栏、输入法和原生反馈。

`coach` 套件自动准备安卓资源，仅在本机回环地址加载 `mobile/www/index.html`，随后模拟断网。覆盖三主题、目标重启恢复、三种处方、触屏计时、音频调度、动画采样和 10 步/秒的队列。截图与采样结果保存在 `test-results/browser/coach/`。

`enhancements` 在断网条件下检查平均值明细与原生弹窗、独立试听、8/12 秒音频调度、不支持音频时的反馈、备份阈值与真实下载、跨标签页状态，以及 1280 / 375 / 320 像素视口。音频断言检查 Web Audio 调度，不能代替实体设备的听感验收。

结果、截图和下载保存在 `test-results/browser/<suite>/`，不提交到 Git。`node scripts/test-browser.cjs --check` 只检查套件能否拼接和解析。运行浏览器验收需连接独立的 Chromium 实例。

`polish` 含 Windows Segoe UI 字体的专项断言，其他系统的字体回退不能用这套断言直接验收。当前浏览器验证使用 Chromium；手机仅做视口与触摸模拟，未覆盖实体设备、真实读屏器或 Safari / Firefox。

## 仓库边界

- `src/` 是后续维护的源码，`scripts/` 是稳定构建和测试入口。
- `.local/` 保存本机整理前的历史资料；不参与构建，也不随 Git 发布。
- `.finesse/`、`test-results/`、依赖目录、环境覆盖文件和常见密钥文件均被忽略。
- 构建保持离线单文件形式；提交前运行构建和本地测试，并确认 `starcube.html` 与当前源码一致。
- `package.json` 的 `private: true` 用来防止意外发布到 npm，与 GitHub 仓库的公开/私有设置无关。

项目原始代码尚未指定开源许可证；cubejs 的第三方许可单独记录在 `THIRD_PARTY_NOTICES.md`。
