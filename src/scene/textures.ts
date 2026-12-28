import * as THREE from 'three';

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

/**
 * Gothic stone brick texture + matching bump map for castle walls & central tower
 */
export function createStoneBrickTextures(repeatX = 3, repeatY = 2): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const [cColor, ctx] = makeCanvas(256, 256);
  const [cBump, bCtx] = makeCanvas(256, 256);

  // Mortar background
  ctx.fillStyle = '#171326';
  ctx.fillRect(0, 0, 256, 256);
  bCtx.fillStyle = '#181818';
  bCtx.fillRect(0, 0, 256, 256);

  const rows = 6;
  const cols = 4;
  const rowH = 256 / rows;
  const colW = 256 / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (colW / 2);
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset;
      const y = r * rowH;
      const shade = 48 + Math.floor(Math.random() * 24);
      const purpleTint = Math.floor(Math.random() * 14);
      ctx.fillStyle = `rgb(${shade + purpleTint}, ${shade - 4}, ${shade + 26 + purpleTint})`;
      ctx.fillRect(x + 3, y + 3, colW - 6, rowH - 6);

      // Subtle stone highlight on top edge
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(x + 3, y + 3, colW - 6, 4);

      // Subtle moss / shadow variation
      if (Math.random() < 0.18) {
        ctx.fillStyle = 'rgba(74, 222, 128, 0.12)';
        ctx.fillRect(x + 6, y + rowH - 12, colW - 14, 7);
      }

      // Bump brick
      const bumpVal = 175 + Math.floor(Math.random() * 55);
      bCtx.fillStyle = `rgb(${bumpVal},${bumpVal},${bumpVal})`;
      bCtx.fillRect(x + 3, y + 3, colW - 6, rowH - 6);
    }
  }

  const map = new THREE.CanvasTexture(cColor);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(repeatX, repeatY);

  return { map, bumpMap };
}

/**
 * Warm dark hardwood plank texture for the Haunted Library
 */
