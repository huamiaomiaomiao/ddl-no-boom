/**
 * Starts the DDL app + community server for the DSH sidebar page.
 *
 * The DSH client page is an iframe on 127.0.0.1:8787 (a different origin from
 * the Harness UI). This module starts the same zero-dependency server used by
 * `community-server/server.mjs`, so the app works without a second terminal.
 * If a community server is already running on that port, we reuse it.
 */
import { existsSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DEFAULT_PORT = 8787;
const GLOBAL_KEY = '__DDL_DSH_APP_SERVER__';

function state() {
  if (!globalThis[GLOBAL_KEY]) {
    globalThis[GLOBAL_KEY] = { promise: null, server: null, owned: false, url: '' };
  }
  return globalThis[GLOBAL_KEY];
}

function projectRoot() {
  // The package is installed into the DSH profile as a link. Resolve the link
  // target instead of using the node_modules path, so community-server and the
  // static app stay in this repository.
  const file = fileURLToPath(import.meta.url);
  const realFile = realpathSync.native ? realpathSync.native(file) : realpathSync(file);
  return path.resolve(path.dirname(realFile), '../..');
}

async function isHealthy(port) {
  if (typeof fetch !== 'function') return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 900);
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/community/health`, { signal: controller.signal });
    if (!response.ok) return false;
    const data = await response.json();
    return data?.service === 'ddl-no-boom-community';
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

function listen(server, port) {
  return new Promise((resolve, reject) => {
    const onError = (error) => {
      server.off('error', onError);
      reject(error);
    };
    server.once('error', onError);
    server.listen(port, '127.0.0.1', () => {
      server.off('error', onError);
      resolve();
    });
  });
}

/**
 * @param {{port?: number, dataFile?: string, seedDemo?: boolean}} [options]
 * @returns {Promise<{url: string, owned: boolean}>}
 */
export async function startDdlAppServer(options = {}) {
  const store = state();
  if (store.promise) return store.promise;
  const port = Number(options.port || process.env.DDL_APP_PORT || DEFAULT_PORT);
  const url = `http://127.0.0.1:${port}/`;

  store.promise = (async () => {
    if (await isHealthy(port)) {
      store.url = url;
      store.owned = false;
      return { url, owned: false };
    }

    const root = projectRoot();
    const serverPath = path.join(root, 'community-server', 'server.mjs');
    if (!existsSync(serverPath)) {
      throw new Error(`找不到社区/网页服务：${serverPath}`);
    }
    // Keep request logs out of the Harness console.
    process.env.COMMUNITY_LOG = 'false';
    const { createCommunityServer } = await import(pathToFileURL(serverPath).href);
    const server = await createCommunityServer({
      dataFile: options.dataFile || path.join(root, 'community-server', 'data', 'community.json'),
      seedDemo: options.seedDemo !== false,
      serveStatic: true
    });
    await listen(server, port);
    store.server = server;
    store.owned = true;
    store.url = url;
    return { url, owned: true };
  })().catch((error) => {
    store.promise = null;
    store.owned = false;
    throw error;
  });

  return store.promise;
}

export async function stopDdlAppServer() {
  const store = state();
  if (store.server) {
    const server = store.server;
    store.server = null;
    store.owned = false;
    store.promise = null;
    await new Promise((resolve) => server.close(resolve));
  }
  store.url = '';
}

export const DDL_APP_URL = `http://127.0.0.1:${DEFAULT_PORT}/`;
