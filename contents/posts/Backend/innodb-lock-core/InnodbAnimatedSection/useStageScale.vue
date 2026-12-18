<script lang="ts">
import { onBeforeUnmount, onMounted, ref, type Ref } from "vue";
import { STAGE_VIEW } from "./stageView.vue";

/** 프레임 너비에 맞춰 무대 배율을 계산하고, 무대를 잘라 보여 주는 transform 을 만듭니다. */
export function useStageScale(frameRef: Ref<HTMLElement | null>) {
    const scale = ref(0.5);
    let resizeObserver: ResizeObserver | null = null;

    const fitStage = () => {
        const frame = frameRef.value;
        if (frame) scale.value = frame.clientWidth / STAGE_VIEW.w;
    };

    const stageStyle = () => ({
        transform: `translate(${-STAGE_VIEW.x * scale.value}px, ${-STAGE_VIEW.y * scale.value}px) scale(${scale.value})`,
    });

    onMounted(() => {
        const frame = frameRef.value;
        if (!frame) return;
        fitStage();
        resizeObserver = new ResizeObserver(fitStage);
        resizeObserver.observe(frame);
    });

    onBeforeUnmount(() => resizeObserver?.disconnect());

    return { stageStyle };
}

export default {};
</script>
