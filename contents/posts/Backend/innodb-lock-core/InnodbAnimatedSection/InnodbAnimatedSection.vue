<script setup lang="ts">
import { ref } from "vue";
import type { AnimatedStep } from "./stageView.vue";
import { useSceneEngine } from "./useSceneEngine.vue";
import { useStageScale } from "./useStageScale.vue";

const props = withDefaults(
    defineProps<{
        /** 재생할 step 목록. 앞 장에서 이어받는 도형을 깔아 주는 step 도 앞쪽에 포함됩니다. */
        steps: AnimatedStep[];
        /** steps 중 이 컴포넌트가 직접 재생하는 첫 step 의 위치. 그 앞 step 은 즉시 모드로 깔립니다. */
        firstStep?: number;
    }>(),
    { firstStep: 0 },
);

const frameRef = ref<HTMLElement | null>(null);
const stageRef = ref<HTMLElement | null>(null);
const canvasRef = ref<HTMLCanvasElement | null>(null);

const { stageStyle } = useStageScale(frameRef);
const { isMounted } = useSceneEngine({
    frameRef,
    stageRef,
    canvasRef,
    steps: props.steps,
    firstStep: props.firstStep,
});
</script>

<template>
    <figure class="animated-section">
        <div ref="frameRef" class="animated-frame" role="img" aria-label="애니메이션 장면">
            <div v-if="isMounted" ref="stageRef" class="stage" :style="stageStyle()">
                <canvas ref="canvasRef" class="world" aria-hidden="true" />
            </div>
        </div>
    </figure>
</template>

<style scoped>
.animated-section {
    margin: 24px 0;
}

.animated-frame {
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
