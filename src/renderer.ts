// Canvas 2D renderer — thin browser shell over the pure engine.
import type { Floor, SimResult, FloorRule, BeamColor, Boss } from './engine';
import { STRINGS, type Lang } from './i18n';

export const COLOR_HEX: Record<BeamColor, string> = {
  red: '#ff4d4d',
  yellow: '#ffd94d',
  green: '#4dff88',
  blue: '#4db8ff',
  violet: '#c07bff',
};

export interface HudState {
  floor: number;
  score: number;
  combo: number;
  energy: number; // 0..1
  crystals: number;
  totalCrystals: number;
  lang: Lang;
}

export interface Particle {
  x: number; y: number; // cell coords (float)
  vx: number; vy: number; // cells per second
  life: number; // 0..1
  color: BeamColor;
  size: number; // px radius scale
}

export interface RenderOptions {
  cellSize?: number;
  time?: number; // ms for animation
  showHiddenTargets?: boolean; // hidden rule: targets hidden until hit
  hitTargets?: Set<number>;
  trails?: { x: number; y: number; color: BeamColor; strength: number }[];
  boss?: Boss | null;
  bossHit?: boolean;
  particles?: Particle[];
  shake?: { x: number; y: number };
}

export function drawGame(
  ctx: CanvasRenderingContext2D,
  floor: Floor,
  sim: SimResult | null,
  rules: FloorRule[],
  hud: HudState,
  opts: RenderOptions = {},
): void {
  const cell = opts.cellSize ?? 48;
  const w = floor.width * cell;
  const h = floor.height * cell;
  const t = (opts.time ?? 0) / 1000;

  ctx.save();
  if (opts.shake) ctx.translate(opts.shake.x, opts.shake.y);

  // background
  ctx.fillStyle = '#0b0e1a';
  ctx.fillRect(0, 0, w, h);

  // grid
  ctx.strokeStyle = 'rgba(120,140,200,0.08)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= floor.width; x++) {
    ctx.beginPath(); ctx.moveTo(x * cell, 0); ctx.lineTo(x * cell, h); ctx.stroke();
  }
  for (let y = 0; y <= floor.height; y++) {
    ctx.beginPath(); ctx.moveTo(0, y * cell); ctx.lineTo(w, y * cell); ctx.stroke();
  }

  // light trails
  for (const tr of opts.trails ?? []) {
    const hex = COLOR_HEX[tr.color];
    ctx.save();
    ctx.globalAlpha = tr.strength * 0.35;
    ctx.fillStyle = hex;
    ctx.fillRect(tr.x * cell + 2, tr.y * cell + 2, cell - 4, cell - 4);
    ctx.restore();
  }

  // source
  const sx = (floor.source.x + 0.5) * cell;
  const sy = (floor.source.y + 0.5) * cell;
  const pulse = 1 + Math.sin(t * 4) * 0.15;
  const grad = ctx.createRadialGradient(sx, sy, 2, sx, sy, cell * 0.9 * pulse);
  grad.addColorStop(0, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.4, 'rgba(255,230,150,0.55)');
  grad.addColorStop(1, 'rgba(255,230,150,0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(sx, sy, cell * 0.9 * pulse, 0, Math.PI * 2); ctx.fill();

  // prisms
  for (const p of floor.prisms) {
    const cx = (p.x + 0.5) * cell;
    const cy = (p.y + 0.5) * cell;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(((p.angle ?? 0) * Math.PI) / 180 + (rules.some(r => r.id === 'rotate') ? t * 0.6 : 0));
    ctx.fillStyle = 'rgba(140,180,255,0.22)';
    ctx.strokeStyle = '#9fc4ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -cell * 0.32);
    ctx.lineTo(cell * 0.3, cell * 0.24);
    ctx.lineTo(-cell * 0.3, cell * 0.24);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
    // type glyph
    ctx.fillStyle = '#cfe2ff';
    ctx.font = `${Math.floor(cell * 0.28)}px monospace`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const glyph = p.type === 'bend-left' ? '◤' : p.type === 'bend-right' ? '◥' : p.type === 'rotate' ? '⟳' : '⋔';
    ctx.fillText(glyph, cx, cy + cell * 0.02);
  }

  // targets
  const hidden = rules.some(r => r.id === 'hidden');
  const hitSet = opts.hitTargets ?? new Set<number>();
  floor.targets.forEach((tgt, i) => {
    if (!tgt.alive) return;
    const cx = (tgt.x + 0.5) * cell;
    const cy = (tgt.y + 0.5) * cell;
    const isHit = hitSet.has(i);
    if (hidden && !isHit) {
      // faint question mark
      ctx.fillStyle = 'rgba(160,170,200,0.5)';
      ctx.font = `${Math.floor(cell * 0.4)}px monospace`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('?', cx, cy);
      return;
    }
    const hex = COLOR_HEX[tgt.color];
    const bob = Math.sin(t * 3 + i) * 2;
    ctx.save();
    ctx.shadowColor = hex; ctx.shadowBlur = 14;
    ctx.fillStyle = hex;
    ctx.beginPath();
    ctx.moveTo(cx, cy - cell * 0.26 + bob);
    ctx.lineTo(cx + cell * 0.24, cy + bob);
    ctx.lineTo(cx, cy + cell * 0.26 + bob);
    ctx.lineTo(cx - cell * 0.24, cy + bob);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  });

  // boss
  if (opts.boss) drawBoss(ctx, opts.boss, cell, t, opts.bossHit ?? false);

  // beam segments with glow
  if (sim) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const seg of sim.segments) {
      const hex = COLOR_HEX[seg.color];
      ctx.strokeStyle = hex;
      ctx.shadowColor = hex;
      ctx.shadowBlur = 16;
      ctx.globalAlpha = 0.9;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(seg.x1 * cell, seg.y1 * cell);
      ctx.lineTo(seg.x2 * cell, seg.y2 * cell);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(seg.x1 * cell, seg.y1 * cell);
      ctx.lineTo(seg.x2 * cell, seg.y2 * cell);
      ctx.stroke();
    }
    ctx.restore();
  }

  // particles
  for (const p of opts.particles ?? []) {
    const hex = COLOR_HEX[p.color];
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
    ctx.fillStyle = hex;
    ctx.shadowColor = hex; ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc((p.x + 0.5) * cell, (p.y + 0.5) * cell, Math.max(1, p.size * cell * 0.12 * p.life), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();

  // HUD bar (drawn below grid area by caller; here we draw a top strip inside canvas)
  drawHud(ctx, hud, w, t);

  // floor-rule banner
  if (rules.length > 0) {
    const labels = rules.map(r => (hud.lang === 'zh' ? r.nameZh : r.name)).join(' · ');
    ctx.save();
    ctx.fillStyle = 'rgba(20,26,48,0.85)';
    ctx.fillRect(8, 8, Math.min(w - 16, 24 + labels.length * 11), 30);
    ctx.strokeStyle = 'rgba(150,180,255,0.5)';
    ctx.strokeRect(8, 8, Math.min(w - 16, 24 + labels.length * 11), 30);
    ctx.fillStyle = '#ffd94d';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(`⚑ ${labels}`, 20, 23);
    ctx.restore();
  }
}

function drawBoss(ctx: CanvasRenderingContext2D, boss: Boss, cell: number, t: number, hit: boolean): void {
  const cx = (boss.cx + 0.5) * cell;
  const cy = (boss.cy + 0.5) * cell;
  const r = boss.radius * cell;
  // dark body
  ctx.save();
  ctx.fillStyle = 'rgba(8,10,22,0.9)';
  ctx.strokeStyle = 'rgba(160,120,220,0.6)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // rotating dark arcs
  for (let i = 0; i < boss.arcs; i++) {
    const a0 = t * boss.arcSpeed + (i * Math.PI * 2) / boss.arcs;
    ctx.strokeStyle = 'rgba(30,20,50,0.95)';
    ctx.lineWidth = cell * 0.55;
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.72, a0, a0 + Math.PI * 0.45); ctx.stroke();
  }
  // weak point
  const wx = (boss.weakX + 0.5) * cell;
  const wy = (boss.weakY + 0.5) * cell;
  const pulse = 1 + Math.sin(t * 6) * 0.25;
  const grad = ctx.createRadialGradient(wx, wy, 1, wx, wy, cell * 0.45 * pulse);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.4, '#ffd94d');
  grad.addColorStop(1, 'rgba(255,217,77,0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(wx, wy, cell * 0.45 * pulse, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = hit ? '#4dff88' : '#ffd94d';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(wx, wy, cell * 0.3 * pulse, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

function drawHud(ctx: CanvasRenderingContext2D, hud: HudState, w: number, _t: number): void {
  const barH = 34;
  ctx.save();
  ctx.fillStyle = 'rgba(10,13,26,0.92)';
  ctx.fillRect(0, 0, w, barH);
  ctx.strokeStyle = 'rgba(120,140,200,0.25)';
  ctx.beginPath(); ctx.moveTo(0, barH); ctx.lineTo(w, barH); ctx.stroke();

  const zh = hud.lang === 'zh';
  const S = STRINGS[hud.lang];
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9fc4ff';
  ctx.fillText(zh ? `第 ${hud.floor} 层` : `${S.floor} ${hud.floor}`, 10, barH / 2);

  ctx.fillStyle = '#ffd94d';
  ctx.fillText(`${S.score} ${hud.score}`, 110, barH / 2);

  ctx.fillStyle = hud.combo > 1 ? '#4dff88' : '#8a93b0';
  ctx.fillText(`${S.combo} x${hud.combo}`, 230, barH / 2);

  // energy bar
  const barW = Math.max(60, w - 380);
  const bx = w - barW - 12;
  ctx.fillStyle = '#1a2036';
  ctx.fillRect(bx, 10, barW, 14);
  const eg = ctx.createLinearGradient(bx, 0, bx + barW, 0);
  eg.addColorStop(0, '#4db8ff'); eg.addColorStop(1, '#c07bff');
  ctx.fillStyle = eg;
  ctx.fillRect(bx, 10, barW * Math.max(0, Math.min(1, hud.energy)), 14);
  ctx.strokeStyle = 'rgba(160,180,220,0.4)';
  ctx.strokeRect(bx, 10, barW, 14);
  ctx.fillStyle = '#cfe2ff';
  ctx.font = '11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${hud.crystals}/${hud.totalCrystals} ${S.crystals}`, bx + barW / 2, barH / 2 + 0.5);
  ctx.restore();
}
