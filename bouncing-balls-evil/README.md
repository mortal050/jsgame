# 弹弹球 + 恶魔圈（Bouncing Balls · Evil Circle）

> 简答题作业：在 MDN《Bouncing balls》弹球 demo 的基础上，增加**玩家操控的“恶魔圈”（吃到弹球）**和**记录剩余球数的计分器**。

原始素材：`bouncing-balls(2).rar` → `index.html / style.css / main.js / main-finished.js`（MDN 官方示例，`main.js` 只有画布初始化和工具函数，需要自己补完）。
本目录是在此基础上完成的成品，**零依赖**，纯原生 HTML + CSS + Canvas 2D。

---

## 一、效果预览

| 桌面端（25 个球 + 左上角计分器） | 恶魔圈吃球的瞬间（球数 −1、粒子迸开） |
| --- | --- |
| ![桌面](screenshots/01-desktop.png) | ![吃球](screenshots/02-eat.png) |

| 吃光全部 25 个球 | 手机竖屏（触摸操控） |
| --- | --- |
| ![通关](screenshots/03-win.png) | ![手机](screenshots/04-mobile.png) |

---

## 二、运行方式

三种任选，**不需要安装任何东西**：

1. **直接双击 `index.html`**（Chrome / Edge / Firefox 均可，纯本地文件即可运行）。
2. 起一个静态服务器（推荐，避免个别浏览器的本地文件限制）：
   ```bash
   python -m http.server 8123
   # 然后打开 http://127.0.0.1:8123/
   ```
3. VS Code 装 Live Server 插件，右键 `index.html` → Open with Live Server。

---

## 三、玩法与操作

| 操作 | 按键 |
| --- | --- |
| 移动恶魔圈 | `←` `↑` `→` `↓` 或 `W` `A` `S` `D` |
| 鼠标 / 手指操控 | 移动鼠标或拖动屏幕即可直接跟随 |
| 暂停 / 继续 | `空格` |
| 重新开始 | `R` 或通关面板上的「再来一局」 |
| 静音 | `M` |

恶魔圈碰到哪个球，那个球就被“吃掉”：球从画面消失、迸出同色粒子、计分器 −1。
吃到 **0** 个时弹出通关面板，显示用时。

---

## 四、相对原版新增的功能

| 功能 | 说明 | 代码位置 |
| --- | --- | --- |
| **恶魔圈** | 玩家操控的空心圆，带旋转虚线环和红色光晕；不反弹，撞到边缘会被挡住 | `EvilCircle` 类 |
| **吃掉弹球** | 距离 < 两圆半径之和即判定“吃掉”，球从 `balls` 数组里移除 | `EvilCircle.collisionDetect()` |
| **计分器** | 左上角实时显示剩余球数 + 进度条；剩 5 个以内数字变橙，0 个变红 | `updateScore()` |
| 键盘操控 | 方向键 / WASD，带加速度、摩擦和限速，手感更顺 | `EvilCircle.update()` |
| 鼠标 / 触摸操控 | 指针移动时平滑跟随 | `pointermove` / `touchmove` |
| 吃球特效 | 迸开的粒子 + WebAudio 短音效 | `burst()` / `sfxEat()` |
| 暂停 / 重开 / 通关面板 | 空格暂停、R 重开、吃光后显示用时 | `resetGame()` / `finish()` |
| 视觉升级 | 深色径向渐变背景、球的高光与柔光、响应式 HUD | `style.css` |

---

## 五、核心实现说明

### 1. 类继承结构

保留了原版的 `Shape` 基类，`Ball` 和新增的 `EvilCircle` 都继承它：

```js
class Shape {
  constructor(x, y, velX, velY) { this.x = x; this.y = y; this.velX = velX; this.velY = velY; }
}

class Ball extends Shape { /* draw / update / collisionDetect */ }

class EvilCircle extends Shape { /* 恶魔圈：update / draw / collisionDetect */ }
```

### 2. 恶魔圈的移动：加速 + 摩擦 + 边界钳制

和普通球不同，恶魔圈**碰壁不反弹**，而是被“挡”在画面内：

```js
update() {
  if (keys.left)  this.velX -= this.speed;
  if (keys.right) this.velX += this.speed;
  // ……上下同理

  this.velX *= this.friction;               // 松开按键后慢慢停下
  this.velX = clamp(this.velX, -this.maxSpeed, this.maxSpeed);
  this.x += this.velX;
  this.y += this.velY;

  if (this.x - this.size < 0) { this.x = this.size; this.velX = 0; }  // 被墙挡住
}
```

