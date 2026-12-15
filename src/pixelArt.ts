// Procedural dark-fantasy retro-arcade pixel textures & irregular geometry helpers
// Avoids standardized rectangles, flat solid fills, and CSS/Canvas linear gradients.

export type PlaqueTheme = 'iron' | 'wood' | 'parchment' | 'bronze' | 'arcane' | 'crimson' | 'emerald';

interface ThemePalette {
  bgA: string;
  bgB: string;
  bgC: string;
  borderDark: string;
  borderMid: string;
  borderLight: string;
  rivet: string;
}

const THEMES: Record<PlaqueTheme, ThemePalette> = {
  iron: {
    bgA: '#171418',
    bgB: '#1d191f',
    bgC: '#120f13',
    borderDark: '#0b080b',
    borderMid: '#3a343d',
    borderLight: '#665d68',
    rivet: '#8c7a62'
  },
  wood: {
    bgA: '#241712',
    bgB: '#2d1c15',
    bgC: '#1b100c',
    borderDark: '#0e0705',
    borderMid: '#593725',
    borderLight: '#87583a',
    rivet: '#c29248'
  },
  parchment: {
    bgA: '#2b241c',
    bgB: '#332b21',
    bgC: '#221c15',
    borderDark: '#100c08',
    borderMid: '#705d45',
    borderLight: '#a68d6c',
    rivet: '#d4b475'
  },
  bronze: {
    bgA: '#231b14',
    bgB: '#2b2117',
    bgC: '#19130e',
    borderDark: '#0c0805',
    borderMid: '#785630',
    borderLight: '#bd8a48',
    rivet: '#f2c15a'
  },
  arcane: {
    bgA: '#131d1b',
    bgB: '#182623',
    bgC: '#0d1514',
    borderDark: '#060a09',
    borderMid: '#2a594d',
    borderLight: '#49b88a',
    rivet: '#7ef7b4'
  },
  crimson: {
    bgA: '#261216',
    bgB: '#30171c',
    bgC: '#1c0c10',
    borderDark: '#0d0507',
    borderMid: '#6e272e',
    borderLight: '#bd4449',
    rivet: '#f28b66'
  },
  emerald: {
    bgA: '#122116',
    bgB: '#172b1c',
    bgC: '#0c170f',
    borderDark: '#060c08',
    borderMid: '#28693a',
    borderLight: '#4ed978',
    rivet: '#9cffad'
  }
};

const patternCache = new Map<string, CanvasPattern>();

function getDitherPattern(
  ctx: CanvasRenderingContext2D,
  key: string,
  c1: string,
  c2: string,
  c3: string,
  mode: 'bayer' | 'wood' | 'stone' = 'bayer'
): CanvasPattern | null {
  const fullKey = `${key}_${c1}_${c2}_${c3}_${mode}`;
  if (patternCache.has(fullKey)) return patternCache.get(fullKey)!;

  const off = document.createElement('canvas');
  off.width = 8;
  off.height = 8;
  const octx = off.getContext('2d');
  if (!octx) return null;

  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      let col = c1;
      if (mode === 'bayer') {
        const checker = (x + y) % 2 === 0;
        const speck = (x * 3 + y * 5) % 11 === 0;
        col = speck ? c3 : checker ? c1 : c2;
      } else if (mode === 'wood') {
        const grain = (y === 2 || y === 6) && (x + y) % 3 !== 0;
        const knot = x === 3 && y === 4;
        col = knot ? c3 : grain ? c2 : (x + y) % 4 === 0 ? c2 : c1;
      } else {
        const crack = (x === 1 && y < 4) || (y === 5 && x > 3);
        col = crack ? c3 : (x + y * 2) % 3 === 0 ? c2 : c1;
      }
      octx.fillStyle = col;
      octx.fillRect(x, y, 1, 1);
    }
  }
  const pat = ctx.createPattern(off, 'repeat');
  if (pat) patternCache.set(fullKey, pat);
  return pat;
}

/**
 * Draws an irregular, weathered dark-fantasy pixel plaque with:
 * - Chamfered/missing corner bites & asymmetric edge notches (never a plain box)
 * - Ordered dithered texture fill (never flat color or smooth gradient)
 * - Highlight & shadow bevels + corner rivets
 */
export function drawIrregularPlaque(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  theme: PlaqueTheme = 'iron',
  options?: {
    seed?: number;
    rivets?: boolean;
    glowColor?: string;
    pressed?: boolean;
    notchDepth?: number;
  }
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  const pal = THEMES[theme];
  const seed = options?.seed ?? (rx * 7 + ry * 13);
  const notch = options?.notchDepth ?? 3;
  const pressed = options?.pressed ?? false;

  // Deterministic edge chip positions so each panel looks hand-carved
  const topChipX = rx + 10 + (Math.abs(seed * 17) % Math.max(8, rw - 24));
  const botChipX = rx + 12 + (Math.abs(seed * 23) % Math.max(8, rw - 26));
  const leftChipY = ry + 8 + (Math.abs(seed * 11) % Math.max(6, rh - 18));
  const rightChipY = ry + 9 + (Math.abs(seed * 29) % Math.max(6, rh - 18));

  const traceIrregularPath = (inset = 0) => {
    const x0 = rx + inset;
    const y0 = ry + inset;
    const x1 = rx + rw - inset;
    const y1 = ry + rh - inset;
    const c = Math.max(1, notch - (inset > 0 ? 1 : 0));

    ctx.beginPath();
    // Top-left missing chamfer
    ctx.moveTo(x0 + c + 1, y0);
    // Top edge with a chipped notch
    if (rw > 42 && inset === 0) {
      ctx.lineTo(topChipX, y0);
      ctx.lineTo(topChipX + 1, y0 + 1);
      ctx.lineTo(topChipX + 4, y0 + 1);
      ctx.lineTo(topChipX + 5, y0);
    }
    // Top-right stepped curve
    ctx.lineTo(x1 - c - 2, y0);
    ctx.lineTo(x1 - 2, y0 + 1);
    ctx.lineTo(x1, y0 + c + 1);
    // Right edge with organic nick
    if (rh > 32 && inset === 0) {
      ctx.lineTo(x1, rightChipY);
      ctx.lineTo(x1 - 1, rightChipY + 1);
      ctx.lineTo(x1 - 1, rightChipY + 3);
      ctx.lineTo(x1, rightChipY + 4);
    }
    // Bottom-right missing corner
    ctx.lineTo(x1, y1 - c - 1);
    ctx.lineTo(x1 - 1, y1 - 1);
    ctx.lineTo(x1 - c - 1, y1);
    // Bottom edge chip
    if (rw > 46 && inset === 0) {
      ctx.lineTo(botChipX + 5, y1);
      ctx.lineTo(botChipX + 4, y1 - 1);
      ctx.lineTo(botChipX + 1, y1 - 1);
      ctx.lineTo(botChipX, y1);
    }
    // Bottom-left curved bevel
    ctx.lineTo(x0 + c + 1, y1);
    ctx.lineTo(x0 + 1, y1 - 2);
    ctx.lineTo(x0, y1 - c - 1);
    // Left edge chip
    if (rh > 32 && inset === 0) {
      ctx.lineTo(x0, leftChipY + 4);
      ctx.lineTo(x0 + 1, leftChipY + 3);
      ctx.lineTo(x0 + 1, leftChipY + 1);
      ctx.lineTo(x0, leftChipY);
    }
    ctx.lineTo(x0, y0 + c + 1);
    ctx.lineTo(x0 + 1, y0 + 1);
    ctx.closePath();
  };

  // Drop pixel shadow
  ctx.save();
  ctx.translate(pressed ? 1 : 2, pressed ? 1 : 2);
  traceIrregularPath(0);
  ctx.fillStyle = 'rgba(4, 2, 5, 0.72)';
  ctx.fill();
  ctx.restore();

  // Outer dark outline
  traceIrregularPath(0);
  ctx.fillStyle = pal.borderDark;
  ctx.fill();

  // Midtone beveled rim
  traceIrregularPath(1);
  ctx.fillStyle = pal.borderMid;
  ctx.fill();

  // Inner dithered body
  const mode = theme === 'wood' ? 'wood' : theme === 'iron' ? 'stone' : 'bayer';
  const pat = getDitherPattern(ctx, theme, pal.bgA, pal.bgB, pal.bgC, mode);
  traceIrregularPath(2);
  ctx.fillStyle = pat ?? pal.bgA;
  ctx.fill();

  // Top/Left pixel bevel highlight (chipped, broken into segments for handcrafted look)
  const hi = pressed ? pal.borderDark : pal.borderLight;
  const sh = pressed ? pal.borderLight : pal.borderDark;
  ctx.fillStyle = hi;
  ctx.fillRect(rx + notch + 2, ry + 1, Math.max(4, rw - notch * 2 - 8), 1);
  ctx.fillRect(rx + 1, ry + notch + 2, 1, Math.max(4, rh - notch * 2 - 8));

  // Bottom/Right shadow edge
  ctx.fillStyle = sh;
  ctx.fillRect(rx + notch + 2, ry + rh - 2, Math.max(4, rw - notch * 2 - 6), 1);
  ctx.fillRect(rx + rw - 2, ry + notch + 2, 1, Math.max(4, rh - notch * 2 - 6));

  // Optional glowing pixel rim
  if (options?.glowColor) {
    ctx.fillStyle = options.glowColor;
    // Dotted arcane corner brackets instead of sterile border
    ctx.fillRect(rx + 2, ry + 1, 5, 1);
    ctx.fillRect(rx + 1, ry + 2, 1, 4);
    ctx.fillRect(rx + rw - 7, ry + 1, 5, 1);
    ctx.fillRect(rx + rw - 2, ry + 2, 1, 4);
    ctx.fillRect(rx + 2, ry + rh - 2, 5, 1);
    ctx.fillRect(rx + rw - 7, ry + rh - 2, 5, 1);
  }

  // Brass / iron corner rivets
  if (options?.rivets !== false && rw >= 30 && rh >= 22) {
    const pts = [
      [rx + 4, ry + 4],
      [rx + rw - 6, ry + 4],
      [rx + 4, ry + rh - 6],
      [rx + rw - 6, ry + rh - 6]
    ];
    for (const [px, py] of pts) {
      ctx.fillStyle = pal.borderDark;
      ctx.fillRect(px, py, 2, 2);
      ctx.fillStyle = pal.rivet;
      ctx.fillRect(px, py, 1, 1);
    }
  }
}

