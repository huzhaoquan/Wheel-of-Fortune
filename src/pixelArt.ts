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
