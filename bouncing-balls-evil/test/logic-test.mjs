// 逻辑自测：用最小的 DOM/Canvas 桩在 Node 里跑 main.js，验证“恶魔圈吃球 + 计分器”
// 运行：node test/logic-test.mjs
import { readFileSync } from "node:fs";
import vm from "node:vm";

const code = readFileSync(new URL("../main.js", import.meta.url), "utf8");

/* ---- 极简 Canvas 2D 上下文桩 ---- */
const makeCtx = () =>
  new Proxy(
    { canvas: { width: 0, height: 0 } },
    {
      get(target, prop) {
        if (prop in target) return target[prop];
        return () => {}; // 所有绘图方法都是空操作
      },
      set(target, prop, value) {
        target[prop] = value;
        return true;
      },
    }
  );

/* ---- 极简元素桩 ---- */
const makeEl = (id) => {
  const classes = new Set();
  const handlers = {};
  return {
    id,
    textContent: "",
    style: {},
    classList: {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
      contains: (c) => classes.has(c),
    },
    addEventListener: (type, fn) => ((handlers[type] ||= []).push(fn)),
    dispatch: (type, ev) => (handlers[type] || []).forEach((fn) => fn(ev)),
  };
};

const els = {
  canvas: makeEl("canvas"),
  "#count": makeEl("count"),
  "#bar": makeEl("bar"),
  "#time": makeEl("time"),
  "#win": makeEl("win"),
  "#winTime": makeEl("winTime"),
  "#again": makeEl("again"),
};
els["#win"].classList.add("hidden");
els.canvas.getContext = () => makeCtx();

const winHandlers = {};
const windowStub = {
  innerWidth: 1280,
  innerHeight: 800,
  addEventListener: (type, fn) => ((winHandlers[type] ||= []).push(fn)),
  dispatch: (type, ev) => (winHandlers[type] || []).forEach((fn) => fn(ev)),
};

let rafCb = null;
const ctx = vm.createContext({
  window: windowStub,
  document: { querySelector: (sel) => els[sel] ?? makeEl(sel) },
  performance,
  requestAnimationFrame: (cb) => {
    rafCb = cb;
    return 1;
  },
  Math,
  console,
  Date,
});

vm.runInContext(code, ctx, { filename: "main.js" });

const get = (expr) => vm.runInContext(expr, ctx);
const frame = (t) => rafCb(t);

let failures = 0;
const check = (name, ok, extra = "") => {
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${extra ? ` — ${extra}` : ""}`);
  if (!ok) failures++;
};

/* 1. 初始状态（还没跑过任何一帧，场上必然是 25 个球） */
check("初始 25 个球", get("balls.length") === 25, `实际 ${get("balls.length")}`);
check("计分器显示 25", els["#count"].textContent === "25", els["#count"].textContent);
check("进度条 100%", els["#bar"].style.width === "100%", els["#bar"].style.width);

/* 2. 跑第一帧。球是随机生成的，可能正好落在恶魔圈里被立刻吃掉，
      所以这里只校验“球数”和“计分器”是否始终一致，不写死 25。 */
frame(16);
check(
  "第一帧后计分器与球数一致",
  els["#count"].textContent === String(get("balls.length")),
  `球 ${get("balls.length")} / 计分器 ${els["#count"].textContent}`
);

/* 3. 恶魔圈贴住一颗球 → 至少把它吃掉，计分器同步减少 */
const before = get("balls.length");
get("evil.pointerTarget = null; evil.velX = evil.velY = 0; evil.x = balls[0].x; evil.y = balls[0].y;");
frame(32);
const after = get("balls.length");
check("贴住小球后被吃掉", after < before, `${before} → ${after}`);
check("计分器跟着减少", els["#count"].textContent === String(after), els["#count"].textContent);

/* 4. 键盘改变恶魔圈速度（先放回画面中央，避免贴墙时被限速影响判定） */
get("evil.x = width / 2; evil.y = height / 2; evil.velX = 0; evil.velY = 0;");
windowStub.dispatch("keydown", { key: "ArrowRight", preventDefault() {} });
const vx0 = get("evil.velX");
frame(48);
check("按 → 后恶魔圈向右加速", get("evil.velX") > vx0, `velX=${get("evil.velX").toFixed(2)}`);
windowStub.dispatch("keyup", { key: "ArrowRight" });

/* 4. 吃光所有球 → 通关面板出现 */
get(`
  while (balls.length) {
    const b = balls[0];
    evil.x = b.x; evil.y = b.y;
    evil.collisionDetect();
  }
`);
check("全部吃完后剩 0 个", get("balls.length") === 0);
check("计分器显示 0", els["#count"].textContent === "0", els["#count"].textContent);
check("进度条归零", els["#bar"].style.width === "0%", els["#bar"].style.width);
check("通关面板弹出", !els["#win"].classList.contains("hidden"));
check("记录了用时", /^\d+\.\d$/.test(els["#winTime"].textContent), els["#winTime"].textContent);

/* 5. 重开 */
els["#again"].dispatch("click");
check("重开后回到 25 个球", get("balls.length") === 25, `实际 ${get("balls.length")}`);
check("重开后计分器复位", els["#count"].textContent === "25", els["#count"].textContent);
check("重开后通关面板隐藏", els["#win"].classList.contains("hidden"));

console.log(failures === 0 ? "\n全部通过 ✅" : `\n${failures} 项失败 ❌`);
process.exit(failures === 0 ? 0 : 1);