/**
 * Draws an irregular curved/notched turntable tile with pixel-dithered well
 */
export function drawTurntableTileFrame(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  accent: string,
  dimColor: string,
  opts: {
    active: boolean;
    trail: number; // 0..1 afterglow
    flash: number; // 0..1 trigger pulse
    isInner: boolean;
    isTrainHead?: boolean;
    seed: number;
  }
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);

  // Curved / chamfered octagonal silhouette (corners cut 3px + mid edges slightly bowed)
  const traceCell = (ins: number) => {
    const x0 = rx + ins;
    const y0 = ry + ins;
    const x1 = rx + rw - ins;
    const y1 = ry + rh - ins;
    const c = opts.isInner ? 4 : 3;
    ctx.beginPath();
    ctx.moveTo(x0 + c, y0);
    ctx.lineTo(x1 - c, y0);
    ctx.lineTo(x1 - 1, y0 + 1);
    ctx.lineTo(x1, y0 + c);
    ctx.lineTo(x1, y1 - c);
    ctx.lineTo(x1 - 1, y1 - 1);
    ctx.lineTo(x1 - c, y1);
    ctx.lineTo(x0 + c, y1);
    ctx.lineTo(x0 + 1, y1 - 1);
    ctx.lineTo(x0, y1 - c);
    ctx.lineTo(x0, y0 + c);
    ctx.lineTo(x0 + 1, y0 + 1);
    ctx.closePath();
  };

  // Outer recessed shadow
  ctx.save();
  ctx.translate(1, 2);
  traceCell(0);
  ctx.fillStyle = '#070507';
  ctx.fill();
  ctx.restore();

  // Base iron / bronze rim
  traceCell(0);
  ctx.fillStyle = opts.active || opts.flash > 0.2 ? accent : opts.isInner ? '#4d3b1f' : '#2e262b';
  ctx.fill();

  // Inner well dithered backing (non-flat!)
  const wellColorA = opts.active ? '#2b2219' : opts.isInner ? '#1d1611' : '#161215';
  const wellColorB = opts.active ? dimColor : opts.isInner ? '#261d14' : '#1c171b';
  const pat = getDitherPattern(ctx, `tile_${opts.seed % 3}`, wellColorA, wellColorB, '#0f0b0e', 'bayer');
  traceCell(2);
  ctx.fillStyle = pat ?? wellColorA;
  ctx.fill();

  // Top-left worn notch on outer rim for organic feel
  if (!opts.active && opts.seed % 2 === 0) {
    ctx.fillStyle = '#0a0709';
    ctx.fillRect(rx + 6 + (opts.seed % 9), ry, 2, 1);
  } else if (!opts.active) {
    ctx.fillStyle = '#0a0709';
    ctx.fillRect(rx + rw - 1, ry + 7 + (opts.seed % 7), 1, 2);
  }

  // Trail / active glow
  if (opts.trail > 0.05 && !opts.active) {
    ctx.save();
    ctx.globalAlpha = opts.trail * 0.45;
    traceCell(2);
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.restore();
  }

  if (opts.active || opts.flash > 0.05) {
    // Glowing chase bulbs on corners
    const bulbColor = opts.isTrainHead ? '#ff7043' : '#fff2a6';
    ctx.fillStyle = bulbColor;
    ctx.fillRect(rx + 2, ry + 2, 2, 2);
    ctx.fillRect(rx + rw - 4, ry + 2, 2, 2);
    ctx.fillRect(rx + 2, ry + rh - 4, 2, 2);
    ctx.fillRect(rx + rw - 4, ry + rh - 4, 2, 2);

    if (opts.flash > 0.05) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.65, opts.flash * 0.65);
      traceCell(1);
      ctx.fillStyle = '#fff5d6';
      ctx.fill();
      ctx.restore();
    }
  }
}

/**
 * Draws a chipped, notched pixel health/shield/energy bar with dithered fill
 */
