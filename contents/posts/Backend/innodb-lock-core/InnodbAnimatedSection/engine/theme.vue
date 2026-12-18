<script lang="ts">
// @ts-nocheck
import { toDarkColor } from "./color.vue";

/**
 * 2D 컨텍스트의 색 속성을 가로채서 다크 테마일 때 색을 변환합니다.
 * bypass 안에서는 변환하지 않고 원래 색을 씁니다.
 */
export function createThemedContext(canvas, dark) {
    const context = canvas.getContext("2d");
    let isDark = dark;
    let bypassDepth = 0;

    function themed(color) {
        return isDark && bypassDepth === 0 && typeof color === "string"
            ? toDarkColor(color)
            : color;
    }

    // 색을 설정하는 세 속성을 가로채서 다크 테마일 때 변환합니다.
    if (typeof CanvasRenderingContext2D !== "undefined") {
        ["fillStyle", "strokeStyle", "shadowColor"].forEach((property) => {
            const descriptor = Object.getOwnPropertyDescriptor(
                CanvasRenderingContext2D.prototype,
                property,
            );
            if (!descriptor) return;
            Object.defineProperty(context, property, {
                configurable: true,
                get() {
                    return descriptor.get.call(context);
                },
                set(value) {
                    descriptor.set.call(context, themed(value));
                },
            });
        });
    }

    return {
        context,
        get isDark() {
            return isDark;
        },
        setDark(value) {
            isDark = value;
        },
        bypass(callback) {
            bypassDepth += 1;
            try {
                callback();
            } finally {
                bypassDepth -= 1;
            }
        },
    };
}

export default {};
</script>
