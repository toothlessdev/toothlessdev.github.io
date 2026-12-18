<script lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, shallowRef, type Ref } from "vue";
import { createAnimationEngine } from "./engine/createAnimationEngine.vue";
import type { AnimatedStep } from "./stageView.vue";

interface SceneEngineOptions {
    frameRef: Ref<HTMLElement | null>;
    stageRef: Ref<HTMLElement | null>;
    canvasRef: Ref<HTMLCanvasElement | null>;
    steps: AnimatedStep[];
    firstStep: number;
}

const isDarkTheme = () => document.documentElement.classList.contains("dark");

/**
 * 화면에 들어오면 캔버스를 만들고 반복 재생을 시작하고, 멀어지면 엔진과 캔버스를 걷어 냅니다.
 * 폰트가 늦게 올 때 첫 프레임이 대체 폰트로 그려지는 것과, 테마 토글도 여기서 다룹니다.
 */
export function useSceneEngine({
    frameRef,
    stageRef,
    canvasRef,
    steps,
    firstStep,
}: SceneEngineOptions) {
    const isMounted = ref(false);
    const engine = shallowRef<ReturnType<typeof createAnimationEngine> | null>(null);

    let visibilityObserver: IntersectionObserver | null = null;
    let themeObserver: MutationObserver | null = null;
    let fontsReady: Promise<unknown> = Promise.resolve();
    let generation = 0;

    const mountScene = async () => {
        if (isMounted.value) return;
        const current = ++generation;
        isMounted.value = true;
        await nextTick();
        await fontsReady;
        const canvas = canvasRef.value;
        const stage = stageRef.value;
        if (current !== generation || !canvas || !stage) return;

        const created = createAnimationEngine({
            canvas,
            stage,
            steps,
            firstStep,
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

        // 실패해도 재생은 계속합니다.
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
        themeObserver.observe(document.documentElement, {
            attributes: true,
            attributeFilter: ["class"],
        });
    });

    onBeforeUnmount(() => {
        generation += 1;
        visibilityObserver?.disconnect();
        themeObserver?.disconnect();
        engine.value?.destroy();
    });

    return { isMounted };
}

export default {};
</script>
