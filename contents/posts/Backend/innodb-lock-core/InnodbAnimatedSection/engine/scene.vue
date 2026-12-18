<script lang="ts">
// @ts-nocheck
import { lerp } from "./color.vue";
import { COLOR_KEYS, EASE, NUMERIC_KEYS, SPRITE_DEFAULTS } from "./constants.vue";
import { curvePoint, pointAlong, polyLength } from "./geometry.vue";

/**
 * step.enter(scene) 에 넘기는 장면 API 입니다. 도형을 만들고 지우고, 트윈과 칩을 겁니다.
 * state 는 도형, 카메라, 배경 같은 장면 상태이고 timeline 은 시간 진행을 맡습니다.
 */
export function createScene({ state, timeline, stage }) {
    function upsert(id, props, options = {}) {
        const existing = state.sprites.get(id);
        if (existing) {
            applyProps(existing, props, options);
            return existing;
        }

        const sprite = { ...SPRITE_DEFAULTS, ...props, id };
        const targetAlpha = props.alpha ?? 1;
        const origin =
            typeof options.from === "string" ? state.sprites.get(options.from) : options.from;
        if (origin) {
            ["x", "y", "w", "h", "r"].forEach((key) => {
                if (origin[key] !== undefined) sprite[key] = origin[key];
            });
            if (origin.fill) sprite.fill = origin.fill;
        }
        sprite.alpha = options.noFade ? targetAlpha : 0;
        state.sprites.set(id, sprite);
        applyProps(sprite, { ...props, alpha: targetAlpha }, options);
        return sprite;
    }

    function applyProps(sprite, props, options) {
        const animated = {};
        const immediate = {};
        Object.entries(props).forEach(([key, value]) => {
            const isAnimated =
                NUMERIC_KEYS.includes(key) || (COLOR_KEYS.includes(key) && value && sprite[key]);
            if (isAnimated) animated[key] = value;
            else immediate[key] = value;
        });
        if (Object.keys(immediate).length > 0) {
            if (options.delay && !timeline.isInstant)
                timeline.addTask(
                    options.delay,
                    () => Object.assign(sprite, immediate),
                    options.ambient,
                );
            else Object.assign(sprite, immediate);
        }
        if (Object.keys(animated).length > 0) timeline.addTween(sprite, animated, options);
    }

    const scene = {
        get instant() {
            return timeline.isInstant;
        },
        get world() {
            return state.world;
        },
        get clock() {
            return timeline.clock;
        },
        box: (id, props, options) => upsert(id, props, options),
        line: (id, props, options) =>
            upsert(id, { kind: "line", stroke: "#d4d4d4", ...props }, options),
        text: (id, props, options) => upsert(id, { align: "left", size: 24, ...props }, options),
        get: (id) => state.sprites.get(id),
        set(id, props) {
            const sprite = state.sprites.get(id);
            if (sprite) Object.assign(sprite, props);
        },
        tween: (target, to, options) => timeline.addTween(target, to, options),
        after: (delay, callback, options = {}) =>
            timeline.addTask(delay, callback, options.ambient),
        camera: (to, options) => timeline.addTween(state.camera, to, { dur: 1.2, ...options }),
        background: (color, options) =>
            timeline.addTween(state.backdrop, { color }, { dur: 0.5, ...options }),
        dark(isDark) {
            stage.classList.toggle("is-dark", isDark);
        },
        /** 제목은 밝은 배경에, 캡션은 어두운 배경에 걸리는 화면에서 씁니다. */
        lowerDark(isLowerDark) {
            stage.classList.toggle("is-lower-dark", isLowerDark);
        },
        hide(pattern, options = {}) {
            const matches = (id) =>
                pattern.endsWith("*") ? id.startsWith(pattern.slice(0, -1)) : id === pattern;
            const dur = options.dur ?? 0.4;
            Array.from(state.sprites.keys())
                .filter(matches)
                .forEach((id) => {
                    const sprite = state.sprites.get(id);
                    timeline.addTween(sprite, { alpha: 0 }, { ...options, dur });
                    timeline.addTask(
                        (options.delay || 0) + dur,
                        () => state.sprites.delete(id),
                        options.ambient,
                    );
                });
        },
        ids: () => Array.from(state.sprites.keys()),
        pathLength: (points) => polyLength(points),
        /** keep 패턴에 안 걸리는 도형을 모두 지웁니다. 장이 바뀔 때 앞 장 도형을 치우는 데 씁니다. 패턴은 hide 와 같습니다. */
        clear(keep = [], options = {}) {
            const isKept = (id) =>
                keep.some((pattern) =>
                    pattern.endsWith("*") ? id.startsWith(pattern.slice(0, -1)) : id === pattern,
                );
            const dur = options.dur ?? 0.4;
            Array.from(state.sprites.keys())
                .filter((id) => !isKept(id))
                .forEach((id) => {
                    const sprite = state.sprites.get(id);
                    timeline.addTween(sprite, { alpha: 0 }, { ...options, dur });
                    timeline.addTask(
                        (options.delay || 0) + dur,
                        () => state.sprites.delete(id),
                        options.ambient,
                    );
                });
        },
        /** 조각 하나를 날립니다. 도착 시각을 돌려줘 다음 연출을 이어 붙입니다. path 에 꺾임선 점 배열을 주면 그 선을 따라 갑니다. */
        chip({
            from,
            to,
            at = 0,
            dur = 0.55,
            size = 16,
            fill,
            color = "#ffffff",
            mono = true,
            curve = 0,
            axis = "x",
            text,
            ease = "glide",
            arc = 0,
            ambient = false,
            onArrive,
            r = 3,
            z = 40,
            width,
            fixed = false,
            path = null,
        }) {
            const arrival = at + dur;
            if (timeline.isInstant) {
                if (onArrive) onArrive();
                return arrival;
            }
            const start = path ? path[0] : pointOf(from);
            const end = path ? path[path.length - 1] : pointOf(to);
            const chipWidth =
                width ?? (text ? Math.max(40, Array.from(text).length * 10 + 22) : size);
            const chipHeight = text ? 28 : size;
            const id = `~chip${state.transientCount++}`;
            const chipFill = fill ?? (text ? "#202020" : "#00bcff");
            const sprite = {
                ...SPRITE_DEFAULTS,
                id,
                isTransient: true,
                fill: chipFill,
                r: text ? 14 : Math.max(r, size / 2),
                w: chipWidth,
                h: chipHeight,
                z,
                fixed,
                x: start[0] - chipWidth / 2,
                y: start[1] - chipHeight / 2,
                alpha: 0,
                text: text || "",
                size: 14,
                weight: 500,
                color,
                mono,
                elevation: text ? 1 : 0,
            };
            const easing = EASE[ease] || ease;
            timeline.addTask(
                at,
                () => {
                    state.sprites.set(id, sprite);
                    sprite.alpha = 1;
                },
                ambient,
            );
            timeline.pushTween({
                target: sprite,
                to: {},
                from: {},
                startAt: timeline.clock + at,
                dur,
                ease: easing,
                ambient,
                update(t) {
                    const point = path
                        ? pointAlong(path, t)
                        : curve
                          ? curvePoint(start, end, curve, axis, t)
                          : [lerp(start[0], end[0], t), lerp(start[1], end[1], t)];
                    sprite.x = point[0] - chipWidth / 2;
                    sprite.y = point[1] - chipHeight / 2 - Math.sin(t * Math.PI) * arc;
                },
            });
            timeline.addTask(
                arrival,
                () => {
                    state.sprites.delete(id);
                    if (onArrive) onArrive();
                },
                ambient,
            );
            return arrival;
        },
        center(id) {
            const sprite = state.sprites.get(id);
            return [sprite.x + sprite.w / 2, sprite.y + sprite.h / 2];
        },
    };

    function pointOf(target) {
        if (Array.isArray(target)) return target;
        return scene.center(target);
    }

    return scene;
}

export default {};
</script>
