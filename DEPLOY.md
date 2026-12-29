# 把「DDL 不爆炸」部署成网站

这个项目有**两种部署形态**：

1. **只有任务管理**：纯静态网页，只需把 `index.html`、`styles.css`、`app.js` 放到任意能通过 HTTP 访问的目录。所有任务、课表和行为记录留在每位访客自己的浏览器。
2. **网页 + 学习社区**：额外运行零依赖的 `community-server/` Node 服务，提供真实跨设备的社区账号、计划、监督小组、打卡和评论。项目附带的 Docker Compose 会同时启动 Nginx 网页和社区容器，并把 `/api/community/` 反向代理到 Node。

项目已经附带 Docker / Nginx 配置，可直接用于云服务器。

> 重要：即使部署了社区，**任务、课表、行为记录和目标也不会自动共享**。社区只共享用户主动发布的计划、打卡与评论。社区数据保存在服务器 JSON / Docker 卷中，详见 [community-server/README.md](community-server/README.md)。

> 可选：`dsh-plugin-ddl-coach/` 是给 DeepSeek Harness 使用的本地插件，**不需要部署到网站**。访客可以在网页里导出自己的 JSON，在 Harness 里分析后再把结构化结果导回网页；插件不会成为网站后端，也不会共享数据。安装方法见 [dsh-plugin-ddl-coach/README.md](dsh-plugin-ddl-coach/README.md)。

---

## 方案零：云服务器 + Caddy 自动 HTTPS（推荐正式班级社区）

这是最省事的完整部署：**页面、学习社区 API、社区数据全部在同一台云服务器、同一个 HTTPS 域名下**，不需要配置跨域。

准备：

- Ubuntu 22.04 / 24.04 云服务器；
- 一个域名，A 记录指向服务器公网 IP；
- 安全组 / 防火墙放行 **80** 和 **443**；
- 中国大陆服务器绑定域名通常需要 ICP 备案。

在服务器上：

```bash
# 安装 Docker
curl -fsSL https://get.docker.com | sh

# 把项目放到服务器，例如 /opt/ddl-no-boom
cd /opt/ddl-no-boom

# 设置域名
cp .env.example .env
# 编辑 .env，把 DDL_DOMAIN 改成你的域名
# 例如：DDL_DOMAIN=ddl.example.com

# 启动：Nginx 页面 + Node 社区 + Caddy HTTPS
docker compose -f docker-compose.prod.yml up -d --build

docker compose -f docker-compose.prod.yml ps
```

访问：

```text
https://你的域名/
```

社区数据保存在 Docker 卷 `ddl-no-boom-community-data`，重建容器不会丢失。首次空库默认不写示例计划；如果需要示例，把 `.env` 中的 `COMMUNITY_SEED_DEMO` 改为 `true`。

Caddy 会自动申请并续期 HTTPS 证书。不要同时再启动旧的 `docker-compose.yml`，避免争用 80/443 端口。

> 如果已有本地 `community-server/data/community.json`，要迁移到云服务器，请先备份，再按下文“社区数据备份与恢复”复制到卷里；迁移前确认账号和公开内容已获得成员同意。
>
> 例：先 `docker compose -f docker-compose.prod.yml stop community`，再把本地 `community-server/data/community.json` 复制到卷 `ddl-no-boom-community-data` 的 `/data/`，最后 `start community`。不要把这个 JSON 提交到 GitHub。

---

## 方案一：不买服务器，最快上线（推荐先试）

### A. Netlify Drop

