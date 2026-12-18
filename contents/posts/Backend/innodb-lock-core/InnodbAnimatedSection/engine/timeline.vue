<script lang="ts">
// @ts-nocheck
import { clamp01, lerp, mixColor } from "./color.vue";
import { EASE } from "./constants.vue";

/**
 * 트윈과 예약 작업(task)을 시간순으로 진행합니다.
 * isInstant 가 켜져 있으면 트윈과 task 를 만들지 않고 값을 바로 적용합니다.
 * ambient 로 표시한 것은 장면 전환이나 "끝까지 건너뛰기"에서 기다리지 않는 배경 연출입니다.
 */
export function createTimeline() {
    let tweens = [];
    let tasks = [];
    let clock = 0;
    let isInstant = false;

    function addTween(target, to, options = {}) {
        const { delay = 0, dur = 0.85, ease = "glide", ambient = false } = options;
        if (isInstant) {
            Object.assign(target, to);
            return;
        }
        tweens.push({
            target,
            to,
            from: null,
            startAt: clock + delay,
            dur,
            ease: EASE[ease] || ease,
            ambient,
        });
    }

    /** update(t) 로 값을 직접 계산하는 트윈을 넣습니다. */
    function pushTween(tween) {
        tweens.push(tween);
    }

    function addTask(delay, callback, ambient = false) {
        if (isInstant) {
            callback();
            return;
        }
        tasks.push({ at: clock + delay, callback, ambient });
    }

    function hasPendingWork() {
        return tweens.some((tween) => !tween.ambient) || tasks.some((task) => !task.ambient);
    }

    function advanceTween(tween) {
        const elapsed = clock - tween.startAt;
        if (elapsed < 0) return false;
        if (!tween.from) tween.from = pickFrom(tween.target, tween.to);
        const progress = tween.dur === 0 ? 1 : clamp01(elapsed / tween.dur);
        applyTween(tween, tween.ease(progress));
        return progress >= 1;
    }

    function pickFrom(target, to) {
        const from = {};
        Object.keys(to).forEach((key) => {
            from[key] = target[key];
        });
        return from;
    }

    function applyTween(tween, t) {
        if (tween.update) {
            tween.update(t);
            return;
        }
        Object.entries(tween.to).forEach(([key, value]) => {
            const start = tween.from[key];
            if (typeof value === "number") tween.target[key] = lerp(start ?? value, value, t);
            else if (typeof value === "string" && value.startsWith("#"))
                tween.target[key] = mixColor(start, value, t);
            else if (t >= 1) tween.target[key] = value;
        });
    }

    /** 남은 트윈과 task 를 시간 순서대로 즉시 끝냅니다. */
    function finishWork() {
        let guard = 0;
        while (hasPendingWork() && guard < 5000) {
            guard += 1;
            const pendingTask = tasks
                .filter((task) => !task.ambient)
                .sort((a, b) => a.at - b.at)[0];
            tweens
                .filter(
                    (tween) => !tween.ambient && (!pendingTask || tween.startAt <= pendingTask.at),
                )
                .forEach((tween) => {
                    if (!tween.from) tween.from = pickFrom(tween.target, tween.to);
                    applyTween(tween, 1);
                    tween.isDone = true;
                });
            tweens = tweens.filter((tween) => !tween.isDone);
            if (pendingTask) {
                tasks = tasks.filter((task) => task !== pendingTask);
                pendingTask.callback();
            }
        }
    }

    function dropAmbient() {
        tweens = tweens.filter((tween) => !tween.ambient);
        tasks = tasks.filter((task) => !task.ambient);
    }

    /** 시계를 delta 만큼 보내고, 시각이 된 task 와 트윈을 처리합니다. */
    function advance(delta) {
        clock += delta;
        const dueTasks = tasks.filter((task) => task.at <= clock).sort((a, b) => a.at - b.at);
        tasks = tasks.filter((task) => task.at > clock);
        dueTasks.forEach((task) => task.callback());
        tweens = tweens.filter((tween) => !advanceTween(tween));
    }

    /** 트윈과 task 를 모두 비웁니다. 시계는 그대로 둡니다. */
    function reset() {
        tweens = [];
        tasks = [];
    }

    return {
        get clock() {
            return clock;
        },
        set clock(value) {
            clock = value;
        },
        get isInstant() {
            return isInstant;
        },
        set isInstant(value) {
            isInstant = value;
        },
        addTween,
        pushTween,
        addTask,
        hasPendingWork,
        finishWork,
        dropAmbient,
        advance,
        reset,
    };
}

export default {};
</script>
