<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from "vue";
import { createDeckEngine } from "./engine";

interface DeckStep {
    chapter?: number;
    enter?: (scene: unknown) => void;
}

const props = withDefaults(
    defineProps<{
        /** 재생할 step 목록. 앞 장에서 이어받는 도형을 깔아 주는 step 도 앞쪽에 포함됩니다. */
        steps: DeckStep[];
        /** steps 중 이 컴포넌트가 직접 재생하는 첫 step 의 위치. 그 앞 step 은 즉시 모드로 깔립니다. */
        firstStep?: number;
    }>(),
    { firstStep: 0 },
);

/** 1600x900 무대 중 그림이 놓이는 영역만 잘라서 보여 줍니다. 제목과 캡션 자리는 글로 채우므로 뺍니다. */
const VIEW = { x: 60, y: 195, w: 1480, h: 610 };

const frameRef = ref<HTMLElement | null>(null);
const stageRef = ref<HTMLElement | null>(null);
const canvasRef = ref<HTMLCanvasElement | null>(null);
const scale = ref(0.5);
const isMounted = ref(false);
const engine = shallowRef<ReturnType<typeof createDeckEngine> | null>(null);

let resizeObserver: ResizeObserver | null = null;
let visibilityObserver: IntersectionObserver | null = null;
let fontsReady: Promise<unknown> = Promise.resolve();
let themeObserver: MutationObserver | null = null;
let generation = 0;

const isDarkTheme = () => document.documentElement.classList.contains("dark");

const stageStyle = () => ({
    transform: `translate(${-VIEW.x * scale.value}px, ${-VIEW.y * scale.value}px) scale(${scale.value})`,
});

const fitStage = () => {
    const frame = frameRef.value;
    if (frame) scale.value = frame.clientWidth / VIEW.w;
};

/** 화면에 들어오면 캔버스를 만들고 반복 재생을 시작합니다. */
const mountScene = async () => {
    if (isMounted.value) return;
    const current = ++generation;
    isMounted.value = true;
    await nextTick();
    await fontsReady;
    const canvas = canvasRef.value;
    const stage = stageRef.value;
    if (current !== generation || !canvas || !stage) return;

    const created = createDeckEngine({
        canvas,
        stage,
        steps: props.steps,
        firstStep: props.firstStep,
        loop: true,
        dark: isDarkTheme(),
    });
    engine.value = created;
    created.setActive(true);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        created.showLast();
    } else {
        created.start();
    }
};

/** 화면에서 멀어지면 캔버스와 엔진을 걷어 내서 메모리를 돌려줍니다. */
const unmountScene = () => {
    generation += 1;
    engine.value?.destroy();
    engine.value = null;
    isMounted.value = false;
};

onMounted(() => {
    const frame = frameRef.value;
    if (!frame) return;

    fitStage();
    resizeObserver = new ResizeObserver(fitStage);
    resizeObserver.observe(frame);

    // 폰트가 늦게 올 때 첫 프레임이 대체 폰트로 그려지는 것을 막습니다. 실패해도 재생은 계속합니다.
    fontsReady = Promise.all([
        document.fonts.load('600 20px "Pretendard Variable"'),
        document.fonts.load('500 20px "JetBrains Mono"'),
    ]).catch(() => null);

    visibilityObserver = new IntersectionObserver(
        (entries) => {
            const isVisible = entries.some((entry) => entry.isIntersecting);
            if (isVisible) mountScene();
            else unmountScene();
        },
        { rootMargin: "200px 0px" },
    );
    visibilityObserver.observe(frame);

    // 테마 토글은 html 의 dark 클래스로 알 수 있습니다
    themeObserver = new MutationObserver(() => engine.value?.setDark(isDarkTheme()));
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
});

onBeforeUnmount(() => {
    generation += 1;
    resizeObserver?.disconnect();
    visibilityObserver?.disconnect();
    themeObserver?.disconnect();
    engine.value?.destroy();
});
</script>

<template>
    <figure class="deck">
        <div ref="frameRef" class="deck-frame" role="img" aria-label="애니메이션 장면">
            <div v-if="isMounted" ref="stageRef" class="stage" :style="stageStyle()">
                <canvas ref="canvasRef" class="world" aria-hidden="true" />
            </div>
        </div>
    </figure>
</template>

<style scoped>
.deck {
    margin: 24px 0;
}

.deck-frame {
    position: relative;
    width: 100%;
    aspect-ratio: 1480 / 610;
    overflow: hidden;
    background: transparent;
    user-select: none;
    pointer-events: none;
}

.stage {
    position: absolute;
    left: 0;
    top: 0;
    width: 1600px;
    height: 900px;
    transform-origin: 0 0;
    background: transparent;
    -webkit-font-smoothing: antialiased;
}

.world {
    position: absolute;
    left: 0;
    top: 0;
    width: 1600px;
    height: 900px;
}
</style>
