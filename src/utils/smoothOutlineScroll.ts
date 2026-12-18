const SCROLL_END_FALLBACK_MS = 1200;

export function enableSmoothOutlineScroll() {
    let restoreTimer: number | undefined;

    function restoreScrollBehavior() {
        window.clearTimeout(restoreTimer);
        document.documentElement.style.scrollBehavior = "";
    }

    document.addEventListener("click", (event) => {
        const outlineLink = (event.target as Element | null)?.closest?.("a.outline-link");
        if (!outlineLink) return;
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

        document.documentElement.style.scrollBehavior = "smooth";

        window.clearTimeout(restoreTimer);
        window.addEventListener("scrollend", restoreScrollBehavior, { once: true });
        restoreTimer = window.setTimeout(restoreScrollBehavior, SCROLL_END_FALLBACK_MS);
    });
}
