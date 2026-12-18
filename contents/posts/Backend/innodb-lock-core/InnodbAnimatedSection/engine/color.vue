<script lang="ts">
// @ts-nocheck
/** 색 보간과 다크 테마용 색 변환입니다. */
export const lerp = (from, to, t) => from + (to - from) * t;
export const clamp01 = (value) => Math.max(0, Math.min(1, value));

function toRgb(color) {
    if (!color) return null;
    const hex = color.replace("#", "");
    return [
        parseInt(hex.slice(0, 2), 16),
        parseInt(hex.slice(2, 4), 16),
        parseInt(hex.slice(4, 6), 16),
    ];
}

export function mixColor(from, to, t) {
    const fromRgb = toRgb(from);
    const toRgbValue = toRgb(to);
    if (!fromRgb || !toRgbValue) return t < 0.5 ? from : to;
    const channels = fromRgb.map((channel, index) =>
        Math.round(lerp(channel, toRgbValue[index], t)),
    );
    return `#${channels.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}

/* ---------- 다크 테마 색 변환 ----------
 * 장면 코드는 밝은 배경 기준 색(hex)으로 짜여 있습니다. 다크 테마에서는 그릴 때 색을 명도 반전해서 씁니다.
 * 중간 명도의 채도 높은 색(강조색)은 그대로 두고, 검은 반투명(그림자)은 건드리지 않습니다. */
function parseColor(color) {
    const hex = /^#([0-9a-f]{3,8})$/i.exec(color);
    if (hex) {
        let digits = hex[1];
        if (digits.length === 3 || digits.length === 4)
            digits = Array.from(digits)
                .map((d) => d + d)
                .join("");
        if (digits.length !== 6 && digits.length !== 8) return null;
        const value = (index) => parseInt(digits.slice(index, index + 2), 16);
        return [value(0), value(2), value(4), digits.length === 8 ? value(6) / 255 : 1];
    }
    const rgba = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(color);
    if (rgba)
        return [
            Number(rgba[1]),
            Number(rgba[2]),
            Number(rgba[3]),
            rgba[4] === undefined ? 1 : Number(rgba[4]),
        ];
    return null;
}

function rgbToHsl(r, g, b) {
    r /= 255;
    g /= 255;
    b /= 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    if (max === min) return [0, 0, l];
    const d = max - min;
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    let h;
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    return [h / 6, s, l];
}

function hslToRgb(h, s, l) {
    if (s === 0) return [l * 255, l * 255, l * 255];
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const channel = (t) => {
        if (t < 0) t += 1;
        if (t > 1) t -= 1;
        if (t < 1 / 6) return p + (q - p) * 6 * t;
        if (t < 1 / 2) return q;
        if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
        return p;
    };
    return [channel(h + 1 / 3) * 255, channel(h) * 255, channel(h - 1 / 3) * 255];
}

const darkColorCache = new Map();
export function toDarkColor(color) {
    if (darkColorCache.has(color)) return darkColorCache.get(color);
    let result = color;
    const parsed = parseColor(color.trim());
    if (parsed) {
        const [r, g, b, a] = parsed;
        const [h, s, l] = rgbToHsl(r, g, b);
        const isShadow = a < 1 && l < 0.15;
        const isAccent = s >= 0.5 && l >= 0.4 && l <= 0.62;
        if (!isShadow && !isAccent) {
            const [nr, ng, nb] = hslToRgb(h, s, 0.09 + 0.86 * (1 - l));
            result = `rgba(${Math.round(nr)},${Math.round(ng)},${Math.round(nb)},${a})`;
        }
    }
    darkColorCache.set(color, result);
    return result;
}

export default {};
</script>
