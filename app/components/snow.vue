<script setup lang="ts">
const { windows } = useWindowManager();
const canvas = ref<HTMLCanvasElement>();

const COL = 2; // px per heightmap column
const MAX_PILE = 18;
const MAX_GROUND = 26;
const TASKBAR = 35;
const SHAKE_SPEED = 1.5; // px/ms, dragging faster than this knocks the pile off
const SETTLE_MS = 300; // let the spawn animation finish before snow lands

type Flake = { x: number; y: number; r: number; vy: number; phase: number; drift: number; loose: boolean; skip?: string };
type Pile = { h: Float32Array; x: number; y: number; born: number; seen: number };
type Win = (typeof windows.value)[number];

let ctx: CanvasRenderingContext2D;
let flakes: Flake[] = [];
const piles = new Map<string, Pile>();
let ground = new Float32Array(0);
let w = 0, hgt = 0, last = 0, raf = 0;

function spawn(loose = false, x = Math.random() * w, y = -5): Flake {
    const r = 1 + Math.random() * 2;
    return { x, y, r, vy: 25 + r * 18, phase: Math.random() * Math.PI * 2, drift: 10 + Math.random() * 20, loose };
}

function resized(h: Float32Array, n: number) {
    const out = new Float32Array(n);
    out.set(h.subarray(0, n));
    return out;
}

// turn piled snow back into falling flakes, which can't land back on the window they came off
function shed(id: string, h: Float32Array, x: number, y: number, from = 0) {
    for (let i = from; i < h.length; i += 3) {
        for (let k = 0; k < h[i]! / 3 && flakes.length < 900; k++) {
            flakes.push({ ...spawn(true, x + i * COL, y - Math.random() * h[i]!), skip: id });
        }
    }
}

// slide snow off steep spots so piles round off, past the edges it's lost
function relax(h: Float32Array, max: number) {
    for (let i = -1; i < h.length; i++) {
        const a = h[i] ?? 0, b = h[i + 1] ?? 0, diff = a - b;
        if (Math.abs(diff) <= 0.5) continue;
        const move = (diff - Math.sign(diff) * 0.5) * 0.25;
        if (i >= 0) h[i] = a - move;
        if (i + 1 < h.length) h[i + 1] = b + move;
    }
    for (let i = 0; i < h.length; i++) h[i] = Math.min(h[i]!, max);
}

function covered(x: number, y: number, z: number, list: Win[]) {
    return list.some(o => o.z > z && x >= o.posX && x <= o.posX + o.width && y >= o.posY && y <= o.posY + o.height);
}

function land(f: Flake, prevY: number, list: Win[], now: number) {
    let target: Float32Array | null = null, col = 0, best = Infinity;

    for (const v of list) {
        if (v.id === f.skip) continue;
        const p = piles.get(v.id)!;
        const c = Math.floor((f.x - v.posX) / COL);
        if (now - p.born < SETTLE_MS || c < 0 || c >= p.h.length) continue;
        const top = v.posY - p.h[c]!;
        if (prevY <= top && f.y >= top && top < best && !covered(f.x, top, v.z, list)) {
            target = p.h; col = c; best = top;
        }
    }

    const gc = Math.floor(f.x / COL);
    const gTop = hgt - TASKBAR - (ground[gc] ?? 0);
    if (!target && gc >= 0 && gc < ground.length && prevY <= gTop && f.y >= gTop && !covered(f.x, gTop, 0, list)) {
        target = ground; col = gc;
    }

    if (!target) return false;
    const amount = f.r * 2;
    target[col] = target[col]! + amount;
    if (col > 0) target[col - 1] = target[col - 1]! + amount / 2;
    if (col + 1 < target.length) target[col + 1] = target[col + 1]! + amount / 2;
    return true;
}