export function drawPixelBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  ratio: number,
  fillA: string,
  fillB: string,
  bg = '#120d10'
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  const clamped = Math.max(0, Math.min(1, ratio));

  // Beveled irregular border
  ctx.fillStyle = '#090608';
  ctx.fillRect(rx + 1, ry, rw - 2, rh);
  ctx.fillRect(rx, ry + 1, rw, rh - 2);

  ctx.fillStyle = bg;
  ctx.fillRect(rx + 1, ry + 1, rw - 2, rh - 2);

  const innerW = Math.round((rw - 2) * clamped);
  if (innerW > 0) {
    const pat = getDitherPattern(ctx, `bar_${fillA}`, fillA, fillB, fillB, 'bayer');
    ctx.fillStyle = pat ?? fillA;
    ctx.fillRect(rx + 1, ry + 1, innerW, rh - 2);
    // Top crisp highlight pixel strip
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(rx + 1, ry + 1, innerW, 1);
  }

  // Segment notches every ~16px for RPG feel
  ctx.fillStyle = 'rgba(10,6,9,0.55)';
  for (let sx = rx + 14; sx < rx + rw - 4; sx += 14) {
    ctx.fillRect(sx, ry + 1, 1, rh - 2);
  }
}

export function drawPixelText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  opts?: {
    color?: string;
    shadow?: string;
    size?: number;
    align?: CanvasTextAlign;
    bold?: boolean;
  }
) {
  const size = opts?.size ?? 11;
  const bold = opts?.bold !== false ? 'bold ' : '';
  ctx.font = `${bold}${size}px "SimSun", "NSimSun", "Consolas", monospace`;
  ctx.textAlign = opts?.align ?? 'left';
  ctx.textBaseline = 'top';
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (opts?.shadow !== 'none') {
    ctx.fillStyle = opts?.shadow ?? '#0b0709';
    ctx.fillText(text, ix + 1, iy + 1);
  }
  ctx.fillStyle = opts?.color ?? '#efe2c6';
  ctx.fillText(text, ix, iy);
}

/**
 * Draws the asymmetrical, curved-hood retro arcade cabinet shell in the lower center
 */
export function drawArcadeCabinetShell(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  machineLv: number,
  time: number,
  leverPull: number, // 0..1
  inInnerMode: boolean
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);

  // Exposed dangling copper cable on left side of cabinet (curved organic detail!)
  ctx.strokeStyle = '#6b4228';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(rx + 4, ry + 36);
  ctx.bezierCurveTo(rx - 10, ry + 64, rx - 8, ry + 115, rx + 2, ry + 148);
  ctx.stroke();

  // Flickering broken neon tube strapped to left side
  const flicker = Math.sin(time * 19) * Math.sin(time * 7.3) > -0.65;
  ctx.fillStyle = '#1b2624';
  ctx.fillRect(rx - 4, ry + 54, 4, 44);
  if (flicker) {
    ctx.fillStyle = inInnerMode ? '#ffbe47' : '#4aff9d';
    ctx.fillRect(rx - 3, ry + 56, 2, 40);
  }

  // Right-side mechanical Pull Lever & Coin Chute!
  const leverBaseY = ry + 92;
  const leverKnobY = leverBaseY - 26 + leverPull * 38;
  // Lever housing
  drawIrregularPlaque(ctx, rx + rw - 3, leverBaseY - 10, 14, 28, 'bronze', {
    seed: 91,
    rivets: false,
    notchDepth: 2
  });
  // Lever arm
  ctx.strokeStyle = '#9e958d';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(rx + rw + 4, leverBaseY + 2);
  ctx.lineTo(rx + rw + 10, leverKnobY);
  ctx.stroke();
  // Irregular cherry/crimson ball knob
  ctx.fillStyle = '#170709';
  ctx.beginPath();
  ctx.arc(rx + rw + 10, leverKnobY, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d93d42';
  ctx.beginPath();
  ctx.arc(rx + rw + 10, leverKnobY, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffb399';
  ctx.fillRect(rx + rw + 8, Math.round(leverKnobY) - 2, 2, 2);

  // Main arched-hood cabinet body (curved shoulders, notched base)
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(rx + 18, ry + 6);
  ctx.quadraticCurveTo(rx + rw / 2, ry - 6, rx + rw - 18, ry + 6);
  ctx.lineTo(rx + rw, ry + 20);
  ctx.lineTo(rx + rw, ry + rh - 8);
  ctx.lineTo(rx + rw - 8, ry + rh);
  ctx.lineTo(rx + 8, ry + rh);
  ctx.lineTo(rx, ry + rh - 8);
  ctx.lineTo(rx, ry + 20);
  ctx.closePath();

  const cabPat = getDitherPattern(ctx, 'cabinet_wood', '#261813', '#1e120e', '#140b08', 'wood');
  ctx.fillStyle = cabPat ?? '#221510';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#0b0706';
  ctx.stroke();
  ctx.restore();

  // Tarnished bronze top marquee arch trim
  drawIrregularPlaque(ctx, rx + 54, ry - 4, rw - 108, 19, inInnerMode ? 'crimson' : 'bronze', {
    seed: 77,
    rivets: true,
    glowColor: inInnerMode ? '#ffbe47' : undefined,
    notchDepth: 2
  });

  // Marquee blinking chase bulbs along top arch
  const bulbCount = 9;
  for (let i = 0; i < bulbCount; i++) {
    const bx = rx + 62 + i * Math.floor((rw - 124) / (bulbCount - 1));
    const by = ry - 2;
    const on = (Math.floor(time * (inInnerMode ? 9 : 4)) + i) % 3 === 0;
    ctx.fillStyle = on ? (inInnerMode ? '#ff5959' : '#ffd55a') : '#4a351e';
    ctx.fillRect(bx, by, 2, 2);
  }

  // Machine level badge text in marquee
  const lvStars = '★'.repeat(machineLv) + '☆'.repeat(5 - machineLv);
  drawPixelText(
    ctx,
    inInnerMode ? '!! 内圈狂欢模式 !!' : `机台 Lv.${machineLv} ${lvStars}`,
    rx + rw / 2,
    ry + 1,
    {
      align: 'center',
      size: 10,
      color: inInnerMode ? '#ffe078' : '#f2c977'
    }
  );

  // Inner playfield recessed slate plate
  drawIrregularPlaque(ctx, rx + 10, ry + 18, rw - 20, rh - 24, inInnerMode ? 'arcane' : 'iron', {
    seed: 42,
    rivets: true,
    glowColor: inInnerMode ? '#4effa1' : '#735838',
    notchDepth: 4
  });

  // Diagonal pixel glass reflection cracks/glare on the bezel corners (subtle tactile CRT glass feel)
  ctx.fillStyle = 'rgba(220, 235, 230, 0.08)';
  for (let i = 0; i < 14; i++) {
    ctx.fillRect(rx + 18 + i, ry + 34 - i, 2, 1);
  }
  for (let i = 0; i < 10; i++) {
    ctx.fillRect(rx + rw - 28 + i, ry + rh - 18 - i, 1, 1);
  }
}

/**
 * Draws a real physical backlit frosted-acrylic Little Mary arcade tile
 * set flush into dark cast-iron grid mullions with warm internal incandescent bulb glow.
 */
export function drawBacklitAcrylicTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  accent: string,
  dimColor: string,
  opts: {
    active: boolean;
    trail: number;
    flash: number;
    isInner: boolean;
    isTrainHead?: boolean;
    seed: number;
  }
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);

  // 1. Cast-iron grid mullion frame (interlocking physical frame)
  ctx.fillStyle = '#0c090b';
  ctx.fillRect(rx, ry, rw, rh);

  // Subtle worn bronze/iron bevel on outer mullion
  ctx.fillStyle = opts.active || opts.flash > 0.15 ? accent : opts.isInner ? '#4a3a22' : '#302728';
  ctx.fillRect(rx + 1, ry + 1, rw - 2, rh - 2);

  // 2. Frosted acrylic lens backing (smoked warm glass when unlit, blazing incandescent when lit!)
  const lit = opts.active || opts.flash > 0.15;
  const wellA = lit ? '#3d2c1b' : opts.isInner ? '#1d1812' : '#1b1617';
  const wellB = lit ? dimColor : opts.isInner ? '#241d15' : '#221c1c';
  const pat = getDitherPattern(ctx, `acr_${opts.seed % 3}`, wellA, wellB, '#120e10', 'bayer');
  ctx.fillStyle = pat ?? wellA;
  ctx.fillRect(rx + 2, ry + 2, rw - 4, rh - 4);

  // Recessed inner acrylic bevel shadow (gives real lens depth!)
  ctx.fillStyle = 'rgba(6, 4, 6, 0.58)';
  ctx.fillRect(rx + 2, ry + 2, rw - 4, 1);
  ctx.fillRect(rx + 2, ry + 2, 1, rh - 4);
  ctx.fillStyle = 'rgba(255, 240, 200, 0.08)';
  ctx.fillRect(rx + 3, ry + rh - 3, rw - 5, 1);
  ctx.fillRect(rx + rw - 3, ry + 3, 1, rh - 5);

  // 3. Incandescent chase trail glow
  if (opts.trail > 0.05 && !opts.active) {
    ctx.save();
    ctx.globalAlpha = opts.trail * 0.42;
    ctx.fillStyle = accent;
    ctx.fillRect(rx + 2, ry + 2, rw - 4, rh - 4);
    ctx.restore();
  }

  // 4. Full internal bulb ignition bloom when active!
  if (lit) {
    ctx.save();
    // Stepped pixel radial bulb glow inside acrylic
    ctx.globalAlpha = opts.active ? 0.36 : Math.min(0.6, opts.flash * 0.6);
    ctx.fillStyle = opts.isTrainHead ? '#ff7043' : accent;
    ctx.fillRect(rx + 2, ry + 2, rw - 4, rh - 4);
    ctx.globalAlpha = opts.active ? 0.28 : Math.min(0.55, opts.flash * 0.55);
    ctx.fillStyle = '#fff3c4';
    ctx.fillRect(rx + 5, ry + 5, rw - 10, rh - 10);
    ctx.restore();

    // Glowing corner pin-bulbs inside tile bezel
    const pinCol = opts.isTrainHead ? '#ff8a50' : '#fff5b8';
    ctx.fillStyle = pinCol;
    ctx.fillRect(rx + 2, ry + 2, 2, 2);
    ctx.fillRect(rx + rw - 4, ry + 2, 2, 2);
    ctx.fillRect(rx + 2, ry + rh - 4, 2, 2);
    ctx.fillRect(rx + rw - 4, ry + rh - 4, 2, 2);
  } else {
    // Subtle diagonal frosted glass reflection when unlit
    ctx.fillStyle = 'rgba(255, 244, 224, 0.06)';
    ctx.fillRect(rx + 4, ry + 4, 6, 1);
    ctx.fillRect(rx + 4, ry + 5, 3, 1);
  }
}

