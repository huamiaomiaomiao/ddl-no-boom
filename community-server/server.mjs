/**
 * DDL 不爆炸 · 社区服务
 *
 * 零依赖 Node HTTP 服务：匿名昵称账号、学习计划发布、监督小组、每日打卡、
 * 评论 / 加油 / 举报，以及静态网页托管（本地开发用）。
 *
 * 启动：
 *   node community-server/server.mjs
 *   PORT=8787 COMMUNITY_DATA_FILE=./data/community.json node community-server/server.mjs
 */
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash, createHmac, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const API_PREFIX = '/api/community';
const DEFAULT_PORT = 8787;
const MAX_BODY = 64 * 1024;
const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_POSTS_PER_HOUR = 6;
const MAX_COMMENTS_PER_HOUR = 30;
const MAX_REPORTS_PER_DAY = 20;

const TYPES = new Set(['exam', 'project', 'paper', 'presentation', 'general']);
const FREQUENCIES = new Set(['daily', 'every2days', 'weekly']);
const AVATARS = new Set(['🌱', '📚', '🧠', '☕', '🪐', '🎯', '🐧', '🍀', '🌙', '🔥', '🧩', '🐳', '🎧', '🪴', '✨', '🧭']);
const REPORT_REASONS = new Set(['spam', 'harassment', 'misinformation', 'other']);
const TZ = process.env.COMMUNITY_TIME_ZONE || 'Asia/Shanghai';
const dayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
});

class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const nowIso = () => new Date().toISOString();
const makeId = (prefix) => `${prefix}_${randomUUID()}`;

function dayKey(date = new Date()) {
  const value = date instanceof Date ? date : new Date(date);
  const parts = Object.fromEntries(dayFormatter.formatToParts(value).map((part) => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function dayKeyOffset(offset) {
  return dayKey(new Date(Date.now() + offset * 86400000));
}

function parseFutureDate(value, field = 'deadline') {
  if (!value) throw new HttpError(400, 'INVALID_DATE', `${field} 不能为空。`);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new HttpError(400, 'INVALID_DATE', `${field} 不是合法日期。`);
  if (date.getTime() < Date.now() - 86400000) throw new HttpError(400, 'INVALID_DATE', `${field} 需要是今天或未来。`);
  return date.toISOString();
}

function cleanText(value, max, field, { required = false, min = 0 } = {}) {
  const text = String(value ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  if (required && text.length < Math.max(1, min)) throw new HttpError(400, 'INVALID_INPUT', `${field}太短。`);
  if (text.length > max) throw new HttpError(400, 'INVALID_INPUT', `${field}最多 ${max} 个字符。`);
  return text;
}

function normalizeTags(value) {
  if (!Array.isArray(value)) return [];
  return Array.from(new Set(value.map((tag) => cleanText(tag, 12, '标签')).filter(Boolean))).slice(0, 5);
}

function normalizeMilestones(value) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 8).map((item) => {
    if (typeof item === 'string') {
      return { id: makeId('ms'), title: cleanText(item, 80, '里程碑', { required: true, min: 2 }), dueDate: null };
    }
    let dueDate = null;
    if (item?.dueDate) {
      const parsed = new Date(item.dueDate);
      if (Number.isNaN(parsed.getTime())) throw new HttpError(400, 'INVALID_DATE', '里程碑日期不合法。');
      dueDate = parsed.toISOString();
    }
    return {
      id: makeId('ms'),
      title: cleanText(item?.title, 80, '里程碑', { required: true, min: 2 }),
      dueDate
    };
  }).filter((item) => item.title);
}

function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    nickname: user.nickname,
    avatar: user.avatar,
    bio: user.bio || '',
    focus: user.focus || '',
    isDemo: Boolean(user.isDemo),
    createdAt: user.createdAt
  };
}

function hashToken(value) {
  return createHash('sha256').update(String(value)).digest();
}

function signToken(userId, secret) {
  const payload = Buffer.from(JSON.stringify({ uid: userId, exp: Date.now() + TOKEN_TTL_MS })).toString('base64url');
  const signature = createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

function verifyToken(token, secret) {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return null;
  const expected = createHmac('sha256', secret).update(payload).digest('base64url');
  const actualBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (actualBuffer.length !== expectedBuffer.length || !timingSafeEqual(actualBuffer, expectedBuffer)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data.uid || !data.exp || data.exp < Date.now()) return null;
    return data;
  } catch {
    return null;
  }
}

function scryptHash(passcode, salt) {
  return new Promise((resolve, reject) => {
    scrypt(passcode, salt, 64, (error, key) => {
      if (error) reject(error);
      else resolve(key.toString('hex'));
    });
  });
}

function safeEqualHex(a, b) {
  const first = Buffer.from(String(a || ''), 'hex');
  const second = Buffer.from(String(b || ''), 'hex');
  return first.length === second.length && first.length > 0 && timingSafeEqual(first, second);
}

