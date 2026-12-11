<script setup lang="ts">
import DeckStage from "@/components/DeckStage/DeckStage.vue";
import { stepsForChapter } from "./chapters";

const props = defineProps<{ chapter: number }>();

const { steps, firstStep } = stepsForChapter(props.chapter);
</script>

<template>
    <DeckStage :steps="steps" :first-step="firstStep" />
</template>