export type ArcadeButtonColor = 'teal' | 'amber' | 'hazard' | 'ruby' | 'disabled';

/**
 * Helper: fills a true stepped pixel-art ellipse using integer horizontal scanlines (zero anti-alias blur!)
 */
function fillPixelEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  fill: string | CanvasPattern
) {
  ctx.fillStyle = fill;
  const irx = Math.max(1, Math.round(rx));
  const iry = Math.max(1, Math.round(ry));
  for (let dy = -iry; dy <= iry; dy++) {
    const ratio = dy / (iry + 0.35);
    const span = Math.round(irx * Math.sqrt(Math.max(0, 1 - ratio * ratio)));
    if (span > 0) {
      ctx.fillRect(Math.round(cx) - span, Math.round(cy) + dy, span * 2, 1);
    }
  }
}

/**
 * Draws a chunky 16-bit pixel-art elliptical domed arcade push-button recessed directly into
 * the angled mahogany wooden deck of the Mary machine (100% stepped pixel edges + dithering).
 */
export function drawEmbeddedArcadeButton(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: ArcadeButtonColor,
  opts?: { pressed?: boolean; hovered?: boolean; pulse?: number }
) {
  const x = Math.round(cx);
  const y = Math.round(cy);
  const pressed = opts?.pressed ?? false;
  const hovered = opts?.hovered ?? false;
  const lift = pressed ? 1 : hovered ? 3 : 4;

  const palettes: Record<
    ArcadeButtonColor,
    { side: string; capA: string; capB: string; bright: string; spec: string; glow: string }
  > = {
    teal: {
      side: '#113830',
      capA: '#1d755f',
      capB: '#28997d',
      bright: '#4ee0b0',
      spec: '#d8fff2',
      glow: '#4be0b0'
    },
    amber: {
      side: '#52340e',
      capA: '#9e661c',
      capB: '#c48327',
      bright: '#f2c14e',
      spec: '#fff3c4',
      glow: '#f2be49'
    },
    hazard: {
      side: '#5e2c0d',
      capA: '#bd5717',
      capB: '#de7321',
      bright: '#ffd147',
      spec: '#fff8d6',
      glow: '#ffd147'
    },
    ruby: {
      side: '#4d1115',
      capA: '#9e1f26',
      capB: '#c42e35',
      bright: '#f25c54',
      spec: '#ffd9d6',
      glow: '#ff5c54'
    },
    disabled: {
      side: '#1a1517',
      capA: '#2e272a',
      capB: '#383033',
      bright: '#4a4044',
      spec: '#6b5e63',
      glow: '#000000'
    }
  };
  const pal = palettes[color];

  // 1. Sunken dark socket cutout in mahogany deck
  fillPixelEllipse(ctx, x, y + 2, rx + 4, ry + 3, '#0a0606');

  // 2. Tarnished cast-bronze mounting collar flush with wood
  fillPixelEllipse(ctx, x, y + 1, rx + 3, ry + 2, hovered && color !== 'disabled' ? '#bf904d' : '#694c2c');
  // Top-left collar rim highlight
  ctx.fillStyle = '#9e7545';
  ctx.fillRect(x - rx + 1, y - ry - 1, Math.max(4, rx), 1);

  // Recessed shadow well inside collar
  fillPixelEllipse(ctx, x, y + 1, rx + 1, ry, '#120b09');

  // Stepped pixel backlit glow halo when pulsing/hovered
  if (color !== 'disabled' && (hovered || (opts?.pulse ?? 0) > 0.15)) {
    ctx.save();
    ctx.globalAlpha = hovered ? 0.32 : 0.16 + (opts?.pulse ?? 0) * 0.25;
    fillPixelEllipse(ctx, x, y - lift + 1, rx + 4, ry + 3, pal.glow);
    ctx.restore();
  }

  // 3. Button 3D vertical barrel wall
  fillPixelEllipse(ctx, x, y, rx, ry, pal.side);
  ctx.fillStyle = pal.side;
  ctx.fillRect(x - rx, y - lift, rx * 2, lift);
  // 1px dark rim outline along barrel sides
  ctx.fillStyle = '#0b0708';
  ctx.fillRect(x - rx - 1, y - lift, 1, lift + 1);
  ctx.fillRect(x + rx, y - lift, 1, lift + 1);

  // 4. Pixel-dithered illuminated dome cap top
  const capPat = getDitherPattern(ctx, `btn_${color}`, pal.capA, pal.capB, pal.side, 'bayer');
  fillPixelEllipse(ctx, x, y - lift, rx, ry, capPat ?? pal.capA);

  // Stepped inner lit dome center
  fillPixelEllipse(ctx, x, y - lift - 1, Math.max(2, rx - 3), Math.max(2, ry - 2), pal.bright);

  // Chunky pixel specular reflection glint on upper-left of dome
  ctx.fillStyle = pal.spec;
  ctx.fillRect(x - Math.round(rx * 0.45), y - lift - Math.round(ry * 0.42), Math.max(3, Math.round(rx * 0.34)), 2);
  ctx.fillRect(x - Math.round(rx * 0.55), y - lift - Math.round(ry * 0.15), 2, 1);
}

