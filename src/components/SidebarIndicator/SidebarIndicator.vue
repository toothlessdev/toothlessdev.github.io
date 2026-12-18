<template>
    <span ref="indicatorRef" class="sidebar-indicator" aria-hidden="true" />
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute } from "vitepress";

const indicatorRef = ref<HTMLElement>();
const route = useRoute();
let hasBeenPlaced = false;

function findCurrentItem(nav: HTMLElement): HTMLElement | null {
    for (const marked of nav.querySelectorAll("[data-current-category]")) {
        marked.removeAttribute("data-current-category");
    }

    const activeItem = nav.querySelector<HTMLElement>(".VPSidebarItem.is-active > .item");
    if (activeItem) return activeItem;

    const categoryFolder = route.path.split("/")[2];
    if (!categoryFolder) return null;

    const categoryLink = nav.querySelector<HTMLElement>(
        `a.link[href$="/posts/${categoryFolder}/"]`,
    );
    const categoryItem = categoryLink?.closest<HTMLElement>(".VPSidebarItem");
    categoryItem?.setAttribute("data-current-category", "");
    return categoryLink?.closest<HTMLElement>(".item") ?? null;
}

function moveToActiveItem({ shouldAnimate }: { shouldAnimate: boolean }) {
    const indicator = indicatorRef.value;
    const nav = indicator?.parentElement;
    if (!indicator || !nav) return;
    const activeItem = findCurrentItem(nav);

    if (!activeItem) {
        indicator.style.opacity = "0";
        hasBeenPlaced = false;
        return;
    }

    const offsetTop = activeItem.getBoundingClientRect().top - nav.getBoundingClientRect().top;
    const animate = shouldAnimate && hasBeenPlaced;

    if (!animate) indicator.style.transition = "none";
    indicator.style.opacity = "1";
    indicator.style.height = `${activeItem.offsetHeight}px`;
    indicator.style.transform = `translateY(${offsetTop}px)`;
    if (!animate) {
        void indicator.offsetHeight;
        indicator.style.transition = "";
    }

    hasBeenPlaced = true;
}

const placeWithoutAnimation = () => moveToActiveItem({ shouldAnimate: false });

onMounted(() => {
    nextTick(placeWithoutAnimation);
    window.addEventListener("resize", placeWithoutAnimation);
});

onBeforeUnmount(() => {
    window.removeEventListener("resize", placeWithoutAnimation);
});

watch(
    () => route.path,
    () => nextTick(() => requestAnimationFrame(() => moveToActiveItem({ shouldAnimate: true }))),
);
</script>
