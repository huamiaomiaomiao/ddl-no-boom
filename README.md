# DDL 不爆炸

> **AI Introduction（人工智能概论）** · 2026 秋季学期 · 本科小组作品  
> 把大作业拆成今天能完成的一小步。

- 展示页：<https://huamiaomiaomiao.github.io/ddl-no-boom/>
- 交互作品：<https://huamiaomiaomiao.github.io/ddl-no-boom/app/>
- 项目仓库：<https://github.com/huamiaomiaomiao/ddl-no-boom>

> **当前状态**：仓库与 GitHub Pages 已开通；`meta.json` 的组员署名仍是占位、`consent` 保持 `false`，提交课程展前补齐。

## 这是什么

面向大学生的**任务拆解、避课排期与 DDL 风险雷达**。纯前端静态网页，不需要后端、不需要登录、不需要构建或安装依赖；所有学习数据只保存在当前浏览器的 `localStorage` 中。

主要功能：

- **自动拆解**：按论文、编程、展示、复习、通用五类模板，把大作业拆成带前置依赖、预计时长、完成标准的小步骤。
- **避课排期**：结合课表、高效时段、每日上限、学习风格与缓冲时间，自动寻找连续时间块。
- **DDL 风险雷达**：红 / 黄 / 绿三档风险、风险分数、未来 7 天压力预测、DDL 扎堆与逾期提醒。
- **急救与双方案**：过载时给出后置低优先级任务 / 拆分步骤的方案；急救重排提供前后对比；同一任务可对比「提前完成」与「DDL 冲刺」。
- **今日救援与周复盘**：今天先做什么、每步多久、怎样算完成；周复盘给出完成率、按时收工率、耗时低估画像与本地规则建议。
- **节奏配置**：课表、固定事项、高效时段、专注时长、学习风格、每日上限、返工缓冲与课程优先级。

## 公开版隐私清理

这个版本是从小组原始作业整理出的公开发布版，已经处理了以下内容：

- 移除脚本中所有模型 / 接口预留示例、接口注释与对应界面文案，改为诚实的本地规则说明；页面不再出现 "AI 接口预留" 之类的字眼。
- 移除隐藏的浏览器调试入口，不再向控制台暴露内部状态。
- 演示用户从虚构的具名学生改为匿名的「本机用户」。
- 不包含任何 API Key、访问令牌、Cookie、账号密码、后端地址或第三方统计脚本。
- 不包含课堂翻拍照片、带相机水印的图片或 `.DS_Store`；仓库中的图片只有本作品自己的界面截图与封面。
- 演示课程、任务和完成记录均为虚构示例，可在「节奏配置 → 数据与演示」中一键重置。

页面运行的网络事实：展示页只使用内联样式并加载同仓库图片；作品只加载同目录的 `styles.css` 与 `app.js`；两者都没有 `fetch`、XHR、WebSocket、字体 CDN、图表库或埋点。

## 目录结构

```text
.
├── index.html                  # 作品展示页（课程作品墙入口）
├── meta.json                   # 课程作品展元数据（repo / authors / consent 等）
├── app/                        # 「DDL 不爆炸」可交互作品
│   ├── index.html
│   ├── app.js
│   └── styles.css
├── assets/
│   ├── cover.png               # 课程作品墙 1:1 封面，800×800
│   ├── app-today.png           # 展示页截图
│   ├── app-radar.png
│   └── app-week.png
├── scripts/
│   └── package-work.py         # 生成课程展提交目录
├── preview-card.html           # 老师作品墙卡片的本地预览（不提交）
├── course-submission/          # 由脚本生成，已加入 .gitignore
├── README.md
├── .nojekyll                   # GitHub Pages：跳过 Jekyll
└── .gitignore
```

## 本地预览

推荐用任意静态服务器打开，`localStorage` 兼容性更稳定：

```bash
cd ddl-no-boom
python3 -m http.server 8000
```

然后访问：

- 展示页：<http://localhost:8000/>
- 交互作品：<http://localhost:8000/app/>

直接双击 `index.html` 或 `app/index.html` 也可以运行（不依赖网络）。

## GitHub 仓库与 Pages

- 仓库：<https://github.com/huamiaomiaomiao/ddl-no-boom>
- 展示页：<https://huamiaomiaomiao.github.io/ddl-no-boom/>
- 交互作品：<https://huamiaomiaomiao.github.io/ddl-no-boom/app/>