export function createWoodFloorTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#2d180d';
  ctx.fillRect(0, 0, 256, 256);

  const planks = 8;
  const plankH = 256 / planks;
  for (let i = 0; i < planks; i++) {
    const y = i * plankH;
    const tone = 56 + (i % 3) * 10 + Math.floor(Math.random() * 10);
    ctx.fillStyle = `rgb(${tone + 20}, ${Math.floor(tone * 0.6)}, ${Math.floor(tone * 0.34)})`;
    ctx.fillRect(0, y + 1, 256, plankH - 2);

    // Subtle wood grain lines
    ctx.strokeStyle = 'rgba(0,0,0,0.16)';
    ctx.lineWidth = 1;
    for (let g = 0; g < 3; g++) {
      ctx.beginPath();
      ctx.moveTo(0, y + 6 + g * 8);
      ctx.bezierCurveTo(85, y + 4 + g * 8, 170, y + 10 + g * 8, 256, y + 6 + g * 8);
      ctx.stroke();
    }

    // Plank seam
    const seamX = ((i * 97) % 200) + 28;
    ctx.fillStyle = '#1b0d06';
    ctx.fillRect(seamX, y, 2, plankH);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Gothic checkered marble tile texture (Great Hall & Spooky Gallery)
 */
export function createCheckerTileTexture(colorA: string, colorB: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const cells = 4;
  const size = 256 / cells;
  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? colorA : colorB;
      ctx.fillRect(c * size, r * size, size, size);
      // Subtle diagonal marble vein
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(c * size + 8, r * size + 10);
      ctx.lineTo(c * size + size - 10, r * size + size - 14);
      ctx.stroke();
      // Tile grout
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.strokeRect(c * size, r * size, size, size);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Ornate spooky painted Ghost Count portrait for the Spooky Gallery!
 */
export function createHauntedPortraitTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 300);

  // Dark emerald-teal background vignette
  const grad = ctx.createRadialGradient(128, 120, 20, 128, 150, 170);
  grad.addColorStop(0, '#115e59');
  grad.addColorStop(0.6, '#064e3b');
  grad.addColorStop(1, '#021a14');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 300);

  // Victorian cape silhouette
  ctx.fillStyle = '#1e1b4b';
  ctx.beginPath();
  ctx.moveTo(42, 300);
  ctx.quadraticCurveTo(60, 195, 128, 190);
  ctx.quadraticCurveTo(196, 195, 214, 300);
  ctx.fill();

  // High vampire/ghost collar
  ctx.fillStyle = '#4c1d95';
  ctx.beginPath();
  ctx.moveTo(74, 210);
  ctx.lineTo(54, 145);
  ctx.lineTo(106, 185);
  ctx.lineTo(150, 185);
  ctx.lineTo(202, 145);
  ctx.lineTo(182, 210);
  ctx.fill();

  // Pale ghostly face
  ctx.fillStyle = '#d1fae5';
  ctx.beginPath();
  ctx.ellipse(128, 130, 44, 54, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cheekbone shadows
  ctx.fillStyle = 'rgba(16, 185, 129, 0.28)';
  ctx.beginPath();
  ctx.ellipse(100, 145, 12, 16, 0.3, 0, Math.PI * 2);
  ctx.ellipse(156, 145, 12, 16, -0.3, 0, Math.PI * 2);
  ctx.fill();

  // Silly fancy curly mustache
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(128, 154);
  ctx.quadraticCurveTo(105, 146, 92, 158);
  ctx.moveTo(128, 154);
  ctx.quadraticCurveTo(151, 146, 164, 158);
  ctx.stroke();

  // Top hat!
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(88, 36, 80, 52);
  ctx.fillRect(72, 82, 112, 12);
  ctx.fillStyle = '#eab308';
  ctx.fillRect(88, 74, 80, 8);

  // Dark eye sockets (3D glowing eyes sit in front of these)
  ctx.fillStyle = '#022c22';
  ctx.beginPath();
  ctx.arc(110, 124, 11, 0, Math.PI * 2);
  ctx.arc(146, 124, 11, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}


/**
 * Crisp circular stepping-stone tile texture with kid-friendly icon in the center
 */
export function createTileTopTexture(
  bgHex: string,
  ringHex: string,
  symbol: string
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);

  // Stone disc gradient
  const grad = ctx.createRadialGradient(64, 58, 10, 64, 64, 62);
  grad.addColorStop(0, bgHex);
  grad.addColorStop(1, '#0f172a');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(64, 64, 62, 0, Math.PI * 2);
  ctx.fill();

  // Outer painted rune ring
  ctx.strokeStyle = ringHex;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(64, 64, 52, 0, Math.PI * 2);
  ctx.stroke();

  // Center icon
  ctx.font = 'bold 46px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(symbol, 64, 67);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}


/**
 * Soft radial glow sprite texture for torch halos, moon glow, & magic sparkles
 */
export function createGlowSpriteTexture(innerColor: string, outerColor: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.35, outerColor);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}


/**
 * Realistic weathered dark dungeon cobblestone + bump + roughness maps for Scary Mode
 */