function drawPile(h: Float32Array, x: number, y: number) {
    if (!h.some(v => v > 0.3)) return;
    ctx.beginPath();
    ctx.moveTo(x, y);
    h.forEach((v, i) => ctx.lineTo(x + i * COL + COL / 2, y - v));
    ctx.lineTo(x + h.length * COL, y);
    ctx.closePath();
    ctx.fill();
}

function fit() {
    const dpr = devicePixelRatio || 1;
    w = innerWidth;
    hgt = innerHeight;
    canvas.value!.width = w * dpr;
    canvas.value!.height = hgt * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ground = resized(ground, Math.ceil(w / COL));
    const count = Math.min(250, Math.round(w / 6));
    flakes = flakes.filter(f => f.loose)
        .concat(Array.from({ length: count }, () => spawn(false, Math.random() * w, Math.random() * hgt)));
}

function step(now: number) {
    raf = requestAnimationFrame(step);
    const dt = Math.min(50, now - last) / 1000;
    last = now;

    const list = windows.value.filter(v => !v.minimized && !v.fullscreen && !v.wallpaper).sort((a, b) => a.z - b.z);
    const ids = new Set(list.map(v => v.id));

    // closed or minimized windows drop their snow where they were
    for (const [id, p] of piles) {
        if (ids.has(id)) continue;
        shed(id, p.h, p.x, p.y);
        piles.delete(id);
    }

    for (const v of list) {
        const cols = Math.ceil(v.width / COL);
        const p = piles.get(v.id);
        if (!p) {
            piles.set(v.id, { h: new Float32Array(cols), x: v.posX, y: v.posY, born: now, seen: now });
            continue;
        }
        const speed = Math.hypot(v.posX - p.x, v.posY - p.y) / Math.max(1, now - p.seen);
        if (speed > SHAKE_SPEED) {
            shed(v.id, p.h, p.x, p.y);
            p.h.fill(0);
        }
        if (cols !== p.h.length) {
            if (cols < p.h.length) shed(v.id, p.h, p.x, p.y, cols);
            p.h = resized(p.h, cols);
        }
        p.x = v.posX;
        p.y = v.posY;
        p.seen = now;
        relax(p.h, MAX_PILE);
    }
    relax(ground, MAX_GROUND);

    for (let i = flakes.length - 1; i >= 0; i--) {
        const f = flakes[i]!;
        const prevY = f.y;
        f.y += f.vy * dt;
        f.phase += dt;
        f.x += Math.sin(f.phase) * f.drift * dt;

        const gone = land(f, prevY, list, now) || f.y > hgt || f.x < -10 || f.x > w + 10;
        if (!gone) continue;
        if (f.loose) {
            flakes[i] = flakes[flakes.length - 1]!;
            flakes.pop();
        } else {
            flakes[i] = spawn();
        }
    }

    ctx.clearRect(0, 0, w, hgt);
    ctx.fillStyle = "#fff";
    ctx.shadowColor = "rgba(0, 0, 0, 0.35)";
    ctx.shadowBlur = 3;
    for (const v of list) drawPile(piles.get(v.id)!.h, v.posX, v.posY);
    drawPile(ground, 0, hgt - TASKBAR);

    ctx.beginPath();
    for (const f of flakes) {
        ctx.moveTo(f.x + f.r, f.y);
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
    }
    ctx.fill();
}

onMounted(() => {
    const now = new Date();
    const season = now.getMonth() === 11 || (now.getMonth() === 0 && now.getDate() <= 6);
    if (!season || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    ctx = canvas.value!.getContext("2d")!;
    fit();
    addEventListener("resize", fit);
    last = performance.now();
    raf = requestAnimationFrame(step);
});

onUnmounted(() => {
    cancelAnimationFrame(raf);
    removeEventListener("resize", fit);
});
</script>

<template>
    <canvas ref="canvas" class="snow"></canvas>
</template>

<style scoped>
/* z-index 0 sits above the wallpaper but under every window (windows start at z 1) */
.snow {
    position: fixed;
    inset: 0;
    width: 100vw;
    height: 100vh;
    z-index: 0;
    pointer-events: none;
}
</style>