/**
 * Draws a sunken cast-iron & tarnished-brass control deck faceplate flush-mounted
 * onto the Mary cabinet console, housing all 4 backlit mechanical push-keys cleanly.
 */
export function drawArcadeControlFaceplate(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);

  // Recessed shadow groove in mahogany deck
  ctx.fillStyle = '#090506';
  ctx.fillRect(rx - 2, ry - 2, rw + 4, rh + 5);

  // Brushed antique-brass bevel trim
  ctx.fillStyle = '#6e5230';
  ctx.fillRect(rx - 1, ry - 1, rw + 2, rh + 2);
  ctx.fillStyle = '#a8814a';
  ctx.fillRect(rx, ry - 1, rw, 1);

  // Dark textured cast-iron faceplate body
  const pat = getDitherPattern(ctx, 'deck_plate', '#171316', '#1e191d', '#100d10', 'stone');
  ctx.fillStyle = pat ?? '#171316';
  ctx.fillRect(rx, ry, rw, rh);

  // Inner subtle sunken frame groove
  ctx.fillStyle = '#0c090b';
  ctx.fillRect(rx + 2, ry + 2, rw - 4, 1);
  ctx.fillStyle = 'rgba(255, 224, 168, 0.08)';
  ctx.fillRect(rx + 2, ry + rh - 3, rw - 4, 1);

  // Four flush antique-brass mounting screws in corners
  const screws = [
    [rx + 3, ry + 3],
    [rx + rw - 6, ry + 3],
    [rx + 3, ry + rh - 6],
    [rx + rw - 6, ry + rh - 6]
  ];
  for (const [sx, sy] of screws) {
    ctx.fillStyle = '#090608';
    ctx.fillRect(sx, sy, 3, 3);
    ctx.fillStyle = '#b5884a';
    ctx.fillRect(sx, sy, 2, 2);
    ctx.fillStyle = '#e8c780';
    ctx.fillRect(sx, sy, 1, 1);
  }
}

export type ArcadeKeyStyle = 'steel' | 'gold' | 'amber' | 'ruby' | 'emerald' | 'disabled';

/**
 * Draws an authentic chunky illuminated rectangular Little Mary arcade key-switch
 * with metallic bezel, 3D vertical keycap travel, and backlit acrylic top reflection.
 */
export function drawArcadeKeySwitch(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  style: ArcadeKeyStyle,
  opts?: { hovered?: boolean; pressed?: boolean; pulse?: number }
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  const pressed = opts?.pressed ?? false;
  const hovered = opts?.hovered ?? false;
  const lift = pressed ? 1 : 4;

  const palettes: Record<
    ArcadeKeyStyle,
    { bezel: string; side: string; capA: string; capB: string; lit: string; spec: string; glow: string }
  > = {
    steel: {
      bezel: '#5e5347',
      side: '#17363d',
      capA: '#24525c',
      capB: '#2d6370',
      lit: '#4c8e9c',
      spec: '#a8dbe6',
      glow: '#78c6d6'
    },
    gold: {
      bezel: '#6e5736',
      side: '#4d3614',
      capA: '#7a5822',
      capB: '#8f6829',
      lit: '#bd8f3e',
      spec: '#f2d99b',
      glow: '#e0b85c'
    },
    amber: {
      bezel: '#734b28',
      side: '#592912',
      capA: '#96471c',
      capB: '#b05723',
      lit: '#d97a36',
      spec: '#ffd29e',
      glow: '#f09446'
    },
    ruby: {
      bezel: '#7a4538',
      side: '#4f1519',
      capA: '#8a2229',
      capB: '#a62b33',
      lit: '#cf4248',
      spec: '#f7b5b2',
      glow: '#e65a55'
    },
    emerald: {
      bezel: '#4b6b52',
      side: '#144028',
      capA: '#20633e',
      capB: '#297a4d',
      lit: '#45a86f',
      spec: '#b8f0cd',
      glow: '#6bd998'
    },
    disabled: {
      bezel: '#363033',
      side: '#181417',
      capA: '#262124',
      capB: '#2c262a',
      lit: '#363034',
      spec: '#4f474c',
      glow: '#000000'
    }
  };
  const pal = palettes[style];

  // 1. Sunken dark key socket cutout
  ctx.fillStyle = '#070506';
  ctx.fillRect(rx - 2, ry - 1, rw + 4, rh + 3);

  // 2. Metallic mounting bezel flush with faceplate
  ctx.fillStyle = hovered && style !== 'disabled' ? '#b89056' : pal.bezel;
  ctx.fillRect(rx - 1, ry, rw + 2, rh + 1);
  ctx.fillStyle = '#0e0a0c';
  ctx.fillRect(rx, ry + 1, rw, rh - 1);

  // Subtle backlit halo when active/pulsing or hovered
  if (style !== 'disabled' && (hovered || (opts?.pulse ?? 0) > 0.15)) {
    ctx.save();
    ctx.globalAlpha = hovered ? 0.28 : 0.1 + (opts?.pulse ?? 0) * 0.16;
    ctx.fillStyle = pal.glow;
    ctx.fillRect(rx - 2, ry - lift - 1, rw + 4, rh + 2);
    ctx.restore();
  }

  // 3. Keycap 3D lower vertical skirt (gives unmistakable physical press depth!)
  const topY = ry - lift + 2;
  ctx.fillStyle = '#090608';
  ctx.fillRect(rx, topY, rw, rh - 2 + lift);
  ctx.fillStyle = pal.side;
  ctx.fillRect(rx + 1, topY + 2, rw - 2, rh - 5 + lift);

  // 4. Illuminated backlit acrylic keycap face (pixel-dithered, never flat!)
  const capH = rh - 5;
  const pat = getDitherPattern(ctx, `key_${style}`, pal.capA, pal.capB, pal.side, 'bayer');
  ctx.fillStyle = pat ?? pal.capA;
  ctx.fillRect(rx + 1, topY + 1, rw - 2, capH);

  // Recessed inner glowing acrylic lens
  ctx.fillStyle = pal.lit;
  ctx.fillRect(rx + 3, topY + 2, rw - 6, Math.max(4, capH - 4));
  ctx.fillStyle = pat ?? pal.capB;
  ctx.fillRect(rx + 4, topY + 4, rw - 8, Math.max(2, capH - 7));

  // Crisp top-edge glass specular bar
  ctx.fillStyle = pal.spec;
  ctx.fillRect(rx + 3, topY + 2, rw - 6, 1);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.fillRect(rx + 4, topY + 3, Math.round((rw - 8) * 0.55), 1);
}

