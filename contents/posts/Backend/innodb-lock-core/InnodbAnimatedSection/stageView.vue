<script lang="ts">
/** 1600x900 무대 중 그림이 놓이는 영역만 잘라서 보여 줍니다. 제목과 캡션 자리는 글로 채우므로 뺍니다. */
export const STAGE_VIEW = { x: 60, y: 195, w: 1480, h: 610 };

export interface AnimatedStep {
    chapter?: number;
    enter?: (scene: unknown) => void;
}

export default {};
</script>