function serializeCheckin(checkin, usersById) {
  const user = usersById.get(checkin.userId);
  return {
    id: checkin.id,
    user: publicUser(user),
    dayKey: checkin.dayKey,
    note: checkin.note,
    progress: checkin.progress,
    createdAt: checkin.createdAt
  };
}

function serializeComment(comment, usersById) {
  return {
    id: comment.id,
    user: publicUser(usersById.get(comment.userId)),
    content: comment.content,
    createdAt: comment.createdAt
  };
}

function calculateStreak(post, userId, today = dayKey()) {
  const days = Array.from(new Set(post.checkins.filter((item) => item.userId === userId).map((item) => item.dayKey))).sort();
  if (!days.length) return 0;
  let cursor = days.includes(today) ? today : dayKey(new Date(Date.parse(`${today}T00:00:00Z`) - 86400000));
  let streak = 0;
  while (days.includes(cursor)) {
    streak += 1;
    cursor = dayKey(new Date(Date.parse(`${cursor}T00:00:00Z`) - 86400000));
  }
  return streak;
}

function calculateUserStreak(posts, userId, today = dayKey()) {
  const allDays = new Set();
  posts.forEach((post) => {
    post.checkins.filter((item) => item.userId === userId).forEach((item) => allDays.add(item.dayKey));
  });
  let cursor = allDays.has(today) ? today : dayKey(new Date(Date.parse(`${today}T00:00:00Z`) - 86400000));
  let streak = 0;
  while (allDays.has(cursor)) {
    streak += 1;
    cursor = dayKey(new Date(Date.parse(`${cursor}T00:00:00Z`) - 86400000));
  }
  return streak;
}

function serializePost(post, viewer, { full = false } = {}) {
  const usersById = new Map(post.__usersById || []);
  const today = dayKey();
  const members = post.members.map((id) => usersById.get(id)).filter(Boolean);
  const viewerId = viewer?.id;
  const isMember = Boolean(viewerId && post.members.includes(viewerId));
  const isAuthor = Boolean(viewerId && post.authorId === viewerId);
  const myCheckin = viewerId ? post.checkins.find((item) => item.userId === viewerId && item.dayKey === today) : null;
  const visibleCheckins = [...post.checkins].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const visibleComments = [...post.comments].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const myLastCheckin = viewerId ? visibleCheckins.find((item) => item.userId === viewerId) : null;
  const data = {
    id: post.id,
    title: post.title,
    goal: post.goal,
    description: post.description,
    type: post.type,
    deadline: post.deadline,
    startDate: post.startDate,
    checkInFrequency: post.checkInFrequency,
    milestones: post.milestones,
    tags: post.tags,
    author: publicUser(usersById.get(post.authorId)),
    createdAt: post.createdAt,
    updatedAt: post.updatedAt,
    isDemo: Boolean(post.isDemo),
    memberCount: post.members.length,
    members: members.slice(0, 8).map(publicUser),
    cheerCount: Object.keys(post.reactions || {}).length,
    cheered: Boolean(viewerId && post.reactions?.[viewerId]),
    commentCount: post.comments.length,
    todayCheckinCount: post.checkins.filter((item) => item.dayKey === today).length,
    lastCheckinAt: visibleCheckins[0]?.createdAt || null,
    latestCheckin: visibleCheckins[0] ? serializeCheckin(visibleCheckins[0], usersById) : null,
    myStreak: viewerId ? calculateStreak(post, viewerId, today) : 0,
    myCheckedInToday: Boolean(myCheckin),
    myLastProgress: myLastCheckin?.progress ?? 0,
    myLastCheckinAt: myLastCheckin?.createdAt ?? null,
    isMember,
    isAuthor,
    recentComments: visibleComments.slice(0, 2).map((comment) => serializeComment(comment, usersById))
  };
  if (full) {
    data.comments = visibleComments.slice(0, 30).map((comment) => serializeComment(comment, usersById));
    data.checkins = visibleCheckins.slice(0, 40).map((checkin) => serializeCheckin(checkin, usersById));
  }
  return data;
}

function attachUsers(post, usersById) {
  // Never mutate the persisted post with a transient Map.
  return Object.assign({}, post, { __usersById: usersById });
}

