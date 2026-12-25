import * as THREE from 'three';

export interface StadiumTextures {
  outfield: THREE.CanvasTexture;
  pitch: THREE.CanvasTexture;
  board: THREE.CanvasTexture;
  dispose: () => void;
}

export function createOutfieldTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Rich night-match stadium turf base
  ctx.fillStyle = '#1b3522';
  ctx.fillRect(0, 0, size, size);

  // Alternating mowing stripes
  const stripeCount = 18;
  const stripeW = size / stripeCount;
  for (let i = 0; i < stripeCount; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(i * stripeW, 0, stripeW, size);
  }

  // Subtle radial grass mowing ring
  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.48);
  grad.addColorStop(0, 'rgba(65, 118, 62, 0.22)');
  grad.addColorStop(0.55, 'rgba(27, 53, 34, 0.0)');
  grad.addColorStop(1, 'rgba(8, 18, 10, 0.45)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Fine organic turf speckle
  for (let i = 0; i < 6000; i += 1) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const bright = Math.random() > 0.5;
    ctx.fillStyle = bright ? 'rgba(130, 180, 110, 0.07)' : 'rgba(10, 22, 12, 0.12)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Inner 30-yard fielding circle (dashed white line)
  ctx.save();
  ctx.strokeStyle = 'rgba(245, 245, 242, 0.58)';
  ctx.lineWidth = 4;
  ctx.setLineDash([14, 14]);
  ctx.beginPath();
  ctx.ellipse(size / 2, size / 2, size * 0.22, size * 0.24, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export function createPitchTexture(): THREE.CanvasTexture {
  const width = 256;
  const height = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Authentic compacted clay wicket surface
  ctx.fillStyle = '#9e8b69';
  ctx.fillRect(0, 0, width, height);

  // Center wear corridor
  const wearGrad = ctx.createLinearGradient(0, 0, width, 0);
  wearGrad.addColorStop(0, 'rgba(72, 62, 44, 0.35)');
  wearGrad.addColorStop(0.25, 'rgba(168, 150, 114, 0.12)');
  wearGrad.addColorStop(0.5, 'rgba(195, 178, 140, 0.18)');
  wearGrad.addColorStop(0.75, 'rgba(168, 150, 114, 0.12)');
  wearGrad.addColorStop(1, 'rgba(72, 62, 44, 0.35)');
  ctx.fillStyle = wearGrad;
  ctx.fillRect(0, 0, width, height);

  // Fine dust and soil speckles
  for (let i = 0; i < 4500; i += 1) {
    const x = Math.random() * width;
    const y = Math.random() * height;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(235, 224, 198, 0.12)' : 'rgba(68, 56, 38, 0.15)';
    ctx.fillRect(x, y, 2, 3);
  }

  // Good-length pitch scuff marks
  const scuffPositions = [
    { x: width * 0.52, y: height * 0.28, rx: 18, ry: 34 },
    { x: width * 0.46, y: height * 0.72, rx: 16, ry: 30 },
  ];
  for (const s of scuffPositions) {
    const g = ctx.createRadialGradient(s.x, s.y, 2, s.x, s.y, s.ry);
    g.addColorStop(0, 'rgba(92, 75, 50, 0.34)');
    g.addColorStop(1, 'rgba(92, 75, 50, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, s.rx, s.ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp white crease markings at both ends
  ctx.strokeStyle = 'rgba(248, 248, 244, 0.92)';
  ctx.lineWidth = 4;

  const drawCreaseEnd = (stumpY: number, dir: 1 | -1) => {
    // Bowling crease
    ctx.beginPath();
    ctx.moveTo(width * 0.14, stumpY);
    ctx.lineTo(width * 0.86, stumpY);
    ctx.stroke();

    // Popping crease (4 feet / ~56px forward)
    const popY = stumpY + dir * 56;
    ctx.beginPath();
    ctx.moveTo(width * 0.08, popY);
    ctx.lineTo(width * 0.92, popY);
    ctx.stroke();

    // Return creases
    ctx.beginPath();
    ctx.moveTo(width * 0.14, stumpY - dir * 18);
    ctx.lineTo(width * 0.14, popY);
    ctx.moveTo(width * 0.86, stumpY - dir * 18);
    ctx.lineTo(width * 0.86, popY);
    ctx.stroke();
  };

  drawCreaseEnd(78, 1);
  drawCreaseEnd(height - 78, -1);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export function createAdvertisingBoardTexture(): THREE.CanvasTexture {
  const width = 1024;
  const height = 96;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#151515';
  ctx.fillRect(0, 0, width, height);

  // Subtle top & bottom orange broadcast trim
  ctx.fillStyle = '#FF7939';
  ctx.fillRect(0, 0, width, 6);
  ctx.fillRect(0, height - 4, width, 4);

  const labels = ['KRIKBUZZ LIVE', 'REAL-TIME MATCH CENTRE', 'KRIKBUZZ LIVE', 'BALL BY BALL'];
  ctx.font = '700 28px Inter, system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';

  const slot = width / labels.length;
  labels.forEach((label, idx) => {
    const cx = slot * idx + slot / 2;
    ctx.fillStyle = idx % 2 === 0 ? '#FF7939' : '#F5F5F2';
    ctx.fillText(label, cx, height / 2 + 1);
    ctx.fillStyle = '#303030';
    ctx.fillRect(slot * idx, 16, 2, height - 32);
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.repeat.set(6, 1);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function createStadiumTextures(): StadiumTextures {
  const outfield = createOutfieldTexture();
  const pitch = createPitchTexture();
  const board = createAdvertisingBoardTexture();

  return {
    outfield,
    pitch,
    board,
    dispose: () => {
      outfield.dispose();
      pitch.dispose();
      board.dispose();
    },
  };
}