仓库为 **Public**，GitHub Pages 使用 **Deploy from a branch → main / (root)**；根目录已包含 `.nojekyll`，不需要构建。后续修改可以直接在 GitHub 网页编辑，或 `git clone` 后在本地修改、提交并推送到 `main`，Pages 会自动更新。

如果要在其他账号或组织下复刻，把仓库链接中的 `huamiaomiaomiao` 与 `ddl-no-boom` 替换成新的用户名 / 仓库名，并同步更新 `meta.json` 的 `repo`、`links` 以及展示页里的仓库链接。

> **提交课程展前还要补齐**：展示页「小组分工」四张卡片与 `meta.json` 的 `authors` 仍是「待填写姓名」，需改成真实姓名；全组同意公开署名后，把 `meta.json` 的 `consent` 改为 `true`。详见下方提交清单。

## 小组协作（对应课件“把每位组员的 GitHub 账号加入项目仓库”）

- **仓库所有者**在仓库 **Settings → Collaborators → Add people** 中把每位组员的 GitHub 账号加为协作者（建议给 Write 权限），由组员本人接受邀请。
- 每位组员**用自己的 GitHub 账号** clone、commit、push；课程展卡片上的 Contributors 由默认分支的提交记录统计，不要只用 owner 的账号代提交。
- 展示页的「小组分工」按**调研、设计、实现、测试、汇报**写清每人实际负责的内容；具体分工请替换 `index.html` 里的四张分工卡片。
- 课件允许在**本人同意**后附上对应的 GitHub 主页链接；如需添加，可在分工卡片中加入 `<a href="https://github.com/…">GitHub</a>`。不需要链接时保持现状即可，不要公开学号或私人联系方式。
- 全组确认公开署名后再把 `meta.json` 的 `consent` 改为 `true`。

## 提交到课程作品展

课程作品展由任课老师维护，当前仓库与提交指南：

- 仓库：<https://github.com/yhong91/ai-dsh-showcase>
- 指南：<https://github.com/yhong91/ai-dsh-showcase/blob/template/docs/SUBMISSION.md>

规则可能更新，**以老师仓库当天的 `docs/SUBMISSION.md` 与 PR 模板为准**。按照当前指南，学生只能通过 PR 新增一个 `works/<id>/` 目录；不能改动老师仓库的其他文件。

### 1. 生成提交目录

```bash
python3 scripts/package-work.py
# 确认无警告后再生成一次严格版本
python3 scripts/package-work.py --strict
```

脚本会检查 `meta.json`、文件类型、隐藏文件、疑似 12 位学号的文件名，并只复制网页静态文件和 `meta.json`，输出：

```text
course-submission/works/2026f-group-ddl-no-boom/
├── index.html
├── meta.json
├── app/
└── assets/
```

它不会把 `README.md`、`scripts/`、`preview-card.html` 或 `.gitignore` 放进提交目录。

### 2. 本地预览作品墙卡片

可以直接打开本仓库根目录的 `preview-card.html`（它由老师仓库的 `scripts/preview.py` 生成，样式与线上卡片一致）。修改 `meta.json` 或封面后，请重新运行预览脚本，`preview-card.html` 才会反映最新信息。可以用老师仓库重新生成：

```bash
git clone --depth 1 --branch template https://github.com/yhong91/ai-dsh-showcase.git /tmp/ai-dsh-showcase-template
python3 /tmp/ai-dsh-showcase-template/scripts/preview.py \
  course-submission/works/2026f-group-ddl-no-boom \
  --out preview-card.html
```

### 3. 提 PR

没有安装 GitHub CLI 可跳过本节，直接使用下面的网页上传路线。首次使用 `gh` 先登录：

```bash
gh auth login --hostname github.com --git-protocol https --web
```

```bash
# 1) fork（已 fork 则跳过）
gh repo fork yhong91/ai-dsh-showcase --clone=false

# 2) 克隆自己的 fork，并从 template 分支起步
gh repo clone huamiaomiaomiao/ai-dsh-showcase
cd ai-dsh-showcase
git fetch origin template
git checkout -b submit/2026f-group-ddl-no-boom origin/template

# 3) 复制作品目录并本地严格校验
cp -R /path/to/ddl-no-boom/course-submission/works/2026f-group-ddl-no-boom works/
python3 scripts/build.py --strict

# 4) 推送并创建 PR（base=main，head=你的 fork 的 submit 分支）
git add works/2026f-group-ddl-no-boom
git commit -m "提交作品：DDL 不爆炸（2026f-group-ddl-no-boom）"
git push -u origin submit/2026f-group-ddl-no-boom
gh pr create --repo yhong91/ai-dsh-showcase --base main \
  --head huamiaomiaomiao:submit/2026f-group-ddl-no-boom \
  --title "提交：DDL 不爆炸（AI 创意项目 · 本科）" --web
```

