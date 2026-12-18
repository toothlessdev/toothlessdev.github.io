<script lang="ts">
// @ts-nocheck
import { MONO, PIXEL_RATIO, SANS } from "./constants.vue";
import { clamp01, lerp } from "./color.vue";
import { curvePoint, polyLength, slicePoints } from "./geometry.vue";

/** 스프라이트 하나를 캔버스에 그리는 함수들입니다. */
export function createDrawer(themed) {
    const { context } = themed;

    function drawSprite(sprite) {
        if (sprite.alpha <= 0.004) return;
        context.save();
        context.globalAlpha = clamp01(sprite.alpha);
        if (sprite.kind === "line") {
            drawLine(sprite);
            context.restore();
            return;
        }
        if (sprite.kind === "dots") {
            drawDots(sprite);
            context.restore();
            return;
        }
        if (sprite.kind === "poly") {
            drawPoly(sprite);
            context.restore();
            return;
        }
        if (sprite.kind === "lock") {
            drawLock(sprite);
            context.restore();
            return;
        }
        if (sprite.kind === "code") {
            // 코드 블록은 원래 어두운 판이라 다크 테마에서도 그대로 씁니다
            themed.bypass(() => drawCode(sprite));
            context.restore();
            return;
        }
        if (sprite.rotation) {
            const centerX = sprite.x + sprite.w / 2;
            const centerY = sprite.y + sprite.h / 2;
            context.translate(centerX, centerY);
            context.rotate(sprite.rotation);
            context.translate(-centerX, -centerY);
        }
        if (sprite.w > 0 && sprite.h > 0 && (sprite.fill || sprite.stroke)) drawBody(sprite);
        if (sprite.text || sprite.sub) drawLabel(sprite);
        context.restore();
    }

    /** 점 수천 개를 스프라이트 없이 그립니다. reveal 이 늘어나면서 점이 차례로 찹니다. */
    function drawDots(sprite) {
        context.fillStyle = sprite.fill;
        const visibleCount = Math.floor(sprite.count * sprite.reveal);
        for (let index = 0; index < visibleCount; index++) {
            const column = index % sprite.columns;
            const row = Math.floor(index / sprite.columns);
            context.fillRect(
                sprite.x + column * sprite.pitch,
                sprite.y + row * sprite.pitch,
                sprite.dot,
                sprite.dot,
            );
        }
    }

    /** 가로와 세로 선분으로만 이어진 꺾임선입니다. pts 는 [x, y] 배열이고 reveal(0~1)로 그려지는 길이를, trace 로 흐르는 구간을 정합니다. */
    function drawPoly(sprite) {
        const points = sprite.pts;
        if (!points || points.length < 2) return;
        const total = polyLength(points);
        const shown = slicePoints(points, 0, total * clamp01(sprite.reveal));
        if (shown.length < 2) return;
        context.lineJoin = "miter";
        context.strokeStyle = sprite.stroke;
        context.lineWidth = sprite.lw;
        if (sprite.dash) context.setLineDash(sprite.dash);
        strokePath(shown);
        context.setLineDash([]);
        if (sprite.trace >= 0) {
            const traced = slicePoints(
                points,
                Math.max(0, (sprite.trace - sprite.traceLength) * total),
                clamp01(sprite.trace) * total,
            );
            if (traced.length > 1) {
                context.strokeStyle = sprite.traceColor;
                context.lineWidth = sprite.lw + 0.75;
                context.lineCap = "round";
                strokePath(traced);
            }
        }
        if (sprite.head && sprite.reveal >= 0.999)
            drawHead(sprite, shown[shown.length - 2], shown[shown.length - 1]);
    }

    /** 자물쇠 아이콘입니다. x, y 는 중심, size 는 전체 높이, fill 은 색, text 는 몸통 안 번호(잠그는 순서), open 이면 열린 자물쇠입니다. */
    function drawLock(sprite) {
        const size = sprite.size;
        const color = sprite.fill || "#202020";
        const bodyWidth = size * 0.84;
        const bodyHeight = size * 0.6;
        const bodyTop = sprite.y - bodyHeight / 2 + size * 0.18;
        const shackleRadius = size * 0.27;
        const lift = sprite.open ? size * 0.2 : 0;
        const arcCenterY = bodyTop - shackleRadius * 0.9 - lift;
        context.strokeStyle = color;
        context.lineWidth = Math.max(2, size * 0.12);
        context.lineCap = "butt";
        context.beginPath();
        context.moveTo(sprite.x - shackleRadius, bodyTop - lift);
        context.lineTo(sprite.x - shackleRadius, arcCenterY);
        context.arc(sprite.x, arcCenterY, shackleRadius, Math.PI, 0);
        context.lineTo(sprite.x + shackleRadius, sprite.open ? arcCenterY + size * 0.12 : bodyTop);
        context.stroke();
        context.fillStyle = color;
        context.beginPath();
        context.roundRect(sprite.x - bodyWidth / 2, bodyTop, bodyWidth, bodyHeight, size * 0.12);
        context.fill();
        if (sprite.text) {
            context.fillStyle = "#ffffff";
            context.font = `600 ${size * 0.4}px ${MONO}`;
            context.textAlign = "center";
            context.textBaseline = "middle";
            context.fillText(sprite.text, sprite.x, bodyTop + bodyHeight / 2 + 1);
        }
    }

    /** 구문 강조된 코드 블록입니다. lines 는 줄마다 [글자, 색] 배열이고, hl 에 줄 번호를 주면 나머지 줄을 흐리게 합니다. */
    function drawCode(sprite) {
        if (sprite.w > 0 && sprite.h > 0 && sprite.fill) drawBody(sprite);
        const lineHeight = sprite.size * 1.55;
        const highlighted = sprite.hl && sprite.hl.length > 0 ? sprite.hl : null;
        const baseAlpha = clamp01(sprite.alpha);
        context.font = `500 ${sprite.size}px ${MONO}`;
        context.textAlign = "left";
        context.textBaseline = "middle";
        (sprite.lines || []).forEach((tokens, lineIndex) => {
            const isLit = !highlighted || highlighted.includes(lineIndex);
            const lineY = sprite.y + sprite.pad + lineHeight * (lineIndex + 0.5);
            let cursorX = sprite.x + sprite.pad;
            context.globalAlpha = baseAlpha * (isLit ? 1 : 0.35);
            if (highlighted && isLit) {
                context.fillStyle = "rgba(255,255,255,0.09)";
                context.fillRect(sprite.x + 6, lineY - lineHeight / 2, sprite.w - 12, lineHeight);
            }
            tokens.forEach(([text, color]) => {
                context.fillStyle = color;
                context.fillText(text, cursorX, lineY);
                cursorX += context.measureText(text).width;
            });
        });
    }

    function drawBody(sprite) {
        const radius = Math.min(sprite.r, sprite.w / 2, sprite.h / 2);
        if (sprite.elevation > 0) drawElevation(sprite, radius);
        context.beginPath();
        context.roundRect(sprite.x, sprite.y, sprite.w, sprite.h, radius);
        if (sprite.fill) {
            context.fillStyle = sprite.fill;
            if (sprite.fillRatio < 1) {
                context.save();
                context.clip();
                context.fillRect(sprite.x, sprite.y, sprite.w * sprite.fillRatio, sprite.h);
                context.restore();
            } else {
                context.fill();
            }
        }
        if (sprite.stroke) {
            context.strokeStyle = sprite.stroke;
            context.lineWidth = sprite.lw;
            if (sprite.dash) context.setLineDash(sprite.dash);
            context.stroke();
            context.setLineDash([]);
        }
    }

    /**
     * jakub.kr 카드의 box-shadow 를 Canvas 로 옮긴 것입니다. 1px 고리(0 0 0 1px, 6%)와 짧은 그림자 두 겹(0 1px 2px -1px 6%, 0 2px 4px 4%)입니다.
     * elevation 2 는 떠 있는 카드용으로 그림자만 두 배로 키웁니다.
     */
    function drawElevation(sprite, radius) {
        const scale = sprite.elevation;
        const layers = [
            { color: "rgba(0,0,0,0.04)", blur: 4 * scale, offsetY: 2 * scale },
            { color: "rgba(0,0,0,0.06)", blur: 2 * scale, offsetY: 1 * scale },
        ];
        layers.forEach((layer) => {
            context.save();
            context.shadowColor = layer.color;
            context.shadowBlur = layer.blur * PIXEL_RATIO;
            context.shadowOffsetY = layer.offsetY * PIXEL_RATIO;
            context.fillStyle = sprite.fill || "#ffffff";
            context.beginPath();
            context.roundRect(sprite.x, sprite.y, sprite.w, sprite.h, radius);
            context.fill();
            context.restore();
        });
        context.save();
        themed.bypass(() => {
            context.strokeStyle = themed.isDark ? "rgba(255,255,255,0.14)" : "rgba(0,0,0,0.07)";
        });
        context.lineWidth = 1;
        context.beginPath();
        context.roundRect(sprite.x - 0.5, sprite.y - 0.5, sprite.w + 1, sprite.h + 1, radius + 0.5);
        context.stroke();
        context.restore();
    }

    /** curve 가 0 이 아니면 양 끝 접선이 수평인 3차 베지어로 그립니다. curve 는 0~1, 클수록 꺾임이 부드럽습니다. */
    function linePoints(sprite, sampleCount) {
        if (!sprite.curve)
            return [
                [sprite.x, sprite.y],
                [sprite.x2, sprite.y2],
            ];
        const points = [];
        for (let index = 0; index <= sampleCount; index++) {
            points.push(
                curvePoint(
                    [sprite.x, sprite.y],
                    [sprite.x2, sprite.y2],
                    sprite.curve,
                    sprite.axis,
                    index / sampleCount,
                ),
            );
        }
        return points;
    }

    function strokePath(points) {
        context.beginPath();
        context.moveTo(points[0][0], points[0][1]);
        points.slice(1).forEach((point) => context.lineTo(point[0], point[1]));
        context.stroke();
    }

    /** trace(0~1)를 끝으로 하는 traceLength 길이 구간을 강조색으로 덧그립니다. 연결선 위로 무언가 흐르는 것을 보여 줄 때 trace 를 트윈합니다. */
    function drawTrace(sprite, points) {
        const sampleCount = points.length - 1;
        const endIndex = Math.round(clamp01(sprite.trace) * sampleCount);
        const startIndex = Math.max(
            0,
            Math.round((sprite.trace - sprite.traceLength) * sampleCount),
        );
        if (endIndex - startIndex < 1) return;
        context.strokeStyle = sprite.traceColor;
        context.lineWidth = sprite.lw + 0.75;
        context.lineCap = "round";
        strokePath(points.slice(startIndex, endIndex + 1));
    }

    function drawLine(sprite) {
        if (sprite.curve || sprite.trace >= 0) {
            const points = linePoints(sprite, sprite.curve ? 64 : 64);
            const resampled = sprite.curve
                ? points
                : Array.from({ length: 65 }, (_, index) => [
                      lerp(sprite.x, sprite.x2, index / 64),
                      lerp(sprite.y, sprite.y2, index / 64),
                  ]);
            context.strokeStyle = sprite.stroke;
            context.lineWidth = sprite.lw;
            if (sprite.dash) context.setLineDash(sprite.dash);
            strokePath(resampled);
            context.setLineDash([]);
            if (sprite.trace >= 0) drawTrace(sprite, resampled);
            if (sprite.head)
                drawHead(sprite, resampled[resampled.length - 2], resampled[resampled.length - 1]);
            return;
        }
        context.strokeStyle = sprite.stroke;
        context.lineWidth = sprite.lw;
        if (sprite.dash) context.setLineDash(sprite.dash);
        context.beginPath();
        context.moveTo(sprite.x, sprite.y);
        context.lineTo(sprite.x2, sprite.y2);
        context.stroke();
        context.setLineDash([]);
        if (sprite.head) drawHead(sprite, [sprite.x, sprite.y], [sprite.x2, sprite.y2]);
    }

    function drawHead(sprite, previousPoint, endPoint) {
        const angle = Math.atan2(endPoint[1] - previousPoint[1], endPoint[0] - previousPoint[0]);
        context.fillStyle = sprite.stroke;
        context.beginPath();
        context.moveTo(endPoint[0], endPoint[1]);
        context.lineTo(
            endPoint[0] - 10 * Math.cos(angle - 0.45),
            endPoint[1] - 10 * Math.sin(angle - 0.45),
        );
        context.lineTo(
            endPoint[0] - 10 * Math.cos(angle + 0.45),
            endPoint[1] - 10 * Math.sin(angle + 0.45),
        );
        context.closePath();
        context.fill();
    }

    function drawLabel(sprite) {
        const titleLines = sprite.text ? String(sprite.text).split("\n") : [];
        const subLines = sprite.sub ? String(sprite.sub).split("\n") : [];
        const titleHeight = sprite.size * 1.28;
        const subHeight = sprite.subSize * 1.36;
        const blockHeight = titleLines.length * titleHeight + subLines.length * subHeight;
        const inset = sprite.w > 0 ? sprite.pad : 0;
        const anchorXByAlign = {
            left: sprite.x + inset,
            right: sprite.x + sprite.w - inset,
            center: sprite.x + sprite.w / 2,
        };
        const anchorX = anchorXByAlign[sprite.align];
        let cursorY = sprite.y + sprite.h / 2 - blockHeight / 2;
        context.textAlign = sprite.align;
        context.textBaseline = "middle";

        context.font = `${sprite.weight} ${sprite.size}px ${sprite.mono ? MONO : SANS}`;
        context.letterSpacing = `${sprite.tracking}px`;
        context.fillStyle = sprite.color;
        titleLines.forEach((line) => {
            context.fillText(line, anchorX, cursorY + titleHeight / 2);
            cursorY += titleHeight;
        });

        context.letterSpacing = "0px";
        context.font = `500 ${sprite.subSize}px ${SANS}`;
        context.fillStyle = sprite.subColor;
        subLines.forEach((line) => {
            context.fillText(line, anchorX, cursorY + subHeight / 2);
            cursorY += subHeight;
        });
    }

    return { drawSprite };
}

export default {};
</script>