/**
 * Draws a sunken smoked-glass retro 7-segment LED counter bezel inside the machine center
 */
export function drawLedDisplayWell(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  rimGlow?: string
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);

  ctx.fillStyle = '#080608';
  ctx.fillRect(rx, ry, rw, rh);
  ctx.fillStyle = rimGlow ?? '#4f3a24';
  ctx.fillRect(rx + 1, ry + 1, rw - 2, rh - 2);
  ctx.fillStyle = '#0c0708';
  ctx.fillRect(rx + 2, ry + 2, rw - 4, rh - 4);
  // Subtle smoked glass reflection line
  ctx.fillStyle = 'rgba(255, 220, 200, 0.08)';
  ctx.fillRect(rx + 3, ry + 3, rw - 6, 1);
}

/**
 * Draws a single sleek, architectural dark-iron & tarnished-bronze top cornice bar
 * to replace fragmented floating HUD boxes with a cohesive, breathable layout.
 */
export function drawTopCorniceBar(ctx: CanvasRenderingContext2D, w: number, h = 32) {
  // Subtle cast drop shadow into the dungeon room
  ctx.fillStyle = 'rgba(4, 2, 6, 0.58)';
  ctx.fillRect(0, h, w, 4);
  ctx.fillStyle = 'rgba(4, 2, 6, 0.25)';
  ctx.fillRect(0, h + 4, w, 4);

  // Main dithered dark cast-iron bar
  const pat = getDitherPattern(ctx, 'cornice_iron', '#161216', '#1c171d', '#100d11', 'stone');
  ctx.fillStyle = pat ?? '#161216';
  ctx.fillRect(0, 0, w, h);

  // Subtle vertical ornamental dividers flanking the center room title
  const midL = Math.round(w / 2) - 86;
  const midR = Math.round(w / 2) + 86;
  ctx.fillStyle = '#0a0709';
  ctx.fillRect(midL, 4, 1, h - 8);
  ctx.fillRect(midR, 4, 1, h - 8);
  ctx.fillStyle = '#5c462e';
  ctx.fillRect(midL + 1, 5, 1, h - 10);
  ctx.fillRect(midR - 1, 5, 1, h - 10);

  // Aged bronze lower molding line with broken highlight dashes (handcrafted, not sterile)
  ctx.fillStyle = '#090608';
  ctx.fillRect(0, h - 1, w, 1);
  ctx.fillStyle = '#694e32';
  ctx.fillRect(0, h - 2, w, 1);
  ctx.fillStyle = '#a8814f';
  ctx.fillRect(14, h - 2, 120, 1);
  ctx.fillRect(midL + 14, h - 2, 144, 1);
  ctx.fillRect(w - 134, h - 2, 120, 1);

  // Tiny antique brass rivets near edges & center shoulders
  const rivets = [8, midL - 8, midR + 6, w - 10];
  for (const rx of rivets) {
    ctx.fillStyle = '#0b0708';
    ctx.fillRect(rx, h - 7, 2, 2);
    ctx.fillStyle = '#c49652';
    ctx.fillRect(rx, h - 7, 1, 1);
  }
}

/**
 * Renders 3-layer atmospheric depth separation over the dungeon brick background:
 * cools and softens far brick walls while spotlighting foreground characters / cabinet.
 */