### 3. 恶魔圈吃球（本题最关键的一段）

倒序遍历 `balls`，命中就从数组里删掉，这样不会因为删除元素而跳过下一个球：

```js
collisionDetect() {
  for (let i = balls.length - 1; i >= 0; i--) {
    const ball = balls[i];
    const distance = Math.hypot(this.x - ball.x, this.y - ball.y);

    if (distance < this.size + ball.size) {   // 两圆相交 = 被吃掉
      balls.splice(i, 1);                     // 从场上移除
      burst(ball.x, ball.y, ball.color, ball.size);  // 粒子特效
      updateScore();                          // 计分器 −1
    }
  }
  if (balls.length === 0 && !gameOver) finish();     // 全部吃光 → 通关
}
```

### 4. 计分器

```js
function updateScore() {
  const remain = balls.length;
  countEl.textContent = String(remain);
  barEl.style.width = `${(remain / BALL_COUNT) * 100}%`;
  countEl.style.color = remain === 0 ? "#ff4d6d" : remain <= 5 ? "#ff8a5c" : "#ffffff";
  countEl.animate?.([{ transform: "scale(1.25)" }, { transform: "scale(1)" }], { duration: 260 });
}
```

### 5. 主循环顺序

```js
function loop(now) {
  ctx.clearRect(0, 0, width, height);   // 背景交给 CSS 渐变

  if (!paused && !gameOver) {
    for (const ball of balls) { ball.draw(); ball.update(); ball.collisionDetect(); }
    evil.update(); evil.draw(); evil.collisionDetect();   // 恶魔圈最后判定，保证吃球即时生效
    updateParticles();
  } else {
    for (const ball of balls) ball.draw();                 // 暂停时只画不更新
    evil.draw();
  }
  requestAnimationFrame(loop);
}
```

---

## 六、目录结构

```
bouncing-balls-evil/
├── index.html            # 页面结构 + 计分器 / 提示条 / 通关面板
├── style.css             # 深色霓虹风格，含移动端适配
├── main.js               # 全部游戏逻辑（Shape / Ball / EvilCircle）
├── screenshots/          # 运行截图（桌面 / 吃球 / 通关 / 手机）
├── test/logic-test.mjs   # 无浏览器逻辑自测（Node 运行）
└── tools/capture.mjs     # 用 Chrome DevTools Protocol 自动截图的小工具
```

---

## 七、自测

逻辑部分用最小的 DOM / Canvas 桩在 Node 里跑，覆盖“吃球 → 计分 → 通关 → 重开”全链路：

```bash
node test/logic-test.mjs
```

输出：

```
  ok   初始 25 个球 — 实际 25
  ok   计分器显示 25 — 25
  ok   进度条 100% — 100%
  ok   第一帧后计分器与球数一致 — 球 25 / 计分器 25
  ok   贴住小球后被吃掉 — 25 → 24
  ok   计分器跟着减少 — 24
  ok   按 → 后恶魔圈向右加速 — velX=0.77
  ok   全部吃完后剩 0 个
  ok   通关面板弹出
  ok   重开后回到 25 个球
  ...
全部通过 ✅
```

---

## 八、上传到 GitHub（含 GitHub Pages）

**方式 A：直接用现在这个仓库（推荐）** — 目录里已经有 `.git`，并且提交好了（分支 `main`，1 次提交），只差一个远程地址：

```bash
# 先在 GitHub 网页 New repository，仓库名 bouncing-balls-evil，不要勾选 README / .gitignore
cd bouncing-balls-evil
git remote add origin https://github.com/<你的用户名>/bouncing-balls-evil.git
git push -u origin main
```

**方式 B：把整个文件夹复制到别处、自己重新初始化**

```bash
cd bouncing-balls-evil
git init
git add .
git commit -m "feat: 弹弹球增加恶魔圈与计分器"
git branch -M main
git remote add origin https://github.com/<你的用户名>/bouncing-balls-evil.git
git push -u origin main
```

推上去之后，在仓库 **Settings → Pages → Source 选 `main` / `root`**，
几十秒后即可访问在线版：

```
https://<你的用户名>.github.io/bouncing-balls-evil/
```

---

## 九、参考资料

- MDN 教程（本题对应的练习）：[Challenge: Adding features to our bouncing balls demo](https://developer.mozilla.org/en-US/docs/Learn_web_development/Extensions/Advanced_JavaScript_objects/Adding_bouncing_balls_features)
- 原始示例代码（GitHub）：<https://github.com/mdn/learning-area/tree/main/javascript/oojs/bouncing-balls>