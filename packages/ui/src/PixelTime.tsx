import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { CanvasTexture, Color, NearestFilter, ShaderMaterial, type Mesh } from "three";

/** 5x7 bitmap glyphs: each string is one row, "1" = lit dot. */
const GLYPHS: Record<string, string[]> = {
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  ":": ["0", "0", "1", "0", "1", "0", "0"],
};

const PAD_X = 2;
const PAD_Y = 2;

/** Draws the text into a tiny canvas: one canvas pixel = one LED dot on the orb. */
function drawBitmap(canvas: HTMLCanvasElement, text: string) {
  const glyphs = [...text].map((ch) => GLYPHS[ch] ?? GLYPHS["0"]!);
  const width = glyphs.reduce((w, g) => w + g[0]!.length + 1, -1);
  canvas.width = width + PAD_X * 2;
  canvas.height = 7 + PAD_Y * 2;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#fff";
  let x = PAD_X;
  for (const g of glyphs) {
    g.forEach((row, y) => {
      for (let i = 0; i < row.length; i++) if (row[i] === "1") ctx.fillRect(x + i, PAD_Y + y, 1, 1);
    });
    x += g[0]!.length + 1;
  }
  return { cols: canvas.width, rows: canvas.height };
}

const vertexShader = /* glsl */ `
  varying vec3 vN;
  void main() {
    vN = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D uText;
  uniform vec2 uGrid;      // LED columns, rows
  uniform float uSpan;     // horizontal span of the display, in radians around the sphere
  uniform float uTime;
  uniform float uGlitch;   // 0 = clean, 1 = running flicker, >1 = end-of-run burst
  uniform vec3 uInk;
  uniform float uOpacity;
  varying vec3 vN;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

  void main() {
    vec3 n = normalize(vN);
    if (n.z <= 0.0) discard;

    // Map by angle around the sphere, so the readout squashes toward the edges like print on a ball.
    vec2 ang = vec2(atan(n.x, n.z), asin(clamp(n.y, -1.0, 1.0)));
    float cell = uSpan / uGrid.x;
    vec2 uv = ang / (cell * uGrid) + 0.5;

    // Soft wobble: the display bends a little, like a screen seen through glass.
    uv.x += sin(uv.y * 18.0 + uTime * 3.1) * 0.006 * uGlitch;

    vec2 grid = uv * uGrid;
    vec2 cellId = floor(grid);

    // Glitch: now and then a row of LEDs jumps sideways for a frame or two.
    float tick = floor(uTime * 11.0);
    float jump = step(1.0 - 0.07 * uGlitch, hash(vec2(cellId.y, tick)));
    cellId.x += jump * floor((hash(vec2(tick, cellId.y + 7.0)) - 0.5) * 7.0);

    vec2 cuv = (cellId + 0.5) / uGrid;
    if (cuv.x < 0.0 || cuv.x > 1.0 || cuv.y < 0.0 || cuv.y > 1.0) discard;
    // No manual flip: CanvasTexture already flips Y, so v = 1 is the top of the bitmap.

    // Chromatic split, one LED wide at full glitch.
    float ca = min(uGlitch, 1.5) * 0.55 / uGrid.x;
    float a  = texture2D(uText, cuv).a;
    float ar = texture2D(uText, cuv + vec2(ca, 0.0)).a;
    float ab = texture2D(uText, cuv - vec2(ca, 0.0)).a;

    // Each cell is drawn as a round LED dot.
    vec2 f = fract(grid) - 0.5;
    float dotMask = smoothstep(0.5, 0.34, length(f));
    // Fade out near the rim so the readout sinks into the curve.
    float limb = smoothstep(0.12, 0.5, n.z);

    float fr = ar * (1.0 - a);
    float fb = ab * (1.0 - a);
    float alpha = clamp(a + fr * 0.75 + fb * 0.75, 0.0, 1.0);
    if (alpha < 0.01) discard;
    vec3 col = (uInk * a + vec3(0.98, 0.32, 0.52) * fr + vec3(0.25, 0.62, 1.0) * fb) / max(a + fr + fb, 1e-3);

    gl_FragColor = vec4(col, alpha * dotMask * limb * uOpacity);
  }
`;

/**
 * Elapsed run time as a pixelated, slightly distorted LED readout on the orb's surface.
 * Lives on its own shell so it always faces the viewer while the orb turns underneath.
 */
export function PixelTime({
  text,
  ink,
  mode,
  reduced,
}: {
  text: string;
  ink: string;
  /** running: steady flicker · settled: one burst that calms down · hidden */
  mode: "running" | "settled" | "hidden";
  reduced: boolean;
}) {
  const mesh = useRef<Mesh>(null);
  const invalidate = useThree((st) => st.invalidate);
  const canvas = useMemo(() => document.createElement("canvas"), []);
  const texture = useMemo(() => {
    const t = new CanvasTexture(canvas);
    t.magFilter = NearestFilter;
    t.minFilter = NearestFilter;
    t.generateMipmaps = false;
    return t;
  }, [canvas]);

  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader,
        fragmentShader,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uText: { value: texture },
          uGrid: { value: [30, 11] },
          uSpan: { value: 1.55 },
          uTime: { value: 0 },
          uGlitch: { value: 0 },
          uInk: { value: new Color(ink) },
          uOpacity: { value: 0 },
        },
      }),
    [texture],
  );

  useEffect(
    () => () => {
      texture.dispose();
      material.dispose();
    },
    [texture, material],
  );

  // Redraw the bitmap only when the text changes (about once a second).
  useEffect(() => {
    const { cols, rows } = drawBitmap(canvas, text);
    material.uniforms.uGrid!.value = [cols, rows];
    // Longer times (h:mm:ss) get a wider span so each LED stays a similar size.
    material.uniforms.uSpan!.value = Math.min(1.9, 0.047 * cols);
    texture.needsUpdate = true;
    invalidate(); // with reduced motion the canvas only redraws on demand
  }, [text, canvas, material, texture, invalidate]);

  const burst = useRef(0);
  const prevMode = useRef(mode);
  useEffect(() => {
    if (prevMode.current === "running" && mode === "settled") burst.current = 2.2;
    prevMode.current = mode;
  }, [mode]);

  const targetInk = useMemo(() => new Color(ink), [ink]);

  useFrame(({ clock }, dt) => {
    const u = material.uniforms;
    const step = Math.min(dt, 1 / 30);
    (u.uInk!.value as Color).lerp(targetInk, 1 - Math.exp(-step * 5));
    const targetOpacity = mode === "hidden" ? 0 : 0.92;
    u.uOpacity!.value += (targetOpacity - u.uOpacity!.value) * (reduced ? 1 : 1 - Math.exp(-step * 6));

    if (reduced) {
      u.uGlitch!.value = 0;
      return;
    }
    u.uTime!.value = clock.elapsedTime;
    burst.current = Math.max(0, burst.current - step * 1.6);
    const base = mode === "running" ? 0.9 : 0.12;
    u.uGlitch!.value = base + burst.current;
  });

  return (
    <mesh ref={mesh} material={material} renderOrder={2}>
      <sphereGeometry args={[1.004, 96, 96]} />
    </mesh>
  );
}