export function drawAtmosphericDepth(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  mode: 'battle' | 'machine' | 'shop' | 'altar',
  time: number
) {
  // 1. Cool midnight haze pushes the busy stone brick wall cleanly into the background
  ctx.fillStyle = mode === 'altar' ? 'rgba(8, 16, 18, 0.44)' : 'rgba(12, 10, 22, 0.34)';
  ctx.fillRect(0, 0, w, h);

  // 2. Soft stepped peripheral vignette (frames the focal stage cleanly without heavy borders)
  ctx.fillStyle = 'rgba(5, 3, 7, 0.42)';
  ctx.fillRect(0, 32, 34, h - 32);
  ctx.fillRect(w - 34, 32, 34, h - 32);
  ctx.fillRect(0, h - 26, w, 26);

  // 3. Focused volumetric light pools on the oak floorboards for clear figure-ground separation
  const flicker = Math.sin(time * 8.5) * 0.018;
  if (mode === 'machine') {
    // Warm amber spotlight beam down onto the central stone archway & Mary cabinet
    ctx.fillStyle = `rgba(255, 198, 92, ${0.075 + flicker})`;
    ctx.beginPath();
    ctx.moveTo(w / 2 - 70, 32);
    ctx.lineTo(w / 2 + 70, 32);
    ctx.lineTo(w / 2 + 150, 365);
    ctx.lineTo(w / 2 - 150, 365);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = `rgba(255, 180, 74, ${0.11 + flicker})`;
    ctx.beginPath();
    ctx.ellipse(w / 2, 346, 145, 24, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (mode === 'battle') {
    // Dual opposing pools under Hero (warm amber) & Monster (cursed emerald)
    ctx.fillStyle = `rgba(255, 168, 66, ${0.11 + flicker})`;
    ctx.beginPath();
    ctx.ellipse(246, 356, 115, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = `rgba(74, 240, 152, ${0.085 - flicker * 0.6})`;
    ctx.beginPath();
    ctx.ellipse(522, 356, 115, 22, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (mode === 'altar') {
    ctx.fillStyle = `rgba(78, 245, 162, ${0.09 + flicker})`;
    ctx.beginPath();
    ctx.ellipse(w / 2, 235, 190, 95, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = `rgba(245, 184, 78, ${0.08 + flicker})`;
    ctx.beginPath();
    ctx.ellipse(w / 2, 245, 210, 105, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Draws a weathered, hand-torn dark-parchment dungeon route map pinned onto a dark wooden desk.
 */
export function drawParchmentMapScroll(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  time: number
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);

  // Dark candlelit mahogany tabletop around scroll
  const deskPat = getDitherPattern(ctx, 'map_desk', '#140d0b', '#1a110e', '#0d0807', 'wood');
  ctx.fillStyle = deskPat ?? '#140d0b';
  ctx.fillRect(0, 32, 768, 400);

  // Subtle warm top-left desk candle glow
  const cf = Math.sin(time * 9) * 0.015;
  ctx.fillStyle = `rgba(255, 178, 72, ${0.06 + cf})`;
  ctx.beginPath();
  ctx.ellipse(120, 90, 190, 120, 0, 0, Math.PI * 2);
  ctx.fill();

  // Trace organic torn/deckled parchment silhouette
  const traceScroll = (ins = 0) => {
    const x0 = rx + ins;
    const y0 = ry + ins;
    const x1 = rx + rw - ins;
    const y1 = ry + rh - ins;
    ctx.beginPath();
    ctx.moveTo(x0 + 8, y0 + 2);
    // Top torn deckled edge
    for (let sx = x0 + 24; sx < x1 - 20; sx += 26) {
      const jitter = ((sx * 13) % 5) - 2;
      ctx.lineTo(sx, y0 + jitter);
    }
    ctx.lineTo(x1 - 6, y0 + 1);
    ctx.lineTo(x1 - 1, y0 + 9);
    // Right torn edge
    for (let sy = y0 + 26; sy < y1 - 20; sy += 28) {
      const jitter = ((sy * 17) % 5) - 2;
      ctx.lineTo(x1 + jitter, sy);
    }
    ctx.lineTo(x1 - 2, y1 - 7);
    ctx.lineTo(x1 - 9, y1 - 1);
    // Bottom torn edge
    for (let sx = x1 - 26; sx > x0 + 20; sx -= 28) {
      const jitter = ((sx * 19) % 5) - 2;
      ctx.lineTo(sx, y1 + jitter);
    }
    ctx.lineTo(x0 + 7, y1 - 2);
    ctx.lineTo(x0 + 1, y1 - 10);
    // Left torn edge
    for (let sy = y1 - 26; sy > y0 + 20; sy -= 26) {
      const jitter = ((sy * 11) % 5) - 2;
      ctx.lineTo(x0 + jitter, sy);
    }
    ctx.closePath();
  };

  // Heavy desk drop shadow under parchment
  ctx.save();
  ctx.translate(4, 6);
  traceScroll(0);
  ctx.fillStyle = 'rgba(4, 2, 4, 0.72)';
  ctx.fill();
  ctx.restore();

  // Dark burnt-ink outer deckled edge
  traceScroll(0);
  ctx.fillStyle = '#120d09';
  ctx.fill();

  // Weathered aged-leather/parchment rim
  traceScroll(2);
  ctx.fillStyle = '#4f3e2c';
  ctx.fill();

  // Rich dithered aged dark-parchment body (low glare, high contrast for bright medallions!)
  const parchPat = getDitherPattern(ctx, 'map_parch', '#261f18', '#2c241b', '#201913', 'bayer');
  traceScroll(4);
  ctx.fillStyle = parchPat ?? '#261f18';
  ctx.fill();

  // Delicate double-ink cartographer border with graduated scale ticks (authentic antique atlas!)
  ctx.strokeStyle = 'rgba(156, 126, 86, 0.36)';
  ctx.lineWidth = 1;
  ctx.strokeRect(rx + 12.5, ry + 12.5, rw - 25, rh - 25);
  ctx.strokeStyle = 'rgba(156, 126, 86, 0.16)';
  ctx.strokeRect(rx + 16.5, ry + 16.5, rw - 33, rh - 33);

  // Fine antique map ruler graduation ticks along top & left margins
  ctx.fillStyle = 'rgba(156, 126, 86, 0.28)';
  for (let tx = rx + 26; tx < rx + rw - 26; tx += 18) {
    ctx.fillRect(tx, ry + 13, 1, (tx - rx) % 36 === 0 ? 4 : 2);
  }

  // Three Architectural Subterranean Chambers etched directly into the parchment ink!
  const act1End = rx + 258; // between Col 3 (248) and Col 4 (314)
  const act2End = rx + 450; // between Col 6 (440) and Col 7 (506)
  const stripY = ry + rh - 52;
  const mapMidY = ry + 168;

  ctx.save();
  // Clip landmarks cleanly inside the inner atlas field
  ctx.beginPath();
  ctx.rect(rx + 17, ry + 17, rw - 34, stripY - (ry + 17));
  ctx.clip();

  // Subtle cavern topographic elevation contours (organic curved cavern boundaries, not straight boxes!)
  ctx.strokeStyle = 'rgba(148, 118, 82, 0.13)';
  ctx.lineWidth = 1;
  for (let ring = 0; ring < 3; ring++) {
    ctx.beginPath();
    ctx.moveTo(rx + 18, ry + 52 + ring * 12);
    ctx.bezierCurveTo(
      rx + 210, ry + 34 + ring * 10,
      rx + 360, ry + 66 + ring * 10,
      rx + rw - 18, ry + 42 + ring * 12
    );
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(rx + 18, stripY - 20 - ring * 11);
    ctx.bezierCurveTo(
      rx + 230, stripY - 8 - ring * 10,
      rx + 420, stripY - 32 - ring * 10,
      rx + rw - 18, stripY - 16 - ring * 11
    );
    ctx.stroke();
  }

  // LANDMARK 1 (Act I · 锈铁前厅): Etched Gothic Entry Archway & Stone Descent Steps
  ctx.strokeStyle = 'rgba(182, 144, 92, 0.2)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(rx + 44, mapMidY, 46, -Math.PI * 0.55, Math.PI * 0.55);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(rx + 44, mapMidY, 56, -Math.PI * 0.45, Math.PI * 0.45);
  ctx.stroke();
  // Etched stone stairs radiating from Entrance
  for (let st = 0; st < 4; st++) {
    ctx.fillStyle = 'rgba(166, 132, 86, 0.16)';
    ctx.fillRect(rx + 26 + st * 5, mapMidY - 12 + st * 3, 2, 24 - st * 6);
  }

  // LANDMARK 2 (Act II · 齿轮赌场): Interlocking Hand-Etched Clockwork Gears (slow mechanical turn!)
  const drawEtchedGear = (gx: number, gy: number, r: number, teeth: number, angle: number, alpha: number) => {
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(angle);
    ctx.strokeStyle = `rgba(148, 178, 192, ${alpha})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
    ctx.stroke();
    // Spokes
    for (let s = 0; s < 4; s++) {
      const a = (s * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.2, Math.sin(a) * r * 0.2);
      ctx.lineTo(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55);
      ctx.stroke();
    }
    // Gear teeth
    for (let t = 0; t < teeth; t++) {
      const a = (t / teeth) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      ctx.lineTo(Math.cos(a) * (r + 5), Math.sin(a) * (r + 5));
      ctx.stroke();
    }
    ctx.restore();
  };
  drawEtchedGear(rx + 354, mapMidY - 8, 52, 16, time * 0.04, 0.15);
  drawEtchedGear(rx + 408, mapMidY + 56, 28, 10, -time * 0.075, 0.14);
  drawEtchedGear(rx + 296, mapMidY - 62, 22, 8, -time * 0.09, 0.13);

  // LANDMARK 3 (Act III · 深渊熔炉): Converging Abyssal Crucible Rays & Warm Ember Hearth
  const bossX = rx + 672;
  const bossY = mapMidY;
  ctx.fillStyle = 'rgba(176, 48, 42, 0.12)';
  ctx.beginPath();
  ctx.ellipse(bossX, bossY, 104, 86, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(204, 96, 72, 0.18)';
  ctx.lineWidth = 1;
  for (const rad of [38, 62, 88]) {
    ctx.beginPath();
    ctx.arc(bossX, bossY, rad, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let ray = 0; ray < 12; ray++) {
    const a = (ray / 12) * Math.PI * 2 + 0.13;
    ctx.beginPath();
    ctx.moveTo(bossX + Math.cos(a) * 32, bossY + Math.sin(a) * 32);
    ctx.lineTo(bossX + Math.cos(a) * 78, bossY + Math.sin(a) * 78);
    ctx.stroke();
  }

  // Carved Architectural Gateway Pillars separating Act I | Act II | Act III
  for (const divX of [act1End, act2End]) {
    ctx.strokeStyle = 'rgba(168, 134, 88, 0.24)';
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 4]);
    ctx.beginPath();
    ctx.moveTo(divX + 0.5, ry + 42);
    ctx.lineTo(divX + 0.5, stripY - 8);
    ctx.stroke();
    ctx.setLineDash([]);

    // Small engraved diamond ornament at top & bottom of each Act Gateway
    ctx.fillStyle = 'rgba(196, 156, 96, 0.42)';
    for (const oy of [ry + 40, stripY - 8]) {
      ctx.beginPath();
      ctx.moveTo(divX + 0.5, oy - 4);
      ctx.lineTo(divX + 4.5, oy);
      ctx.lineTo(divX + 0.5, oy + 4);
      ctx.lineTo(divX - 3.5, oy);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();

  // Horizontal ornamental separator above the bottom Cartographer Inspector Strip
  ctx.fillStyle = '#100b09';
  ctx.fillRect(rx + 14, stripY, rw - 28, 1);
  ctx.fillStyle = 'rgba(168, 130, 82, 0.38)';
  ctx.fillRect(rx + 14, stripY + 1, rw - 28, 1);
  ctx.fillStyle = '#18120f';
  ctx.fillRect(rx + 14, stripY + 2, rw - 28, 36);

  // Antique brass corner book-clasps (hand-forged L brackets instead of tiny dots)
  const corners = [
    [rx + 12, ry + 12, 1, 1],
    [rx + rw - 13, ry + 12, -1, 1],
    [rx + 12, ry + rh - 13, 1, -1],
    [rx + rw - 13, ry + rh - 13, -1, -1]
  ];
  for (const [cx, cy, dx, dy] of corners) {
    ctx.fillStyle = '#0c0806';
    ctx.fillRect(cx - (dx < 0 ? 11 : 1), cy - (dy < 0 ? 3 : 1), 12, 4);
    ctx.fillRect(cx - (dx < 0 ? 3 : 1), cy - (dy < 0 ? 11 : 1), 4, 12);
    ctx.fillStyle = '#9e7540';
    ctx.fillRect(cx - (dx < 0 ? 10 : 0), cy - (dy < 0 ? 2 : 0), 10, 2);
    ctx.fillRect(cx - (dx < 0 ? 2 : 0), cy - (dy < 0 ? 10 : 0), 2, 10);
    ctx.fillStyle = '#e0bc72';
    ctx.fillRect(cx - (dx < 0 ? 2 : 0), cy - (dy < 0 ? 2 : 0), 2, 2);
  }
}

/**
 * Draws a distinct handcrafted cartography seal whose silhouette matches the node type:
 * - machine: octagonal brass token
 * - battle: dark-iron heater shield
 * - elite: pointed crimson diamond crest
 * - altar: arcane rhombus rune-stone
 * - shop: notched tavern coin medallion
 * - boss: ornate crowned double-ring Furnace Medallion
 */
export function drawMapNodeSeal(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  accent: string,
  state: 'available' | 'visited' | 'current' | 'locked',
  hovered: boolean,
  time: number,
  nodeType: 'machine' | 'battle' | 'elite' | 'shop' | 'altar' | 'boss' = 'machine'
) {
  const x = Math.round(cx);
  const y = Math.round(cy);

  const traceShape = (rad: number, ox = 0, oy = 0) => {
    const px = x + ox;
    const py = y + oy;
    ctx.beginPath();
    if (nodeType === 'machine') {
      // Crisp antique octagonal arcade token
      const c = Math.round(rad * 0.44);
      ctx.moveTo(px - rad + c, py - rad);
      ctx.lineTo(px + rad - c, py - rad);
      ctx.lineTo(px + rad, py - rad + c);
      ctx.lineTo(px + rad, py + rad - c);
      ctx.lineTo(px + rad - c, py + rad);
      ctx.lineTo(px - rad + c, py + rad);
      ctx.lineTo(px - rad, py + rad - c);
      ctx.lineTo(px - rad, py - rad + c);
      ctx.closePath();
    } else if (nodeType === 'battle') {
      // Pointed medieval heater shield
      ctx.moveTo(px - rad + 2, py - rad + 1);
      ctx.lineTo(px + rad - 2, py - rad + 1);
      ctx.lineTo(px + rad, py - rad + 4);
      ctx.lineTo(px + rad - 1, py + Math.round(rad * 0.25));
      ctx.lineTo(px, py + rad + 2);
      ctx.lineTo(px - rad + 1, py + Math.round(rad * 0.25));
      ctx.lineTo(px - rad, py - rad + 4);
      ctx.closePath();
    } else if (nodeType === 'elite') {
      // Sharp horned diamond seal
      ctx.moveTo(px, py - rad - 3);
      ctx.lineTo(px + rad + 2, py);
      ctx.lineTo(px, py + rad + 3);
      ctx.lineTo(px - rad - 2, py);
      ctx.closePath();
    } else if (nodeType === 'altar') {
      // Chamfered tall rune-rhombus
      ctx.moveTo(px, py - rad - 2);
      ctx.lineTo(px + rad - 1, py - 3);
      ctx.lineTo(px + rad - 1, py + 3);
      ctx.lineTo(px, py + rad + 2);
      ctx.lineTo(px - rad + 1, py + 3);
      ctx.lineTo(px - rad + 1, py - 3);
      ctx.closePath();
    } else {
      // Shop medallion or Boss Furnace Crown circle
      ctx.arc(px, py, rad, 0, Math.PI * 2);
    }
  };

  // Gentle breathing focus ring for available next choices (restrained, warm)
  if (state === 'available') {
    const pulse = 0.5 + Math.sin(time * 4.2) * 0.5;
    ctx.save();
    ctx.globalAlpha = hovered ? 0.42 : 0.14 + pulse * 0.16;
    traceShape(r + (hovered ? 5 : 3));
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.restore();
  }

  // Boss ornate outer compass rays
  if (nodeType === 'boss') {
    ctx.save();
    ctx.strokeStyle = state === 'available' ? '#e89872' : 'rgba(186, 98, 78, 0.55)';
    ctx.lineWidth = 1.5;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * (r + 1), y + Math.sin(a) * (r + 1));
      ctx.lineTo(x + Math.cos(a) * (r + 6), y + Math.sin(a) * (r + 6));
      ctx.stroke();
    }
    ctx.restore();
  }

  // Soft parchment drop shadow
  traceShape(r + 1, 1, 2);
  ctx.fillStyle = 'rgba(7, 4, 6, 0.68)';
  ctx.fill();

  // Outer dark ink outline
  traceShape(r + 1);
  ctx.fillStyle = '#0c0809';
  ctx.fill();

  // Carved rim (antique brass / weathered iron / waxed crimson)
  const rimCol =
    state === 'available'
      ? hovered
        ? '#f5e2a8'
        : accent
      : state === 'current'
        ? '#e8c46a'
        : state === 'visited'
          ? '#6e3232'
          : '#4f4236';
  traceShape(r);
  ctx.fillStyle = rimCol;
  ctx.fill();

  // Inner dithered wax / iron core
  const coreA =
    state === 'available'
      ? '#2b221a'
      : state === 'visited'
        ? '#241516'
        : '#1b1613';
  const coreB =
    state === 'available'
      ? '#362b21'
      : state === 'visited'
        ? '#1c1011'
        : '#15110e';
  const pat = getDitherPattern(ctx, `seal_${state}`, coreA, coreB, '#100c0b', 'bayer');
  traceShape(r - 2);
  ctx.fillStyle = pat ?? coreA;
  ctx.fill();

  // Subtle top highlight glint on rim
  if (state === 'available' || state === 'current') {
    ctx.fillStyle = 'rgba(255, 240, 200, 0.45)';
    ctx.fillRect(x - Math.round(r * 0.35), y - r + 1, Math.max(4, Math.round(r * 0.7)), 1);
  }
}