function makeSeedData() {
  const seedUser = (id, nickname, avatar, focus, bio, createdDaysAgo) => ({
    id,
    nickname,
    nicknameLower: nickname.toLocaleLowerCase('zh-CN'),
    avatar,
    focus,
    bio,
    passwordSalt: 'demo',
    passwordHash: 'demo',
    isDemo: true,
    createdAt: new Date(Date.now() - createdDaysAgo * 86400000).toISOString(),
    lastSeenAt: nowIso()
  });
  const users = [
    seedUser('demo_aman', '阿满', '🌱', '传播学 · 大二', '把每次 DDL 当成一次可复盘的项目。', 38),
    seedUser('demo_zhou', '小周', '📚', '数据科学 · 大三', '在毕业设计里学习如何不把自己逼疯。', 33),
    seedUser('demo_momo', 'Momo', '🧠', '中文系 · 研一', '论文是改出来的，不是等出来的。', 29),
    seedUser('demo_chen', '陈同学', '☕', '广告学 · 大三', '白天上课，晚上补进度，正在练习留缓冲。', 21),
    seedUser('demo_lynn', 'Lynn', '🪐', '英语 · 大二', '每天 25 分钟，先让耳朵醒过来。', 17)
  ];
  const daysAgo = (days, hour = 20) => {
    // Relative offsets stay in the past and keep the day bucket intuitive in
    // any host timezone; exact wall-clock display is not important for seeds.
    const remainingHours = Math.max(1, 24 - hour);
    return new Date(Date.now() - days * 86400000 - remainingHours * 3600000).toISOString();
  };
  const deadline = (days) => new Date(Date.now() + days * 86400000).toISOString();
  const milestones = (items) => items.map(([title, days]) => ({ id: makeId('ms'), title, dueDate: deadline(days) }));
  const demoCheckins = (postAuthor, memberIds) => {
    const rows = [];
    memberIds.forEach((userId, index) => {
      [0, 1, 2].forEach((offset) => {
        if (offset === 2 && index % 2 === 0) return;
        rows.push({
          id: makeId('checkin'),
          userId,
          dayKey: dayKeyOffset(-offset),
          note: offset === 0
            ? ['今天先完成了最小的一步，比昨天更稳。', '把最难的部分拆小了，居然真的开始了。', '状态一般，但按计划坐下来了。', '完成今日份额，给自己留了半小时缓冲。'][index % 4]
            : '按计划推进。',
          progress: Math.min(92, 18 + (3 - offset) * 12 + index * 4),
          createdAt: daysAgo(offset, 20 + index)
        });
      });
    });
    return rows;
  };
  const posts = [
    {
      id: 'demo_post_exam',
      authorId: 'demo_aman',
      title: '传播学期末复习 · 想稳稳拿到 85+',
      goal: '6 个章节 + 3 套真题，考前不靠通宵。',
      description: '上次期中就是最后一周才启动，结果只在 70 分附近。这次提前四周，每周至少 5 次 50 分钟复习。请监督我每天至少打卡一次。',
      type: 'exam',
      deadline: deadline(28),
      startDate: nowIso(),
      checkInFrequency: 'daily',
      milestones: milestones([['第 1 周：盘点薄弱章节', 7], ['第 2 周：知识地图 + 第一轮', 14], ['第 3 周：真题与错题回收', 21], ['第 4 周：限时模拟与考前速记', 27]]),
      tags: ['期末', '传播学', '每天一小时'],
      members: ['demo_aman', 'demo_zhou', 'demo_chen', 'demo_lynn'],
      reactions: { demo_zhou: daysAgo(1), demo_chen: daysAgo(0), demo_lynn: daysAgo(2) },
      comments: [
        { id: makeId('comment'), userId: 'demo_zhou', content: '提前四周这个决定本身就已经赢了一半。真题那周要不要一起线上自习？', createdAt: daysAgo(1) },
        { id: makeId('comment'), userId: 'demo_chen', content: '我也在复习传播学，已加入监督。今晚先去看受众分析。', createdAt: daysAgo(0) }
      ],
      checkins: demoCheckins('demo_aman', ['demo_aman', 'demo_zhou', 'demo_chen', 'demo_lynn']),
      isDemo: true,
      hidden: false,
      reports: [],
      createdAt: daysAgo(3),
      updatedAt: daysAgo(0)
    },
    {
      id: 'demo_post_project',
      authorId: 'demo_zhou',
      title: '毕业设计 Demo 第一版 · 先跑通再美化',
      goal: '两周内跑通数据 → 图表 → 报告的最小闭环。',
      description: '每次都想先把结构设计得很完美，结果迟迟不开始。这次只要求 Demo 能演示，允许它丑。请组队监督每周至少推进 3 次。',
      type: 'project',
      deadline: deadline(42),
      startDate: nowIso(),
      checkInFrequency: 'every2days',
      milestones: milestones([['确定验收条件和数据源', 7], ['跑通最小数据链路', 18], ['完成 3 张核心图', 28], ['写清限制与演示脚本', 40]]),
      tags: ['毕业设计', '数据项目', '先完成'],
      members: ['demo_zhou', 'demo_momo', 'demo_chen'],
      reactions: { demo_aman: daysAgo(2), demo_momo: daysAgo(1) },
      comments: [
        { id: makeId('comment'), userId: 'demo_momo', content: '允许它丑 +1，先把可演示版本做出来。', createdAt: daysAgo(2) }
      ],
      checkins: demoCheckins('demo_zhou', ['demo_zhou', 'demo_momo', 'demo_chen']),
      isDemo: true,
      hidden: false,
      reports: [],
      createdAt: daysAgo(4),
      updatedAt: daysAgo(0)
    },
    {
      id: 'demo_post_paper',
      authorId: 'demo_momo',
      title: '每天 25 分钟，把论文从 0 写到 3000 字',
      goal: '不追求一次写完美，只追求连续 21 天都碰一下稿子。',
      description: '以前总等“整块时间”，最后只剩下截止日前一晚。这次把启动门槛降到 25 分钟，先写烂，再统一修订。',
      type: 'paper',
      deadline: deadline(21),
      startDate: nowIso(),
      checkInFrequency: 'daily',
      milestones: milestones([['收集 8 篇核心文献', 5], ['写出 500 字问题意识', 10], ['完成 3000 字零稿', 17], ['修订、引文与提交', 20]]),
      tags: ['论文', '微习惯', '21天'],
      members: ['demo_momo', 'demo_aman'],
      reactions: { demo_aman: daysAgo(1), demo_lynn: daysAgo(0) },
      comments: [],
      checkins: demoCheckins('demo_momo', ['demo_momo', 'demo_aman']),
      isDemo: true,
      hidden: false,
      reports: [],
      createdAt: daysAgo(2),
      updatedAt: daysAgo(0)
    },
    {
      id: 'demo_post_listening',
      authorId: 'demo_lynn',
      title: '六级听力 30 天复健 · 每天只做一组',
      goal: '从“听不清”到稳定拿到 150+，不熬夜刷题。',
      description: '上次听力 128。这次每天一组精听：先做题，再逐句复述，最后记录错因。周末只复盘，不加量。',
      type: 'exam',
      deadline: deadline(30),
      startDate: nowIso(),
      checkInFrequency: 'daily',
      milestones: milestones([['前 10 天：短对话精听', 10], ['中 10 天：长对话 + 篇章', 20], ['后 10 天：整套模考与错因', 29]]),
      tags: ['六级', '听力', '每天25分钟'],
      members: ['demo_lynn', 'demo_aman', 'demo_zhou'],
      reactions: { demo_chen: daysAgo(1) },
      comments: [],
      checkins: demoCheckins('demo_lynn', ['demo_lynn', 'demo_aman', 'demo_zhou']),
      isDemo: true,
      hidden: false,
      reports: [],
      createdAt: daysAgo(1),
      updatedAt: daysAgo(0)
    }
  ];
  return { version: 1, secret: randomBytes(32).toString('hex'), users, posts };
}

