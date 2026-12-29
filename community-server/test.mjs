import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { createCommunityServer } from './server.mjs';

process.env.NODE_ENV = 'test';

const temp = await mkdtemp(path.join(tmpdir(), 'ddl-community-test-'));
const dataFile = path.join(temp, 'community.json');
let server;

async function start() {
  server = await createCommunityServer({ dataFile, seedDemo: false, serveStatic: false });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return `http://127.0.0.1:${server.address().port}`;
}

async function stop() {
  await new Promise((resolve) => server.close(resolve));
}

async function api(base, route, { method = 'GET', token, body } = {}) {
  const response = await fetch(`${base}/api/community${route}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await response.json();
  return { status: response.status, data };
}

try {
  let base = await start();

  const health = await api(base, '/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.ok, true);

  const alice = await api(base, '/register', {
    method: 'POST',
    body: { nickname: '测试阿满', passcode: 'test-1234', avatar: '🌱', focus: '传播学 · 大二' }
  });
  assert.equal(alice.status, 201);
  assert.ok(alice.data.token);

  const bob = await api(base, '/register', {
    method: 'POST',
    body: { nickname: '测试小周', passcode: 'test-5678', avatar: '📚', focus: '数据科学 · 大三' }
  });
  assert.equal(bob.status, 201);

  const duplicate = await api(base, '/register', {
    method: 'POST',
    body: { nickname: '测试阿满', passcode: 'another-pass', avatar: '☕' }
  });
  assert.equal(duplicate.status, 409);

  const login = await api(base, '/login', {
    method: 'POST',
    body: { nickname: '测试阿满', passcode: 'test-1234' }
  });
  assert.equal(login.status, 200);
  assert.equal(login.data.user.nickname, '测试阿满');

  const badLogin = await api(base, '/login', {
    method: 'POST',
    body: { nickname: '测试阿满', passcode: 'wrong' }
  });
  assert.equal(badLogin.status, 401);

  const postResponse = await api(base, '/posts', {
    method: 'POST',
    token: alice.data.token,
    body: {
      title: '测试计划：四周完成课程论文',
      goal: '先完成 3000 字零稿，再做一次修订。',
      description: '这是集成测试创建的计划。',
      type: 'paper',
      deadline: new Date(Date.now() + 28 * 86400000).toISOString(),
      checkInFrequency: 'daily',
      milestones: ['第一周：资料池', '第二周：完整初稿', '第三周：修订', '第四周：提交'],
      tags: ['测试', '论文']
    }
  });
  assert.equal(postResponse.status, 201);
  const post = postResponse.data.post;
  assert.equal(post.isAuthor, true);
  assert.equal(post.memberCount, 1);

  const posts = await api(base, `/posts?type=paper`, { token: bob.data.token });
  assert.equal(posts.status, 200);
  assert.equal(posts.data.posts.length, 1);
  assert.equal(posts.data.posts[0].isMember, false);

  const join = await api(base, `/posts/${post.id}/join`, { method: 'POST', token: bob.data.token });
  assert.equal(join.status, 200);
  assert.equal(join.data.joined, true);
  assert.equal(join.data.post.memberCount, 2);

  const checkin = await api(base, `/posts/${post.id}/checkins`, {
    method: 'POST',
    token: bob.data.token,
    body: { note: '今天把资料池补齐了。', progress: 22 }
  });
  assert.equal(checkin.status, 201);
  assert.equal(checkin.data.post.myCheckedInToday, true);
  assert.equal(checkin.data.post.checkins.length, 1);

  const duplicateCheckin = await api(base, `/posts/${post.id}/checkins`, {
    method: 'POST',
    token: bob.data.token,
    body: { note: '重复打卡', progress: 30 }
  });
  assert.equal(duplicateCheckin.status, 409);

  const comment = await api(base, `/posts/${post.id}/comments`, {
    method: 'POST',
    token: bob.data.token,
    body: { content: '组队监督，今天一起写 25 分钟。' }
  });
  assert.equal(comment.status, 201);
  assert.equal(comment.data.post.commentCount, 1);

  const cheer = await api(base, `/posts/${post.id}/reactions`, {
    method: 'POST',
    token: bob.data.token,
    body: {}
  });
  assert.equal(cheer.status, 200);
  assert.equal(cheer.data.cheered, true);
  assert.equal(cheer.data.post.cheerCount, 1);

  const mine = await api(base, '/mine', { token: bob.data.token });
  assert.equal(mine.status, 200);
  assert.equal(mine.data.joined.length, 1);
  assert.equal(mine.data.pending.length, 0);

  const me = await api(base, '/me', { token: bob.data.token });
  assert.equal(me.status, 200);
  assert.equal(me.data.stats.supervising, 1);
  assert.equal(me.data.stats.myTodayCheckins, 1);
  assert.ok(me.data.stats.currentStreak >= 1);

  const activity = await api(base, '/activity', { token: alice.data.token });
  assert.equal(activity.status, 200);
  assert.ok(activity.data.items.some((item) => item.type === 'checkin' && item.actor.nickname === '测试小周'));
  assert.ok(activity.data.items.some((item) => item.type === 'comment'));

  const noAuth = await api(base, `/posts/${post.id}/join`, { method: 'POST' });
  assert.equal(noAuth.status, 401);

  const report = await api(base, `/posts/${post.id}/report`, {
    method: 'POST',
    token: bob.data.token,
    body: { reason: 'other' }
  });
  assert.equal(report.status, 200);
  assert.equal(report.data.hidden, false);

  await stop();

  // Restart must preserve the data and tokens.
  base = await start();
  const restored = await api(base, '/posts', { token: alice.data.token });
  assert.equal(restored.status, 200);
  assert.equal(restored.data.posts.length, 1);
  assert.equal(restored.data.posts[0].commentCount, 1);

  const unauthorized = await api(base, `/posts/${post.id}/checkins`, {
    method: 'POST',
    token: 'not-a-token',
    body: { note: 'nope', progress: 1 }
  });
  assert.equal(unauthorized.status, 401);

  const raw = await readFile(dataFile, 'utf8');
  assert.equal(raw.includes('__usersById'), false, 'transient maps are not persisted');
  const persisted = JSON.parse(raw);
  assert.ok(persisted.users.every((user) => user.passwordHash && user.passwordHash !== 'test-1234'));
  assert.equal(persisted.secret.length, 64);

  console.log('COMMUNITY TESTS PASSED');
  console.log(JSON.stringify({ users: server.community.getState().users, posts: server.community.getState().posts }));
} finally {
  if (server) await stop().catch(() => {});
  await rm(temp, { recursive: true, force: true });
}
