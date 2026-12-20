// 用 Chrome DevTools Protocol 抓真实运行时的截图（不依赖 --virtual-time-budget）。
// 用法：先启动 chrome --headless=new --remote-debugging-port=9222，再 node tools/capture.mjs
import { writeFileSync } from "node:fs";

const BASE = "http://127.0.0.1:9222";
const PAGE = "http://127.0.0.1:8123/";
const OUT = new URL("../", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function pickTarget() {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch(`${BASE}/json/list`)).json();
      const page = list.find((t) => t.type === "page");
      if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch {
      /* chrome 还没起来 */
    }
    await sleep(250);
  }
  throw new Error("找不到可调试的页面，Chrome 可能没启动");
}

class CDP {
  constructor(ws) {
    this.ws = ws;
    this.seq = 0;
    this.pending = new Map();
    this.waiters = new Map();
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
      } else if (msg.method) {
        const list = this.waiters.get(msg.method);
        if (list?.length) list.shift()(msg.params);
      }
    };
  }

  send(method, params = {}) {
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
      setTimeout(() => {
        if (this.pending.delete(id)) reject(new Error(`${method} 超时`));
      }, 15000);
    });
  }

  once(event) {
    return new Promise((resolve) => {
      if (!this.waiters.has(event)) this.waiters.set(event, []);
      this.waiters.get(event).push(resolve);
    });
  }
}

const wsUrl = await pickTarget();
const ws = new WebSocket(wsUrl);
await new Promise((resolve, reject) => {
  ws.onopen = resolve;
  ws.onerror = reject;
});
const cdp = new CDP(ws);

await cdp.send("Page.enable");
await cdp.send("Runtime.enable");
await cdp.send("Network.enable");
await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });

const shot = async (name) => {
  const { data } = await cdp.send("Page.captureScreenshot", { format: "png" });
  const path = `${OUT}${name}`;
  writeFileSync(path, Buffer.from(data, "base64"));
  console.log("saved", name);
};

const goto = async (url) => {
  const loaded = cdp.once("Page.loadEventFired");
  await cdp.send("Page.navigate", { url: `${url}?v=${Date.now()}` });
  await loaded;
  await sleep(1200); // 让小球跑起来、恶魔圈就位
};

const key = async (type, k, code, vk) => {
  await cdp.send("Input.dispatchKeyEvent", {
    type,
    key: k,
    code,
    windowsVirtualKeyCode: vk,
    nativeVirtualKeyCode: vk,
  });
};

/* ---------- 1. 桌面首屏 ---------- */
await cdp.send("Emulation.setDeviceMetricsOverride", {
  width: 1280,
  height: 800,
  deviceScaleFactor: 1,
  mobile: false,
});
await goto(PAGE);
await shot("shot-desktop.png");

/* ---------- 2. 吃球瞬间：把恶魔圈挪到靠中间的一颗球上 ---------- */
await cdp.send("Runtime.evaluate", {
  expression: `
    const cx = innerWidth * 0.55, cy = innerHeight * 0.45;
    const pick = balls
      .filter((b) => b.x > 140 && b.x < innerWidth - 140 && b.y > 120 && b.y < innerHeight - 160)
      .sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy))[0] || balls[0];
    evil.pointerTarget = null;
    evil.x = pick.x;
    evil.y = pick.y;
    evil.velX = evil.velY = 0;
  `,
});
await sleep(90);
await shot("shot-play.png");

const state = await cdp.send("Runtime.evaluate", {
  expression: `JSON.stringify({ remain: balls.length, x: Math.round(evil.x), y: Math.round(evil.y), time: document.querySelector("#time").textContent })`,
  returnByValue: true,
});
console.log("运行状态:", state.result.value);

/* ---------- 3. 通关面板 ---------- */
await cdp.send("Runtime.evaluate", {
  expression: `balls.length = 0; updateScore(); finish();`,
});
await sleep(600);
await shot("shot-win.png");

/* ---------- 4. 手机竖屏 ---------- */
await cdp.send("Emulation.setDeviceMetricsOverride", {
  width: 414,
  height: 896,
  deviceScaleFactor: 1,
  mobile: true,
});
await goto(PAGE);
await shot("shot-mobile.png");

ws.close();
console.log("done");
process.exit(0);