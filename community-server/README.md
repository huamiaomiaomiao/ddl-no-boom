# DDL 不爆炸 · 社区服务

零依赖 Node 服务，为静态网页提供真实的多用户学习社区：匿名账号、发布计划、加入监督小组、每日打卡、加油、评论、同路人动态和轻量举报治理。

社区数据单独保存在 JSON 文件中；网页端的任务、课表、行为记录和目标仍然只保存在各自浏览器的 `localStorage`，两者不会自动同步。

## 本地运行

要求 Node 22.19+（推荐 24）。

```powershell
# 在项目根目录
node community-server/server.mjs
```

打开终端输出的地址，默认：

```text
http://127.0.0.1:8787
```

服务同时托管 `index.html` / `styles.css` / `app.js`，并把 API 挂在 `/api/community`。首次启动会自动创建：

```text
community-server/data/community.json
```

数据文件包含社区账号、计划、打卡、评论与举报记录。示例计划只在数据为空时写入，之后不会被覆盖。

自定义端口和数据文件：

```powershell
$env:PORT = "8788"
$env:COMMUNITY_DATA_FILE = "D:\ddl-data\community.json"
node community-server/server.mjs
```

## Docker 部署（网页 + 社区）

在项目根目录：

```bash
docker compose up -d --build
```

- 网页：`http://服务器地址/`
- 社区 API：由 Nginx 反向代理 `/api/community/` 到 `community:8787`，不直接暴露端口。
- 社区数据：Docker 命名卷 `ddl-no-boom-community-data`，容器重建不会丢失。

备份与恢复：

```bash
# 备份
docker run --rm -v ddl-no-boom-community-data:/data -v "$PWD":/backup alpine \
  tar czf /backup/community-backup.tgz -C /data .

# 恢复（先停止社区）
docker compose stop community
docker run --rm -v ddl-no-boom-community-data:/data -v "$PWD":/backup alpine \
  sh -c "rm -rf /data/* && tar xzf /backup/community-backup.tgz -C /data"
docker compose start community
```

纯静态托管（Netlify / GitHub Pages / 只运行 Nginx）只能运行任务管理；社区会显示「服务未连接」。如需把静态网页和独立 API 分域部署，启动社区时设置允许的来源：

```powershell
$env:COMMUNITY_ALLOWED_ORIGIN = "https://your-site.example"
```

并在网页端设置 API 根地址（在浏览器控制台执行一次）：

```js
localStorage.setItem('ddl_community_api_base', 'https://community.example.com/api/community')
```

跨域部署必须同时配置 HTTPS、CORS 和反向代理；同域部署（Docker 方案）不需要这些设置。

## 环境变量

| 变量 | 默认 | 说明 |
|---|---|---|
| `PORT` / `COMMUNITY_PORT` | `8787` | 监听端口 |
| `HOST` | `0.0.0.0` | 监听地址 |
| `COMMUNITY_DATA_FILE` | `community-server/data/community.json` | JSON 数据文件 |
| `SERVE_STATIC` | `true` | 是否同时托管静态网页；Docker 中设 `false` |
| `COMMUNITY_SEED_DEMO` | `true` | 首次空库时写入 4 个示例计划；生产可设 `false` |
| `COMMUNITY_TIME_ZONE` | `Asia/Shanghai` | 打卡「今天」的时区 |
| `TRUST_PROXY` | `false` | 位于可信 Nginx 后时设为 `true`，用 `X-Real-IP` 做限流 |
| `COMMUNITY_ALLOWED_ORIGIN` | 空 | 需要跨域时的前端来源，例如 `https://your-site.example` |
| `COMMUNITY_LOG` | 开启 | 设为 `false` 可关闭请求日志 |

## 账号与安全

- 昵称 + 社区口令注册；口令使用 scrypt + 随机 salt 哈希，服务端不保存明文。
- 会话 token 由 HMAC-SHA256 签名，默认 30 天有效；浏览器存在 `localStorage` 的 `ddl_community_session_v1`。
- 没有邮箱找回或密码重置；忘记口令只能换昵称重新加入。示例账号不可登录。
- API 不读取网页 localStorage，不访问文件系统之外的数据；只接受 JSON 请求体，限制 64KB。
- 写操作有速率限制：注册、登录、发帖、评论、举报分别计数。
- 所有用户内容在网页端转义后渲染；服务端会去除控制字符并限制长度。
- 举报达到 3 个不同账号后自动隐藏计划。没有管理员后台；生产运营应增加人工审核、封禁和申诉流程。

> 这是一个可运行的课程 / 小团队社区原型，不应直接当作大型公开社交平台。公网部署请使用 HTTPS，并明确告知用户：昵称、公开计划、打卡和评论对其他成员可见。

## API 摘要

所有成功响应为 `{ "ok": true, ... }`；失败为：

```json
{ "ok": false, "error": { "code": "AUTH_REQUIRED", "message": "请先加入社区或登录。" } }
```

认证方式：

```http
Authorization: Bearer <token>
```

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/community/health` | 健康检查与公开统计 |
| POST | `/api/community/register` | `{nickname, passcode, avatar, focus}` |
| POST | `/api/community/login` | `{nickname, passcode}` |
| GET | `/api/community/me` | 当前身份、统计、待打卡 |
| PATCH | `/api/community/me` | 修改头像 / 关注 / 简介 |
| GET | `/api/community/posts?limit=20&type=exam&sort=latest` | 公开广场 |
| POST | `/api/community/posts` | 发布计划 |
| GET | `/api/community/posts/:id` | 计划详情、打卡、评论 |
| POST | `/api/community/posts/:id/join` | 加入 / 退出监督小组 |
| POST | `/api/community/posts/:id/checkins` | `{note, progress}`，每天一次 |
| POST | `/api/community/posts/:id/comments` | `{content}` |
| POST | `/api/community/posts/:id/reactions` | 切换「加油」 |
| POST | `/api/community/posts/:id/report` | `{reason}` |
| GET | `/api/community/mine` | 我发起的 / 我监督的 |
| GET | `/api/community/activity` | 监督小组动态 |

打卡的「每天」由 `COMMUNITY_TIME_ZONE` 决定。同一用户对同一计划每天只能打卡一次；连续天数按该计划下的打卡日期计算。

## 测试

```powershell
node community-server/test.mjs
```

测试使用临时数据文件，覆盖注册 / 登录、发帖、加入监督、重复打卡拒绝、评论、加油、动态、未登录拒绝、举报、重启后数据与会话保留。

## 设计边界

- 一个 Node 进程 + JSON 文件，适合班级、社团和课程演示；更高并发建议迁移到 SQLite / PostgreSQL。
- 没有实时推送，动态在打开页面或手动刷新时更新。
- 没有图片 / 文件上传，避免额外存储和审核负担。
- 社区身份与本地任务数据分离：社区不会读取你的任务、课表、行为记录或目标；只有你主动发布的内容会进入社区。
- 示例计划用于展示，真实用户加入后也可以打卡；示例账号不可登录。
