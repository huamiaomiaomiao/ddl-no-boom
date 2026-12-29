#!/usr/bin/env node
/**
 * LAN bridge for the zero-dependency community server.
 *
 * The DSH plugin and local single-user setup bind the app to 127.0.0.1:8787.
 * This tiny proxy listens on 0.0.0.0:8790 and forwards the same requests to
 * 127.0.0.1:8787, so phones/classmates on the same Wi-Fi can use the same
 * community data without restarting or modifying the original server.
 *
 * Start: node community-server/lan-bridge.mjs
 * Optional: LAN_PORT=8790 TARGET_PORT=8787 node community-server/lan-bridge.mjs
 */
import http from 'node:http';
import os from 'node:os';

const TARGET_HOST = process.env.TARGET_HOST || '127.0.0.1';
const TARGET_PORT = Number(process.env.TARGET_PORT || 8787);
const LISTEN_PORT = Number(process.env.LAN_PORT || 8790);

function lanAddresses() {
  const out = [];
  for (const addresses of Object.values(os.networkInterfaces())) {
    for (const item of addresses || []) {
      if (item.family === 'IPv4' && !item.internal && !item.address.startsWith('169.254.')) {
        out.push(item.address);
      }
    }
  }
  return [...new Set(out)];
}

const server = http.createServer((req, res) => {
  const upstream = http.request({
    hostname: TARGET_HOST,
    port: TARGET_PORT,
    path: req.url,
    method: req.method,
    headers: { ...req.headers, host: `${TARGET_HOST}:${TARGET_PORT}` }
  }, (upstreamRes) => {
    res.writeHead(upstreamRes.statusCode || 502, upstreamRes.headers);
    upstreamRes.pipe(res);
  });

  upstream.on('error', (error) => {
    if (!res.headersSent) {
      res.writeHead(502, { 'content-type': 'text/plain; charset=utf-8' });
    }
    res.end(`局域网桥接无法连接 ${TARGET_HOST}:${TARGET_PORT}\n${error.message}\n请先启动社区服务。`);
  });

  req.pipe(upstream);
});

server.on('error', (error) => {
  console.error(`LAN bridge failed on 0.0.0.0:${LISTEN_PORT}: ${error.message}`);
  process.exitCode = 1;
});

server.listen(LISTEN_PORT, '0.0.0.0', () => {
  console.log(`DDL 不爆炸 · LAN bridge`);
  console.log(`目标服务: http://${TARGET_HOST}:${TARGET_PORT}/`);
  console.log(`本机打开: http://127.0.0.1:${LISTEN_PORT}/`);
  for (const address of lanAddresses()) {
    console.log(`同一 Wi-Fi: http://${address}:${LISTEN_PORT}/`);
  }
  console.log('保持这个窗口打开；关闭后局域网访问停止。');
});