1. 打开 [Netlify Drop](https://app.netlify.com/drop)，登录免费账号。
2. 把整个项目文件夹拖进去（至少包含 `index.html`、`styles.css`、`app.js`）。
3. 得到一个 `https://xxxx.netlify.app` 网址，发给同学即可访问。
4. 后续可在 Site settings 中绑定自己的域名。

> 纯静态托管可以运行任务管理、行为画像和本地目标预测，但**没有地方保存社区账号和帖子**，「学习社区」会显示「社区服务还没有连接」。要启用社区，使用下面的 Docker 方案或单独部署 `community-server/`。

### B. Cloudflare Pages

1. 登录 Cloudflare 控制台 → Workers & Pages → Create → Pages → Upload assets。
2. 上传项目文件夹并部署。
3. 得到 `https://项目名.pages.dev` 网址。

> 这两类海外静态托管适合快速演示。中国大陆网络访问速度不保证；如果主要给国内同学使用，优先考虑国内云服务器 + 已备案域名。

### C. GitHub Pages

适用于代码已经放到 GitHub 的情况：

1. 新建一个 **Public** 仓库，把 `index.html`、`styles.css`、`app.js` 推到 `main` 分支根目录。
2. 仓库 Settings → Pages。
3. Source 选 `Deploy from a branch`，Branch 选 `main`，目录选 `/ (root)`，保存。
4. 一两分钟后访问 `https://<你的用户名>.github.io/<仓库名>/`。

也可以直接使用 GitHub Desktop 上传文件，不一定要会命令行。

---

## 方案二：自己的云服务器（Ubuntu/Debian + Docker，推荐）

适合需要固定域名、国内访问、完全可控的情况。

### 1. 准备服务器

以阿里云 / 腾讯云 / 华为云的轻量应用服务器为例：

- 系统：Ubuntu 22.04 或 24.04
- 配置：1 核 1G 即可运行网页 + 小规模社区（Node 服务与 JSON 存储都很轻）
- 安全组/防火墙：放行 **80** 和 **443** 端口（如果暂时绑定域名并配置 HTTPS，80 也够演示）
- 一个公网 IP

### 2. 上传项目

在本地项目目录打开终端（Windows 可用 PowerShell），先创建服务器目录并上传：

```bash
ssh root@你的服务器IP "mkdir -p /opt/ddl-no-boom"
scp index.html styles.css app.js Dockerfile docker-compose.yml nginx.conf root@你的服务器IP:/opt/ddl-no-boom/
scp -r community-server root@你的服务器IP:/opt/ddl-no-boom/
```

如果暂时不需要社区，可以只上传前三个网页文件和根目录的 Docker 配置；但 `docker-compose.yml` 现在包含社区服务，建议完整上传。

> **不要上传本地的 `community-server/data/`**：那可能包含你测试时的账号和帖子。Docker 构建上下文已经在 `community-server/.dockerignore` 中排除了 `data/`；生产数据会写入命名卷。手工 `scp -r` 时可以先删除本地 data，或使用 `rsync --exclude data/`。

也可以先用 `ssh root@你的服务器IP` 登录，再通过 WinSCP / FileZilla 把文件拖到 `/opt/` 下并新建 `ddl-no-boom` 文件夹。

### 3. 安装 Docker 并启动

登录服务器后执行：

```bash
# 安装 Docker（Ubuntu/Debian 官方脚本）
curl -fsSL https://get.docker.com | sh

cd /opt/ddl-no-boom

# 构建并启动
docker compose up -d --build

# 查看状态
docker compose ps
```

浏览器访问：

```
http://你的服务器公网IP
```

如果服务器的 80 端口已被其他程序占用，改用 8080：

```bash
WEB_PORT=8080 docker compose up -d --build
```

然后访问 `http://你的服务器IP:8080`，并确保安全组放行对应端口。

### 3.1 社区服务与数据备份

启动后确认两个容器都健康：

```bash
docker compose ps
docker compose logs --tail=50 community
```

社区数据保存在命名卷 `ddl-no-boom-community-data`。重建容器不会丢失，但删除卷会丢失，请定期备份：

```bash
docker run --rm \
  -v ddl-no-boom-community-data:/data \
  -v "$PWD":/backup \
  alpine tar czf /backup/community-backup-$(date +%F).tgz -C /data .
```

恢复时先停止社区，再解压回卷（会覆盖现有社区数据）：

```bash
docker compose stop community
docker run --rm \
  -v ddl-no-boom-community-data:/data \
  -v "$PWD":/backup \
  alpine sh -c "rm -rf /data/* && tar xzf /backup/community-backup-YYYY-MM-DD.tgz -C /data"
docker compose start community
```

首次空库会写入 4 个标注为「示例」的计划。生产环境若不想出现示例内容，可在 `docker-compose.yml` 的 community 环境变量中设置：

```yaml
COMMUNITY_SEED_DEMO: "false"
```

社区账号使用昵称 + 口令，不收集邮箱或手机号；公网开放前请阅读 [community-server/README.md](community-server/README.md) 中的账号、限流、举报与 HTTPS 注意事项。

### 4. 绑定域名

1. 在域名服务商处添加 **A 记录**：
   - 主机记录：`@`（根域名）或 `www`
   - 记录值：你的服务器公网 IP
2. 等待 DNS 生效，访问 `http://你的域名`。
3. 若服务器位于中国大陆，使用自己的域名对外提供网站通常需要完成 **ICP 备案**；未备案时云厂商可能会拦截 80/443 访问。

### 5. 配置 HTTPS（强烈建议）

Docker 容器目前占用宿主机 80 端口。要加域名和 HTTPS，推荐让容器只监听本机，由宿主机 Nginx 做 TLS 反向代理：

```bash
cd /opt/ddl-no-boom
docker compose down

# 容器只绑定到本机 8080，不对公网直接开放
WEB_PORT=127.0.0.1:8080 docker compose up -d --build

sudo apt update
sudo apt install -y nginx certbot python3-certbot-nginx
```

创建宿主机站点配置（`/etc/nginx/sites-available/ddl-no-boom`）：

```nginx
server {
    listen 80;
    server_name 你的域名 www.你的域名;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

启用并申请证书：

```bash
sudo ln -s /etc/nginx/sites-available/ddl-no-boom /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
sudo certbot --nginx -d 你的域名 -d www.你的域名
```

访问 `https://你的域名` 即可。Certbot 会自动续期。记得在云安全组放行 80 / 443，而不是对外暴露 8080。

> 更省事的替代方案：如果只是想先体验，不配域名，保留默认 `docker compose up` 并通过 `http://服务器IP` 访问即可。想配置域名时，优先选择下面的「方案三：Nginx 直接托管」，静态站点本身就很小，没必要额外套一层容器。

---

## 方案三：不用 Docker，直接用 Nginx 托管

适合已经有 Nginx 的服务器。下面的配置只托管静态网页；如果需要学习社区，还要运行 Node 社区服务并增加 `/api/community/` 反向代理。

### 1. 上传文件

```bash
ssh root@你的服务器IP
mkdir -p /var/www/ddl-no-boom
```

本地执行：

```bash
scp index.html styles.css app.js root@你的服务器IP:/var/www/ddl-no-boom/
scp -r community-server root@你的服务器IP:/opt/ddl-no-boom-community/
```

### 2. 添加 Nginx 站点

```bash
sudo nano /etc/nginx/sites-available/ddl-no-boom
```

写入：

```nginx
server {
    listen 80;
    server_name 你的域名;
    root /var/www/ddl-no-boom;
    index index.html;
    charset utf-8;

    location / {
        try_files $uri $uri/ /index.html;
    }

    location = /index.html {
        add_header Cache-Control "no-cache, no-store, must-revalidate";
    }

    location ~* \.(css|js)$ {
        expires 1h;
        add_header Cache-Control "public, max-age=3600";
    }
}
```

如果需要社区，在 `server { ... }` 内加入：

```nginx
location /api/community/ {
    proxy_pass http://127.0.0.1:8787;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

并在服务器上用 systemd 常驻社区服务（Node 22.19+）：

```ini
# /etc/systemd/system/ddl-community.service
[Unit]
Description=DDL No Boom Community
After=network.target

[Service]
Type=simple
WorkingDirectory=/opt/ddl-no-boom-community
Environment=PORT=8787
Environment=SERVE_STATIC=false
Environment=TRUST_PROXY=true
Environment=COMMUNITY_DATA_FILE=/var/lib/ddl-community/community.json
ExecStart=/usr/bin/node server.mjs
Restart=always
User=www-data

[Install]
WantedBy=multi-user.target
```

```bash
sudo mkdir -p /var/lib/ddl-community
sudo chown www-data:www-data /var/lib/ddl-community
sudo systemctl daemon-reload
sudo systemctl enable --now ddl-community
curl http://127.0.0.1:8787/api/community/health
```

启用并重载 Nginx：

```bash
sudo ln -s /etc/nginx/sites-available/ddl-no-boom /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

之后绑定域名，并用 Certbot 申请 HTTPS 证书：

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d 你的域名
```

---

## 方案四：只在同一校园网/宿舍区演示

如果你和同学在同一个 Wi-Fi，不一定要上公网：

**只做任务管理**：在项目目录启动静态服务器。

```bash
python -m http.server 8000 --bind 0.0.0.0
```

同学访问 `http://你的局域网IP:8000`。这样没有社区。

**要真正的社区**：直接启动社区服务，它会同时托管网页和 API。

```bash
node community-server/server.mjs
```

同学访问 `http://你的局域网IP:8787`。首次启动的数据文件在 `community-server/data/community.json`；同一 Wi-Fi 下所有人都能看到彼此发布的计划和打卡。

如果 Windows 防火墙拦截，允许 Node 或放行 8787 端口。部分校园 Wi-Fi 开启了客户端隔离，设备之间不能互访，此时需要改用公网部署。

---

## 更新网站

- **Docker 部署**：重新上传修改后的 `index.html`、`styles.css`、`app.js`，然后：

  ```bash
  cd /opt/ddl-no-boom
  docker compose up -d --build
  ```

- **Netlify / Cloudflare Pages**：重新上传项目文件夹即可。

- **Nginx 直接托管**：覆盖 `/var/www/ddl-no-boom/` 中的文件，然后刷新浏览器。必要时 `Ctrl/Cmd + F5` 清缓存。

---

## 常见问题

**为什么同学打开后没有看到我的任务？**

这是正常现象。任务、课表、行为记录和目标只存在每个访问者自己的浏览器 `localStorage` 中。社区只共享你主动发布的计划、打卡和评论；如果连社区内容也看不到，检查 `community` 容器与 `/api/community/health`。

**学习社区显示「服务还没有连接」？**

纯静态托管（Netlify / GitHub Pages / 只运行 Nginx）没有社区后端。改用 `docker compose` 完整启动，或本地运行 `node community-server/server.mjs` 后访问 `:8787`。

**为什么截图导入识别不了？**

图片取字优先使用浏览器原生 `TextDetector`，不同浏览器支持程度不同。不支持时可粘贴课表文字，或使用「示例截图」体验导入流程。详见 [README.md](README.md) 的「截图识别说明」。

**端口 80 被占用？**

```bash
docker compose down
WEB_PORT=8080 docker compose up -d --build
```

然后使用 `http://IP:8080`，或在已有 Nginx 中反向代理到 `http://127.0.0.1:8080`。

**修改后页面没更新？**

HTML 禁止缓存，CSS/JS 缓存一小时。强制刷新浏览器，或重新构建容器。

**需要账号或共享数据怎么办？**

当前项目是纯前端工具，不支持账号、多人协作和云端数据同步。如果要做成“班级共用一份数据”的网站，需要增加：

- 后端 API（Node/Python 等）
- 数据库（SQLite/PostgreSQL）
- 登录或匿名 ID
- HTTPS、备份和访问控制

这会改变当前“纯前端、本地存储”的产品形态，属于下一阶段改造。
