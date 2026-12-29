# dsh-plugin-ddl-coach

DeepSeek Harness 的独立能力入口：

- 在 **左侧栏** 增加「DDL 不爆炸」入口，点击后直接在 Harness 主面板内嵌完整网页；
- 同时注册四个学习分析工具，用来分析网页导出的学习历史，并输出可直接导回网页的结构化 JSON。

插件加载时会自动启动 `community-server/server.mjs`，在 `http://127.0.0.1:8787/` 同时提供网页和社区 API；如果该端口已经有独立运行的社区服务，会直接复用它，不重复启动。界面运行在独立 iframe origin 中，不能读取 Harness 的 DOM 或存储。

### 本机模式

插件固定打开本机应用：

```text
http://127.0.0.1:8787/
```

不依赖 `8790` 或主讲人电脑。适合只使用自己的任务、课表和本地社区。

要参加主讲人的班级社区，用系统浏览器打开主讲人提供的局域网地址（通常是 `http://主讲人IP:8790/`）；插件本身不会连接远端社区。

## 左侧栏内嵌应用

- 入口标题：**DDL 不爆炸**；整行（图标和文字）都可以点击打开。
- 页面包含刷新和在系统浏览器打开两个按钮，并显示本地服务连接状态。
- 应用与 Harness 分离：任务数据保存在 `127.0.0.1:8787` 这个 origin 的 `localStorage`；社区数据保存在 `community-server/data/community.json`。
- 如果服务没有启动：页面会显示「本地应用还没有启动」和「重试」按钮，而不是空白 iframe。也可以先运行 `node community-server/server.mjs`，再点「重试」；端口被其他程序占用时，插件会打印启动失败日志。
- 插件必须从本仓库以链接方式安装（`plugin add` 本目录）。因为 Host 半会按相对路径加载 `community-server/server.mjs`，把插件单独复制到别处会导致内嵌服务无法启动，但四个工具仍然可用。

## 能力

| 工具 | 输入 | 输出 |
|---|---|---|
| `ddl_behavior_analysis` | 网页导出 JSON / 历史记录 | 实际 vs 预估耗时、拖延类型、危险时段、高压力周、个人学习画像 |
| `ddl_goal_forecast` | 目标参数 + 历史 JSON | 可行性、难度、总投入、时间缺口、瓶颈、分阶段路线 |
| `ddl_task_plan` | 任务描述 + 截止日 + 个人课表 | 任务拆解、时间块排期、最晚启动日、DDL 风险 |
| `ddl_emergency_rescue` | 多个待办任务 JSON | 重新排期、建议后置步骤、取舍说明 |

所有结果统一为：

```json
{
  "schemaVersion": 1,
  "kind": "behavior_analysis | goal_prediction | task_plan | ddl_rescue",
  "source": "dsh-plugin-ddl-coach",
  "sourceLabel": "DDL 不爆炸 · 学习行为教练",
  "generatedAt": "2026-12-03T08:00:00.000Z",
  "data": {}
}
```

把整段 JSON 从工具结果中复制出来，在网页里打开「数据与演示 → 导入数据 / 插件结果」即可渲染。行为分析会出现在行为画像页的插件洞察区，目标预测会进入目标页的插件结果入口。

## 安装到本机 Harness

在项目根目录执行（PowerShell）：

```powershell
& "D:\deepseek\resources\runtime\cli\bin\dsh.cmd" plugin --profile desktop add "C:\Users\Au\Desktop\ai导论作业\dsh-plugin-ddl-coach"
```

随后完整退出并重新打开 DeepSeek Harness（或在插件管理中确认已启用 `dsh-plugin-ddl-coach`）；如果插件是被热加载的，刷新当前 DSH 窗口即可。左侧栏应出现「DDL 不爆炸」；首次打开页面时 Host 半会自动启动本地网页 + 社区服务，通常不需要另开终端。

验证内嵌服务（可选）：

```powershell
Invoke-RestMethod http://127.0.0.1:8787/api/community/health
```

返回 `service: ddl-no-boom-community` 即表示网页和社区 API 已就绪。插件 Host 日志会打印：

```text
[dsh-plugin-ddl-coach] DDL app ready at http://127.0.0.1:8787/
```

