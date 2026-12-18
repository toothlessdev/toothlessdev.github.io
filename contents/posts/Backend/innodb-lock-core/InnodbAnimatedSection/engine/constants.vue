<script lang="ts">
// @ts-nocheck
/** 무대 크기와 스프라이트 기본값, 트윈 대상 키를 모아 둔 곳입니다. */
export const STAGE_WIDTH = 1600;
export const STAGE_HEIGHT = 900;
export const PIXEL_RATIO = 2;
export const SANS = '"Pretendard Variable", -apple-system, "Apple SD Gothic Neo", sans-serif';
export const MONO = '"JetBrains Mono", ui-monospace, Menlo, monospace';

export const LOOP_STEP_HOLD_SECONDS = 1.6;
export const LOOP_END_HOLD_SECONDS = 3;

export const EASE = {
    glide: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    settle: (t) => 1 - Math.pow(1 - t, 3),
    linear: (t) => t,
    pop: (t) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2),
};

export const NUMERIC_KEYS = [
    "x",
    "y",
    "w",
    "h",
    "x2",
    "y2",
    "r",
    "alpha",
    "lw",
    "rotation",
    "size",
    "subSize",
    "fillRatio",
    "reveal",
    "trace",
    "traceLength",
    "curve",
    "elevation",
];
export const COLOR_KEYS = ["fill", "stroke", "color", "subColor", "traceColor"];

export const SPRITE_DEFAULTS = {
    kind: "rect",
    x: 0,
    y: 0,
    w: 0,
    h: 0,
    x2: 0,
    y2: 0,
    r: 6,
    alpha: 1,
    lw: 1.5,
    rotation: 0,
    z: 0,
    fill: null,
    stroke: null,
    fillRatio: 1,
    color: "#202020",
    subColor: "#6e6f6f",
    size: 22,
    subSize: 16,
    weight: 600,
    tracking: 0,
    elevation: 0,
    curve: 0,
    axis: "x",
    trace: -1,
    traceLength: 0.2,
    traceColor: "#00bcff",
    align: "center",
    mono: false,
    text: "",
    sub: "",
    dash: null,
    head: false,
    fixed: false,
    pad: 16,
    pts: null,
    reveal: 1,
    hl: null,
    lines: null,
    open: false,
};

export default {};
</script>
