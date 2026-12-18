<script lang="ts">
// @ts-nocheck
/** 파트 9~11: 작업 큐, 데드락, 해결 (40~49장) */
import { COLOR, AREA, DIM, DECK_STEPS, defineChapter, defineStatement, buildSteps, isHangul, textWidth, card, pill, label, skeleton, lockIcon, elbow, wire, growWire, send, drawTree, treeCell, versionCard, chainPointer, SQL_COLOR, SQL_KEYWORDS, highlightSql, sqlBlock, chainSlot, snapshotLine, moveSnapshotLine, readerMarker, ROW_SCENE, ROW_ANCHOR, buildBase, setRowValue, buildLocals, readPath, writePath, TOKEN_ROWS, TOKEN_TREE_FRAME, tokenTreeLevels, drawTokenTrees, tokenEntry, lockAt, leafLine, CHAPTER_KEEP } from "./InnodbShared.vue";

(() => {
  const TREE_KEEP = ["pk-*", "uk-*", "ex-*"];
  const STUB = 34;
  const LOCK_SIDE = 14;
  const LANE = { batchExPk: 566, batchPkUk: 548, apiUkPk: 584, apiPkEx: 602 };
  const RING_TOP_DY = 26;
  const RING_BOTTOM_DY = 96;
  const BATCH_COLOR = COLOR.ink;
  const API_COLOR = COLOR.accent;
  const SNAP = { noFade: true, dur: 0 };

  const fadeTo = (s, id, alpha, options) => {
    const sprite = s.get(id);
    if (sprite) s.tween(sprite, { alpha }, { dur: 0.3, ...options });
  };

  const pillWidth = (text, { size = 14, mono = true, padX = 14 } = {}) => textWidth(text, size, { mono }) + padX * 2;

  function centerPill(s, id, { cx, ...style }, options) {
    const width = style.w ?? pillWidth(style.text, { size: style.size ?? 14, mono: style.mono ?? true, padX: style.padX ?? 14 });
    return pill(s, id, { ...style, w: width, x: cx - width / 2 }, options);
  }

  function lockSprite(s, id, { x, y, size = 26, color = COLOR.lock, text = "", open = false, alpha = 1, z = 30 }, options) {
    return s.box(id, { kind: "lock", x, y, w: 0, h: 0, size, fill: color, text, open, z, alpha }, options);
  }

  /** 꺾임선이 조각과 같은 속도로 자라며 조각이 선 끝을 따라갑니다. 도착 시각을 돌려줍니다. */
  function travel(s, id, points, style, { at = 0, text, fill, speed = 520, onArrive } = {}) {
    const dur = Math.max(0.3, s.pathLength(points) / speed);
    const line = wire(s, id, points, { head: true, ...style }, { delay: at, dur, ease: "linear" });
    if (!s.instant) line.reveal = 0;
    send(s, points, { text, at, speed, fill, onArrive });
    return at + dur;
  }

  /* ---------- token 트리 위의 두 경로 ---------- */

  function tokenRoutes(layouts) {
    const stub = (name, side) => {
      const cell = tokenEntry(layouts, name, 1);
      return [cell.cx + side * STUB, cell.y + cell.h];
    };
    const drop = (from, to, lane) => [from, [from[0], lane], [to[0], lane], to];
    const batchExToPk = drop(stub("ex", -1), stub("pk", -1), LANE.batchExPk);
    const batchPkToUk = drop(stub("pk", -1), stub("uk", -1), LANE.batchPkUk);
    return {
      batchExToPk,
      batchPkToUk,
      batchUkToPk: batchPkToUk.slice().reverse(),
      batchPkToEx: batchExToPk.slice().reverse(),
      apiUkToPk: drop(stub("uk", 1), stub("pk", 1), LANE.apiUkPk),
      apiPkToEx: drop(stub("pk", 1), stub("ex", 1), LANE.apiPkEx),
    };
  }

  function tokenLock(s, id, layouts, name, owner, order, options) {
    const cell = tokenEntry(layouts, name, 1);
    const shift = owner === "batch" ? -LOCK_SIDE : LOCK_SIDE;
    return lockAt(s, id, { ...cell, cx: cell.cx + shift }, { text: String(order), size: 24 }, { dur: 0.3, ...options });
  }

  function dimTree(s, name, alpha = DIM) {
    s.ids().filter((id) => id.startsWith(`${name}-`)).forEach((id) => {
      const sprite = s.get(id);
      if (sprite) s.tween(sprite, { alpha }, { dur: 0.4 });
    });
  }

  function pathLegend(s, id, { x, color, title, sub }, options) {
    card(s, id, { x, y: 668, w: 690, h: 90, text: title, sub, size: 20, subSize: 15 }, options);
    s.line(`${id}-swatch`, { x: x + 28, y: 713, x2: x + 88, y2: 713, stroke: color, lw: 4, z: 8 }, options);
  }

  const RED_BOX_STYLE = { r: 12, fill: null, stroke: COLOR.bad, lw: 2.5, dash: [7, 5], z: 22 };

  function boxAroundRecords(s, layouts, bottomY, options) {
    ["pk", "ex"].forEach((name) => {
      const cell = tokenEntry(layouts, name, 1);
      s.box(`redBox-${name}`, { ...RED_BOX_STYLE, x: cell.x - 6, y: cell.y - 6, w: cell.w + 12, h: bottomY - (cell.y - 6) }, options);
    });
  }

  /* ---------- 사이클을 이루는 락 네 개 (44, 46장) ---------- */

  const RING = {
    Lb: { name: "ex", row: "top", owner: "batch", order: 1, held: true },
    La: { name: "pk", row: "bottom", owner: "api", order: 2, held: true },
    Wa: { name: "ex", row: "bottom", owner: "api", order: 3, held: false },
    Wb: { name: "pk", row: "top", owner: "batch", order: 2, held: false },
  };

  function ringPoint(layouts, key) {
    const spec = RING[key];
    const cell = tokenEntry(layouts, spec.name, 1);
    const dy = spec.row === "top" ? RING_TOP_DY : RING_BOTTOM_DY;
    return { cell, dy, x: cell.cx, y: cell.y + cell.h + dy };
  }

  function ringLock(s, layouts, key, options) {
    const spec = RING[key];
    const { x, y } = ringPoint(layouts, key);
    lockIcon(s, `ring-${key}`, { x, y, size: 26, color: spec.held ? COLOR.lock : COLOR.faint, text: String(spec.order), open: !spec.held }, { dur: 0.3, ...options });
    const tagWidth = 48;
    const onLeft = true;
    pill(s, `ring-${key}-tag`, {
      x: onLeft ? x - 20 - tagWidth : x + 20, y: y - 14, w: tagWidth, h: 22, text: spec.owner === "batch" ? "배치" : "API", mono: false, size: 12,
      fill: spec.owner === "batch" ? COLOR.ink : COLOR.accentInk, color: COLOR.white, elevation: 0,
    }, { dur: 0.3, ...options });
  }

  function ringLine(layouts, kind) {
    const heldIdx = ringPoint(layouts, "Lb");
    const waitPk = ringPoint(layouts, "Wb");
    const heldPk = ringPoint(layouts, "La");
    const waitIdx = ringPoint(layouts, "Wa");
    if (kind === "batchLink") return [[heldIdx.x - 20, heldIdx.y - 2], [waitPk.x + 20, waitPk.y - 2]];
    if (kind === "apiLink") return [[heldPk.x + 20, heldPk.y - 2], [waitIdx.x - 20, heldPk.y - 2]];
    if (kind === "waitA") return [[waitIdx.x, waitIdx.y - 20], [waitIdx.x, heldIdx.y + 18]];
    return [[waitPk.x, waitPk.y + 17], [waitPk.x, heldPk.y - 22]];
  }

  const ringCorePoint = (layouts) => {
    const left = ringPoint(layouts, "Wb");
    const right = ringPoint(layouts, "Wa");
    return { cx: (left.x + right.x) / 2, y: (left.y + right.y) / 2 };
  };

  function ringCore(s, layouts, text, bad, options) {
    const { cx, y } = ringCorePoint(layouts);
    centerPill(s, "ring-core", { cx, y: y - 15, h: 30, text, mono: false, size: 14, fill: bad ? COLOR.badSoft : COLOR.skeleton, color: bad ? COLOR.bad : COLOR.body, elevation: 0, z: 12 }, options);
  }

  function drawFullRing(s, layouts, options) {
    ["Lb", "La", "Wa", "Wb"].forEach((key) => ringLock(s, layouts, key, options));
    wire(s, "ring-batchLink", ringLine(layouts, "batchLink"), { color: BATCH_COLOR, lw: 3 }, options);
    wire(s, "ring-apiLink", ringLine(layouts, "apiLink"), { color: API_COLOR, lw: 3 }, options);
    wire(s, "ring-waitA", ringLine(layouts, "waitA"), { color: COLOR.bad, lw: 3, head: true }, options);
    wire(s, "ring-waitB", ringLine(layouts, "waitB"), { color: COLOR.bad, lw: 3, head: true }, options);
    ringCore(s, layouts, "서로 기다림", true, options);
  }

  function focusRecords(s, layouts) {
    const pk = tokenEntry(layouts, "pk", 1);
    const ex = tokenEntry(layouts, "ex", 1);
    const left = pk.cx - 76;
    const exLeft = ex.cx - 76;
    const top = pk.y - 6;
    const height = ringPoint(layouts, "La").y + 22 - top;
    dimTree(s, "uk");
    s.box("redBox-pk", { ...RED_BOX_STYLE, x: left, y: top, w: pk.x + pk.w + 6 - left, h: height }, { dur: 0.6 });
    s.box("redBox-ex", { ...RED_BOX_STYLE, x: exLeft, y: top, w: ex.x + ex.w + 6 - exLeft, h: height }, { dur: 0.6 });
  }

  /* ---------- 40~42장: 작업 큐와 lease ---------- */

  const JOB = { x0: 260, w: 240, gap: 40, y: 300, h: 120 };
  const jobX = (index) => JOB.x0 + index * (JOB.w + JOB.gap);
  const JOB_ROADS = {
    a1: [[330, 700], [330, 440]],
    b1: [[1200, 700], [1200, 620], [430, 620], [430, 440]],
    b2: [[1200, 700], [1200, 590], [650, 590], [650, 440]],
  };
  const JOB_HOP = [[430, 440], [430, 505], [650, 505], [650, 440]];

  function resetQueue(s) {
    [1, 2, 3, 4].forEach((n) => s.set(`job${n}`, { sub: "READY", stroke: null, lw: 1.5, subColor: COLOR.muted }));
    ["q40-lock1", "q40-lock2", "q40-result", "q40-wait", "q40-skip"].forEach((id) => fadeTo(s, id, 0));
  }

  function showScenario(s, text) {
    centerPill(s, "q40-scenario", { cx: 800, y: 208, h: 34, text, mono: true, size: 15, fill: COLOR.dark, color: COLOR.white, elevation: 1 }, { dur: 0 });
  }

  function showQueueResult(s, text, isBad) {
    centerPill(s, "q40-result", { cx: 800, y: 530, h: 34, text, mono: false, size: 16, fill: isBad ? COLOR.badSoft : COLOR.skeleton, color: isBad ? COLOR.bad : COLOR.ink, elevation: 0 }, { dur: 0 });
    fadeTo(s, "q40-result", 1);
  }

  function takeJob(s, n, who) {
    s.set(`job${n}`, { sub: `${who} 가 잠금`, stroke: COLOR.lock, lw: 2.5 });
    fadeTo(s, n === 1 ? "q40-lock1" : "q40-lock2", 1);
  }

  const LEASE_CARD = { x: 460, y: 235, w: 680, h: 300 };
  const LEASE_ROWS = [
    { key: "status", y: 322 },
    { key: "owner", y: 380 },
    { key: "lease_until", y: 438 },
    { key: "lease_version", y: 496 },
  ];
  const LEASE_READY = { status: "READY", owner: "NULL", lease_until: "NULL", lease_version: "0" };
  const LEASE_TAKEN_BY_B = { status: "RUNNING", owner: "B", lease_until: "12:11", lease_version: "2" };
  const SIDE_ROAD_A = [[300, 380], [460, 380]];
  const SIDE_ROAD_B = [[1300, 380], [1140, 380]];

  function drawLeaseCard(s, values, options) {
    card(s, "job1", { ...LEASE_CARD, r: 16, elevation: 2, text: "", sub: "", stroke: null, lw: 1.5 }, { dur: 0.7, ...options });
    label(s, "field-title", { x: 800, y: 268, text: "job 1", size: 22, mono: true }, options);
    LEASE_ROWS.forEach(({ key, y }) => {
      s.text(`field-${key}-name`, { x: 500, y, text: key, size: 18, mono: true, color: COLOR.muted, weight: 500, z: 7 }, options);
      s.box(`field-${key}`, { x: 780, y: y - 20, w: 320, h: 40, r: 10, fill: COLOR.skeleton, text: values[key], size: 19, mono: true, weight: 500, color: COLOR.ink, z: 7 }, options);
    });
  }

  function setField(s, key, value, { tint = COLOR.gapSoft } = {}) {
    s.set(`field-${key}`, { text: value, fill: tint });
    s.tween(s.get(`field-${key}`), { fill: COLOR.skeleton }, { dur: 0.9, delay: 0.4 });
  }

  function drawServers(s, { aText = "서버 A", aBad = false } = {}, options) {
    pill(s, "srvA", { x: 110, y: 358, w: 190, h: 44, text: aText, mono: false, size: 17, fill: aBad ? COLOR.badSoft : COLOR.ink, color: aBad ? COLOR.bad : COLOR.white, elevation: 1 }, { dur: 0.7, ...options });
    pill(s, "srvB", { x: 1300, y: 358, w: 190, h: 44, text: "서버 B", mono: false, size: 17, fill: COLOR.accentInk, color: COLOR.white, elevation: 1 }, { dur: 0.7, ...options });
  }

  const TL = { x0: 150, perMinute: 100 };
  const minuteX = (minutes) => TL.x0 + minutes * TL.perMinute;
  const clockText = (minutes) => `12:${String(minutes).padStart(2, "0")}`;

  function drawTimeline(s, prefix, { axisY, minutes }, options) {
    s.line(`${prefix}-axis`, { x: TL.x0, y: axisY, x2: minuteX(minutes), y2: axisY, stroke: COLOR.line, lw: 2, z: 3 }, options);
    for (let minute = 0; minute <= minutes; minute++) {
      s.line(`${prefix}-tick${minute}`, { x: minuteX(minute), y: axisY - 5, x2: minuteX(minute), y2: axisY + 5, stroke: COLOR.faint, lw: 1.5, z: 3 }, options);
      label(s, `${prefix}-label${minute}`, { x: minuteX(minute), y: axisY + 24, text: clockText(minute), size: 13, mono: true, color: COLOR.muted, weight: 500 }, options);
    }
  }

  function drawNowMarker(s, prefix, axisY, minute, options) {
    pill(s, `${prefix}-now`, { x: minuteX(minute) - 52, y: axisY - 54, w: 104, h: 28, text: `지금 ${clockText(minute)}`, mono: false, size: 13, fill: COLOR.gapSoft, color: COLOR.accentInk, elevation: 0, z: 14 }, options);
    s.line(`${prefix}-nowline`, { x: minuteX(minute), y: axisY - 26, x2: minuteX(minute), y2: axisY, stroke: COLOR.accent, lw: 2.5, dash: [5, 4], z: 13 }, options);
  }

  function moveNowMarker(s, prefix, minute) {
    s.set(`${prefix}-now`, { text: `지금 ${clockText(minute)}` });
    s.tween(s.get(`${prefix}-now`), { x: minuteX(minute) - 52 }, { dur: 0.9 });
    s.tween(s.get(`${prefix}-nowline`), { x: minuteX(minute), x2: minuteX(minute) }, { dur: 0.9 });
  }

  function fillGrowingBox(s, id, box, { delay = 0, dur = 0.9 } = {}) {
    s.box(id, { r: 7, lw: 1.5, dash: [6, 4], size: 13, mono: false, weight: 500, z: 6, ...box, fillRatio: 0 }, SNAP);
    s.tween(s.get(id), { fillRatio: 1 }, { delay, dur, ease: "linear" });
  }

  function growBar(s, id, { fromMinute, toMinute, y, text, fill = COLOR.gapSoft, stroke = COLOR.accent, color = COLOR.accentInk, h = 26 }, timing) {
    fillGrowingBox(s, id, { x: minuteX(fromMinute), y, w: (toMinute - fromMinute) * TL.perMinute, h, fill, stroke, text, color }, timing);
  }

  function showLeaseMessage(s, text) {
    centerPill(s, "q41-msg", { cx: 800, y: 548, h: 28, text, mono: false, size: 14, fill: COLOR.skeleton, color: COLOR.body, elevation: 0 }, { dur: 0 });
    fadeTo(s, "q41-msg", 1);
  }

  function showCompletionResult(s, text, isBad) {
    centerPill(s, "q42-result", { cx: 800, y: 668, h: 30, text, mono: false, size: 15, fill: isBad ? COLOR.badSoft : COLOR.skeleton, color: isBad ? COLOR.bad : COLOR.ink, elevation: 0 }, { dur: 0 });
    fadeTo(s, "q42-result", 1);
  }

  const completionSql = (owner, version) => highlightSql(`UPDATE job SET status = 'DONE'\nWHERE id = 1 AND owner = '${owner}' AND lease_version = ${version}`);

  defineChapter({
    n: 40,
    eyebrow: "작업 큐",
    title: "서버 여러 대가 같은 작업을 가져가면 SKIP LOCKED 가 건너뛴다",
    steps: [
      {
        caption: "job 카드 네 장을 서버 두 대가 가져간다",
        note: "작업 큐를 보겠습니다. job 테이블에 처리할 작업이 있고, 서버 두 대가 READY 상태인 작업을 하나씩 가져가 처리합니다. 여기서 쓰이는 것이 SKIP LOCKED 입니다. SKIP LOCKED 는 다른 트랜잭션이 잠가 둔 row 를 기다리지 않고 건너뛰는 옵션입니다.",
        enter(s) {
          [1, 2, 3, 4].forEach((n) => card(s, `job${n}`, { x: jobX(n - 1), y: JOB.y, w: JOB.w, h: JOB.h, text: `job ${n}`, sub: "READY", size: 24, subSize: 17, mono: true }, { delay: (n - 1) * 0.08 }));
          Object.entries(JOB_ROADS).forEach(([name, points]) => wire(s, `q40-road-${name}`, points, { color: COLOR.line, lw: 2 }, { noFade: false, delay: 0.2 }));
          pill(s, "srvA", { x: 230, y: 700, w: 200, h: 44, text: "서버 A", mono: false, size: 17, fill: COLOR.ink, color: COLOR.white, elevation: 1 }, { delay: 0.3 });
          pill(s, "srvB", { x: 1100, y: 700, w: 200, h: 44, text: "서버 B", mono: false, size: 17, fill: COLOR.accentInk, color: COLOR.white, elevation: 1 }, { delay: 0.3 });
          showScenario(s, "SELECT * FROM job WHERE status = 'READY'");
          lockSprite(s, "q40-lock1", { x: jobX(0) + JOB.w - 28, y: JOB.y + 28, size: 28, alpha: 0 }, SNAP);
          lockSprite(s, "q40-lock2", { x: jobX(1) + JOB.w - 28, y: JOB.y + 28, size: 28, alpha: 0 }, SNAP);
          pill(s, "q40-result", { x: 600, y: 530, w: 400, h: 34, text: "", mono: false, size: 16, fill: COLOR.skeleton, color: COLOR.ink, elevation: 0, alpha: 0 }, SNAP);
          pill(s, "q40-wait", { x: 400, y: 452, w: 60, h: 26, text: "대기", mono: false, size: 14, fill: COLOR.lockSoft, color: COLOR.lockInk, elevation: 0, alpha: 0 }, SNAP);
          pill(s, "q40-skip", { x: 478, y: 452, w: 160, h: 26, text: "잠겨 있어 건너뜀", mono: false, size: 14, fill: COLOR.skeleton, color: COLOR.body, elevation: 0, alpha: 0 }, SNAP);
        },
      },
      {
        caption: "일반 SELECT: 두 서버가 같은 1번을 가져간다",
        note: "락 없이 일반 SELECT 로 하나를 고르면, 두 서버가 동시에 같은 1번 작업을 집습니다. 같은 작업이 두 번 처리됩니다.",
        enter(s) {
          resetQueue(s);
          showScenario(s, "SELECT * FROM job WHERE status = 'READY' LIMIT 1");
          const arriveA = send(s, JOB_ROADS.a1, { text: "A", at: 0.9, speed: 800, onArrive: () => s.set("job1", { sub: "A 가 가져감" }) });
          const arriveB = send(s, JOB_ROADS.b1, { text: "B", fill: COLOR.accentInk, at: 0, speed: 800, onArrive: () => s.set("job1", { sub: "A, B 둘 다 가져감", subColor: COLOR.bad, stroke: COLOR.bad, lw: 2.5 }) });
          s.after(Math.max(arriveA, arriveB) + 0.15, () => showQueueResult(s, "같은 작업이 두 번 처리된다", true));
        },
      },
      {
        caption: "FOR UPDATE: B 는 1번 앞에서 기다린다",
        note: "FOR UPDATE 를 붙이면 A 가 1번을 잠가서 중복은 막힙니다. 그런데 B 는 2번이 비어 있는데도 1번이 풀리기를 기다리며 한 줄로 섭니다.",
        enter(s) {
          resetQueue(s);
          showScenario(s, "SELECT * FROM job WHERE status = 'READY' LIMIT 1 FOR UPDATE");
          send(s, JOB_ROADS.a1, { text: "A", at: 0.2, speed: 800, onArrive: () => takeJob(s, 1, "A") });
          const arriveB = send(s, JOB_ROADS.b1, { text: "B", fill: COLOR.accentInk, at: 0.3, speed: 800, onArrive: () => fadeTo(s, "q40-wait", 1) });
          s.after(arriveB + 0.2, () => showQueueResult(s, "B 는 1번이 풀릴 때까지 한 줄로 기다린다", true));
        },
      },
      {
        caption: "SKIP LOCKED: B 는 잠긴 1번을 건너뛰고 2번을 가져간다",
        note: "SKIP LOCKED 를 더하면 B 는 잠긴 1번을 기다리지 않고 건너뛰어 2번을 가져갑니다. 아무거나 하나 가져가면 되는 큐에는 SKIP LOCKED 가 맞습니다.",
        enter(s) {
          resetQueue(s);
          showScenario(s, "SELECT * FROM job WHERE status = 'READY' LIMIT 1 FOR UPDATE SKIP LOCKED");
          send(s, JOB_ROADS.a1, { text: "A", at: 0.2, speed: 800, onArrive: () => takeJob(s, 1, "A") });
          const arriveB = send(s, JOB_ROADS.b1, { text: "B", fill: COLOR.accentInk, at: 0.3, speed: 800, onArrive: () => fadeTo(s, "q40-skip", 1) });
          const arriveHop = send(s, JOB_HOP, { text: "B", fill: COLOR.accentInk, at: arriveB + 0.5, speed: 500, onArrive: () => takeJob(s, 2, "B") });
          s.after(arriveHop + 0.2, () => showQueueResult(s, "A 는 1번, B 는 2번을 가져간다", false));
        },
      },
    ],
  });

  defineChapter({
    n: 41,
    eyebrow: "작업 큐",
    title: "lease 는 락을 집는 순간만 쥐고 점유를 row 에 적는다",
    keep: ["job1", "srvA", "srvB"],
    steps: [
      {
        caption: "job 1번 카드를 열면 점유를 적는 컬럼이 네 개 있다",
        note: "첫 번째 방법인 lease 를 자세히 보겠습니다. lease 는 처리하겠다고 기한을 걸어 두는 방식입니다. 락을 계속 쥐는 대신, row 에 누가 언제까지 처리하는지를 적어 둡니다. 컬럼은 status, owner, lease_until, lease_version 네 개입니다.",
        enter(s) {
          drawLeaseCard(s, LEASE_READY, { delay: 0.3 });
          drawServers(s, {}, { delay: 0.2 });
          wire(s, "q41-roadA", SIDE_ROAD_A, { color: COLOR.line, lw: 2 }, { noFade: false, delay: 0.5 });
          wire(s, "q41-roadB", SIDE_ROAD_B, { color: COLOR.line, lw: 2 }, { noFade: false, delay: 0.5 });
          lockSprite(s, "q41-lock", { x: LEASE_CARD.x + LEASE_CARD.w - 36, y: LEASE_CARD.y + 38, size: 30, alpha: 0 }, SNAP);
          pill(s, "q41-msg", { x: 560, y: 548, w: 480, h: 28, text: "", mono: false, size: 14, fill: COLOR.skeleton, color: COLOR.body, elevation: 0, alpha: 0 }, SNAP);
          drawTimeline(s, "tl41", { axisY: 650, minutes: 12 }, { delay: 0.6 });
          drawNowMarker(s, "tl41", 650, 0, { delay: 0.6 });
        },
      },
      {
        caption: "A 가 SKIP LOCKED 로 집고 점유를 적은 뒤 COMMIT 한다",
        note: "A 가 SKIP LOCKED 로 1번을 집고, 상태를 RUNNING 으로 바꾸고, owner 와 기한 12시 5분, 버전 1 을 적습니다. 그리고 COMMIT 하면 락은 바로 풀립니다. 점유는 락이 아니라 row 의 값으로 남습니다.",
        enter(s) {
          fadeTo(s, "q41-msg", 0);
          send(s, SIDE_ROAD_A, { text: "집기", at: 0.1, speed: 400, onArrive: () => {
            fadeTo(s, "q41-lock", 1);
            setField(s, "status", "RUNNING");
            setField(s, "owner", "A");
            setField(s, "lease_until", "12:05");
            setField(s, "lease_version", "1");
          } });
          growBar(s, "tl41-barA", { fromMinute: 0, toMinute: 5, y: 696, text: "A 의 lease 12:00~12:05" }, { delay: 0.5 });
          send(s, SIDE_ROAD_A, { text: "COMMIT", at: 1.7, speed: 400, onArrive: () => {
            fadeTo(s, "q41-lock", 0);
            showLeaseMessage(s, "락은 풀렸고 점유는 row 에 남는다");
          } });
        },
      },
      {
        caption: "A 가 처리 중에 멈춘다",
        note: "그런데 A 가 처리하다가 멈췄습니다. 락은 이미 풀렸지만, row 에는 A 가 처리 중이라는 기록이 그대로 남아 있습니다.",
        enter(s) {
          fadeTo(s, "q41-msg", 0);
          drawServers(s, { aText: "서버 A · 멈춤", aBad: true });
          moveNowMarker(s, "tl41", 2);
          s.after(1.0, () => showLeaseMessage(s, "row 는 계속 RUNNING, owner A"));
        },
      },
      {
        caption: "12:03 에 B 가 조회하지만 기한이 남아 건너뛴다",
        note: "12시 3분에 B 가 가져갈 작업을 조회합니다. 기한이 12시 5분이라 아직 남아 있으므로 건너뜁니다. 멈춘 A 의 작업을 B 가 가로채지 않습니다.",
        enter(s) {
          fadeTo(s, "q41-msg", 0);
          moveNowMarker(s, "tl41", 3);
          const arrive = send(s, SIDE_ROAD_B, { text: "조회", at: 0.4, speed: 400, onArrive: () => {
            s.set("field-lease_until", { stroke: COLOR.accent, lw: 2.5 });
            showLeaseMessage(s, "12:05 은 12:03 보다 뒤라서 건너뜀");
          } });
          send(s, SIDE_ROAD_B.slice().reverse(), { text: "건너뜀", at: arrive + 0.3, speed: 400 });
        },
      },
      {
        caption: "12:06 에 기한이 지난 카드를 B 가 이어받는다",
        note: "12시 6분에는 기한이 지났으므로 B 가 이어받습니다. owner 는 B 로, lease_version 은 2 로 바뀝니다. 락은 커넥션이 끊기면 사라지지만 row 의 값은 남아서, 다른 서버가 그 값을 보고 이어받을 수 있습니다.",
        enter(s) {
          fadeTo(s, "q41-msg", 0);
          s.set("field-lease_until", { stroke: null, lw: 1.5 });
          moveNowMarker(s, "tl41", 6);
          send(s, SIDE_ROAD_B, { text: "이어받기", at: 0.9, speed: 400, onArrive: () => {
            setField(s, "owner", "B");
            setField(s, "lease_until", "12:11");
            setField(s, "lease_version", "2");
          } });
          growBar(s, "tl41-barB", { fromMinute: 6, toMinute: 11, y: 730, text: "B 의 lease 12:06~12:11" }, { delay: 1.5 });
        },
      },
    ],
  });

  defineChapter({
    n: 42,
    eyebrow: "작업 큐",
    title: "버전 번호가 늦게 온 완료 기록을 걸러낸다",
    keep: ["job1", "srvA", "srvB", "field-*"],
    steps: [
      {
        caption: "B 가 이어받은 카드에 A 가 완료를 기록하려 한다",
        note: "B 가 이어받은 뒤의 row 상태입니다. owner 는 B 이고 lease_version 은 2 입니다. 그런데 A 는 처리를 계속하고 있었고, 끝나면 완료를 기록하려고 합니다.",
        enter(s) {
          drawLeaseCard(s, LEASE_TAKEN_BY_B);
          drawServers(s, {});
          wire(s, "q42-roadA", SIDE_ROAD_A, { color: COLOR.line, lw: 2 }, { noFade: false, delay: 0.3 });
          wire(s, "q42-roadB", SIDE_ROAD_B, { color: COLOR.line, lw: 2 }, { noFade: false, delay: 0.3 });
          pill(s, "q42-result", { x: 600, y: 668, w: 400, h: 30, text: "", mono: false, size: 15, fill: COLOR.skeleton, color: COLOR.ink, elevation: 0, alpha: 0 }, SNAP);
        },
      },
      {
        caption: "A 의 완료 기록은 0건이다",
        note: "A 가 owner 와 lease_version 을 조건에 넣어 완료를 기록하려고 하면 0건이 갱신됩니다. 카드의 owner 가 이미 B 이고 버전이 2 라서 조건에 맞지 않습니다.",
        enter(s) {
          sqlBlock(s, "q42-code", { x: 460, y: 560, w: 680, source: "UPDATE job SET status = 'DONE'\nWHERE id = 1 AND owner = 'A' AND lease_version = 1", size: 17 }, { delay: 0.1 });
          s.set("q42-code", { lines: completionSql("A", 1) });
          const arrive = send(s, SIDE_ROAD_A, { text: "완료 시도", at: 0.7, speed: 300, onArrive: () => {
            ["owner", "lease_version"].forEach((key) => { s.set(`field-${key}`, { fill: COLOR.badSoft }); s.tween(s.get(`field-${key}`), { fill: COLOR.skeleton }, { dur: 0.9, delay: 0.6 }); });
          } });
          send(s, SIDE_ROAD_A.slice().reverse(), { text: "0건", fill: COLOR.bad, at: arrive + 0.25, speed: 300 });
          s.after(arrive + 0.3, () => showCompletionResult(s, "0건 갱신: 늦게 온 완료 기록은 걸러진다", true));
        },
      },
      {
        caption: "B 의 완료 기록은 1건이다",
        note: "B 가 같은 방식으로 owner B, 버전 2 를 조건에 넣으면 1건이 갱신됩니다. 늦게 온 완료 기록은 걸러내고 현재 점유자의 기록만 받습니다.",
        enter(s) {
          fadeTo(s, "q42-result", 0);
          s.set("q42-code", { lines: completionSql("B", 2) });
          const arrive = send(s, SIDE_ROAD_B, { text: "완료 시도", at: 0.5, speed: 300, onArrive: () => setField(s, "status", "DONE", { tint: COLOR.skeleton }) });
          s.after(arrive + 0.2, () => showCompletionResult(s, "1건 갱신: 현재 점유자의 기록만 받는다", false));
        },
      },
      {
        caption: "처리 자체는 12:06 부터 A 와 B 가 겹쳐 돌 수 있다",
        note: "다만 막는 것은 늦게 온 완료 기록뿐입니다. 처리가 7분 걸리면 기한이 지난 뒤 B 가 이어받아 A 와 B 가 같은 작업을 겹쳐 돌릴 수 있습니다. 그래서 처리가 두 번 돌아도 결과가 같게 만드는 것이 보통 필요합니다. 이 부분은 장표에 없는 제 추론입니다.",
        enter(s) {
          fadeTo(s, "q42-code", 0);
          fadeTo(s, "q42-result", 0);
          drawTimeline(s, "tl42", { axisY: 700, minutes: 13 }, { delay: 0.3 });
          growBar(s, "tl42-barA", { fromMinute: 0, toMinute: 7, y: 610, text: "A 의 처리 7분", fill: COLOR.skeleton, stroke: COLOR.faint, color: COLOR.body, h: 30 }, { delay: 0.4, dur: 1.4 });
          s.line("tl42-expire", { x: minuteX(5), y: 585, x2: minuteX(5), y2: 700, stroke: COLOR.accent, lw: 2.5, dash: [8, 6], z: 12 }, { delay: 1.1 });
          centerPill(s, "tl42-expire-tag", { cx: minuteX(5), y: 556, h: 26, text: "12:05 lease 기한 만료", mono: false, size: 13, fill: COLOR.gapSoft, color: COLOR.accentInk, elevation: 0 }, { delay: 1.1 });
          growBar(s, "tl42-barB", { fromMinute: 6, toMinute: 13, y: 650, text: "B 가 이어받아 처리", fill: COLOR.skeleton, stroke: COLOR.faint, color: COLOR.body, h: 30 }, { delay: 1.8, dur: 1.4 });
          s.box("tl42-overlap", { x: minuteX(6), y: 600, w: 100, h: 90, r: 10, fill: null, stroke: COLOR.bad, lw: 2.5, dash: [7, 5], z: 15 }, { delay: 3.0 });
          centerPill(s, "tl42-overlap-tag", { cx: minuteX(6) + 50, y: 568, h: 26, text: "처리 중복", mono: false, size: 13, fill: COLOR.badSoft, color: COLOR.bad, elevation: 0 }, { delay: 3.0 });
        },
      },
    ],
  });

  /* ---------- 43~44장: 두 경로가 반대 순서로 잠근다 ---------- */

  defineChapter({
    n: 43,
    eyebrow: "데드락",
    title: "두 쿼리는 같은 두 레코드를 반대 순서로 잠근다",
    steps: [
      {
        caption: "orders 테이블에는 인덱스가 셋 있고 두 쿼리가 같은 row 를 건드린다",
        note: "이제 데드락을 보겠습니다. 데드락은 두 트랜잭션이 서로 상대가 쥔 락을 기다려서 어느 쪽도 끝나지 않는 상태입니다. 같은 orders 테이블을 건드리는 구매확정 배치와 반품 신청 API 가 락을 어떤 순서로 잡는지부터 보겠습니다.",
        enter(s) {
          s.world.layouts = drawTokenTrees(s, { table: "order" });
          pathLegend(s, "d43-legend-batch", { x: 80, color: BATCH_COLOR, title: "구매확정 배치", sub: "status, delivered_at 으로 찾아서 UPDATE" }, { delay: 0.9 });
          pathLegend(s, "d43-legend-api", { x: 830, color: API_COLOR, title: "반품 신청 API", sub: "order_no 로 찾아서 UPDATE" }, { delay: 1.0 });
        },
      },
      {
        caption: "구매확정 배치는 idx_status_delivered_at, PRIMARY 순서로 잠근다",
        note: "구매확정 배치는 status 와 delivered_at 으로 찾기 때문에 idx_status_delivered_at 에서 시작해 PRIMARY 로 내려갑니다. UPDATE 는 status 만 바꾸고 order_no 는 건드리지 않으므로, uk_order_no 는 잠그지 않습니다.",
        enter(s) {
          const { layouts } = s.world;
          const routes = tokenRoutes(layouts);
          const style = { color: BATCH_COLOR, lw: 3.5 };
          centerPill(s, "d43-note", { cx: 800, y: 210, h: 30, text: "구매확정 배치: idx_status_delivered_at → PRIMARY", size: 14, fill: COLOR.dark, color: COLOR.white, elevation: 1 }, { delay: 0 });
          tokenLock(s, "d43-batch-lock1", layouts, "ex", "batch", 1, { delay: 0.1 });
          const first = travel(s, "d43-batch-seg1", routes.batchExToPk, style, { at: 0.4, text: "배치", speed: 900 });
          tokenLock(s, "d43-batch-lock2", layouts, "pk", "batch", 2, { delay: first });
        },
      },
      {
        caption: "반품 신청 API 는 uk_order_no, PRIMARY, idx_status_delivered_at 순서로 잠근다",
        note: "반품 신청 API 는 order_no 로 찾으므로 uk_order_no 에서 시작하고 이어서 PRIMARY 를 잠급니다. status 도 바꾸기 때문에 마지막에 idx_status_delivered_at 레코드까지 잠급니다.",
        enter(s) {
          const { layouts } = s.world;
          const routes = tokenRoutes(layouts);
          const style = { color: API_COLOR, lw: 3.5 };
          centerPill(s, "d43-note", { cx: 800, y: 210, h: 30, text: "반품 신청 API: uk_order_no → PRIMARY → idx_status_delivered_at", size: 14, fill: COLOR.dark, color: COLOR.white, elevation: 1 }, { dur: 0 });
          tokenLock(s, "d43-api-lock1", layouts, "uk", "api", 1, { delay: 0.1 });
          const first = travel(s, "d43-api-seg1", routes.apiUkToPk, style, { at: 0.4, text: "API", fill: COLOR.accentInk, speed: 900 });
          tokenLock(s, "d43-api-lock2", layouts, "pk", "api", 2, { delay: first });
          const second = travel(s, "d43-api-seg2", routes.apiPkToEx, style, { at: first + 0.2, text: "API", fill: COLOR.accentInk, speed: 900 });
          tokenLock(s, "d43-api-lock3", layouts, "ex", "api", 3, { delay: second });
        },
      },
      {
        caption: "PRIMARY 와 idx_status_delivered_at 을 서로 반대로 잠근다",
        note: "같은 row 의 PRIMARY 레코드와 idx_status_delivered_at 레코드를 한쪽은 idx_status_delivered_at 부터, 다른 쪽은 PRIMARY 부터 잠급니다. 순서가 반대입니다. 이 엇갈림은 격리 수준과 상관없이 생깁니다.",
        enter(s) {
          const { layouts } = s.world;
          centerPill(s, "d43-note", { cx: 800, y: 210, h: 30, text: "같은 두 레코드를 반대 순서로 잠근다", mono: false, size: 15, fill: COLOR.badSoft, color: COLOR.bad, elevation: 0 }, { dur: 0 });
          boxAroundRecords(s, layouts, tokenEntry(layouts, "pk", 1).y + tokenEntry(layouts, "pk", 1).h + 48, { dur: 0.5 });
        },
      },
    ],
  });

  defineChapter({
    n: 44,
    eyebrow: "데드락",
    title: "같은 row 에서 만나면 서로를 기다린다",
    keep: [...TREE_KEEP, "redBox-*"],
    steps: [
      {
        caption: "엇갈리는 두 레코드만 남기고 본다",
        note: "엇갈리는 두 레코드만 보겠습니다. 같은 row 의 PRIMARY 1번 레코드와 idx_status_delivered_at 의 1번 주문 레코드입니다.",
        enter(s) {
          s.world.layouts = drawTokenTrees(s, { table: "order" });
          focusRecords(s, s.world.layouts);
        },
      },
      {
        caption: "배치가 idx_status_delivered_at 의 1번 주문을 잠근다",
        note: "먼저 배치가 idx_status_delivered_at 에서 1번 주문의 레코드를 잠급니다.",
        enter(s) {
          const { layouts } = s.world;
          focusRecords(s, layouts);
          ringLock(s, layouts, "Lb", { delay: 0.1 });
        },
      },
      {
        caption: "API 가 PRIMARY 1번을 잠근다",
        note: "그 사이 API 가 uk_order_no 에서 o1 을 찾아 PRIMARY 의 1번 레코드를 잠급니다.",
        enter(s) {
          const { layouts } = s.world;
          focusRecords(s, layouts);
          ringLock(s, layouts, "Lb", SNAP);
          ringLock(s, layouts, "La", { delay: 0.1 });
        },
      },
      {
        caption: "API 가 idx_status_delivered_at 을 요청해 기다린다: 여기까지는 줄을 선 것",
        note: "API 는 status 를 바꾸려고 이어서 idx_status_delivered_at 의 1번 주문 레코드를 잠그려고 하지만 배치가 쥐고 있어서 기다립니다. 여기까지는 줄을 선 것이어서, 배치가 끝나면 풀립니다.",
        enter(s) {
          const { layouts } = s.world;
          focusRecords(s, layouts);
          ringLock(s, layouts, "Lb", SNAP);
          ringLock(s, layouts, "La", SNAP);
          const arrive = travel(s, "ring-apiLink", ringLine(layouts, "apiLink"), { color: API_COLOR, lw: 3, head: false }, { at: 0.2, text: "요청", fill: COLOR.accentInk, speed: 420 });
          ringLock(s, layouts, "Wa", { delay: arrive });
          growWire(s, "ring-waitA", ringLine(layouts, "waitA"), { color: COLOR.bad, lw: 3, head: true }, { delay: arrive + 0.2, dur: 0.5 });
          ringCore(s, layouts, "여기까지는 줄 선 것", false, { delay: arrive + 0.4 });
        },
      },
      {
        caption: "배치가 PRIMARY 1번을 요청하면 한 바퀴가 닫힌다",
        note: "이번에는 배치가 PRIMARY 의 1번 레코드를 잠그려고 하는데 API 가 쥐고 있습니다. 두 번째 기다림이 생기는 순간 한 바퀴가 완성됩니다. 서로 상대가 끝나기를 기다리므로 어느 쪽도 끝나지 않습니다.",
        enter(s) {
          const { layouts } = s.world;
          focusRecords(s, layouts);
          ["Lb", "La", "Wa"].forEach((key) => ringLock(s, layouts, key, SNAP));
          wire(s, "ring-apiLink", ringLine(layouts, "apiLink"), { color: API_COLOR, lw: 3 });
          wire(s, "ring-waitA", ringLine(layouts, "waitA"), { color: COLOR.bad, lw: 3, head: true });
          const arrive = travel(s, "ring-batchLink", ringLine(layouts, "batchLink"), { color: BATCH_COLOR, lw: 3, head: false }, { at: 0.2, text: "요청", speed: 420 });
          ringLock(s, layouts, "Wb", { delay: arrive });
          growWire(s, "ring-waitB", ringLine(layouts, "waitB"), { color: COLOR.bad, lw: 3, head: true }, { delay: arrive + 0.2, dur: 0.5 });
          ringCore(s, layouts, "서로 기다림", true, { delay: arrive + 0.6 });
        },
      },
    ],
  });

  /* ---------- 45장: SHOW ENGINE INNODB STATUS ---------- */

  const DEADLOCK_CODE = { x: 60, y: 225, w: 850, size: 15, pad: 18 };
  const codeLineY = (index) => DEADLOCK_CODE.y + DEADLOCK_CODE.pad + DEADLOCK_CODE.size * 1.55 * (index + 0.5);

  function deadlockLines() {
    const heading = (text) => [[text, SQL_COLOR.comment]];
    const lockLine = (indexName, isWaiting) => [
      ["RECORD LOCKS ... index ", SQL_COLOR.text], [indexName, SQL_COLOR.name],
      [` ... lock_mode X locks rec but not gap${isWaiting ? " waiting" : ""}`, SQL_COLOR.text],
    ];
    return [
      [["LATEST DETECTED DEADLOCK", SQL_COLOR.keyword]],
      heading("*** (1) TRANSACTION:"),
      highlightSql("UPDATE orders SET status = 'CONFIRMED' WHERE status = 'DELIVERED' AND delivered_at < 250")[0],
      heading("*** (1) HOLDS THE LOCK(S):"),
      lockLine("idx_status_delivered_at", false),
      heading("*** (1) WAITING FOR THIS LOCK TO BE GRANTED:"),
      lockLine("PRIMARY", true),
      heading("*** (2) TRANSACTION:"),
      highlightSql("UPDATE orders SET status = 'RETURNING' WHERE order_no = 'o1'")[0],
      heading("*** (2) HOLDS THE LOCK(S):"),
      lockLine("PRIMARY", false),
      heading("*** (2) WAITING FOR THIS LOCK TO BE GRANTED:"),
      lockLine("idx_status_delivered_at", true),
      [["*** WE ROLL BACK TRANSACTION (2)", SQL_COLOR.number]],
    ];
  }

  const MINI = { cardX: 940, cardW: 250, pkY: 262, ukY: 462, cardH: 74, batchX: 1300, apiX: 1430, headBatchY: 232, headApiY: 578 };
  const MINI_ROW = { pk: MINI.pkY + MINI.cardH / 2, uk: MINI.ukY + MINI.cardH / 2 };
  const MINI_IDS = ["mini-pk", "mini-uk", "mini-Lb", "mini-Wa", "mini-Wb", "mini-La", "mini-linkBatch", "mini-linkApi", "mini-waitA", "mini-waitB", "mini-hdrBatch", "mini-hdrApi", "mini-hairPk", "mini-hairUk"];
  const CODE_RIGHT = DEADLOCK_CODE.x + DEADLOCK_CODE.w;
  const MINI_CONNECTORS = ["c45-batchHdr", "c45-apiHdr", "c45-holdPk", "c45-holdUk", "c45-waitUk", "c45-waitPk", "c45-roll"];

  function drawMiniRing(s, options) {
    const lockSpec = { Lb: [MINI.batchX, MINI_ROW.pk, true, "1"], Wa: [MINI.apiX, MINI_ROW.pk, false, "3"], Wb: [MINI.batchX, MINI_ROW.uk, false, "2"], La: [MINI.apiX, MINI_ROW.uk, true, "2"] };
    card(s, "mini-pk", { x: MINI.cardX, y: MINI.pkY, w: MINI.cardW, h: MINI.cardH, text: "idx_status_delivered_at", sub: "D·100 / PK 1", size: 15, subSize: 14, mono: true, r: 12 }, options);
    card(s, "mini-uk", { x: MINI.cardX, y: MINI.ukY, w: MINI.cardW, h: MINI.cardH, text: "PRIMARY", sub: "id 1", size: 18, subSize: 14, mono: true, r: 12 }, options);
    s.line("mini-hairPk", { x: MINI.cardX + MINI.cardW, y: MINI_ROW.pk, x2: MINI.batchX - 18, y2: MINI_ROW.pk, stroke: COLOR.hairline, lw: 2, z: 2 }, options);
    s.line("mini-hairUk", { x: MINI.cardX + MINI.cardW, y: MINI_ROW.uk, x2: MINI.batchX - 18, y2: MINI_ROW.uk, stroke: COLOR.hairline, lw: 2, z: 2 }, options);
    wire(s, "mini-linkBatch", [[MINI.batchX, MINI_ROW.pk + 18], [MINI.batchX, MINI_ROW.uk - 22]], { color: BATCH_COLOR, lw: 3 }, options);
    wire(s, "mini-linkApi", [[MINI.apiX, MINI_ROW.pk + 18], [MINI.apiX, MINI_ROW.uk - 22]], { color: API_COLOR, lw: 3 }, options);
    wire(s, "mini-waitA", [[MINI.apiX - 18, MINI_ROW.pk], [MINI.batchX + 18, MINI_ROW.pk]], { color: COLOR.bad, lw: 3, head: true }, options);
    wire(s, "mini-waitB", [[MINI.batchX + 18, MINI_ROW.uk], [MINI.apiX - 18, MINI_ROW.uk]], { color: COLOR.bad, lw: 3, head: true }, options);
    Object.entries(lockSpec).forEach(([key, [x, y, isHeld, order]]) => lockIcon(s, `mini-${key}`, { x, y, size: 26, color: isHeld ? COLOR.lock : COLOR.faint, text: order, open: !isHeld }, options));
    centerPill(s, "mini-hdrBatch", { cx: MINI.batchX, y: MINI.headBatchY - 14, h: 28, text: "배치 트랜잭션 (1)", mono: false, size: 13, fill: COLOR.ink, color: COLOR.white, elevation: 0 }, options);
    centerPill(s, "mini-hdrApi", { cx: MINI.apiX, y: MINI.headApiY - 14, h: 28, text: "API 트랜잭션 (2)", mono: false, size: 13, fill: COLOR.accentInk, color: COLOR.white, elevation: 0 }, options);
  }

  function focusMini(s, activeIds) {
    MINI_IDS.forEach((id) => fadeTo(s, id, activeIds.includes(id) ? 1 : DIM, { dur: 0.4 }));
  }

  function clearConnectors(s) {
    MINI_CONNECTORS.forEach((id) => fadeTo(s, id, 0));
  }

  function connect(s, id, fromLine, to, midX, { at = 0, color = COLOR.accent } = {}) {
    const start = [CODE_RIGHT, codeLineY(fromLine)];
    return travel(s, id, [start, [midX, start[1]], [midX, to[1]], to], { color, lw: 2.5 }, { at, speed: 700 });
  }

  defineChapter({
    n: 45,
    eyebrow: "데드락",
    title: "데드락 기록은 인덱스 이름 네 개만 따라가면 읽힌다",
    steps: [
      {
        caption: "SHOW ENGINE INNODB STATUS 의 LATEST DETECTED DEADLOCK",
        note: "이 상황은 SHOW ENGINE INNODB STATUS 로 확인합니다. 출력에는 가장 최근에 감지된 데드락 하나만 남고, 전부 남기려면 innodb_print_all_deadlocks 를 켭니다.",
        enter(s) {
          const lines = deadlockLines();
          s.box("d45-code", { kind: "code", x: DEADLOCK_CODE.x, y: DEADLOCK_CODE.y, w: DEADLOCK_CODE.w, h: Math.round(lines.length * DEADLOCK_CODE.size * 1.55 + DEADLOCK_CODE.pad * 2), r: 12, fill: COLOR.dark, elevation: 1, lines, size: DEADLOCK_CODE.size, hl: null, pad: DEADLOCK_CODE.pad, z: 8 }, { delay: 0.1 });
          drawMiniRing(s, { delay: 0.5 });
        },
      },
      {
        caption: "실행하던 쿼리는 배치의 UPDATE 와 API 의 UPDATE 다",
        note: "먼저 두 트랜잭션이 실행하던 쿼리입니다. 1번은 구매확정 배치의 UPDATE 이고 2번은 반품 신청 API 의 UPDATE 입니다.",
        enter(s) {
          clearConnectors(s);
          s.set("d45-code", { hl: [2, 8] });
          focusMini(s, ["mini-hdrBatch", "mini-hdrApi", "mini-linkBatch", "mini-linkApi"]);
          connect(s, "c45-batchHdr", 2, [MINI.batchX - pillWidth("배치 트랜잭션 (1)", { size: 13, mono: false }) / 2, MINI.headBatchY], 870, { at: 0.1 });
          connect(s, "c45-apiHdr", 8, [MINI.apiX - pillWidth("API 트랜잭션 (2)", { size: 13, mono: false }) / 2, MINI.headApiY], 890, { at: 0.1 });
        },
      },
      {
        caption: "HOLDS THE LOCK(S) 아래 인덱스 이름이 이미 쥔 락이다",
        note: "HOLDS THE LOCK(S) 아래에 있는 인덱스 이름이 각 트랜잭션이 이미 쥔 락입니다. 1번 트랜잭션은 idx_status_delivered_at 을, 2번 트랜잭션은 PRIMARY 를 쥐고 있습니다.",
        enter(s) {
          clearConnectors(s);
          s.set("d45-code", { hl: [4, 10] });
          focusMini(s, ["mini-pk", "mini-uk", "mini-Lb", "mini-La", "mini-hairPk", "mini-hairUk"]);
          connect(s, "c45-holdPk", 4, [MINI.cardX, MINI_ROW.pk - 14], 885, { at: 0.1 });
          connect(s, "c45-holdUk", 10, [MINI.cardX, MINI_ROW.uk + 14], 885, { at: 0.1 });
        },
      },
      {
        caption: "WAITING FOR 아래 인덱스 이름이 기다리는 락이다",
        note: "WAITING FOR 아래는 기다리는 락입니다. 1번은 PRIMARY 를, 2번은 idx_status_delivered_at 을 기다립니다. 서로 상대가 쥔 락을 기다리는 모양입니다.",
        enter(s) {
          clearConnectors(s);
          s.set("d45-code", { hl: [6, 12] });
          focusMini(s, ["mini-pk", "mini-uk", "mini-Wa", "mini-Wb", "mini-waitA", "mini-waitB", "mini-hairPk", "mini-hairUk"]);
          connect(s, "c45-waitUk", 6, [MINI.cardX, MINI_ROW.uk - 14], 900, { at: 0.1, color: COLOR.bad });
          connect(s, "c45-waitPk", 12, [MINI.cardX, MINI_ROW.pk + 14], 915, { at: 0.1, color: COLOR.bad });
        },
      },
      {
        caption: "WE ROLL BACK TRANSACTION (2): API 가 롤백된다",
        note: "마지막 줄은 InnoDB 가 2번 트랜잭션을 롤백했다는 뜻입니다. 인덱스 이름 네 개만 따라가면 누가 무엇을 쥐고 무엇을 기다리는지 읽힙니다.",
        enter(s) {
          clearConnectors(s);
          s.set("d45-code", { hl: [13] });
          focusMini(s, ["mini-hdrApi", "mini-linkApi", "mini-La", "mini-Wa"]);
          const arrive = connect(s, "c45-roll", 13, [MINI.apiX - pillWidth("API 트랜잭션 (2)", { size: 13, mono: false }) / 2, MINI.headApiY], 890, { at: 0.1, color: COLOR.bad });
          s.set("mini-hdrApi", { text: "API 트랜잭션 (2) 롤백" });
          s.tween(s.get("mini-hdrApi"), { fill: COLOR.bad }, { dur: 0.5, delay: arrive });
        },
      },
    ],
  });

  /* ---------- 46장: 감지와 롤백 ---------- */

  function blink(s, ids, { delay = 0, times = 2 } = {}) {
    ids.forEach((id) => {
      const sprite = s.get(id);
      if (!sprite) return;
      for (let count = 0; count < times; count++) {
        s.tween(sprite, { alpha: 0.2 }, { dur: 0.15, delay: delay + count * 0.4 });
        s.tween(sprite, { alpha: 1 }, { dur: 0.15, delay: delay + count * 0.4 + 0.2 });
      }
    });
  }

  const CLOCK_CARD = { x: 1000, y: 640, w: 480, h: 110 };

  defineChapter({
    n: 46,
    eyebrow: "데드락",
    title: "InnoDB 는 사이클을 찾아 한쪽을 롤백한다",
    keep: [...TREE_KEEP, "redBox-*", "ring-*"],
    steps: [
      {
        caption: "서로 기다리는 사이클이 닫혀 있다",
        note: "서로를 기다리는 사이클이 닫혔습니다. 이 상태를 InnoDB 가 어떻게 처리하는지 보겠습니다.",
        enter(s) {
          s.world.layouts = drawTokenTrees(s, { table: "order" });
          focusRecords(s, s.world.layouts);
          drawFullRing(s, s.world.layouts);
        },
      },
      {
        caption: "사이클이 즉시 감지되고 락 대기 타임아웃 50초 시계는 시작도 안 한다",
        note: "InnoDB 는 대기 관계를 따라가다가 사이클이 닫힌 것을 바로 알아냅니다. 락 대기 타임아웃 50초가 지나기를 기다리지 않고, 그 시계는 시작도 하기 전에 한쪽이 정해집니다.",
        enter(s) {
          const { layouts } = s.world;
          const core = ringCorePoint(layouts);
          card(s, "d46-clock", { ...CLOCK_CARD, text: "락 대기 타임아웃 50초", sub: "경과 0초", size: 19, subSize: 15 }, { delay: 0.2 });
          s.box("d46-clockbar", { x: CLOCK_CARD.x + 40, y: CLOCK_CARD.y + CLOCK_CARD.h - 24, w: CLOCK_CARD.w - 80, h: 10, r: 5, fill: COLOR.skeleton, z: 9 }, { delay: 0.2 });
          blink(s, ["ring-waitA", "ring-waitB", "ring-core"], { delay: 0.2 });
          ringCore(s, layouts, "데드락 감지", true, { dur: 0 });
          send(s, [[core.cx, core.y + 20], [core.cx, 700], [CLOCK_CARD.x, 700]], { text: "감지", at: 1.1, speed: 600, fill: COLOR.bad, onArrive: () => s.set("d46-clock", { sub: "경과 0초: 시작도 하기 전에 감지" }) });
        },
      },
      {
        caption: "바꾼 row 가 적은 반품 신청 API 가 ERROR 1213 으로 롤백된다",
        note: "InnoDB 는 한쪽을 골라 롤백합니다. 이번에는 바꾼 row 가 적은 반품 신청 API 가 ERROR 1213 으로 롤백됩니다. 롤백은 실패한 쿼리 하나가 아니라 그 트랜잭션 전체입니다.",
        enter(s) {
          const { layouts } = s.world;
          const left = ringPoint(layouts, "Wa");
          centerPill(s, "d46-victim", { cx: ringCorePoint(layouts).cx, y: left.y + 40, h: 30, text: "API: 바꾼 row 가 적어 롤백, ERROR 1213", mono: false, size: 14, fill: COLOR.badSoft, color: COLOR.bad, elevation: 0 }, { delay: 0.1 });
          ["ring-La", "ring-La-tag", "ring-Wa", "ring-Wa-tag", "ring-apiLink", "ring-waitA", "ring-waitB"].forEach((id) => fadeTo(s, id, 0, { delay: 0.7, dur: 0.6 }));
          ringCore(s, layouts, "API 롤백", true, { dur: 0 });
        },
      },
      {
        caption: "배치는 기다리던 락을 얻어 계속 진행하고 락이 풀린다",
        note: "남은 배치는 기다리던 락을 얻어서 계속 진행하고, 끝나면 락이 풀립니다.",
        enter(s) {
          const { layouts } = s.world;
          fadeTo(s, "d46-victim", 0);
          fadeTo(s, "ring-core", 0);
          s.set("ring-Wb", { fill: COLOR.lock, open: false });
          ["ring-Lb", "ring-Lb-tag", "ring-Wb", "ring-Wb-tag", "ring-batchLink"].forEach((id) => fadeTo(s, id, 0, { delay: 1.2, dur: 0.6 }));
          centerPill(s, "d46-done", { cx: ringCorePoint(layouts).cx, y: ringCorePoint(layouts).y - 15, h: 30, text: "배치 완료: 락이 풀림", mono: false, size: 14, fill: COLOR.skeleton, color: COLOR.body, elevation: 0 }, { delay: 1.6 });
        },
      },
    ],
  });

  /* ---------- 47장: 1213 뒤의 재시도 ---------- */

  const TX = { laneA: 300, laneB: 470, h: 64, w: 160, insertX: 370, updateX: 550, markerX: 735 };
  const BLOCK_STYLE = {
    ok: { fill: COLOR.white, stroke: null, dash: null, color: COLOR.ink, elevation: 1 },
    fail: { fill: COLOR.badSoft, stroke: COLOR.bad, dash: null, color: COLOR.bad, elevation: 0 },
    gone: { fill: COLOR.skeleton, stroke: COLOR.faint, dash: [5, 4], color: COLOR.muted, elevation: 0 },
    missing: { fill: null, stroke: COLOR.bad, dash: [6, 5], color: COLOR.bad, elevation: 0 },
  };

  function txBlock(s, id, { x, y, w = TX.w, text, state }, options) {
    return s.box(id, { x, y, w, h: TX.h, r: 12, text, size: 17, mono: false, lw: 1.5, z: 6, ...BLOCK_STYLE[state] }, options);
  }

  const restyleBlock = (s, id, state) => s.set(id, BLOCK_STYLE[state]);
  const txCenterY = (laneY) => laneY + TX.h / 2;

  defineChapter({
    n: 47,
    eyebrow: "데드락",
    title: "1213 을 받으면 트랜잭션 전체를 쉬었다가 다시 실행한다",
    steps: [
      {
        caption: "UPDATE 가 1213 을 받으면 앞의 INSERT 도 함께 롤백된다",
        note: "데드락이 나도 DB 는 멈추지 않지만 요청 하나가 실패하므로 재시도가 필요합니다. 그런데 이력 INSERT 와 UPDATE 가 든 트랜잭션에서 UPDATE 가 1213 을 받으면, 앞에서 성공한 INSERT 도 함께 롤백됩니다.",
        enter(s) {
          [["A", TX.laneA, "UPDATE 한 문장만\n다시 보낸다", "잘못된 재시도"], ["B", TX.laneB, "트랜잭션 전체를\n다시 실행한다", "올바른 재시도"]].forEach(([name, laneY, title, sub], index) => {
            card(s, `q47-label${name}`, { x: 70, y: laneY - 10, w: 250, h: TX.h + 20, text: title, sub, size: 17, subSize: 13 }, { delay: index * 0.15 });
            txBlock(s, `q47-${name}-insert`, { x: TX.insertX, y: laneY, text: "INSERT 이력", state: "ok" }, { delay: 0.3 + index * 0.15 });
            txBlock(s, `q47-${name}-update`, { x: TX.updateX, y: laneY, text: "UPDATE", state: "fail" }, { delay: 0.5 + index * 0.15 });
            send(s, [[TX.updateX, txCenterY(laneY)], [TX.insertX + TX.w / 2, txCenterY(laneY)]], { text: "롤백", fill: COLOR.bad, at: 1.4, speed: 200, onArrive: () => restyleBlock(s, `q47-${name}-insert`, "gone") });
          });
          s.line("q47-marker", { x: TX.markerX, y: TX.laneA - 30, x2: TX.markerX, y2: 640, stroke: COLOR.bad, lw: 2, dash: [7, 5], z: 4 }, { delay: 0.8 });
          pill(s, "q47-marker-tag", { x: TX.markerX - 56, y: TX.laneA - 62, w: 112, h: 28, text: "ERROR 1213", size: 13, fill: COLOR.badSoft, color: COLOR.bad, elevation: 0 }, { delay: 0.8 });
          s.line("q47-axis", { x: TX.insertX, y: 640, x2: 1500, y2: 640, stroke: COLOR.faint, lw: 2, head: true, z: 3 }, { delay: 0.6 });
          label(s, "q47-axis-label", { x: 1470, y: 664, text: "시간", size: 14, color: COLOR.muted, weight: 500 }, { delay: 0.6 });
        },
      },
      {
        caption: "UPDATE 한 문장만 다시 보내면 이력 INSERT 가 빠진다",
        note: "UPDATE 한 문장만 다시 보내면 갱신은 반영되지만, 이미 롤백된 이력 INSERT 는 되살아나지 않습니다. 이력이 빠진 채로 값만 바뀝니다.",
        enter(s) {
          const y = txCenterY(TX.laneA);
          txBlock(s, "q47-A-insert2", { x: 775, y: TX.laneA, text: "INSERT 이력", state: "missing" }, { delay: 0.2 });
          const arrive = send(s, [[TX.updateX + TX.w, y], [955, y]], { text: "재전송", at: 0.1, speed: 500 });
          txBlock(s, "q47-A-update2", { x: 955, y: TX.laneA, text: "UPDATE", state: "ok" }, { delay: arrive });
          centerPill(s, "q47-A-result", { cx: 1035, y: TX.laneA + TX.h + 16, h: 30, text: "이력 INSERT 가 빠진 채 UPDATE 만 반영된다", mono: false, size: 15, fill: COLOR.badSoft, color: COLOR.bad, elevation: 0 }, { delay: arrive + 0.2 });
        },
      },
      {
        caption: "트랜잭션 전체를 backoff 를 두고 다시 실행한다: 재시도 1/3",
        note: "트랜잭션 전체를 다시 실행해야 합니다. 다시 실행하기 전에 backoff 를 두는데, backoff 는 재시도 사이에 두는 대기 시간입니다. 횟수 제한을 두고 재시도하면 이력과 갱신이 모두 반영됩니다.",
        enter(s) {
          const y = txCenterY(TX.laneB);
          fillGrowingBox(s, "q47-B-backoff", { x: 775, y: TX.laneB, w: 180, h: TX.h, r: 12, size: 16, fill: COLOR.skeleton, stroke: COLOR.faint, text: "backoff 대기", color: COLOR.body }, { dur: 1.0 });
          const arrive = send(s, [[955, y], [1495, y]], { text: "재실행", at: 1.1, speed: 520 });
          [["insert", "INSERT 이력", 975], ["update", "UPDATE", 1155], ["commit", "COMMIT", 1335]].forEach(([name, text, x]) => {
            txBlock(s, `q47-B-${name}2`, { x, y: TX.laneB, text, state: "ok" }, { delay: 1.1 + (x + TX.w / 2 - 955) / 520, dur: 0.3 });
          });
          centerPill(s, "q47-B-counter", { cx: 1055, y: TX.laneB - 44, h: 28, text: "재시도 1/3", mono: false, size: 14, fill: COLOR.gapSoft, color: COLOR.accentInk, elevation: 0 }, { delay: 1.1 });
          centerPill(s, "q47-B-result", { cx: 1105, y: TX.laneB + TX.h + 16, h: 30, text: "이력 INSERT 와 UPDATE 가 모두 반영된다", mono: false, size: 15, fill: COLOR.skeleton, color: COLOR.ink, elevation: 0 }, { delay: arrive });
        },
      },
    ],
  });

  /* ---------- 48장: 같은 순서로 잠그기 ---------- */

  const BATCH_SQL = [
    "SELECT order_no FROM orders WHERE status = 'DELIVERED' AND delivered_at < 250;",
    "SELECT * FROM orders WHERE order_no IN ('o1', 'o2') FOR UPDATE SKIP LOCKED;",
    "UPDATE orders SET status = 'CONFIRMED' WHERE order_no IN ('o1', 'o2') AND status = 'DELIVERED';",
  ].join("\n");
  const SQL_STEP_TEXT = [
    { title: "구매확정 배치 SQL 세 단계", sub: "후보 선택, 주문번호로 잠그기, 조건 다시 확인" },
    { title: "1. 락 없이 후보를 고른다", sub: "일반 SELECT 라서 자물쇠가 붙지 않는다" },
    { title: "2. 주문번호로 잠근다", sub: "uk_order_no 에서 시작하므로 API 와 같은 순서다" },
    { title: "3. 조건을 다시 확인하며 확정한다", sub: "고른 뒤 상태가 바뀐 주문은 확정하지 않는다" },
    { title: "배치와 API 가 같은 방향으로 잠근다", sub: "먼저 온 쪽이 끝나기를 기다리기만 한다" },
  ];

  function setSqlStep(s, index, hl) {
    s.set("d48-code", { hl });
    const text = SQL_STEP_TEXT[index];
    s.set("d48-explain", { text: text.title, sub: text.sub });
  }

  defineChapter({
    n: 48,
    eyebrow: "해결",
    title: "모든 경로가 같은 순서로 잠그면 데드락 경로가 없어진다",
    steps: [
      {
        caption: "구매확정 배치의 SQL 을 세 단계로 바꾼다",
        note: "구매확정 배치의 SQL 을 세 단계로 바꿉니다. 지금의 배치는 idx_status_delivered_at 에서 시작해서 API 와 잠그는 순서가 반대입니다.",
        enter(s) {
          s.world.layouts = drawTokenTrees(s, { table: "order" });
          const { layouts } = s.world;
          const routes = tokenRoutes(layouts);
          wire(s, "d48-old1", routes.batchExToPk, { color: BATCH_COLOR, lw: 3.5, head: true }, { noFade: false, delay: 0.9 });
          wire(s, "d48-api1", routes.apiUkToPk, { color: API_COLOR, lw: 3.5, head: false }, { noFade: false, delay: 1.0 });
          wire(s, "d48-api2", routes.apiPkToEx, { color: API_COLOR, lw: 3.5, head: true }, { noFade: false, delay: 1.0 });
          sqlBlock(s, "d48-code", { x: 80, y: 650, w: 860, source: BATCH_SQL, size: 14 }, { delay: 0.6 });
          card(s, "d48-explain", { x: 960, y: 650, w: 560, h: 110, text: SQL_STEP_TEXT[0].title, sub: SQL_STEP_TEXT[0].sub, size: 20, subSize: 15 }, { delay: 0.7 });
        },
      },
      {
        caption: "1단계: 후보를 락 없는 일반 SELECT 로 고른다",
        note: "먼저 락을 거는 일 없이 일반 SELECT 로 확정할 후보를 고릅니다. 이 단계에서는 자물쇠가 하나도 붙지 않습니다.",
        enter(s) {
          setSqlStep(s, 1, [0]);
          const { layouts } = s.world;
          const cell = tokenEntry(layouts, "ex", 1);
          send(s, [[950, 680], [cell.cx, 680], [cell.cx, cell.y + cell.h]], { text: "읽기", at: 0.2, speed: 700, onArrive: () => centerPill(s, "d48-nolock", { cx: cell.cx, y: 508, h: 24, text: "자물쇠 없음", mono: false, size: 12, fill: COLOR.skeleton, color: COLOR.body, elevation: 0 }, { dur: 0.3 }) });
        },
      },
      {
        caption: "2단계: FOR UPDATE SKIP LOCKED 로 uk_order_no 부터 잠근다",
        note: "후보 주문번호로 uk_order_no 를 바로 찾아 FOR UPDATE SKIP LOCKED 로 잠급니다. 잠그는 순서가 uk_order_no, PRIMARY 로 바뀌어 API 와 같아집니다. 이미 잠긴 row 는 기다리지 않고 건너뜁니다.",
        enter(s) {
          setSqlStep(s, 2, [1]);
          fadeTo(s, "d48-nolock", 0);
          const { layouts } = s.world;
          const routes = tokenRoutes(layouts);
          ["d48-old1", "d48-old2"].forEach((id) => fadeTo(s, id, 0));
          tokenLock(s, "d48-batch-lock1", layouts, "uk", "batch", 1, { delay: 0.1 });
          const arrive = travel(s, "d48-new1", routes.batchUkToPk, { color: BATCH_COLOR, lw: 3.5 }, { at: 0.4, text: "배치", speed: 900 });
          tokenLock(s, "d48-batch-lock2", layouts, "pk", "batch", 2, { delay: arrive });
        },
      },
      {
        caption: "3단계: UPDATE 가 조건을 다시 확인하며 마지막 인덱스를 잠근다",
        note: "UPDATE 에 status = 'DELIVERED' 조건을 다시 붙여서, 후보를 고른 뒤에 반품 신청처럼 상태가 바뀐 주문은 확정하지 않게 확인합니다. status 가 바뀌므로 idx_status_delivered_at 레코드가 마지막으로 잠깁니다.",
        enter(s) {
          setSqlStep(s, 3, [2]);
          const { layouts } = s.world;
          const routes = tokenRoutes(layouts);
          ["d48-old1", "d48-old2"].forEach((id) => fadeTo(s, id, 0));
          tokenLock(s, "d48-batch-lock1", layouts, "uk", "batch", 1, SNAP);
          tokenLock(s, "d48-batch-lock2", layouts, "pk", "batch", 2, SNAP);
          wire(s, "d48-new1", routes.batchUkToPk, { color: BATCH_COLOR, lw: 3.5, head: true });
          const arrive = travel(s, "d48-new2", routes.batchPkToEx, { color: BATCH_COLOR, lw: 3.5 }, { at: 0.2, text: "확정", speed: 900 });
          tokenLock(s, "d48-batch-lock3", layouts, "ex", "batch", 3, { delay: arrive });
        },
      },
      {
        caption: "배치와 API 의 경로가 같은 방향이라 먼저 온 쪽만 기다리게 된다",
        note: "이제 배치와 API 가 같은 방향으로 잠급니다. API 가 늦게 오면 배치가 끝나기를 기다리기만 하고, 서로를 기다리는 사이클은 만들어지지 않습니다.",
        enter(s) {
          setSqlStep(s, 4, null);
          const { layouts } = s.world;
          const routes = tokenRoutes(layouts);
          ["d48-old1", "d48-old2"].forEach((id) => fadeTo(s, id, 0));
          tokenLock(s, "d48-batch-lock1", layouts, "uk", "batch", 1, SNAP);
          tokenLock(s, "d48-batch-lock2", layouts, "pk", "batch", 2, SNAP);
          tokenLock(s, "d48-batch-lock3", layouts, "ex", "batch", 3, SNAP);
          wire(s, "d48-new1", routes.batchUkToPk, { color: BATCH_COLOR, lw: 3.5, head: true });
          wire(s, "d48-new2", routes.batchPkToEx, { color: BATCH_COLOR, lw: 3.5, head: true });
          const ukCell = tokenEntry(layouts, "uk", 1);
          const arriveWait = send(s, [[ukCell.cx + STUB, 540], [ukCell.cx + STUB, ukCell.y + ukCell.h]], { text: "API", fill: COLOR.accentInk, at: 0.1, speed: 300 });
          lockIcon(s, "d48-api-wait", { x: ukCell.cx + LOCK_SIDE, y: ukCell.y + ukCell.h + 26, size: 24, color: COLOR.faint, text: "1", open: true }, { delay: arriveWait, dur: 0.3 });
          centerPill(s, "d48-wait-note", { cx: ukCell.cx + 60, y: 508, h: 26, text: "배치가 쥐고 있어 기다림", mono: false, size: 13, fill: COLOR.lockSoft, color: COLOR.lockInk, elevation: 0 }, { delay: arriveWait });
          const release = arriveWait + 0.7;
          ["d48-batch-lock1", "d48-batch-lock2", "d48-batch-lock3", "d48-wait-note"].forEach((id) => s.after(release, () => fadeTo(s, id, 0)));
          s.after(release, () => { s.set("d48-api-wait", { fill: COLOR.lock, open: false }); });
          const first = travel(s, "d48-api-run1", routes.apiUkToPk, { color: API_COLOR, lw: 3.5 }, { at: release + 0.2, text: "API", fill: COLOR.accentInk, speed: 1500 });
          tokenLock(s, "d48-api-lock2", layouts, "pk", "api", 2, { delay: first });
          const second = travel(s, "d48-api-run2", routes.apiPkToEx, { color: API_COLOR, lw: 3.5 }, { at: first + 0.1, text: "API", fill: COLOR.accentInk, speed: 1500 });
          tokenLock(s, "d48-api-lock3", layouts, "ex", "api", 3, { delay: second });
        },
      },
    ],
  });

  /* ---------- 49장: 같은 실험을 다시 돌린다 ---------- */

  const TOKEN_CARD = { w: 260, h: 130, y: 300 };
  const TOKEN_X = { o1: 480, o2: 860 };
  const TOKEN_MID = { o1: 610, o2: 990 };
  const TOKEN_ROADS = {
    api: [[330, 650], [330, 365], [480, 365]],
    batchO1: [[1270, 650], [1270, 520], [610, 520], [610, 430]],
    batchO2: [[1270, 650], [1270, 520], [990, 520], [990, 430]],
  };
  const TOKEN_ALT_ROAD = [[1270, 694], [1270, 740], [440, 740], [440, 395], [480, 395]];

  function orderCard(s, key, status, options) {
    return card(s, `d49-${key}`, { x: TOKEN_X[key], y: TOKEN_CARD.y, w: TOKEN_CARD.w, h: TOKEN_CARD.h, text: key, sub: status, size: 28, subSize: 16, mono: true }, options);
  }

  defineChapter({
    n: 49,
    eyebrow: "해결",
    title: "같은 실험을 다시 돌리면 에러 없이 끝난다",
    steps: [
      {
        caption: "같은 두 주문 o1, o2 로 배치와 API 를 다시 돌린다",
        note: "같은 실험을 다시 돌려 보겠습니다. 주문은 o1 과 o2 두 개이고, 둘 다 배송 완료 시각이 250 보다 작아서 배치의 구매확정 후보입니다. API 는 그중 o1 의 반품을 신청하려고 합니다.",
        enter(s) {
          orderCard(s, "o1", "DELIVERED", { delay: 0.1 });
          orderCard(s, "o2", "DELIVERED", { delay: 0.2 });
          pill(s, "d49-api", { x: 230, y: 650, w: 200, h: 44, text: "반품 신청 API", mono: false, size: 17, fill: COLOR.accentInk, color: COLOR.white, elevation: 1 }, { delay: 0.3 });
          pill(s, "d49-batch", { x: 1170, y: 650, w: 200, h: 44, text: "구매확정 배치", mono: false, size: 17, fill: COLOR.ink, color: COLOR.white, elevation: 1 }, { delay: 0.3 });
          Object.entries(TOKEN_ROADS).forEach(([name, points]) => wire(s, `d49-road-${name}`, points, { color: COLOR.line, lw: 2 }, { noFade: false, delay: 0.4 }));
          lockSprite(s, "d49-lock1", { x: TOKEN_X.o1 + TOKEN_CARD.w - 28, y: TOKEN_CARD.y + 28, size: 28, alpha: 0 }, SNAP);
          lockSprite(s, "d49-lock2", { x: TOKEN_X.o2 + TOKEN_CARD.w - 28, y: TOKEN_CARD.y + 28, size: 28, alpha: 0 }, SNAP);
          pill(s, "d49-note", { x: 400, y: 560, w: 400, h: 30, text: "", mono: false, size: 15, fill: COLOR.skeleton, color: COLOR.ink, elevation: 0, alpha: 0 }, SNAP);
        },
      },
      {
        caption: "API 는 기다리지 않고 o1 의 반품을 신청한다",
        note: "API 는 uk_order_no 의 o1 부터 잠그기 때문에 기다릴 일이 없고, o1 의 status 를 RETURNING 으로 바꿉니다.",
        enter(s) {
          send(s, TOKEN_ROADS.api, { text: "API", fill: COLOR.accentInk, at: 0.2, speed: 500, onArrive: () => {
            fadeTo(s, "d49-lock1", 1);
            s.set("d49-o1", { sub: "DELIVERED → RETURNING", stroke: COLOR.lock, lw: 2.5 });
          } });
          centerPill(s, "d49-note", { cx: 430, y: 560, h: 30, text: "기다리지 않고 바로 반품 신청", mono: false, size: 15, fill: COLOR.skeleton, color: COLOR.ink, elevation: 0 }, { dur: 0 });
          fadeTo(s, "d49-note", 1, { delay: 0.9 });
        },
      },
      {
        caption: "배치는 잠긴 o1 을 건너뛰고 o2 만 확정한다",
        note: "배치는 FOR UPDATE SKIP LOCKED 로 잠그다가 API 가 쥔 o1 을 건너뛰고, 잠글 수 있는 o2 만 확정합니다. 기다림이 없으니 사이클도 생기지 않습니다.",
        enter(s) {
          fadeTo(s, "d49-note", 0);
          const arrive = send(s, TOKEN_ROADS.batchO1, { text: "배치", at: 0.2, speed: 900 });
          s.after(arrive, () => centerPill(s, "d49-note", { cx: 610, y: 560, h: 30, text: "o1 은 잠겨 있어 건너뜀", mono: false, size: 15, fill: COLOR.skeleton, color: COLOR.ink, elevation: 0 }, { dur: 0 }));
          s.after(arrive + 0.05, () => fadeTo(s, "d49-note", 1));
          const hop = send(s, [[610, 430], [610, 520], [990, 520], [990, 430]], { text: "확정", at: arrive + 0.5, speed: 700, onArrive: () => {
            fadeTo(s, "d49-lock2", 1);
            s.set("d49-o2", { stroke: COLOR.lock, lw: 2.5, sub: "CONFIRMED", subColor: COLOR.ink });
          } });
          s.after(hop + 0.2, () => fadeTo(s, "d49-lock2", 0));
        },
      },
      {
        caption: "다음 회차에 o1 은 DELIVERED 가 아니라서 확정하지 않는다",
        note: "다음 회차에는 o1 의 status 가 이미 RETURNING 입니다. DELIVERED 가 아니므로 배치의 확정 후보에서 빠지고 확정하지 않습니다.",
        enter(s) {
          fadeTo(s, "d49-note", 0);
          fadeTo(s, "d49-lock1", 0);
          s.set("d49-o1", { stroke: null, lw: 1.5 });
          const arrive = send(s, TOKEN_ROADS.batchO1, { text: "배치", at: 0.2, speed: 900 });
          s.after(arrive, () => centerPill(s, "d49-note", { cx: 610, y: 560, h: 30, text: "RETURNING 은 확정 대상이 아니라 안 건드림", mono: false, size: 15, fill: COLOR.skeleton, color: COLOR.ink, elevation: 0 }, { dur: 0 }));
          s.after(arrive + 0.05, () => fadeTo(s, "d49-note", 1));
          send(s, TOKEN_ROADS.batchO1.slice().reverse(), { text: "건너뜀", at: arrive + 0.4, speed: 900 });
        },
      },
      {
        caption: "조건을 더 붙이면 순서가 다시 엇갈릴 수 있어 재시도는 둔다",
        note: "다만 데드락이 완전히 사라졌다고 말할 수는 없습니다. 조건을 더 붙이면 옵티마이저가 다른 인덱스를 골라서 잠그는 순서가 다시 엇갈릴 수 있으므로, 1213 재시도는 그대로 둡니다.",
        enter(s) {
          fadeTo(s, "d49-note", 0);
          const arrive = travel(s, "d49-alt", TOKEN_ALT_ROAD, { color: COLOR.bad, lw: 3, dash: [8, 6] }, { at: 0.2, text: "다른 인덱스", fill: COLOR.bad, speed: 600 });
          centerPill(s, "d49-warn", { cx: 800, y: 560, h: 34, text: "조건을 더 붙이면 옵티마이저가 다른 인덱스를 골라 순서가 다시 엇갈릴 수 있다", mono: false, size: 16, fill: COLOR.lockSoft, color: COLOR.lockInk, elevation: 0 }, { delay: arrive });
          centerPill(s, "d49-retry", { cx: 800, y: 610, h: 34, text: "그래서 1213 재시도는 그대로 둔다", mono: false, size: 16, fill: COLOR.skeleton, color: COLOR.ink, elevation: 0 }, { delay: arrive + 0.5 });
        },
      },
    ],
  });
})();

export default {};
</script>
