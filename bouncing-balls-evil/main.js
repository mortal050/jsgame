/* =========================================================================
 *  弹弹球 + 恶魔圈（Evil Circle）
 *  在 MDN《Bouncing balls》基础上新增两个功能：
 *    ① 玩家操控的“恶魔圈”，碰到哪个球就把它吃掉
 *    ② 计分器：实时记录剩下的球数
 *
 *  操作：← ↑ → ↓ / W A S D 移动恶魔圈；鼠标（或手指）直接拖动；
 *        空格 暂停 / 继续；R 重开一局
 * ========================================================================= */

"use strict";

/* ---------------------------------------------------------------- 画布 */
const canvas = document.querySelector("canvas");
const ctx = canvas.getContext("2d");

let width = window.innerWidth;
let height = window.innerHeight;
canvas.width = width;
canvas.height = height;

const BALL_COUNT = 25; // 场上小球总数

/* ------------------------------------------------------------ 小工具 */
const random = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const randomColor = () => `hsl(${random(0, 359)}, 88%, 62%)`;
const clamp = (value, min, max) => (value < min ? min : value > max ? max : value);
const hypot = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

/* ------------------------------------------------------------ 基类 */
class Shape {
  constructor(x, y, velX, velY) {
    this.x = x;
    this.y = y;
    this.velX = velX;
    this.velY = velY;
  }
}

/* ------------------------------------------------------------ 小球 */
class Ball extends Shape {
  constructor(x, y, velX, velY, color, size) {
    super(x, y, velX, velY);
    this.color = color;
    this.size = size;
    this.glow = 0; // 被撞到时短暂变亮，纯装饰
  }

  draw() {
    ctx.save();

    // 主体 + 柔光
    ctx.beginPath();
    ctx.fillStyle = this.color;
    ctx.shadowColor = this.color;
    ctx.shadowBlur = 8 + this.glow * 16;
    ctx.arc(this.x, this.y, this.size, 0, 2 * Math.PI);
    ctx.fill();

    // 左上角高光，让它看起来像个球而不是色块
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
    ctx.arc(
      this.x - this.size * 0.3,
      this.y - this.size * 0.3,
      this.size * 0.26,
      0,
      2 * Math.PI
    );
    ctx.fill();

    ctx.restore();
    this.glow *= 0.9;
  }

  update() {
    // 碰壁反弹
    if (this.x + this.size >= width) this.velX = -Math.abs(this.velX);
    if (this.x - this.size <= 0) this.velX = Math.abs(this.velX);
    if (this.y + this.size >= height) this.velY = -Math.abs(this.velY);
    if (this.y - this.size <= 0) this.velY = Math.abs(this.velY);

    this.x += this.velX;
    this.y += this.velY;
  }

  // 球与球相撞时互相换色（原版功能，保留）
  collisionDetect() {
    for (const ball of balls) {
      if (this === ball) continue;
      const distance = hypot(this.x, this.y, ball.x, ball.y);
      if (distance < this.size + ball.size) {
        ball.color = this.color = randomColor();
        ball.glow = this.glow = 1;
      }
    }
  }
}

/* ------------------------------------------------------- 恶魔圈（玩家） */
class EvilCircle extends Shape {
  constructor(x, y) {
    super(x, y, 0, 0);
    this.color = "#ffffff";
    this.size = 24; // 半径，比普通球大一圈，方便“吃”
    this.lineWidth = 3;

    this.speed = 0.85; // 加速度
    this.maxSpeed = 13; // 限速
    this.friction = 0.9; // 松手后的减速

    this.angle = 0; // 旋转虚线环的相位
    this.pointerTarget = null; // 鼠标/触摸目标位置（有值则进入指针模式）
  }

  draw() {
    this.angle += 0.018;

    ctx.save();

    // 主体：白色空心圆 + 红色恶魔光晕
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.size, 0, 2 * Math.PI);
    ctx.lineWidth = this.lineWidth;
    ctx.strokeStyle = this.color;
    ctx.shadowColor = "rgba(255, 45, 110, 0.95)";
    ctx.shadowBlur = 26;
    ctx.stroke();

    // 外圈：旋转虚线环，让“恶魔感”更明显
    ctx.beginPath();
    ctx.setLineDash([5, 11]);
    ctx.lineDashOffset = -this.angle * 40;
    ctx.arc(this.x, this.y, this.size + 9, 0, 2 * Math.PI);
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(168, 108, 255, 0.8)";
    ctx.shadowColor = "rgba(140, 70, 255, 0.9)";
    ctx.shadowBlur = 12;
    ctx.stroke();