没有安装 `gh` 时，使用老师指南里的 **路线 B：GitHub 网页上传**：fork 老师仓库 → 切到 `template` 分支 → 进入 `works/` → 上传整个 `2026f-group-ddl-no-boom` 文件夹 → 新建 `submit/2026f-group-ddl-no-boom` 分支 → 向 `main` 提 PR。

提交前确认：

- [ ] 全组已同意公开署名，`meta.json` 的 `consent` 为 `true`；
- [ ] `authors` 只有真实姓名，没有学号、班级、成绩等个人信息；
- [ ] 作品网页、文件名、截图中没有学号、凭据或私人信息；
- [ ] `repo` 是自己公开可访问的 GitHub 仓库地址；
- [ ] 已在老师仓库本地运行 `python3 scripts/build.py --strict` 通过；
- [ ] PR 只新增 `works/2026f-group-ddl-no-boom/` 一个目录。

合并后，作品页会位于 `https://yhong91.github.io/ai-dsh-showcase/works/2026f-group-ddl-no-boom/`，作品墙卡片显示「项目仓库」与 `meta.links` 中的「在线体验」链接。

> 如果 `works/2026f-group-ddl-no-boom` 已被其他组占用，换一个未使用的 id（例如 `2026f-group-ddl-no-boom-2`），同时修改 `scripts/package-work.py` 里的 `WORK_ID`。

## 课程作品墙卡片对应关系

老师幻灯片中的三项提交要求，在本仓库中的对应物：

| 幻灯片要求 | 本仓库 |
| --- | --- |
| ① 展示页面（必交） | `index.html`，包含用途、操作、界面预览与源码入口 |
| ② GitHub 项目仓库地址（必交） | 自己仓库的公开地址，写入 `meta.json` 的 `repo` |
| ③ 已经发布的网站（可选） | 自己仓库的 GitHub Pages，写入 `meta.json` 的 `links`（「在线体验」） |

`preview-card.html` 展示的是老师仓库根据 `meta.json` 生成的卡片效果（封面、作品名、作者、简介、「项目仓库」链接）。

如果暂时不部署自己的 GitHub Pages，可以删掉 `meta.json` 里的 `links` 数组；展示页里的「点我试试交互」仍会打开随作品目录一起提交的 `app/`，不影响访客体验。

## 隐私与数据

- 学习数据只写在当前浏览器的 `localStorage` 中，键名为 `ddl_no_boom_state_v1`；换浏览器或清理站点数据会得到一份新的示例数据。
- 没有任何账号系统、云端同步、统计或追踪；请勿把真实的学号、密码、API Key 等写入任务描述或提交到仓库。
- 演示中的课程名、任务名和完成记录均为虚构示例，可一键重置。
- 提交课程展前必须把展示页与 `meta.json` 中的「待填写姓名」替换成真实姓名；未确认的 `consent` 必须保持 `false`。
- 需要撤下课程展作品时，按老师指南联系任课老师；自己的 GitHub Pages 可直接删除仓库或在 Settings → Pages 关闭。

## 测试记录

- 展示页与作品在 Chrome 无头环境中按 `1440×1000` 与 `390×844` 两种视口验证：无控制台错误、无外部网络请求、无横向溢出，三张截图均能加载；「点我试试交互」能进入 `/app/`。
- 作品功能实测：示例数据加载、四视图切换、录入任务并按通用模板自动拆解/排期、完成一步并记录实际用时、刷新后 localStorage 持久化、双方案对比、急救重排弹窗、周计划翻周、周复盘渲染。
- 课程作品展：`scripts/preview.py` 生成的单卡预览正常；把 `consent` 临时置为 `true` 后，老师在 `template` 分支上的 `python3 scripts/build.py --strict` 构建通过（发布 1：本科 1 / 硕士 0）。公开提交前仍需补齐组员姓名并取得全组同意。

## 版权

本项目为 AI Introduction（人工智能概论）课程小组作业，著作权归小组作者所有，仅用于课程展示。转载或使用请联系作者，并遵守学校与课程的要求。
