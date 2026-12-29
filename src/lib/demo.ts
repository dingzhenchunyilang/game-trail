/**
 * 浏览器预览模式的演示数据。封面和截图都是用 canvas 现画的抽象图，
 * 只在没有 Tauri 的环境（npm run dev 直接用浏览器打开）里加载。
 */
import { persistImage, processImage, type ImageKind } from './images';
import { uid } from './library';
import type { Backend } from './backend';
import type { Game, ImageRef } from './types';

interface DemoSeed {
  name: string;
  rating: number;
  hue: number;
  review: string;
  shots: [number, number][];
}

const SEEDS: DemoSeed[] = [
  {
    name: '艾尔登法环',
    rating: 10,
    hue: 38,
    review:
      '第一次走出地下墓地、看到交界地的那一刻至今难忘。\n\n地图设计把「探索」本身变成了奖励，每个转角都可能藏着一个让人倒吸一口凉气的场景。Boss 战难度曲线后期有点失控，但打过去的那一下真的爽。',
    shots: [
      [16, 9],
      [16, 9],
      [21, 9],
      [16, 9],
      [4, 3],
    ],
  },
  {
    name: '塞尔达传说：王国之泪',
    rating: 10,
    hue: 150,
    review: '究极手让整个世界变成了乐高。花了一个下午造了一台会飞的烤肉车，毫无意义，但非常快乐。',
    shots: [
      [16, 9],
      [16, 9],
      [16, 9],
    ],
  },
  {
    name: '空洞骑士',
    rating: 9,
    hue: 210,
    review: '手感、美术、音乐都无可挑剔。白色宫殿差点让我摔手柄。',
    shots: [
      [16, 9],
      [16, 9],
    ],
  },
  {
    name: '博德之门 3',
    rating: 10,
    hue: 0,
    review: '跑团的感觉被完整搬进了电子游戏，每个选择都有回响。',
    shots: [
      [16, 9],
      [21, 9],
      [16, 9],
      [16, 9],
    ],
  },
  { name: '哈迪斯', rating: 9, hue: 345, review: '把 Roguelike 和叙事结合得最好的游戏之一。', shots: [[16, 9]] },
  {
    name: '星露谷物语',
    rating: 8,
    hue: 95,
    review: '「再过一天就睡」，然后天亮了。',
    shots: [
      [16, 9],
      [16, 10],
    ],
  },
  {
    name: '极乐迪斯科',
    rating: 9,
    hue: 18,
    review: '文本量巨大但一点也不枯燥，是一部可以玩的小说。',
    shots: [[16, 9]],
  },
  { name: '传送门 2', rating: 9, hue: 196, review: '合作模式和朋友笑了一整晚。', shots: [] },
  {
    name: '黑神话：悟空',
    rating: 8,
    hue: 28,
    review: '美术和场景让人惊叹，第三章雪景一路走一路截图。',
    shots: [
      [21, 9],
      [16, 9],
      [16, 9],
    ],
  },
  { name: '双人成行', rating: 8, hue: 280, review: '', shots: [] },
  { name: '死亡搁浅', rating: 7, hue: 220, review: '送快递模拟器，但莫名治愈。', shots: [[16, 9]] },
  { name: 'Celeste', rating: 9, hue: 300, review: '每一次死亡都在教你下一次怎么跳。', shots: [] },
  { name: '只狼：影逝二度', rating: 0, hue: 4, review: '', shots: [] },
];

function rand(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 10000) / 10000;
  };
}

function paint(width: number, height: number, hue: number, seed: number, title?: string): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const r = rand(seed);

  const bg = ctx.createLinearGradient(0, 0, width * 0.4, height);
  bg.addColorStop(0, `hsl(${hue} 70% 28%)`);
  bg.addColorStop(1, `hsl(${(hue + 40) % 360} 60% 8%)`);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  for (let i = 0; i < 7; i++) {
    const x = r() * width;
    const y = r() * height;
    const radius = (0.2 + r() * 0.5) * Math.max(width, height);
    const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, `hsla(${(hue + r() * 60 - 30 + 360) % 360} 90% 62% / ${0.25 + r() * 0.35})`);
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
  }

  // 远山
  for (let layer = 0; layer < 3; layer++) {
    ctx.beginPath();
    const base = height * (0.62 + layer * 0.12);
    ctx.moveTo(0, height);
    for (let x = 0; x <= width; x += width / 12) {
      ctx.lineTo(x, base - r() * height * 0.16);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fillStyle = `hsla(${(hue + 20) % 360} 45% ${12 - layer * 3}% / 0.85)`;
    ctx.fill();
  }

  // 一轮光
  ctx.beginPath();
  ctx.arc(width * (0.3 + r() * 0.4), height * (0.25 + r() * 0.15), Math.min(width, height) * 0.11, 0, Math.PI * 2);
  ctx.fillStyle = `hsla(${(hue + 30) % 360} 100% 86% / 0.9)`;
  ctx.shadowColor = `hsl(${hue} 100% 70%)`;
  ctx.shadowBlur = 60;
  ctx.fill();
  ctx.shadowBlur = 0;

  if (title) {
    ctx.fillStyle = 'rgba(255,255,255,0.94)';
    ctx.textAlign = 'center';
    ctx.font = `800 ${Math.round(width * 0.1)}px "Segoe UI", "Microsoft YaHei UI", "PingFang SC", sans-serif`;
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 24;
    const cut = title.includes('：') ? title.indexOf('：') + 1 : Math.ceil(title.length / 2);
    const lines = title.length > 7 ? [title.slice(0, cut), title.slice(cut)] : [title];
    lines.forEach((line, i) => ctx.fillText(line, width / 2, height * 0.8 + i * width * 0.12, width * 0.86));
  }

  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob!), 'image/png'));
}

export async function buildDemoLibrary(put: (name: string, blob: Blob) => void): Promise<Game[]> {
  // 演示后端只需要 saveImage；用一个最小实现复用正式的图片处理流程
  const sink = { saveImage: async (name: string, blob: Blob) => put(name, blob) } as unknown as Backend;
  const make = async (
    w: number,
    h: number,
    hue: number,
    seed: number,
    kind: ImageKind,
    title?: string,
  ): Promise<ImageRef> => persistImage(sink, await processImage(await paint(w, h, hue, seed, title), kind));

  const now = Date.now();
  const day = 86_400_000;
  const games: Game[] = [];
  for (const [index, seed] of SEEDS.entries()) {
    const cover = index === 9 ? null : await make(600, 800, seed.hue, index * 97 + 13, 'cover', seed.name);
    const screenshots: ImageRef[] = [];
    for (const [j, [w, h]] of seed.shots.entries()) {
      screenshots.push(await make(w * 60, h * 60, (seed.hue + j * 25) % 360, index * 131 + j * 7 + 5, 'screenshot'));
    }
    const createdAt = now - index * day * 9 - 3600_000;
    games.push({
      id: uid(),
      name: seed.name,
      rating: seed.rating,
      review: seed.review,
      cover,
      screenshots,
      createdAt,
      updatedAt: createdAt,
    });
  }
  return games;
}
