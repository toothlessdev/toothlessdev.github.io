<script lang="ts">
// @ts-nocheck
import { clamp01, lerp } from "./color.vue";

/** 양 끝 접선이 axis 방향(x 는 수평, y 는 수직)인 3차 베지어 위의 점입니다. 선 sprite 와 chip 이 같은 곡선을 씁니다. */
export function curvePoint(start, end, curve, axis, t) {
    const isVertical = axis === "y";
    const handle = (isVertical ? end[1] - start[1] : end[0] - start[0]) * 0.5 * curve;
    const control1 = isVertical ? [start[0], start[1] + handle] : [start[0] + handle, start[1]];
    const control2 = isVertical ? [end[0], end[1] - handle] : [end[0] - handle, end[1]];
    const u = 1 - t;
    return [
        u * u * u * start[0] +
            3 * u * u * t * control1[0] +
            3 * u * t * t * control2[0] +
            t * t * t * end[0],
        u * u * u * start[1] +
            3 * u * u * t * control1[1] +
            3 * u * t * t * control2[1] +
            t * t * t * end[1],
    ];
}

export function polyLength(points) {
    let total = 0;
    for (let index = 1; index < points.length; index++)
        total += Math.hypot(
            points[index][0] - points[index - 1][0],
            points[index][1] - points[index - 1][1],
        );
    return total;
}

/** 꺾임선에서 startDistance 부터 endDistance 까지 구간의 점들입니다. */
export function slicePoints(points, startDistance, endDistance) {
    const result = [];
    let walked = 0;
    for (let index = 1; index < points.length; index++) {
        const from = points[index - 1];
        const to = points[index];
        const segmentLength = Math.hypot(to[0] - from[0], to[1] - from[1]);
        const segmentStart = walked;
        walked += segmentLength;
        if (segmentLength === 0 || walked < startDistance || segmentStart > endDistance) continue;
        const enterRatio = Math.max(0, (startDistance - segmentStart) / segmentLength);
        const leaveRatio = Math.min(1, (endDistance - segmentStart) / segmentLength);
        if (result.length === 0)
            result.push([lerp(from[0], to[0], enterRatio), lerp(from[1], to[1], enterRatio)]);
        result.push([lerp(from[0], to[0], leaveRatio), lerp(from[1], to[1], leaveRatio)]);
    }
    return result;
}

export function pointAlong(points, ratio) {
    const slice = slicePoints(points, 0, polyLength(points) * clamp01(ratio));
    return slice.length > 0 ? slice[slice.length - 1] : points[0];
}

export default {};
</script>