async function loadDatabase({ dataFile, seedDemo }) {
  await fs.mkdir(path.dirname(dataFile), { recursive: true, mode: 0o700 });
  let db;
  try {
    const raw = await fs.readFile(dataFile, 'utf8');
    db = JSON.parse(raw);
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw new Error(`读取社区数据失败（${dataFile}）：${error.message}`);
    }
    db = { version: 1, secret: randomBytes(32).toString('hex'), users: [], posts: [] };
    if (seedDemo) db = makeSeedData();
    await writeDatabase(dataFile, db);
  }
  if (!db.secret) db.secret = randomBytes(32).toString('hex');
  if (!Array.isArray(db.users)) db.users = [];
  if (!Array.isArray(db.posts)) db.posts = [];
  if (seedDemo && db.users.length === 0 && db.posts.length === 0) {
    db = makeSeedData();
    await writeDatabase(dataFile, db);
  }
  return db;
}

async function writeDatabase(dataFile, db) {
  const temp = `${dataFile}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(temp, JSON.stringify(db, null, 2), { encoding: 'utf8', mode: 0o600 });
  await fs.rename(temp, dataFile);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new HttpError(413, 'BODY_TOO_LARGE', '请求内容过大。'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new HttpError(400, 'INVALID_JSON', '请求内容不是合法 JSON。'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders
  });
  res.end(body);
}

function sendError(res, error) {
  if (error instanceof HttpError) {
    sendJson(res, error.status, { ok: false, error: { code: error.code, message: error.message } });
    return;
  }
  console.error('[community]', error);
  sendJson(res, 500, { ok: false, error: { code: 'INTERNAL_ERROR', message: '社区服务暂时不可用，请稍后再试。' } });
}

function getRequestIp(req, trustProxy) {
  if (trustProxy) {
    const forwarded = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    if (forwarded) return forwarded;
  }
  return req.socket.remoteAddress || 'unknown';
}

function checkRateLimit(buckets, key, max, windowMs) {
  const now = Date.now();
  const entry = buckets.get(key);
  if (!entry || entry.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  entry.count += 1;
  if (entry.count > max) return false;
  return true;
}

export async function createCommunityServer(options = {}) {
  const dataFile = path.resolve(options.dataFile || process.env.COMMUNITY_DATA_FILE || path.join(__dirname, 'data', 'community.json'));
  const seedDemo = options.seedDemo ?? process.env.COMMUNITY_SEED_DEMO !== 'false';
  const serveStatic = options.serveStatic ?? process.env.SERVE_STATIC !== 'false';
  const trustProxy = options.trustProxy ?? process.env.TRUST_PROXY === 'true';
  const allowedOrigin = options.allowedOrigin ?? (process.env.COMMUNITY_ALLOWED_ORIGIN || '');
  const db = await loadDatabase({ dataFile, seedDemo });
  const buckets = new Map();
  let writeChain = Promise.resolve();

  async function persist() {
    const snapshot = JSON.stringify(db, null, 2);
    writeChain = writeChain.then(async () => {
      const temp = `${dataFile}.${process.pid}.${Date.now()}.tmp`;
      await fs.writeFile(temp, snapshot, { encoding: 'utf8', mode: 0o600 });
      await fs.rename(temp, dataFile);
    });
    await writeChain;
  }

  function usersById() {
    return new Map(db.users.map((user) => [user.id, user]));
  }

  function findUserById(id) {
    return db.users.find((user) => user.id === id) || null;
  }

  function viewerFromRequest(req) {
    const header = String(req.headers.authorization || '');
    if (!header.startsWith('Bearer ')) return null;
    const token = header.slice(7).trim();
    const payload = verifyToken(token, db.secret);
    if (!payload) return null;
    const user = findUserById(payload.uid);
    if (!user) return null;
    user.lastSeenAt = nowIso();
    return user;
  }

  function requireUser(req) {
    const user = viewerFromRequest(req);
    if (!user) throw new HttpError(401, 'AUTH_REQUIRED', '请先加入社区或登录。');
    return user;
  }

  function requireString(value, max, field, opts = {}) {
    return cleanText(value, max, field, opts);
  }

  function publicStats() {
    const today = dayKey();
    const visiblePosts = db.posts.filter((post) => !post.hidden);
    return {
      members: db.users.length,
      plans: visiblePosts.length,
      checkinsToday: visiblePosts.reduce((total, post) => total + post.checkins.filter((item) => item.dayKey === today).length, 0)
    };
  }

  function getPostOrThrow(postId) {
    const post = db.posts.find((item) => item.id === postId);
    if (!post || post.hidden) throw new HttpError(404, 'POST_NOT_FOUND', '这个计划不存在或已被隐藏。');
    return post;
  }

  function serializeForViewer(post, viewer, full = false) {
    return serializePost(attachUsers(post, usersById()), viewer, { full });
  }

  function checkMembership(post, user) {
    return Boolean(user && post.members.includes(user.id));
  }

  function validatePostInput(body) {
    const type = TYPES.has(body.type) ? body.type : 'general';
    const frequency = FREQUENCIES.has(body.checkInFrequency) ? body.checkInFrequency : 'daily';
    const milestones = normalizeMilestones(body.milestones);
    return {
      title: requireString(body.title, 60, '计划标题', { required: true, min: 4 }),
      goal: requireString(body.goal, 100, '目标', { required: true, min: 2 }),
      description: requireString(body.description, 800, '计划说明'),
      type,
      deadline: parseFutureDate(body.deadline, '截止日'),
      startDate: body.startDate ? parseFutureDate(body.startDate, '开始日') : nowIso(),
      checkInFrequency: frequency,
      milestones,
      tags: normalizeTags(body.tags)
    };
  }

  function seedPostIndex() {
    return db.posts;
  }

  async function handleApi(req, res, url) {
    const ip = getRequestIp(req, trustProxy);
    const method = req.method || 'GET';
    const route = url.pathname.slice(API_PREFIX.length) || '/';

    if (method === 'GET' && route === '/health') {
      sendJson(res, 200, {
        ok: true,
        service: 'ddl-no-boom-community',
        version: 1,
        timeZone: TZ,
        stats: publicStats(),
        serverTime: nowIso()
      });
      return;
    }

    if (method === 'POST' && route === '/register') {
      if (!checkRateLimit(buckets, `${ip}:register`, 8, 10 * 60 * 1000)) throw new HttpError(429, 'RATE_LIMITED', '注册请求过于频繁，请稍后再试。');
      const body = await readBody(req);
      const nickname = requireString(body.nickname, 16, '昵称', { required: true, min: 2 });
      if (!/^[\p{L}\p{N}][\p{L}\p{N}_\-.· ]{1,15}$/u.test(nickname)) {
        throw new HttpError(400, 'INVALID_NICKNAME', '昵称需为 2–16 个中英文、数字或 _-.· 字符。');
      }
      const passcode = String(body.passcode || '');
      if (passcode.length < 4 || passcode.length > 64) throw new HttpError(400, 'INVALID_PASSCODE', '社区口令至少 4 位，最多 64 位。');
      const lower = nickname.toLocaleLowerCase('zh-CN');
      if (db.users.some((user) => user.nicknameLower === lower)) throw new HttpError(409, 'NICKNAME_TAKEN', '这个昵称已经被使用，换一个吧。');
      const salt = randomBytes(16).toString('hex');
      const passwordHash = await scryptHash(passcode, salt);
      const user = {
        id: makeId('user'),
        nickname,
        nicknameLower: lower,
        avatar: AVATARS.has(body.avatar) ? body.avatar : '🌱',
        focus: requireString(body.focus, 40, '当前关注'),
        bio: requireString(body.bio, 120, '一句话简介'),
        passwordSalt: salt,
        passwordHash,
        isDemo: false,
        createdAt: nowIso(),
        lastSeenAt: nowIso()
      };
      db.users.push(user);
      await persist();
      sendJson(res, 201, { ok: true, token: signToken(user.id, db.secret), user: publicUser(user) });
      return;
    }

    if (method === 'POST' && route === '/login') {
      if (!checkRateLimit(buckets, `${ip}:login`, 12, 10 * 60 * 1000)) throw new HttpError(429, 'RATE_LIMITED', '登录尝试过多，请稍后再试。');
      const body = await readBody(req);
      const lower = String(body.nickname || '').trim().toLocaleLowerCase('zh-CN');
      const passcode = String(body.passcode || '');
      const user = db.users.find((item) => item.nicknameLower === lower);
      if (!user || user.isDemo) throw new HttpError(401, 'INVALID_CREDENTIALS', '昵称或社区口令不正确。');
      const candidate = await scryptHash(passcode, user.passwordSalt);
      if (!safeEqualHex(candidate, user.passwordHash)) throw new HttpError(401, 'INVALID_CREDENTIALS', '昵称或社区口令不正确。');
      user.lastSeenAt = nowIso();
      await persist();
      sendJson(res, 200, { ok: true, token: signToken(user.id, db.secret), user: publicUser(user) });
      return;
    }

    if (method === 'GET' && route === '/me') {
      const user = requireUser(req);
      const myPosts = db.posts.filter((post) => post.members.includes(user.id) && !post.hidden);
      const today = dayKey();
      const pending = myPosts.filter((post) => !post.checkins.some((item) => item.userId === user.id && item.dayKey === today));
      sendJson(res, 200, {
        ok: true,
        user: publicUser(user),
        stats: {
          ...publicStats(),
          myPlans: db.posts.filter((post) => post.authorId === user.id && !post.hidden).length,
          supervising: myPosts.length,
          myTodayCheckins: myPosts.filter((post) => post.checkins.some((item) => item.userId === user.id && item.dayKey === today)).length,
          currentStreak: calculateUserStreak(myPosts, user.id, today)
        },
        pending: pending.map((post) => ({
          id: post.id,
          title: post.title,
          lastCheckinAt: [...post.checkins].filter((item) => item.userId === user.id).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0]?.createdAt || null,
          streak: calculateStreak(post, user.id, today)
        }))
      });
      return;
    }

    if (method === 'PATCH' && route === '/me') {
      const user = requireUser(req);
      const body = await readBody(req);
      if (body.avatar !== undefined) {
        if (!AVATARS.has(body.avatar)) throw new HttpError(400, 'INVALID_AVATAR', '请选择一个社区头像。');
        user.avatar = body.avatar;
      }
      if (body.focus !== undefined) user.focus = requireString(body.focus, 40, '当前关注');
      if (body.bio !== undefined) user.bio = requireString(body.bio, 120, '一句话简介');
      await persist();
      sendJson(res, 200, { ok: true, user: publicUser(user) });
      return;
    }

    if (method === 'GET' && route === '/posts') {
      const viewer = viewerFromRequest(req);
      const type = url.searchParams.get('type');
      const sort = url.searchParams.get('sort') === 'trending' ? 'trending' : 'latest';
      const limit = Math.min(40, Math.max(1, Number(url.searchParams.get('limit')) || 20));
      let posts = db.posts.filter((post) => !post.hidden);
      if (type && TYPES.has(type)) posts = posts.filter((post) => post.type === type);
      if (sort === 'trending') {
        posts.sort((a, b) => {
          const score = (post) => Object.keys(post.reactions || {}).length * 2 + post.comments.length * 3 + post.checkins.filter((item) => item.dayKey === dayKey()).length * 4;
          return score(b) - score(a) || new Date(b.createdAt) - new Date(a.createdAt);
        });
      } else {
        posts.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      }
      const usersMap = usersById();
      sendJson(res, 200, {
        ok: true,
        posts: posts.slice(0, limit).map((post) => serializePost(attachUsers(post, usersMap), viewer)),
        stats: publicStats(),
        viewer: publicUser(viewer)
      });
      return;
    }

    if (method === 'POST' && route === '/posts') {
      const user = requireUser(req);
      if (!checkRateLimit(buckets, `${user.id}:posts`, MAX_POSTS_PER_HOUR, 60 * 60 * 1000)) throw new HttpError(429, 'RATE_LIMITED', '发布太频繁，请等一会儿再发。');
      const body = await readBody(req);
      const data = validatePostInput(body);
      const post = {
        id: makeId('post'),
        authorId: user.id,
        ...data,
        members: [user.id],
        reactions: {},
        comments: [],
        checkins: [],
        isDemo: false,
        hidden: false,
        reports: [],
        createdAt: nowIso(),
        updatedAt: nowIso()
      };
      db.posts.unshift(post);
      await persist();
      sendJson(res, 201, { ok: true, post: serializeForViewer(post, user, true), stats: publicStats() });
      return;
    }

    const postMatch = route.match(/^\/posts\/([^/]+)(?:\/(join|checkins|comments|reactions|report))?$/);
    if (postMatch) {
      const post = getPostOrThrow(decodeURIComponent(postMatch[1]));
      const action = postMatch[2] || '';
      const viewer = viewerFromRequest(req);

      if (method === 'GET' && !action) {
        sendJson(res, 200, { ok: true, post: serializeForViewer(post, viewer, true) });
        return;
      }

      if (method === 'POST' && action === 'join') {
        const user = requireUser(req);
        if (post.authorId === user.id) throw new HttpError(400, 'AUTHOR_ALWAYS_MEMBER', '你是这个计划的发起人，已经默认在监督小组里。');
        const index = post.members.indexOf(user.id);
        if (index >= 0) post.members.splice(index, 1);
        else {
          if (post.members.length >= 50) throw new HttpError(400, 'GROUP_FULL', '这个监督小组已满 50 人。');
          post.members.push(user.id);
        }
        post.updatedAt = nowIso();
        await persist();
        sendJson(res, 200, { ok: true, joined: index < 0, post: serializeForViewer(post, user, true) });
        return;
      }

      if (method === 'POST' && action === 'checkins') {
        const user = requireUser(req);
        if (!checkMembership(post, user)) throw new HttpError(403, 'NOT_MEMBER', '先加入这个计划的监督小组，再打卡。');
        const body = await readBody(req);
        const today = dayKey();
        if (post.checkins.some((item) => item.userId === user.id && item.dayKey === today)) {
          throw new HttpError(409, 'ALREADY_CHECKED_IN', '今天已经打过卡了，明天再来。');
        }
        const note = requireString(body.note, 300, '打卡备注', { required: true, min: 2 });
        const progress = Math.round(Number(body.progress) || 0);
        if (progress < 0 || progress > 100) throw new HttpError(400, 'INVALID_PROGRESS', '进度需在 0–100 之间。');
        post.checkins.push({
          id: makeId('checkin'),
          userId: user.id,
          dayKey: today,
          note,
          progress,
          createdAt: nowIso()
        });
        post.updatedAt = nowIso();
        await persist();
        sendJson(res, 201, { ok: true, post: serializeForViewer(post, user, true) });
        return;
      }

      if (method === 'POST' && action === 'comments') {
        const user = requireUser(req);
        if (!checkRateLimit(buckets, `${user.id}:comments`, MAX_COMMENTS_PER_HOUR, 60 * 60 * 1000)) throw new HttpError(429, 'RATE_LIMITED', '评论太频繁，请稍后再试。');
        const body = await readBody(req);
        const content = requireString(body.content, 400, '评论', { required: true, min: 2 });
        post.comments.push({ id: makeId('comment'), userId: user.id, content, createdAt: nowIso() });
        post.updatedAt = nowIso();
        await persist();
        sendJson(res, 201, { ok: true, post: serializeForViewer(post, user, true) });
        return;
      }

      if (method === 'POST' && action === 'reactions') {
        const user = requireUser(req);
        if (!post.reactions || typeof post.reactions !== 'object') post.reactions = {};
        const has = Boolean(post.reactions[user.id]);
        if (has) delete post.reactions[user.id];
        else post.reactions[user.id] = nowIso();
        post.updatedAt = nowIso();
        await persist();
        sendJson(res, 200, { ok: true, cheered: !has, post: serializeForViewer(post, user, true) });
        return;
      }

      if (method === 'POST' && action === 'report') {
        const user = requireUser(req);
        if (!checkRateLimit(buckets, `${user.id}:reports`, MAX_REPORTS_PER_DAY, 24 * 60 * 60 * 1000)) throw new HttpError(429, 'RATE_LIMITED', '举报太频繁。');
        const body = await readBody(req);
        const reason = REPORT_REASONS.has(body.reason) ? body.reason : 'other';
        if (!Array.isArray(post.reports)) post.reports = [];
        if (post.reports.some((item) => item.userId === user.id)) throw new HttpError(409, 'ALREADY_REPORTED', '你已经举报过这个计划。');
        post.reports.push({ userId: user.id, reason, createdAt: nowIso() });
        if (post.reports.length >= 3) post.hidden = true;
        await persist();
        sendJson(res, 200, { ok: true, hidden: Boolean(post.hidden), message: post.hidden ? '已有 3 位成员举报，这个计划已被隐藏。' : '举报已记录，感谢你帮助维护社区。' });
        return;
      }
    }

    if (method === 'GET' && route === '/mine') {
      const user = requireUser(req);
      const usersMap = usersById();
      const today = dayKey();
      const myPosts = db.posts.filter((post) => post.members.includes(user.id) && !post.hidden);
      const created = myPosts.filter((post) => post.authorId === user.id);
      const joined = myPosts.filter((post) => post.authorId !== user.id);
      sendJson(res, 200, {
        ok: true,
        created: created.map((post) => serializePost(attachUsers(post, usersMap), user)),
        joined: joined.map((post) => serializePost(attachUsers(post, usersMap), user)),
        pending: myPosts.filter((post) => !post.checkins.some((item) => item.userId === user.id && item.dayKey === today)).map((post) => ({ id: post.id, title: post.title }))
      });
      return;
    }

    if (method === 'GET' && route === '/activity') {
      const user = requireUser(req);
      const usersMap = usersById();
      const myPosts = db.posts.filter((post) => post.members.includes(user.id) && !post.hidden);
      const items = [];
      myPosts.forEach((post) => {
        post.checkins.forEach((checkin) => {
          if (checkin.userId === user.id) return;
          const actor = usersMap.get(checkin.userId);
          if (!actor) return;
          items.push({
            id: checkin.id,
            type: 'checkin',
            actor: publicUser(actor),
            postId: post.id,
            postTitle: post.title,
            note: checkin.note,
            progress: checkin.progress,
            createdAt: checkin.createdAt
          });
        });
        post.comments.forEach((comment) => {
          if (comment.userId === user.id) return;
          const actor = usersMap.get(comment.userId);
          if (!actor) return;
          items.push({
            id: comment.id,
            type: 'comment',
            actor: publicUser(actor),
            postId: post.id,
            postTitle: post.title,
            note: comment.content,
            createdAt: comment.createdAt
          });
        });
      });
      items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      sendJson(res, 200, { ok: true, items: items.slice(0, 40) });
      return;
    }

    throw new HttpError(404, 'NOT_FOUND', '接口不存在。');
  }

  const staticTypes = new Map([
    ['/index.html', ['index.html', 'text/html; charset=utf-8']],
    ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
    ['/app.js', ['app.js', 'text/javascript; charset=utf-8']]
  ]);

  async function serveStaticFile(req, res, url) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405);
      res.end('Method Not Allowed');
      return;
    }
    const requested = url.pathname === '/' ? '/index.html' : url.pathname;
    const entry = staticTypes.get(requested);
    if (!entry) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    try {
      const [fileName, type] = entry;
      const content = await fs.readFile(path.join(PROJECT_ROOT, fileName));
      res.writeHead(200, {
        'Content-Type': type,
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff'
      });
      if (req.method === 'HEAD') res.end();
      else res.end(content);
    } catch {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Unable to load static file');
    }
  }

  const server = http.createServer(async (req, res) => {
    const origin = req.headers.origin || '';
    if (allowedOrigin && origin === allowedOrigin) {
      res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
    }
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const started = Date.now();
    try {
      const url = new URL(req.url || '/', 'http://localhost');
      if (url.pathname === API_PREFIX || url.pathname.startsWith(`${API_PREFIX}/`)) {
        await handleApi(req, res, url);
      } else if (serveStatic) {
        await serveStaticFile(req, res, url);
      } else {
        sendJson(res, 200, { ok: true, service: 'ddl-no-boom-community' });
      }
    } catch (error) {
      sendError(res, error);
    } finally {
      if (process.env.NODE_ENV !== 'test' && process.env.COMMUNITY_LOG !== 'false') {
        console.log(`[community] ${req.method} ${req.url} ${res.statusCode} ${Date.now() - started}ms`);
      }
    }
  });

  server.community = {
    dataFile,
    getState: () => ({ users: db.users.length, posts: db.posts.length, timeZone: TZ }),
    close: () => new Promise((resolve) => server.close(resolve))
  };

  return server;
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  const port = Number(process.env.PORT || process.env.COMMUNITY_PORT || DEFAULT_PORT);
  const host = process.env.HOST || '0.0.0.0';
  createCommunityServer()
    .then((server) => {
      server.listen(port, host, () => {
        const address = server.address();
        console.log(`[community] listening on http://${host}:${address.port}`);
        console.log(`[community] local UI: http://127.0.0.1:${address.port}`);
        console.log(`[community] data: ${server.community.dataFile}`);
      });
    })
    .catch((error) => {
      console.error('[community] failed to start:', error);
      process.exitCode = 1;
    });

  const shutdown = () => {
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