    // 中心的小十字准星
    ctx.beginPath();
    ctx.setLineDash([]);
    ctx.moveTo(this.x - 6, this.y);
    ctx.lineTo(this.x + 6, this.y);
    ctx.moveTo(this.x, this.y - 6);
    ctx.lineTo(this.x, this.y + 6);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
    ctx.shadowBlur = 0;
    ctx.stroke();

    ctx.restore();
  }

  update() {
    if (this.pointerTarget) {
      // 指针模式：平滑跟随鼠标/手指
      this.x += (this.pointerTarget.x - this.x) * 0.25;
      this.y += (this.pointerTarget.y - this.y) * 0.25;
    } else {
      // 键盘模式：方向键 / WASD 施加速度
      if (keys.left) this.velX -= this.speed;
      if (keys.right) this.velX += this.speed;
      if (keys.up) this.velY -= this.speed;
      if (keys.down) this.velY += this.speed;

      // 摩擦 + 限速
      this.velX *= this.friction;
      this.velY *= this.friction;
      this.velX = clamp(this.velX, -this.maxSpeed, this.maxSpeed);
      this.velY = clamp(this.velY, -this.maxSpeed, this.maxSpeed);
      if (Math.abs(this.velX) < 0.03) this.velX = 0;
      if (Math.abs(this.velY) < 0.03) this.velY = 0;

      this.x += this.velX;
      this.y += this.velY;
    }

    // 恶魔圈不会反弹，而是被“挡”在画面内
    if (this.x - this.size < 0) {
      this.x = this.size;
      this.velX = 0;
    }
    if (this.x + this.size > width) {
      this.x = width - this.size;
      this.velX = 0;
    }
    if (this.y - this.size < 0) {
      this.y = this.size;
      this.velY = 0;
    }
    if (this.y + this.size > height) {
      this.y = height - this.size;
      this.velY = 0;
    }
  }

  // 核心：抓到球就“吃掉”——从数组里移除，并让计分器 −1
  collisionDetect() {
    for (let i = balls.length - 1; i >= 0; i--) {
      const ball = balls[i];
      const distance = hypot(this.x, this.y, ball.x, ball.y);

      if (distance < this.size + ball.size) {
        balls.splice(i, 1); // 吃掉
        burst(ball.x, ball.y, ball.color, ball.size); // 碎裂特效
        sfxEat();
        updateScore();
      }
    }

    if (balls.length === 0 && !gameOver) finish();
  }
}

/* -------------------------------------------------------- 分数与计时 */
const countEl = document.querySelector("#count");
const barEl = document.querySelector("#bar");
const timeEl = document.querySelector("#time");
const winEl = document.querySelector("#win");
const winTimeEl = document.querySelector("#winTime");

let startTime = performance.now();

function updateScore() {
  const remain = balls.length;
  countEl.textContent = String(remain);
  barEl.style.width = `${(remain / BALL_COUNT) * 100}%`;

  // 剩得越少，数字越红，强化“快吃光了”的反馈
  countEl.style.color = remain === 0 ? "#ff4d6d" : remain <= 5 ? "#ff8a5c" : "#ffffff";

  // 吃掉一个球时，数字弹一下
  countEl.animate?.(
    [{ transform: "scale(1.25)" }, { transform: "scale(1)" }],
    { duration: 260, easing: "cubic-bezier(.2,.8,.3,1)" }
  );
}

/* ------------------------------------------------------------ 碎裂粒子 */
const particles = [];

function burst(x, y, color, size) {
  const n = 8 + Math.round(size * 0.6);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const speed = random(1, 4);
    particles.push({
      x,
      y,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      r: random(1, 3),
      life: 1,
      color,
    });
  }
}

function updateParticles() {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vx *= 0.95;
    p.vy *= 0.95;
    p.life -= 0.035;
    if (p.life <= 0) particles.splice(i, 1);
  }
}

function drawParticles() {
  for (const p of particles) {
    ctx.globalAlpha = Math.max(p.life, 0);
    ctx.beginPath();
    ctx.fillStyle = p.color;
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/* ------------------------------------------------------------- 音效 */
let audioCtx = null;

function sfxEat() {
  if (muted) return;
  try {
    audioCtx ??= new (window.AudioContext || window.webkitAudioContext)();
    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = "triangle";
    osc.frequency.setValueAtTime(720, t);
    osc.frequency.exponentialRampToValueAtTime(180, t + 0.13);

    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);

    osc.connect(gain).connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + 0.15);
  } catch {
    /* 浏览器不支持就安静地跳过 */
  }
}