export function createRealisticDungeonStoneTextures(repeatX = 3, repeatY = 2): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const [cColor, ctx] = makeCanvas(512, 512);
  const [cBump, bCtx] = makeCanvas(512, 512);
  const [cRough, rCtx] = makeCanvas(512, 512);

  // Deep damp mortar
  ctx.fillStyle = '#090a0d';
  ctx.fillRect(0, 0, 512, 512);
  bCtx.fillStyle = '#0a0a0a';
  bCtx.fillRect(0, 0, 512, 512);
  rCtx.fillStyle = '#e5e5e5';
  rCtx.fillRect(0, 0, 512, 512);

  const rows = 8;
  const cols = 5;
  const rowH = 512 / rows;
  const colW = 512 / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset;
      const y = r * rowH;
      const base = 30 + Math.floor(Math.random() * 24);
      const damp = Math.random() < 0.35;

      // Stone block with subtle weathered gradient
      const g = ctx.createLinearGradient(x, y, x, y + rowH);
      g.addColorStop(0, `rgb(${base + 10}, ${base + 12}, ${base + 15})`);
      g.addColorStop(1, `rgb(${base - 6}, ${base - 5}, ${base - 2})`);
      ctx.fillStyle = g;
      ctx.fillRect(x + 4, y + 4, colW - 8, rowH - 8);

      // Fine surface grain & soot speckles
      for (let s = 0; s < 26; s++) {
        const sx = x + 6 + Math.random() * (colW - 12);
        const sy = y + 6 + Math.random() * (rowH - 12);
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(0,0,0,0.32)' : 'rgba(255,255,255,0.06)';
        ctx.fillRect(sx, sy, 3, 3);
      }

      // Occasional weathered crack
      if (Math.random() < 0.3) {
        ctx.strokeStyle = 'rgba(0,0,0,0.55)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x + colW * 0.3, y + 6);
        ctx.lineTo(x + colW * 0.45, y + rowH * 0.5);
        ctx.lineTo(x + colW * 0.38, y + rowH - 8);
        ctx.stroke();
      }

      // Bump height
      const bv = 165 + Math.floor(Math.random() * 65);
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(x + 4, y + 4, colW - 8, rowH - 8);

      // Roughness: damp stones have realistic wet sheen (darker roughness value)
      const rv = damp ? 85 + Math.floor(Math.random() * 45) : 185 + Math.floor(Math.random() * 50);
      rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rCtx.fillRect(x + 4, y + 4, colW - 8, rowH - 8);
    }
  }

  const map = new THREE.CanvasTexture(cColor);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(repeatX, repeatY);

  const roughnessMap = new THREE.CanvasTexture(cRough);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);

  return { map, bumpMap, roughnessMap };
}

/**
 * Realistic aged dark manor oak planks with grain & wear for Scary Mode
 */
export function createAgedOakFloorTexture(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const [canvas, ctx] = makeCanvas(512, 512);
  const [bCanvas, bCtx] = makeCanvas(512, 512);

  ctx.fillStyle = '#0e0907';
  ctx.fillRect(0, 0, 512, 512);
  bCtx.fillStyle = '#141414';
  bCtx.fillRect(0, 0, 512, 512);

  const planks = 10;
  const h = 512 / planks;
  for (let i = 0; i < planks; i++) {
    const y = i * h;
    const tone = 24 + (i % 3) * 6 + Math.floor(Math.random() * 8);
    ctx.fillStyle = `rgb(${tone + 14}, ${tone + 4}, ${tone - 4})`;
    ctx.fillRect(0, y + 2, 512, h - 4);
    bCtx.fillStyle = '#b0b0b0';
    bCtx.fillRect(0, y + 2, 512, h - 4);

    // Fine dark wood grain
    for (let g = 0; g < 6; g++) {
      ctx.strokeStyle = 'rgba(0,0,0,0.28)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, y + 5 + g * 7);
      ctx.bezierCurveTo(170, y + 2 + g * 7, 340, y + 10 + g * 7, 512, y + 5 + g * 7);
      ctx.stroke();
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);

  return { map, bumpMap };
}

/**
 * Eerie oil-painted chiaroscuro Victorian phantom portrait for Scary Mode
 */
export function createScaryPortraitTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 300);

  const grad = ctx.createRadialGradient(128, 115, 12, 128, 150, 175);
  grad.addColorStop(0, '#27272a');
  grad.addColorStop(0.55, '#09090b');
  grad.addColorStop(1, '#000000');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 300);

  // Dark tattered Victorian cloak
  ctx.fillStyle = '#050507';
  ctx.beginPath();
  ctx.moveTo(28, 300);
  ctx.quadraticCurveTo(60, 180, 128, 175);
  ctx.quadraticCurveTo(196, 180, 228, 300);
  ctx.fill();

  // Gaunt pale shadowed face
  const faceGrad = ctx.createRadialGradient(128, 118, 8, 128, 125, 55);
  faceGrad.addColorStop(0, '#a1a1aa');
  faceGrad.addColorStop(0.7, '#3f3f46');
  faceGrad.addColorStop(1, '#09090b');
  ctx.fillStyle = faceGrad;
  ctx.beginPath();
  ctx.ellipse(128, 124, 38, 52, 0, 0, Math.PI * 2);
  ctx.fill();

  // Deep hollow eye sockets
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.ellipse(110, 118, 12, 9, -0.1, 0, Math.PI * 2);
  ctx.ellipse(146, 118, 12, 9, 0.1, 0, Math.PI * 2);
  ctx.fill();

  // Aged varnish crack lines
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 14; i++) {
    const sx = Math.random() * 256;
    const sy = Math.random() * 300;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + (Math.random() - 0.5) * 45, sy + (Math.random() - 0.5) * 45);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Carved dark gothic stone medallion with etched arcane runes (no emojis!) for Scary Mode
 */
