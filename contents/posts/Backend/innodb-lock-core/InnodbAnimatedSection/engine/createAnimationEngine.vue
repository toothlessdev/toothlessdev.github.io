<script lang="ts">
// @ts-nocheck
/**
 * Canvas 스프라이트 애니메이션 엔진입니다. 슬라이드 덱에서 쓰던 엔진을 블로그 컴포넌트용으로 옮겼습니다.
 * 장면 하나는 step 여러 개이고, step.enter(scene) 이 도형을 만들고 트윈을 겁니다.
 * 뒤로 가기는 step 을 처음부터 즉시 모드(isInstant)로 다시 실행해서 되돌립니다.
 *
 * 파일 구성
 *  - constants.ts : 무대 크기, 이징, 스프라이트 기본값
 *  - color.ts     : 색 보간과 다크 테마 색 변환
 *  - theme.ts     : 캔버스 색 속성을 가로채는 다크 테마 컨텍스트
 *  - geometry.ts  : 곡선과 꺾임선 계산
 *  - draw.ts      : 스프라이트 그리기
 *  - timeline.ts  : 트윈과 예약 작업의 시간 진행
 *  - scene.ts     : step.enter 에 넘기는 장면 API
 *  - createAnimationEngine.vue : 재생(키 이동, 반복), 렌더 루프
 */
import {
    LOOP_END_HOLD_SECONDS,
    LOOP_STEP_HOLD_SECONDS,
    PIXEL_RATIO,
    STAGE_HEIGHT,
    STAGE_WIDTH,
} from "./constants.vue";
import { createDrawer } from "./draw.vue";
import { createScene } from "./scene.vue";
import { createThemedContext } from "./theme.vue";
import { createTimeline } from "./timeline.vue";

/**
 * @param {{ canvas: HTMLCanvasElement, stage: HTMLElement, steps: any[], firstStep?: number, onStep?: (index: number) => void, loop?: boolean, dark?: boolean }} options
 */
export function createAnimationEngine({
    canvas,
    stage,
    steps,
    firstStep = 0,
    onStep,
    loop = false,
    dark = false,
}) {
    const themed = createThemedContext(canvas, dark);
    const { context } = themed;
    const { drawSprite } = createDrawer(themed);
    const timeline = createTimeline();
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const state = createSceneState();
    const scene = createScene({ state, timeline, stage });

    let currentStep = 0;
    let rafId = 0;
    let isRunning = false;
    let lastFrameAt = 0;
    let isStarted = false;
    let idleSeconds = 0;

    function createSceneState() {
        return {
            sprites: new Map(),
            camera: { x: 0, y: 0, zoom: 1 },
            backdrop: { color: "#fcfcfc" },
            world: {},
            transientCount: 0,
        };
    }

    function resetSceneState() {
        const fresh = createSceneState();
        state.sprites = fresh.sprites;
        state.camera = fresh.camera;
        state.backdrop = fresh.backdrop;
        state.world = fresh.world;
    }

    function finishWork() {
        timeline.finishWork();
    }

    function dropAmbient() {
        timeline.dropAmbient();
        state.sprites.forEach((sprite, id) => {
            if (sprite.isTransient) state.sprites.delete(id);
        });
    }

    function render() {
        context.setTransform(PIXEL_RATIO, 0, 0, PIXEL_RATIO, 0, 0);
        // 배경은 칠하지 않고 투명하게 둡니다. 글 배경이 그대로 비칩니다.
        context.clearRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
        const ordered = Array.from(state.sprites.values()).sort((a, b) => a.z - b.z);
        const { camera } = state;

        context.setTransform(
            PIXEL_RATIO * camera.zoom,
            0,
            0,
            PIXEL_RATIO * camera.zoom,
            -camera.x * camera.zoom * PIXEL_RATIO,
            -camera.y * camera.zoom * PIXEL_RATIO,
        );
        ordered.filter((sprite) => !sprite.fixed).forEach(drawSprite);

        context.setTransform(PIXEL_RATIO, 0, 0, PIXEL_RATIO, 0, 0);
        ordered.filter((sprite) => sprite.fixed).forEach(drawSprite);
    }

    function advanceClock(delta) {
        timeline.advance(delta);

        const step = steps[currentStep];
        if (step.tick && !prefersReducedMotion && step.kind !== "statement")
            step.tick(scene, delta, timeline.clock);
    }

    /** 키 재생이 끝나면 잠시 멈췄다가 다음 키로 넘어가고, 마지막 키 뒤에는 처음부터 다시 돕니다. */
    function tickLoop(delta) {
        if (timeline.hasPendingWork()) {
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
        resetSceneState();
        timeline.reset();
        stage.classList.remove("is-dark", "is-lower-dark");
        timeline.isInstant = true;
        for (let index = 0; index <= stepIndex; index++) steps[index].enter?.(scene);
        timeline.isInstant = false;
    }

    function enterStep(stepIndex) {
        currentStep = stepIndex;
        timeline.clock = 0;
        timeline.isInstant = prefersReducedMotion;
        steps[stepIndex].enter?.(scene);
        timeline.isInstant = false;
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
        if (timeline.hasPendingWork()) {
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
        timeline.clock = 0;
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
        setDark: themed.setDark,
        destroy,
        finishWork,
        get isStarted() {
            return isStarted;
        },
        get currentStep() {
            return currentStep;
        },
    };
}

export default {};
</script>