/* ------------------------------------------------------------- 键盘 */
const keys = { left: false, right: false, up: false, down: false };
const MOVE_KEYS = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
  ArrowDown: "down",
  a: "left",
  d: "right",
  w: "up",
  s: "down",
};

let paused = false;
let gameOver = false;
let muted = false;

window.addEventListener("keydown", (e) => {
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;

  if (key in MOVE_KEYS) {
    keys[MOVE_KEYS[key]] = true;
    evil.pointerTarget = null; // 一旦用键盘，就交回键盘控制
    e.preventDefault();
    return;
  }

  if (key === " ") {
    e.preventDefault();
    if (!gameOver) paused = !paused;
    return;
  }

  if (key === "r") {
    resetGame();
    return;
  }

  if (key === "m") {
    muted = !muted;
  }
});

window.addEventListener("keyup", (e) => {
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (key in MOVE_KEYS) keys[MOVE_KEYS[key]] = false;
});

/* --------------------------------------------------- 鼠标 / 触摸控制 */
window.addEventListener("pointermove", (e) => {
  evil.pointerTarget = { x: e.clientX, y: e.clientY };
  evil.velX = 0;
  evil.velY = 0;
});

window.addEventListener(
  "touchmove",
  (e) => {
    if (e.touches.length) {
      evil.pointerTarget = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      e.preventDefault();
    }
  },
  { passive: false }
);

/* --------------------------------------------------------- 初始化球场 */
const balls = [];
const evil = new EvilCircle(width / 2, height / 2);

function spawnBalls() {
  balls.length = 0;
  while (balls.length < BALL_COUNT) {
    const size = random(9, 20);
    balls.push(
      new Ball(
        random(size, width - size),
        random(size, height - size),
        random(-7, 7) || 3,
        random(-7, 7) || -3,
        randomColor(),
        size
      )
    );
  }
}

function resetGame() {
  spawnBalls();
  particles.length = 0;

  evil.x = width / 2;
  evil.y = height / 2;
  evil.velX = 0;
  evil.velY = 0;
  evil.pointerTarget = null;

  for (const k of Object.keys(keys)) keys[k] = false;

  paused = false;
  gameOver = false;
  winEl.classList.add("hidden");

  startTime = performance.now();
  updateScore();
}

/* ------------------------------------------------------------- 结束 */
function finish() {
  gameOver = true;
  const used = ((performance.now() - startTime) / 1000).toFixed(1);
  timeEl.textContent = used;
  winTimeEl.textContent = used;
  winEl.classList.remove("hidden");
}

document.querySelector("#again").addEventListener("click", resetGame);

/* ------------------------------------------------------------- 窗口 */
window.addEventListener("resize", () => {
  width = canvas.width = window.innerWidth;
  height = canvas.height = window.innerHeight;

  // 把越界的小球拉回画面
  for (const ball of balls) {
    ball.x = clamp(ball.x, ball.size, width - ball.size);
    ball.y = clamp(ball.y, ball.size, height - ball.size);
  }
  evil.x = clamp(evil.x, evil.size, width - evil.size);
  evil.y = clamp(evil.y, evil.size, height - evil.size);
});

/* ------------------------------------------------------------- 主循环 */
function drawPausedOverlay() {
  ctx.save();
  ctx.fillStyle = "rgba(5, 6, 10, 0.55)";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
  ctx.font = "600 26px 'PingFang SC', 'Microsoft YaHei', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "rgba(140, 110, 255, 0.9)";
  ctx.shadowBlur = 24;
  ctx.fillText("已暂停 · 按空格继续", width / 2, height / 2);
  ctx.restore();
}

function loop(now) {
  // 每帧清空画布（背景交给 CSS 的径向渐变）
  ctx.clearRect(0, 0, width, height);

  if (!paused && !gameOver) {
    for (const ball of balls) {
      ball.draw();
      ball.update();
      ball.collisionDetect();
    }

    evil.update();
    evil.draw();
    evil.collisionDetect();

    updateParticles();

    timeEl.textContent = ((now - startTime) / 1000).toFixed(1);
  } else {
    for (const ball of balls) ball.draw();
    evil.draw();
  }

  drawParticles();

  if (paused && !gameOver) drawPausedOverlay();

  requestAnimationFrame(loop);
}

/* --------------------------------------------------------------- 启动 */
spawnBalls();
updateScore();
requestAnimationFrame(loop);