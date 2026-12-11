// @ts-nocheck
/**
 * Canvas 스프라이트 애니메이션 엔진입니다. 슬라이드 덱에서 쓰던 엔진을 블로그 컴포넌트용으로 옮겼습니다.
 * 장면 하나는 step 여러 개이고, step.enter(scene) 이 도형을 만들고 트윈을 겁니다.
 * 뒤로 가기는 step 을 처음부터 즉시 모드(isInstant)로 다시 실행해서 되돌립니다.
 */
  const STAGE_WIDTH = 1600;
  const STAGE_HEIGHT = 900;
  const PIXEL_RATIO = 2;
  const PLAYBACK_STEP_SECONDS = 1 / 60;
  const SANS = '"Pretendard Variable", -apple-system, "Apple SD Gothic Neo", sans-serif';
  const MONO = '"JetBrains Mono", ui-monospace, Menlo, monospace';

  const EASE = {
    glide: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    settle: (t) => 1 - Math.pow(1 - t, 3),
    linear: (t) => t,
    pop: (t) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2),
  };
  const NUMERIC_KEYS = ["x", "y", "w", "h", "x2", "y2", "r", "alpha", "lw", "rotation", "size", "subSize", "fillRatio", "reveal", "trace", "traceLength", "curve", "elevation"];
  const COLOR_KEYS = ["fill", "stroke", "color", "subColor", "traceColor"];
  const SPRITE_DEFAULTS = {
    kind: "rect", x: 0, y: 0, w: 0, h: 0, x2: 0, y2: 0, r: 6, alpha: 1, lw: 1.5, rotation: 0, z: 0,
    fill: null, stroke: null, fillRatio: 1, color: "#202020", subColor: "#6e6f6f", size: 22, subSize: 16,
    weight: 600, tracking: 0, elevation: 0, curve: 0, axis: "x", trace: -1, traceLength: 0.2, traceColor: "#00bcff", align: "center", mono: false, text: "", sub: "", dash: null, head: false, fixed: false, pad: 16, pts: null, reveal: 1, hl: null, lines: null, open: false,
  };

  const lerp = (from, to, t) => from + (to - from) * t;
  const clamp01 = (value) => Math.max(0, Math.min(1, value));

  function toRgb(color) {
    if (!color) return null;
    const hex = color.replace("#", "");
    return [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
  }

  function mixColor(from, to, t) {
    const fromRgb = toRgb(from);
    const toRgbValue = toRgb(to);
    if (!fromRgb || !toRgbValue) return t < 0.5 ? from : to;
    const channels = fromRgb.map((channel, index) => Math.round(lerp(channel, toRgbValue[index], t)));
    return `#${channels.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
  }

/**
 * @param {{ canvas: HTMLCanvasElement, stage: HTMLElement, steps: any[], firstStep?: number, onStep?: (index: number) => void }} options
 */
/* ---------- 다크 테마 색 변환 ----------
 * 장면 코드는 밝은 배경 기준 색(hex)으로 짜여 있습니다. 다크 테마에서는 그릴 때 색을 명도 반전해서 씁니다.
 * 중간 명도의 채도 높은 색(강조색)은 그대로 두고, 검은 반투명(그림자)은 건드리지 않습니다. */
function parseColor(color) {
  const hex = /^#([0-9a-f]{3,8})$/i.exec(color);
  if (hex) {
    let digits = hex[1];
    if (digits.length === 3 || digits.length === 4) digits = Array.from(digits).map((d) => d + d).join("");
    if (digits.length !== 6 && digits.length !== 8) return null;
    const value = (index) => parseInt(digits.slice(index, index + 2), 16);
    return [value(0), value(2), value(4), digits.length === 8 ? value(6) / 255 : 1];
  }
  const rgba = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(color);
  if (rgba) return [Number(rgba[1]), Number(rgba[2]), Number(rgba[3]), rgba[4] === undefined ? 1 : Number(rgba[4])];
  return null;
}

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h / 6, s, l];
}

function hslToRgb(h, s, l) {
  if (s === 0) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const channel = (t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [channel(h + 1 / 3) * 255, channel(h) * 255, channel(h - 1 / 3) * 255];
}

const darkColorCache = new Map();
function toDarkColor(color) {
  if (darkColorCache.has(color)) return darkColorCache.get(color);
  let result = color;
  const parsed = parseColor(color.trim());
  if (parsed) {
    const [r, g, b, a] = parsed;
    const [h, s, l] = rgbToHsl(r, g, b);
    const isShadow = a < 1 && l < 0.15;
    const isAccent = s >= 0.5 && l >= 0.4 && l <= 0.62;
    if (!isShadow && !isAccent) {
      const [nr, ng, nb] = hslToRgb(h, s, 0.09 + 0.86 * (1 - l));
      result = `rgba(${Math.round(nr)},${Math.round(ng)},${Math.round(nb)},${a})`;
    }
  }
  darkColorCache.set(color, result);
  return result;
}

const LOOP_STEP_HOLD_SECONDS = 1.6;
const LOOP_END_HOLD_SECONDS = 3;

export function createDeckEngine({ canvas, stage, steps, firstStep = 0, onStep, loop = false, dark = false }) {
  const deck = { steps };
  const context = canvas.getContext("2d");
  let isDark = dark;
  let themeBypass = 0;
  function themed(color) {
    return isDark && themeBypass === 0 && typeof color === "string" ? toDarkColor(color) : color;
  }
  // 색을 설정하는 세 속성을 가로채서 다크 테마일 때 변환합니다.
  if (typeof CanvasRenderingContext2D !== "undefined") {
    ["fillStyle", "strokeStyle", "shadowColor"].forEach((property) => {
      const descriptor = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, property);
      if (!descriptor) return;
      Object.defineProperty(context, property, {
        configurable: true,
        get() { return descriptor.get.call(context); },
        set(value) { descriptor.set.call(context, themed(value)); },
      });
    });
  }
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let sprites = new Map();
    let tweens = [];
    let tasks = [];
    let camera = { x: 0, y: 0, zoom: 1 };
    let backdrop = { color: "#fcfcfc" };
    let clock = 0;
    let currentStep = 0;
    let transientCount = 0;
    let isInstant = false;
    let world = {};
    let isExternallyDriven = false;

    function addTween(target, to, options = {}) {
      const { delay = 0, dur = 0.85, ease = "glide", ambient = false } = options;
      if (isInstant) {
        Object.assign(target, to);
        return;
      }
      tweens.push({ target, to, from: null, startAt: clock + delay, dur, ease: EASE[ease] || ease, ambient });
    }

    function addTask(delay, callback, ambient = false) {
      if (isInstant) {
        callback();
        return;
      }
      tasks.push({ at: clock + delay, callback, ambient });
    }

    function hasPendingWork() {
      return tweens.some((tween) => !tween.ambient) || tasks.some((task) => !task.ambient);
    }

    function advanceTween(tween) {
      const elapsed = clock - tween.startAt;
      if (elapsed < 0) return false;
      if (!tween.from) tween.from = pickFrom(tween.target, tween.to);
      const progress = tween.dur === 0 ? 1 : clamp01(elapsed / tween.dur);
      applyTween(tween, tween.ease(progress));
      return progress >= 1;
    }

    function pickFrom(target, to) {
      const from = {};
      Object.keys(to).forEach((key) => { from[key] = target[key]; });
      return from;
    }

    function applyTween(tween, t) {
      if (tween.update) {
        tween.update(t);
        return;
      }
      Object.entries(tween.to).forEach(([key, value]) => {
        const start = tween.from[key];
        if (typeof value === "number") tween.target[key] = lerp(start ?? value, value, t);
        else if (typeof value === "string" && value.startsWith("#")) tween.target[key] = mixColor(start, value, t);
        else if (t >= 1) tween.target[key] = value;
      });
    }

    function finishWork() {
      let guard = 0;
      while (hasPendingWork() && guard < 5000) {
        guard += 1;
        const pendingTask = tasks.filter((task) => !task.ambient).sort((a, b) => a.at - b.at)[0];
        tweens.filter((tween) => !tween.ambient && (!pendingTask || tween.startAt <= pendingTask.at)).forEach((tween) => {
          if (!tween.from) tween.from = pickFrom(tween.target, tween.to);
          applyTween(tween, 1);
          tween.isDone = true;
        });
        tweens = tweens.filter((tween) => !tween.isDone);
        if (pendingTask) {
          tasks = tasks.filter((task) => task !== pendingTask);
          pendingTask.callback();
        }
      }
    }

    function dropAmbient() {
      tweens = tweens.filter((tween) => !tween.ambient);
      tasks = tasks.filter((task) => !task.ambient);
      sprites.forEach((sprite, id) => { if (sprite.isTransient) sprites.delete(id); });
    }

    function upsert(id, props, options = {}) {
      const existing = sprites.get(id);
      if (existing) {
        applyProps(existing, props, options);
        return existing;
      }

      const sprite = { ...SPRITE_DEFAULTS, ...props, id };
      const targetAlpha = props.alpha ?? 1;
      const origin = typeof options.from === "string" ? sprites.get(options.from) : options.from;
      if (origin) {
        ["x", "y", "w", "h", "r"].forEach((key) => { if (origin[key] !== undefined) sprite[key] = origin[key]; });
        if (origin.fill) sprite.fill = origin.fill;
      }
      sprite.alpha = options.noFade ? targetAlpha : 0;
      sprites.set(id, sprite);
      applyProps(sprite, { ...props, alpha: targetAlpha }, options);
      return sprite;
    }

    function applyProps(sprite, props, options) {
      const animated = {};
      const immediate = {};
      Object.entries(props).forEach(([key, value]) => {
        const isAnimated = NUMERIC_KEYS.includes(key) || (COLOR_KEYS.includes(key) && value && sprite[key]);
        if (isAnimated) animated[key] = value;
        else immediate[key] = value;
      });
      if (Object.keys(immediate).length > 0) {
        if (options.delay && !isInstant) addTask(options.delay, () => Object.assign(sprite, immediate), options.ambient);
        else Object.assign(sprite, immediate);
      }
      if (Object.keys(animated).length > 0) addTween(sprite, animated, options);
    }

    const scene = {
      get instant() { return isInstant; },
      get world() { return world; },
      get clock() { return clock; },
      box: (id, props, options) => upsert(id, props, options),
      line: (id, props, options) => upsert(id, { kind: "line", stroke: "#d4d4d4", ...props }, options),
      text: (id, props, options) => upsert(id, { align: "left", size: 24, ...props }, options),
      get: (id) => sprites.get(id),
      set(id, props) {
        const sprite = sprites.get(id);
        if (sprite) Object.assign(sprite, props);
      },
      tween: (target, to, options) => addTween(target, to, options),
      after: (delay, callback, options = {}) => addTask(delay, callback, options.ambient),
      camera: (to, options) => addTween(camera, to, { dur: 1.2, ...options }),
      background: (color, options) => addTween(backdrop, { color }, { dur: 0.5, ...options }),
      dark(isDark) { stage.classList.toggle("is-dark", isDark); },
      /** 제목은 밝은 배경에, 캡션은 어두운 배경에 걸리는 화면에서 씁니다. */
      lowerDark(isLowerDark) { stage.classList.toggle("is-lower-dark", isLowerDark); },
      hide(pattern, options = {}) {
        const matches = (id) => (pattern.endsWith("*") ? id.startsWith(pattern.slice(0, -1)) : id === pattern);
        const dur = options.dur ?? 0.4;
        Array.from(sprites.keys()).filter(matches).forEach((id) => {
          const sprite = sprites.get(id);
          addTween(sprite, { alpha: 0 }, { ...options, dur });
          addTask((options.delay || 0) + dur, () => sprites.delete(id), options.ambient);
        });
      },
      ids: () => Array.from(sprites.keys()),
      pathLength: (points) => polyLength(points),
      /** keep 패턴에 안 걸리는 도형을 모두 지웁니다. 장이 바뀔 때 앞 장 도형을 치우는 데 씁니다. 패턴은 hide 와 같습니다. */
      clear(keep = [], options = {}) {
        const isKept = (id) => keep.some((pattern) => (pattern.endsWith("*") ? id.startsWith(pattern.slice(0, -1)) : id === pattern));
        const dur = options.dur ?? 0.4;
        Array.from(sprites.keys()).filter((id) => !isKept(id)).forEach((id) => {
          const sprite = sprites.get(id);
          addTween(sprite, { alpha: 0 }, { ...options, dur });
          addTask((options.delay || 0) + dur, () => sprites.delete(id), options.ambient);
        });
      },
      /** 조각 하나를 날립니다. 도착 시각을 돌려줘 다음 연출을 이어 붙입니다. path 에 꺾임선 점 배열을 주면 그 선을 따라 갑니다. */
      chip({ from, to, at = 0, dur = 0.55, size = 16, fill, color = "#ffffff", mono = true, curve = 0, axis = "x", text, ease = "glide", arc = 0, ambient = false, onArrive, r = 3, z = 40, width, fixed = false, path = null }) {
        const arrival = at + dur;
        if (isInstant) {
          if (onArrive) onArrive();
          return arrival;
        }
        const start = path ? path[0] : pointOf(from);
        const end = path ? path[path.length - 1] : pointOf(to);
        const chipWidth = width ?? (text ? Math.max(40, Array.from(text).length * 10 + 22) : size);
        const chipHeight = text ? 28 : size;
        const id = `~chip${transientCount++}`;
        const chipFill = fill ?? (text ? "#202020" : "#00bcff");
        const sprite = {
          ...SPRITE_DEFAULTS, id, isTransient: true, fill: chipFill, r: text ? 14 : Math.max(r, size / 2), w: chipWidth, h: chipHeight, z, fixed,
          x: start[0] - chipWidth / 2, y: start[1] - chipHeight / 2, alpha: 0,
          text: text || "", size: 14, weight: 500, color, mono, elevation: text ? 1 : 0,
        };
        const easing = EASE[ease] || ease;
        addTask(at, () => {
          sprites.set(id, sprite);
          sprite.alpha = 1;
        }, ambient);
        tweens.push({
          target: sprite, to: {}, from: {}, startAt: clock + at, dur, ease: easing, ambient,
          update(t) {
            const point = path ? pointAlong(path, t) : curve ? curvePoint(start, end, curve, axis, t) : [lerp(start[0], end[0], t), lerp(start[1], end[1], t)];
            sprite.x = point[0] - chipWidth / 2;
            sprite.y = point[1] - chipHeight / 2 - Math.sin(t * Math.PI) * arc;
          },
        });
        addTask(arrival, () => {
          sprites.delete(id);
          if (onArrive) onArrive();
        }, ambient);
        return arrival;
      },
      center(id) {
        const sprite = sprites.get(id);
        return [sprite.x + sprite.w / 2, sprite.y + sprite.h / 2];
      },
    };

    /** 양 끝 접선이 axis 방향(x 는 수평, y 는 수직)인 3차 베지어 위의 점입니다. 선 sprite 와 chip 이 같은 곡선을 씁니다. */
    function curvePoint(start, end, curve, axis, t) {
      const isVertical = axis === "y";
      const handle = ((isVertical ? end[1] - start[1] : end[0] - start[0]) * 0.5) * curve;
      const control1 = isVertical ? [start[0], start[1] + handle] : [start[0] + handle, start[1]];
      const control2 = isVertical ? [end[0], end[1] - handle] : [end[0] - handle, end[1]];
      const u = 1 - t;
      return [
        u * u * u * start[0] + 3 * u * u * t * control1[0] + 3 * u * t * t * control2[0] + t * t * t * end[0],
        u * u * u * start[1] + 3 * u * u * t * control1[1] + 3 * u * t * t * control2[1] + t * t * t * end[1],
      ];
    }

    function pointOf(target) {
      if (Array.isArray(target)) return target;
      return scene.center(target);
    }

    function polyLength(points) {
      let total = 0;
      for (let index = 1; index < points.length; index++) total += Math.hypot(points[index][0] - points[index - 1][0], points[index][1] - points[index - 1][1]);
      return total;
    }

    /** 꺾임선에서 startDistance 부터 endDistance 까지 구간의 점들입니다. */
    function slicePoints(points, startDistance, endDistance) {
      const result = [];
      let walked = 0;
      for (let index = 1; index < points.length; index++) {
        const from = points[index - 1];
        const to = points[index];
        const segmentLength = Math.hypot(to[0] - from[0], to[1] - from[1]);
        const segmentStart = walked;
        walked += segmentLength;
        if (segmentLength === 0 || walked < startDistance || segmentStart > endDistance) continue;
        const enterRatio = Math.max(0, (startDistance - segmentStart) / segmentLength);
        const leaveRatio = Math.min(1, (endDistance - segmentStart) / segmentLength);
        if (result.length === 0) result.push([lerp(from[0], to[0], enterRatio), lerp(from[1], to[1], enterRatio)]);
        result.push([lerp(from[0], to[0], leaveRatio), lerp(from[1], to[1], leaveRatio)]);
      }
      return result;
    }

    function pointAlong(points, ratio) {
      const slice = slicePoints(points, 0, polyLength(points) * clamp01(ratio));
      return slice.length > 0 ? slice[slice.length - 1] : points[0];
    }

    function drawSprite(sprite) {
      if (sprite.alpha <= 0.004) return;
      context.save();
      context.globalAlpha = clamp01(sprite.alpha);
      if (sprite.kind === "line") {
        drawLine(sprite);
        context.restore();
        return;
      }
      if (sprite.kind === "dots") {
        drawDots(sprite);
        context.restore();
        return;
      }
      if (sprite.kind === "poly") {
        drawPoly(sprite);
        context.restore();
        return;
      }
      if (sprite.kind === "lock") {
        drawLock(sprite);
        context.restore();
        return;
      }
      if (sprite.kind === "code") {
        themeBypass += 1; // 코드 블록은 원래 어두운 판이라 다크 테마에서도 그대로 씁니다
        drawCode(sprite);
        themeBypass -= 1;
        context.restore();
        return;
      }
      if (sprite.rotation) {
        const centerX = sprite.x + sprite.w / 2;
        const centerY = sprite.y + sprite.h / 2;
        context.translate(centerX, centerY);
        context.rotate(sprite.rotation);
        context.translate(-centerX, -centerY);
      }
      if (sprite.w > 0 && sprite.h > 0 && (sprite.fill || sprite.stroke)) drawBody(sprite);
      if (sprite.text || sprite.sub) drawLabel(sprite);
      context.restore();
    }

    /** 점 수천 개를 스프라이트 없이 그립니다. reveal 이 늘어나면서 점이 차례로 찹니다. */
    function drawDots(sprite) {
      context.fillStyle = sprite.fill;
      const visibleCount = Math.floor(sprite.count * sprite.reveal);
      for (let index = 0; index < visibleCount; index++) {
        const column = index % sprite.columns;
        const row = Math.floor(index / sprite.columns);
        context.fillRect(sprite.x + column * sprite.pitch, sprite.y + row * sprite.pitch, sprite.dot, sprite.dot);
      }
    }

    /** 가로와 세로 선분으로만 이어진 꺾임선입니다. pts 는 [x, y] 배열이고 reveal(0~1)로 그려지는 길이를, trace 로 흐르는 구간을 정합니다. */
    function drawPoly(sprite) {
      const points = sprite.pts;
      if (!points || points.length < 2) return;
      const total = polyLength(points);
      const shown = slicePoints(points, 0, total * clamp01(sprite.reveal));
      if (shown.length < 2) return;
      context.lineJoin = "miter";
      context.strokeStyle = sprite.stroke;
      context.lineWidth = sprite.lw;
      if (sprite.dash) context.setLineDash(sprite.dash);
      strokePath(shown);
      context.setLineDash([]);
      if (sprite.trace >= 0) {
        const traced = slicePoints(points, Math.max(0, (sprite.trace - sprite.traceLength) * total), clamp01(sprite.trace) * total);
        if (traced.length > 1) {
          context.strokeStyle = sprite.traceColor;
          context.lineWidth = sprite.lw + 0.75;
          context.lineCap = "round";
          strokePath(traced);
        }
      }
      if (sprite.head && sprite.reveal >= 0.999) drawHead(sprite, shown[shown.length - 2], shown[shown.length - 1]);
    }

    /** 자물쇠 아이콘입니다. x, y 는 중심, size 는 전체 높이, fill 은 색, text 는 몸통 안 번호(잠그는 순서), open 이면 열린 자물쇠입니다. */
    function drawLock(sprite) {
      const size = sprite.size;
      const color = sprite.fill || "#202020";
      const bodyWidth = size * 0.84;
      const bodyHeight = size * 0.6;
      const bodyTop = sprite.y - bodyHeight / 2 + size * 0.18;
      const shackleRadius = size * 0.27;
      const lift = sprite.open ? size * 0.2 : 0;
      const arcCenterY = bodyTop - shackleRadius * 0.9 - lift;
      context.strokeStyle = color;
      context.lineWidth = Math.max(2, size * 0.12);
      context.lineCap = "butt";
      context.beginPath();
      context.moveTo(sprite.x - shackleRadius, bodyTop - lift);
      context.lineTo(sprite.x - shackleRadius, arcCenterY);
      context.arc(sprite.x, arcCenterY, shackleRadius, Math.PI, 0);
      context.lineTo(sprite.x + shackleRadius, sprite.open ? arcCenterY + size * 0.12 : bodyTop);
      context.stroke();
      context.fillStyle = color;
      context.beginPath();
      context.roundRect(sprite.x - bodyWidth / 2, bodyTop, bodyWidth, bodyHeight, size * 0.12);
      context.fill();
      if (sprite.text) {
        context.fillStyle = "#ffffff";
        context.font = `600 ${size * 0.4}px ${MONO}`;
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillText(sprite.text, sprite.x, bodyTop + bodyHeight / 2 + 1);
      }
    }

    /** 구문 강조된 코드 블록입니다. lines 는 줄마다 [글자, 색] 배열이고, hl 에 줄 번호를 주면 나머지 줄을 흐리게 합니다. */
    function drawCode(sprite) {
      if (sprite.w > 0 && sprite.h > 0 && sprite.fill) drawBody(sprite);
      const lineHeight = sprite.size * 1.55;
      const highlighted = sprite.hl && sprite.hl.length > 0 ? sprite.hl : null;
      const baseAlpha = clamp01(sprite.alpha);
      context.font = `500 ${sprite.size}px ${MONO}`;
      context.textAlign = "left";
      context.textBaseline = "middle";
      (sprite.lines || []).forEach((tokens, lineIndex) => {
        const isLit = !highlighted || highlighted.includes(lineIndex);
        const lineY = sprite.y + sprite.pad + lineHeight * (lineIndex + 0.5);
        let cursorX = sprite.x + sprite.pad;
        context.globalAlpha = baseAlpha * (isLit ? 1 : 0.35);
        if (highlighted && isLit) {
          context.fillStyle = "rgba(255,255,255,0.09)";
          context.fillRect(sprite.x + 6, lineY - lineHeight / 2, sprite.w - 12, lineHeight);
        }
        tokens.forEach(([text, color]) => {
          context.fillStyle = color;
          context.fillText(text, cursorX, lineY);
          cursorX += context.measureText(text).width;
        });
      });
    }

    function drawBody(sprite) {
      const radius = Math.min(sprite.r, sprite.w / 2, sprite.h / 2);
      if (sprite.elevation > 0) drawElevation(sprite, radius);
      context.beginPath();
      context.roundRect(sprite.x, sprite.y, sprite.w, sprite.h, radius);
      if (sprite.fill) {
        context.fillStyle = sprite.fill;
        if (sprite.fillRatio < 1) {
          context.save();
          context.clip();
          context.fillRect(sprite.x, sprite.y, sprite.w * sprite.fillRatio, sprite.h);
          context.restore();
        } else {
          context.fill();
        }
      }
      if (sprite.stroke) {
        context.strokeStyle = sprite.stroke;
        context.lineWidth = sprite.lw;
        if (sprite.dash) context.setLineDash(sprite.dash);
        context.stroke();
        context.setLineDash([]);
      }
    }

    /**
     * jakub.kr 카드의 box-shadow 를 Canvas 로 옮긴 것입니다. 1px 고리(0 0 0 1px, 6%)와 짧은 그림자 두 겹(0 1px 2px -1px 6%, 0 2px 4px 4%)입니다.
     * elevation 2 는 떠 있는 카드용으로 그림자만 두 배로 키웁니다.
     */
    function drawElevation(sprite, radius) {
      const scale = sprite.elevation;
      const layers = [
        { color: "rgba(0,0,0,0.04)", blur: 4 * scale, offsetY: 2 * scale },
        { color: "rgba(0,0,0,0.06)", blur: 2 * scale, offsetY: 1 * scale },
      ];
      layers.forEach((layer) => {
        context.save();
        context.shadowColor = layer.color;
        context.shadowBlur = layer.blur * PIXEL_RATIO;
        context.shadowOffsetY = layer.offsetY * PIXEL_RATIO;
        context.fillStyle = sprite.fill || "#ffffff";
        context.beginPath();
        context.roundRect(sprite.x, sprite.y, sprite.w, sprite.h, radius);
        context.fill();
        context.restore();
      });
      context.save();
      themeBypass += 1;
      context.strokeStyle = isDark ? "rgba(255,255,255,0.14)" : "rgba(0,0,0,0.07)";
      themeBypass -= 1;
      context.lineWidth = 1;
      context.beginPath();
      context.roundRect(sprite.x - 0.5, sprite.y - 0.5, sprite.w + 1, sprite.h + 1, radius + 0.5);
      context.stroke();
      context.restore();
    }

    /** curve 가 0 이 아니면 양 끝 접선이 수평인 3차 베지어로 그립니다. curve 는 0~1, 클수록 꺾임이 부드럽습니다. */
    function linePoints(sprite, sampleCount) {
      if (!sprite.curve) return [[sprite.x, sprite.y], [sprite.x2, sprite.y2]];
      const points = [];
      for (let index = 0; index <= sampleCount; index++) {
        points.push(curvePoint([sprite.x, sprite.y], [sprite.x2, sprite.y2], sprite.curve, sprite.axis, index / sampleCount));
      }
      return points;
    }

    function strokePath(points) {
      context.beginPath();
      context.moveTo(points[0][0], points[0][1]);
      points.slice(1).forEach((point) => context.lineTo(point[0], point[1]));
      context.stroke();
    }

    /** trace(0~1)를 끝으로 하는 traceLength 길이 구간을 강조색으로 덧그립니다. 연결선 위로 무언가 흐르는 것을 보여 줄 때 trace 를 트윈합니다. */
    function drawTrace(sprite, points) {
      const sampleCount = points.length - 1;
      const endIndex = Math.round(clamp01(sprite.trace) * sampleCount);
      const startIndex = Math.max(0, Math.round((sprite.trace - sprite.traceLength) * sampleCount));
      if (endIndex - startIndex < 1) return;
      context.strokeStyle = sprite.traceColor;
      context.lineWidth = sprite.lw + 0.75;
      context.lineCap = "round";
      strokePath(points.slice(startIndex, endIndex + 1));
    }

    function drawLine(sprite) {
      if (sprite.curve || sprite.trace >= 0) {
        const points = linePoints(sprite, sprite.curve ? 64 : 64);
        const resampled = sprite.curve ? points : Array.from({ length: 65 }, (_, index) => [lerp(sprite.x, sprite.x2, index / 64), lerp(sprite.y, sprite.y2, index / 64)]);
        context.strokeStyle = sprite.stroke;
        context.lineWidth = sprite.lw;
        if (sprite.dash) context.setLineDash(sprite.dash);
        strokePath(resampled);
        context.setLineDash([]);
        if (sprite.trace >= 0) drawTrace(sprite, resampled);
        if (sprite.head) drawHead(sprite, resampled[resampled.length - 2], resampled[resampled.length - 1]);
        return;
      }
      context.strokeStyle = sprite.stroke;
      context.lineWidth = sprite.lw;
      if (sprite.dash) context.setLineDash(sprite.dash);
      context.beginPath();
      context.moveTo(sprite.x, sprite.y);
      context.lineTo(sprite.x2, sprite.y2);
      context.stroke();
      context.setLineDash([]);
      if (sprite.head) drawHead(sprite, [sprite.x, sprite.y], [sprite.x2, sprite.y2]);
    }

    function drawHead(sprite, previousPoint, endPoint) {
      const angle = Math.atan2(endPoint[1] - previousPoint[1], endPoint[0] - previousPoint[0]);
      context.fillStyle = sprite.stroke;
      context.beginPath();
      context.moveTo(endPoint[0], endPoint[1]);
      context.lineTo(endPoint[0] - 10 * Math.cos(angle - 0.45), endPoint[1] - 10 * Math.sin(angle - 0.45));
      context.lineTo(endPoint[0] - 10 * Math.cos(angle + 0.45), endPoint[1] - 10 * Math.sin(angle + 0.45));
      context.closePath();
      context.fill();
    }

    function drawLabel(sprite) {
      const titleLines = sprite.text ? String(sprite.text).split("\n") : [];
      const subLines = sprite.sub ? String(sprite.sub).split("\n") : [];
      const titleHeight = sprite.size * 1.28;
      const subHeight = sprite.subSize * 1.36;
      const blockHeight = titleLines.length * titleHeight + subLines.length * subHeight;
      const inset = sprite.w > 0 ? sprite.pad : 0;
      const anchorXByAlign = { left: sprite.x + inset, right: sprite.x + sprite.w - inset, center: sprite.x + sprite.w / 2 };
      const anchorX = anchorXByAlign[sprite.align];
      let cursorY = sprite.y + sprite.h / 2 - blockHeight / 2;
      context.textAlign = sprite.align;
      context.textBaseline = "middle";

      context.font = `${sprite.weight} ${sprite.size}px ${sprite.mono ? MONO : SANS}`;
      context.letterSpacing = `${sprite.tracking}px`;
      context.fillStyle = sprite.color;
      titleLines.forEach((line) => {
        context.fillText(line, anchorX, cursorY + titleHeight / 2);
        cursorY += titleHeight;
      });

      context.letterSpacing = "0px";
      context.font = `500 ${sprite.subSize}px ${SANS}`;
      context.fillStyle = sprite.subColor;
      subLines.forEach((line) => {
        context.fillText(line, anchorX, cursorY + subHeight / 2);
        cursorY += subHeight;
      });
    }

    function render() {
      context.setTransform(PIXEL_RATIO, 0, 0, PIXEL_RATIO, 0, 0);
      // 배경은 칠하지 않고 투명하게 둡니다. 글 배경이 그대로 비칩니다.
      context.clearRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
      const ordered = Array.from(sprites.values()).sort((a, b) => a.z - b.z);

      context.setTransform(PIXEL_RATIO * camera.zoom, 0, 0, PIXEL_RATIO * camera.zoom, -camera.x * camera.zoom * PIXEL_RATIO, -camera.y * camera.zoom * PIXEL_RATIO);
      ordered.filter((sprite) => !sprite.fixed).forEach(drawSprite);

      context.setTransform(PIXEL_RATIO, 0, 0, PIXEL_RATIO, 0, 0);
      ordered.filter((sprite) => sprite.fixed).forEach(drawSprite);
    }

    function advanceClock(delta) {
      clock += delta;

      const dueTasks = tasks.filter((task) => task.at <= clock).sort((a, b) => a.at - b.at);
      tasks = tasks.filter((task) => task.at > clock);
      dueTasks.forEach((task) => task.callback());
      tweens = tweens.filter((tween) => !advanceTween(tween));

      const step = deck.steps[currentStep];
      if (step.tick && !prefersReducedMotion && step.kind !== "statement") step.tick(scene, delta, clock);
    }

  let rafId = 0;
  let isRunning = false;
  let lastFrameAt = 0;
  let isStarted = false;

  /** 키 재생이 끝나면 잠시 멈췄다가 다음 키로 넘어가고, 마지막 키 뒤에는 처음부터 다시 돕니다. */
  let idleSeconds = 0;
  function tickLoop(delta) {
    if (hasPendingWork()) {
      idleSeconds = 0;
      return;
    }
    idleSeconds += delta;
    const isLast = currentStep >= steps.length - 1;
    if (idleSeconds < (isLast ? LOOP_END_HOLD_SECONDS : LOOP_STEP_HOLD_SECONDS)) return;
    idleSeconds = 0;
    if (isLast) restart();
    else advance();
  }

  function frame(now) {
    if (!isRunning) return;
    const delta = Math.min(0.1, (now - lastFrameAt) / 1000);
    lastFrameAt = now;
    advanceClock(delta);
    if (loop && isStarted) tickLoop(delta);
    render();
    rafId = requestAnimationFrame(frame);
  }

  function rebuildUpTo(stepIndex) {
    sprites = new Map();
    tweens = [];
    tasks = [];
    camera = { x: 0, y: 0, zoom: 1 };
    backdrop = { color: "#fcfcfc" };
    world = {};
    stage.classList.remove("is-dark", "is-lower-dark");
    isInstant = true;
    for (let index = 0; index <= stepIndex; index++) steps[index].enter?.(scene);
    isInstant = false;
  }

  function enterStep(stepIndex) {
    currentStep = stepIndex;
    clock = 0;
    isInstant = prefersReducedMotion;
    steps[stepIndex].enter?.(scene);
    isInstant = false;
    if (onStep) onStep(stepIndex);
  }

  /** 앞 장에서 이어받는 도형을 즉시 모드로 깔아 둡니다. 첫 키는 start() 에서 재생합니다. */
  function prepare() {
    rebuildUpTo(firstStep - 1);
    currentStep = firstStep;
    isStarted = false;
    render();
  }

  function start() {
    if (isStarted) return;
    isStarted = true;
    enterStep(firstStep);
  }

  function advance() {
    if (!isStarted) {
      start();
      return;
    }
    if (hasPendingWork()) {
      finishWork();
      return;
    }
    if (currentStep >= steps.length - 1) return;
    dropAmbient();
    enterStep(currentStep + 1);
  }

  function retreat() {
    if (!isStarted || currentStep <= firstStep) return;
    currentStep -= 1;
    clock = 0;
    rebuildUpTo(currentStep);
    if (onStep) onStep(currentStep);
  }

  /** 지금 키를 처음부터 다시 재생합니다. */
  function replay() {
    if (!isStarted) return;
    rebuildUpTo(currentStep - 1);
    enterStep(currentStep);
  }

  /** 장의 첫 키로 돌아가 다시 재생합니다. */
  function restart() {
    rebuildUpTo(firstStep - 1);
    isStarted = true;
    idleSeconds = 0;
    enterStep(firstStep);
  }

  /** 마지막 키까지 즉시 넘겨 정지 화면으로 보여 줍니다. 모션 줄이기 설정에서 씁니다. */
  function showLast() {
    start();
    while (currentStep < steps.length - 1) {
      finishWork();
      dropAmbient();
      enterStep(currentStep + 1);
    }
    finishWork();
  }

  /** 화면 밖에서는 루프를 멈추고 캔버스 메모리도 비웁니다. */
  function setActive(isActive) {
    if (isActive === isRunning) return;
    isRunning = isActive;
    if (isActive) {
      canvas.width = STAGE_WIDTH * PIXEL_RATIO;
      canvas.height = STAGE_HEIGHT * PIXEL_RATIO;
      lastFrameAt = performance.now();
      render();
      rafId = requestAnimationFrame(frame);
    } else {
      cancelAnimationFrame(rafId);
      canvas.width = 1;
      canvas.height = 1;
    }
  }

  function setDark(value) {
    isDark = value;
  }

  function destroy() {
    isRunning = false;
    cancelAnimationFrame(rafId);
  }

  prepare();

  return {
    advance,
    retreat,
    replay,
    restart,
    start,
    showLast,
    setActive,
    setDark,
    destroy,
    finishWork,
    get isStarted() { return isStarted; },
    get currentStep() { return currentStep; },
  };
}