验证组合中已经包含插件：

```powershell
& "D:\deepseek\resources\runtime\cli\bin\dsh.cmd" --profile desktop --dump-config | Select-String "ddl-coach"
```

如果 `plugin add` 只安装了依赖但没有挂载 bundle，请检查 `C:\Users\Au\.dsh\profiles\desktop\package.json`：

```json
{
  "dependencies": {
    "dsh-plugin-ddl-coach": "link:C:/Users/Au/Desktop/ai导论作业/dsh-plugin-ddl-coach"
  },
  "dsh": {
    "profile": {
      "bundles": [
        "@deepseek-ai/dsh-base",
        "@deepseek-ai/dsh-web-app",
        "dsh-context",
        "dsh-plugin-ddl-coach"
      ]
    }
  }
}
```

如果本地包被 pnpm 复制而不是链接，修改插件源码后需要重新执行 `plugin add` 或更新依赖。

> 本插件依赖 DSH 已提供的 `@deepseek-ai/dsh-tools`。当前桌面端版本为 `0.2.1-rc.5`，插件声明 peer 版本 `>=0.2.1-rc.5`。

## 使用

1. 在网页里完成一些任务，或使用内置示例数据。
2. 打开「节奏配置 → 数据与演示 → 导出全部数据」。
3. 把导出的 JSON 上传/粘贴到 DeepSeek Harness 对话中，并明确调用工具，例如：

```text
这是 DDL 不爆炸导出的学习数据。请调用 ddl_behavior_analysis，
window_weeks 用 8，分析我的耗时偏差、拖延类型、危险时段和高压力周。
```

4. 复制工具返回的 JSON 代码块，回到网页：
   - 「节奏配置 → 导入数据 / 插件结果」；
   - 或行为画像页的「导入插件结果」；
   - 网页会识别 `kind` 并渲染为插件报告。

目标预测示例：

```text
请调用 ddl_goal_forecast，用我上传的 bundle_json 分析：
目标：传播学期末复习；类型：exam；截止：2027-01-10；
每周可投入 8 小时；当前进度 20%；规模：medium。
```

任务拆解 / 急救示例：

```text
请调用 ddl_task_plan，任务名：传播学概论期末课程论文，
截止：2026-12-20，类型：paper，优先级：high，
交付物：3000 字 PDF，使用我上传的课表和高效时段排期。
```

```text
请调用 ddl_emergency_rescue。tasks_json 里是三个即将 DDL 的任务，
请保住高优先级交付闭环，明确哪些低优先级步骤应该后置。
```

## 输入 JSON 兼容格式

`bundle_json` 可以接收网页完整导出：

```json
{
  "app": "DDL 不爆炸",
  "schemaVersion": 1,
  "profile": {},
  "tasks": [],
  "behaviorLog": [],
  "goals": [],
  "pluginResults": []
}
```

也可以接收更轻的行为记录数组：

```json
[
  {
    "taskName": "传播学概论 · 读书报告",
    "taskType": "paper",
    "estimateMinutes": 80,
    "actualMinutes": 112,
    "plannedDate": "2026-10-06",
    "plannedStart": "20:00",
    "plannedEnd": "21:20",
    "completedAt": "2026-10-06T23:12:00+08:00",
    "wasOverdue": true,
    "pressureScore": 58
  }
]
```

`tasks` 里已完成的 `subtasks` 会被自动转换为行为记录。若同时提供 `behaviorLog` 和 `tasks`，`behaviorLog` 优先，但会用任务记录补齐缺失项。

## 开发与验证

核心规则在 `lib/core.js`，没有 Cordis / DSH 依赖，可以直接用 Node 测试：

```powershell
& "C:\Users\Au\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe" test/core.test.mjs
```

`lib/index.js` 只负责参数声明、输入解析和 `defineTool` 注册。修改工具 schema 后需要重启 Harness。

## 设计约束

- 不读取任意本地文件；数据只从工具参数进入。
- 不写入网页 localStorage；网页端仍然是唯一的数据所有者。
- 所有预计耗时、可行性评分都是规则推演，不替代真实执行记录。
- 输出时间使用 ISO 8601；网页端按浏览器本地时区展示。