export function createScaryRuneTileTexture(
  kind: 'start' | 'safe' | 'danger' | 'ghost' | 'chest' | 'finish'
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);

  // Dark weathered slate disc
  const grad = ctx.createRadialGradient(64, 58, 8, 64, 64, 62);
  grad.addColorStop(0, '#27272a');
  grad.addColorStop(0.75, '#18181b');
  grad.addColorStop(1, '#09090b');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(64, 64, 62, 0, Math.PI * 2);
  ctx.fill();

  // Cracked weathered lines
  ctx.strokeStyle = 'rgba(0,0,0,0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(24, 34);
  ctx.lineTo(52, 50);
  ctx.lineTo(44, 88);
  ctx.stroke();

  const accent =
    kind === 'danger'
      ? '#dc2626'
      : kind === 'ghost'
        ? '#a3e635'
        : kind === 'safe'
          ? '#60a5fa'
          : kind === 'chest'
            ? '#d97706'
            : kind === 'finish'
              ? '#facc15'
              : '#94a3b8';

  // Etched outer rune circle
  ctx.strokeStyle = accent;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(64, 64, 52, 0, Math.PI * 2);
  ctx.stroke();

  // Geometric occult/gothic carved sigil per tile type
  ctx.strokeStyle = accent;
  ctx.fillStyle = accent;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (kind === 'danger') {
    // Jagged blood-red X / claw slash
    ctx.beginPath();
    ctx.moveTo(38, 38);
    ctx.lineTo(90, 90);
    ctx.moveTo(90, 38);
    ctx.lineTo(38, 90);
    ctx.stroke();
  } else if (kind === 'safe') {
    // Carved gothic ward diamond + cross
    ctx.beginPath();
    ctx.moveTo(64, 28);
    ctx.lineTo(94, 64);
    ctx.lineTo(64, 100);
    ctx.lineTo(34, 64);
    ctx.closePath();
    ctx.stroke();
  } else if (kind === 'ghost') {
    // Eerie carved skull silhouette
    ctx.beginPath();
    ctx.arc(64, 56, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(52, 70, 24, 14);
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.arc(56, 55, 5, 0, Math.PI * 2);
    ctx.arc(72, 55, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'chest') {
    // 4-point arcane star
    ctx.beginPath();
    ctx.moveTo(64, 28);
    ctx.lineTo(74, 54);
    ctx.lineTo(100, 64);
    ctx.lineTo(74, 74);
    ctx.lineTo(64, 100);
    ctx.lineTo(54, 74);
    ctx.lineTo(28, 64);
    ctx.lineTo(54, 54);
    ctx.closePath();
    ctx.stroke();
  } else {
    // Gothic arch / crypt gate
    ctx.beginPath();
    ctx.arc(64, 58, 22, Math.PI, 0);
    ctx.lineTo(86, 92);
    ctx.lineTo(42, 92);
    ctx.closePath();
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
