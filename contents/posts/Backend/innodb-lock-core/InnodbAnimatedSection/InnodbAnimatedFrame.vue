<script setup lang="ts">
import InnodbAnimatedSection from "./InnodbAnimatedSection.vue";
import { stepsForChapter } from "../InnodbChapters.vue";

const props = defineProps<{ chapter: number }>();

const { steps, firstStep } = stepsForChapter(props.chapter);
</script>

<template>
    <InnodbAnimatedSection :steps="steps" :first-step="firstStep" />
</template>
