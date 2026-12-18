<script lang="ts">
// @ts-nocheck
/**
 * 장(chapter) 번호로 재생할 step 목록을 돌려줍니다.
 * 앞 장에서 도형을 이어받는 장(keep 이 비어 있지 않은 장)은 keep 이 빈 장까지 거슬러 올라가서
 * 그 장들의 step 을 즉시 모드로 먼저 깔고 나서 자기 장을 재생합니다.
 */
import { DECK_STEPS, CHAPTER_KEEP } from "./InnodbShared.vue";
import "./InnodbPart01.vue";
import "./InnodbPart02.vue";
import "./InnodbPart03.vue";
import "./InnodbPart04.vue";
import "./InnodbPart05.vue";
import "./InnodbPart06.vue";
import "./InnodbPart07.vue";
import "./InnodbPart08.vue";

export const CHAPTER_TOTAL = Math.max(...DECK_STEPS.map((step) => step.chapter));

export function stepsForChapter(chapter) {
  let startChapter = chapter;
  // 합쳐서 번호가 비어 있는 장(예: 23)은 건너뛰고 이어서 거슬러 올라갑니다.
  while (startChapter > 1 && (CHAPTER_KEEP[startChapter] === undefined || CHAPTER_KEEP[startChapter].length > 0)) startChapter -= 1;
  const from = DECK_STEPS.findIndex((step) => step.chapter === startChapter);
  const first = DECK_STEPS.findIndex((step) => step.chapter === chapter);
  const last = DECK_STEPS.map((step) => step.chapter).lastIndexOf(chapter);
  if (first < 0) throw new Error(`chapter ${chapter} not found`);
  return { steps: DECK_STEPS.slice(from, last + 1), firstStep: first - from };
}

export default {};
</script>
