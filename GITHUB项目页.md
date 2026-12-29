# DDL 不爆炸

> 面向大学生的学习节奏控制台。把 DDL 拆小，把今天过好。

![DDL 不爆炸 今日救援界面](promo-assets/today.jpg)

DDL 不爆炸把“堆在一起的截止日期”拆成今天能完成的步骤，并把真实投入留下来，让下一次计划更准。核心任务管理是纯前端静态网页；学习社区与 DeepSeek Harness 左侧栏是可选能力。

## 功能

- **今日救援**：今天最值得做的 1–4 步、预计耗时、完成标准、压力指数与减压方案。
- **任务录入**：标题、截止时间、交付物、优先级；支持“一句话录入”，自动识别日期、字数和任务类型。
- **自动拆解与排期**：依赖、认知负荷、返工代价、课表约束、高效时段和缓冲一起生成。
- **DDL 风险雷达**：风险分数、未来 7 天压力、DDL 扎堆、低效时段与进度落后。
- **周计划**：08:00–23:00 的时间块地图，深度 / 碎片任务分派，课程冲突自动避开。
- **行为画像与周复盘**：实际 vs 预估、拖延率、危险时段、高压力周与规则建议。
- **目标预测**：可行性、总投入、时间缺口、瓶颈与阶段路线。
- **学习社区**：匿名身份、公开监督计划、每日打卡、评论、加油、动态与举报。
- **DeepSeek Harness 左侧栏**：内嵌完整网页，自动启动 / 复用本地服务；四个模型工具。
- **数据交换**：完整 JSON 导出 / 导入，插件结果可回导渲染。

## 快速开始

### 只体验网页

```text
双击 DDL不爆炸_单文件版.html
```

单文件版已经内联 CSS/JS，不依赖同目录资源；适合压缩包预览或单独发送。

### 完整项目

```bash
# 任意静态服务器
python -m http.server 8000
# → http://localhost:8000
```

### 学习社区

```bash
node community-server/server.mjs
# → http://127.0.0.1:8787/
```

首次启动会在 `community-server/data/community.json` 写入示例数据。社区与个人任务数据分离；只有主动发布的公开内容会进入社区。

### DeepSeek Harness 左侧栏

```bash
dsh plugin --profile desktop add /path/to/dsh-plugin-ddl-coach
```

完整退出并重新打开 Harness（或刷新窗口），左侧栏会出现「DDL 不爆炸」。Host 端会自动在 `127.0.0.1:8787` 启动网页 + 社区服务；如果已有服务则复用。

## 截图

| 今日救援 | 任务拆解 |
|---|---|
| ![](promo-assets/today.jpg) | ![](promo-assets/decompose.jpg) |

| 周计划 | 完成闭环 |
|---|---|
| ![](promo-assets/week.jpg) | ![](promo-assets/complete.jpg) |

> 社区与 DSH 部分在 `产品宣传页.html` 中以界面示意展示；核心功能截图来自实际运行界面。

## 架构

```text
静态网页（localStorage）
  ├─ 今日救援 / 风险雷达 / 周计划 / 画像 / 目标 / 复盘
  ├─ 学习社区客户端 → /api/community
  └─ 数据导出 / 导入 JSON

学习社区（零依赖 Node + JSON）
  ├─ 匿名账号 / 公开计划 / 监督小组
  ├─ 打卡 / 评论 / 加油 / 动态 / 举报
  └─ Docker 命名卷持久化

DeepSeek Harness 插件
  ├─ 左侧栏 iframe → 127.0.0.1:8787
  ├─ 自动启动 / 复用社区服务
  └─ 四个 ddl_* 工具
```

## 项目结构

```text
index.html                    页面骨架
styles.css                    设计系统与响应式布局
app.js                        数据模型、排期、画像、目标与社区前端
DDL不爆炸_单文件版.html         CSS/JS 内联版
community-server/              零依赖 Node 社区服务
dsh-plugin-ddl-coach/          DSH 左侧栏 + 四个工具
产品宣传页.html                产品宣传网页
DDL不爆炸_宣传片_增强版.mp4     1080p 演示视频
DDL不爆炸_网页与插件_使用说明.pdf  33 页使用说明
需求与设计说明.md               需求、结构、AI 工具记录
测试与改进记录.md               测试矩阵与问题修复记录
视频脚本与分镜.md               视频脚本与分镜
```

## 测试

```powershell
node community-server/test.mjs
```

已验证：

- 社区 API：注册 / 登录、发帖、加入、打卡、评论、加油、动态、举报、重启持久化。
- 网页：任务创建、自动拆解、排期、画像、目标、复盘、导入 / 导出。
- DSH：左侧栏入口、内嵌页加载、服务健康。
- 单文件版：无外部 CSS/JS 依赖。

限制：

- 图片 OCR 依赖浏览器 `TextDetector`；Windows 版 Edge / Chrome 通常不可用，应用提供文字校对。
- 社区是单进程 JSON 服务，适合班级 / 小团队；没有管理员后台。
- 公开仓库：<https://github.com/huamiaomiaomiao/ddl-no-boom>。本文件可作为 GitHub 项目页的补充介绍。

## AI 工具

- **DeepSeek Harness**：开发、调试、验收与工具调用验证。
- **Qoder**：未使用（不虚构使用记录）。

网页端的分析、预测和排期由本地确定性规则计算；模型不进入网页运行时，保证结果可复现。

## 文档

- [产品宣传页](产品宣传页.html)
- [需求与设计说明](需求与设计说明.md)
- [测试与改进记录](测试与改进记录.md)
- [视频脚本与分镜](视频脚本与分镜.md)
- [完整使用说明](DDL不爆炸_网页与插件_使用说明.pdf)
- [社区服务](community-server/README.md)
- [DSH 插件](dsh-plugin-ddl-coach/README.md)
- [部署说明](DEPLOY.md)

## 说明

课程：AI Introduction（人工智能概论）· 2026 秋季学期。作者：金戴航、张若雨、朱思宇、齐歆萌、刘沐融。

公开仓库：<https://github.com/huamiaomiaomiao/ddl-no-boom>。作品版权归作者所有，转载前请联系作者。
