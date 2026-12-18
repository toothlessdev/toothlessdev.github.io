<script lang="ts">
// @ts-nocheck
/** 통합과 마무리 (50~53장) */
import { COLOR, AREA, DIM, DECK_STEPS, defineChapter, defineStatement, buildSteps, isHangul, textWidth, card, pill, label, skeleton, lockIcon, elbow, wire, growWire, send, drawTree, treeCell, versionCard, chainPointer, SQL_COLOR, SQL_KEYWORDS, highlightSql, sqlBlock, chainSlot, snapshotLine, moveSnapshotLine, readerMarker, ROW_SCENE, ROW_ANCHOR, buildBase, setRowValue, buildLocals, readPath, writePath, TOKEN_ROWS, TOKEN_TREE_FRAME, tokenTreeLevels, drawTokenTrees, tokenEntry, lockAt, leafLine, CHAPTER_KEEP } from "./InnodbShared.vue";

(() => {
  const UNLIT = 0.55;
  const SELECT_PIECE_SPEED = 560;

  const idsWithPrefix = (s, prefix) => s.ids().filter((id) => id.startsWith(prefix) && !id.endsWith("-bg"));
  const lightGroup = (s, prefix) => idsWithPrefix(s, prefix).forEach((id) => s.tween(s.get(id), { alpha: 1 }, { dur: 0.4 }));
  const fadeGroup = (s, prefix) => idsWithPrefix(s, prefix).forEach((id) => s.tween(s.get(id), { alpha: UNLIT }, { dur: 0.4 }));

  /* ---------- 50장: 트리의 리프 레코드에서 체인이 뻗는다 ---------- */

  const TREE_LEVELS = [
    [{ id: "root", keys: ["3"], children: ["l0", "l1"] }],
    [
      { id: "l0", keys: ["1", "2"], children: [] },
      { id: "l1", keys: ["3", "4"], children: [] },
    ],
  ];
  const RECORD = { x: 612, y: 360, w: 84, h: 56, cx: 654 };
  const ROOT_CENTER = { x: 780, y: 278 };
  const LEAF_CENTER = { x: 612, y: 388 };
  const BUS_Y = 333;
  const CHAIN = { x: 529, y: 470 };
  const QUERY_X = 100;

  const routeDownTree = [[ROOT_CENTER.x, ROOT_CENTER.y], [ROOT_CENTER.x, BUS_Y], [LEAF_CENTER.x, BUS_Y], [LEAF_CENTER.x, LEAF_CENTER.y], [RECORD.cx, LEAF_CENTER.y]];
  const routeDownChain = () => {
    const latest = chainSlot(0, CHAIN);
    const previous = chainSlot(1, CHAIN);
    const rightEdge = latest.x + latest.w;
    return [
      [RECORD.cx, RECORD.y + RECORD.h], [RECORD.cx, latest.y + latest.h / 2], [rightEdge, latest.y + latest.h / 2],
      [rightEdge + 34, latest.y + latest.h / 2], [rightEdge + 34, previous.y + previous.h / 2], [RECORD.cx, previous.y + previous.h / 2],
    ];
  };

  function queryBlock(s, prefix, { y, text, source }, options) {
    pill(s, `${prefix}-tag`, { x: QUERY_X, y: y - 32, text, mono: false, size: 13, h: 26 }, options);
    sqlBlock(s, prefix, { x: QUERY_X, y, w: 300, source, size: 16 }, options);
  }

  defineChapter({
    n: 50,
    eyebrow: "통합과 마무리",
    title: "트리의 리프 레코드에서 버전 체인이 뻗는다",
    steps: [
      {
        caption: "PK 트리의 리프에 있는 재고 레코드 하나를 고른다",
        note: "마지막으로 앞에서 따로 본 두 구조를 한 그림에서 만나게 하겠습니다. 재고 row 는 PK 트리의 맨 아래 리프에 레코드로 저장되어 있고, 그중 하나를 골랐습니다.",
        enter(s) {
          drawTree(s, "tree", { x: 520, y: 250, w: 520, levels: TREE_LEVELS, nodeH: 56, levelGap: 110, cellW: 84 });
          s.box("rec-sel", { x: RECORD.x + 3, y: RECORD.y + 5, w: RECORD.w - 6, h: RECORD.h - 10, r: 6, fill: COLOR.gapSoft, stroke: COLOR.accent, lw: 2, z: 6.5 }, { delay: 0.5 });
          pill(s, "rec-tag", { x: 672, y: 426, w: 176, h: 26, text: "재고 row (id 2)", mono: false, size: 13, elevation: 0, fill: COLOR.gapSoft, color: COLOR.accentInk }, { delay: 0.6 });
        },
      },
      {
        caption: "리프의 레코드가 버전 체인의 최신 버전이다",
        note: "리프에 저장된 이 레코드가 그 row 의 가장 최신 버전입니다. 버전 체인은 따로 있는 것이 아니라 이 레코드에서 시작합니다.",
        enter(s) {
          const latest = chainSlot(0, CHAIN);
          versionCard(s, "v8", { ...latest, value: "8", txn: 25 }, { from: { x: RECORD.x, y: RECORD.y, w: RECORD.w, h: RECORD.h, r: 8 }, dur: 0.8 });
          wire(s, "rec-link", [[RECORD.cx, RECORD.y + RECORD.h], [RECORD.cx, latest.y]], { color: COLOR.faint, lw: 2, z: 3 }, { delay: 0.7, dur: 0.3, noFade: false });
          s.set("rec-tag", { text: "재고 row = 최신 버전" });
        },
      },
      {
        caption: "포인터를 따라 이전 버전이 아래로 이어진다",
        note: "이전 버전은 undo 로그에 있고, 최신 버전에서 포인터로 이어집니다. 파트 2 에서 본 체인이 사실은 트리의 리프 레코드에서 뻗어 나온 것입니다.",
        enter(s) {
          const slots = [0, 1, 2].map((index) => chainSlot(index, CHAIN));
          versionCard(s, "v9", { ...slots[1], value: "9", txn: 21 }, { from: "v8", delay: 0.1, dur: 0.6 });
          chainPointer(s, "p89", slots[0], slots[1], {}, { delay: 0.6, dur: 0.4, noFade: false });
          versionCard(s, "v10", { ...slots[2], value: "10", txn: 10 }, { from: "v9", delay: 1.0, dur: 0.6 });
          chainPointer(s, "p910", slots[1], slots[2], {}, { delay: 1.5, dur: 0.4, noFade: false });
        },
      },
      {
        caption: "일반 SELECT 는 체인을 따라 스냅샷 선 아래의 버전을 읽는다",
        note: "일반 SELECT 는 락을 걸지 않고 이 레코드를 찾아간 뒤, 포인터를 따라 내려가면서 스냅샷 선 아래에서 가장 새로 커밋된 버전을 고릅니다. 스냅샷 선 이후에 생긴 8 은 이 읽기에게 보이지 않아서 9 를 읽습니다.",
        enter(s) {
          const target = chainSlot(1, CHAIN);
          snapshotLine(s, "snap", { x: 480, y: 547, w: 380 }, { delay: 0.2 });
          queryBlock(s, "q1", { y: 235, text: "일반 SELECT", source: "SELECT stock FROM stock\nWHERE id = 2;" }, { delay: 0 });
          growWire(s, "q1-wire", [[QUERY_X + 300, ROOT_CENTER.y], [ROOT_CENTER.x, ROOT_CENTER.y]], { color: COLOR.line, lw: 2 }, { delay: 0.3, dur: 0.4 });
          const route = [[QUERY_X + 300, ROOT_CENTER.y], ...routeDownTree, ...routeDownChain().slice(1)];
          const arrive = send(s, route, { text: "SELECT", at: 0.8, speed: SELECT_PIECE_SPEED });
          s.after(arrive, () => s.set("v9", { stroke: COLOR.accent, lw: 2.5 }));
          readerMarker(s, "sel-reader", { x: 410, y: target.y + target.h / 2 - 14, text: "일반 SELECT" }, { delay: arrive });
          card(s, "res1", { x: 1110, y: target.y + target.h / 2 - 48, w: 380, h: 96, text: "읽은 값 9", sub: "스냅샷 선 아래에서 가장 새로 커밋된 버전", size: 26, subSize: 14, mono: false }, { delay: arrive });
        },
      },
      {
        caption: "잠금 읽기는 체인으로 내려가지 않고 이 레코드에 락을 건다",
        note: "잠금 읽기는 체인으로 내려가지 않습니다. 같은 레코드를 찾아가서 그 레코드에 락만 걸고, 최신 값인 8 을 읽습니다. 그래서 이 레코드를 잠그려는 다른 트랜잭션이 기다리게 됩니다.",
        enter(s) {
          ["v9", "v10", "p89", "p910", "snap", "snap-tag", "sel-reader", "res1", "q1", "q1-tag", "q1-wire"].forEach((id) => s.tween(s.get(id), { alpha: DIM }, { dur: 0.4 }));
          queryBlock(s, "q2", { y: 370, text: "잠금 읽기", source: "SELECT stock FROM stock\nWHERE id = 2 FOR UPDATE;" }, { delay: 0.3 });
          const route = [[QUERY_X + 300, 413], [460, 413], [460, ROOT_CENTER.y], ...routeDownTree];
          const arrive = send(s, route, { text: "FOR UPDATE", at: 0.9, speed: SELECT_PIECE_SPEED });
          lockIcon(s, "rec-lock", { x: RECORD.x + RECORD.w - 4, y: RECORD.y - 16, size: 26 }, { delay: arrive });
          s.after(arrive, () => {
            s.set("rec-sel", { stroke: COLOR.lock, fill: COLOR.lockSoft });
            s.set("v8", { stroke: COLOR.lock, lw: 2.5 });
          });
          card(s, "res2", { x: 1110, y: 340, w: 380, h: 96, text: "읽은 값 8 · 락 획득", sub: "체인으로 내려가지 않고 이 레코드에 락을 건다", size: 24, subSize: 14, mono: false }, { delay: arrive });
        },
      },
    ],
  });

  /* ---------- 엇갈린 락 순서 장면 (51장 둘째 줄, 52장 셋째 문장) ---------- */

  function laneGeometry(ox, cy) {
    return {
      batchPill: { x: ox, y: cy - 46 },
      apiPill: { x: ox + 546, y: cy + 20 },
      boxA: { x: ox + 140, y: cy - 46, w: 130, h: 44 },
      boxB: { x: ox + 356, y: cy + 2, w: 150, h: 44 },
      x1: ox + 300,
      x2: ox + 326,
      batchA: cy - 33,
      apiA: cy - 15,
      batchB: cy + 15,
      apiB: cy + 33,
    };
  }

  function drawCrossLanes(s, prefix, { ox, cy, delay = 0 }) {
    const g = laneGeometry(ox, cy);
    const speed = 420;
    pill(s, `${prefix}-pb`, { x: g.batchPill.x, y: g.batchPill.y, w: 90, h: 26, text: "정리 배치", mono: false, size: 13 }, { delay });
    pill(s, `${prefix}-pa`, { x: g.apiPill.x, y: g.apiPill.y, w: 90, h: 26, text: "갱신 API", mono: false, size: 13 }, { delay });
    card(s, `${prefix}-A`, { ...g.boxA, r: 10, text: "PRIMARY", size: 12, mono: true, weight: 500, color: COLOR.body }, { delay });
    card(s, `${prefix}-B`, { ...g.boxB, r: 10, text: "uk_token_key", size: 12, mono: true, weight: 500, color: COLOR.body }, { delay });

    const batch = [[ox + 90, g.batchA], [g.x1, g.batchA], [g.x1, g.batchB], [g.boxB.x, g.batchB]];
    const api = [[g.apiPill.x, g.apiB], [g.x2, g.apiB], [g.x2, g.apiA], [g.boxA.x + g.boxA.w, g.apiA]];
    growWire(s, `${prefix}-bw`, batch, { color: COLOR.ink, lw: 2, head: true }, { delay: delay + 0.2, dur: 0.5 });
    growWire(s, `${prefix}-aw`, api, { color: COLOR.accentInk, lw: 2, head: true }, { delay: delay + 0.2, dur: 0.5 });

    const start = delay + 0.8;
    const batchArrive = send(s, batch, { text: "배치", at: start, speed });
    const apiArrive = send(s, api, { text: "API", at: start, speed, fill: COLOR.accentInk });
    const lockSize = 20;
    lockIcon(s, `${prefix}-lkA1`, { x: g.boxA.x + 14, y: g.batchA + 3, size: lockSize, text: "1" }, { delay: start + (g.boxA.x - (ox + 90)) / speed });
    lockIcon(s, `${prefix}-lkB1`, { x: g.boxB.x + g.boxB.w - 14, y: g.apiB + 3, size: lockSize, text: "1" }, { delay: start + (g.apiPill.x - (g.boxB.x + g.boxB.w)) / speed });
    lockIcon(s, `${prefix}-lkB2`, { x: g.boxB.x + 14, y: g.batchB + 3, size: lockSize, text: "2", color: COLOR.faint }, { delay: batchArrive });
    lockIcon(s, `${prefix}-lkA2`, { x: g.boxA.x + g.boxA.w - 14, y: g.apiA + 3, size: lockSize, text: "2", color: COLOR.faint }, { delay: apiArrive });

    const markAt = Math.max(batchArrive, apiArrive) + 0.2;
    [["badA", g.boxA], ["badB", g.boxB]].forEach(([id, box]) => {
      s.box(`${prefix}-${id}`, { x: box.x - 3, y: box.y - 3, w: box.w + 6, h: box.h + 6, r: 12, fill: null, stroke: COLOR.bad, lw: 2, dash: [6, 4], z: 4 }, { delay: markAt });
    });
    pill(s, `${prefix}-bad`, { x: ox + 420, y: cy - 46, w: 112, h: 26, text: "순서가 반대", mono: false, size: 13, fill: COLOR.badSoft, color: COLOR.bad, elevation: 0 }, { delay: markAt });
    return markAt + 0.5;
  }

  function reorderLanes(s, prefix, { ox, cy, delay }) {
    const g = laneGeometry(ox, cy);
    ["bw", "aw", "badA", "badB", "lkB1"].forEach((id) => s.hide(`${prefix}-${id}`, { delay, dur: 0.4 }));
    s.tween(s.get(`${prefix}-pa`), { x: ox, y: cy + 10 }, { delay: delay + 0.2, dur: 0.8 });
    const batch = [[ox + 90, g.batchA], [g.x2, g.batchA], [g.x2, g.batchB], [g.boxB.x, g.batchB]];
    const api = [[ox + 90, cy + 23], [ox + 110, cy + 23], [ox + 110, g.apiA], [g.boxA.x, g.apiA]];
    growWire(s, `${prefix}-bw2`, batch, { color: COLOR.ink, lw: 2, head: true }, { delay: delay + 1.0, dur: 0.6 });
    growWire(s, `${prefix}-aw2`, api, { color: COLOR.accentInk, lw: 2, head: true }, { delay: delay + 1.0, dur: 0.6 });
    s.after(delay + 1.2, () => {
      s.set(`${prefix}-lkB2`, { fill: COLOR.lock });
      s.set(`${prefix}-bad`, { text: "같은 순서", fill: COLOR.white, color: COLOR.ink, stroke: COLOR.ok, lw: 2 });
    });
    return delay + 1.8;
  }

  /* ---------- 51장: 확인할 것은 다섯 가지 ---------- */

  const CHECKS = [
    { title: "어느 인덱스를 타는가", sub: "EXPLAIN 으로 type 이 ALL 인 풀 스캔인지 확인한다" },
    { title: "같은 row 를 건드리는 경로들의 락 순서가 같은가", sub: "순서가 엇갈리면 서로를 기다리는 사이클이 생긴다" },
    { title: "격리 수준은 무엇인가", sub: "사내 기본은 READ COMMITTED 이다" },
    { title: "트랜잭션 안에서 오래 걸리는 일을 하지 않는가", sub: "락은 커밋 때까지 풀리지 않는다" },
    { title: "1213 을 받으면 트랜잭션 전체를 다시 시도하는가", sub: "문장 하나가 아니라 트랜잭션 전체를 재실행한다" },
  ];
  const rowTop = (k) => 210 + (k - 1) * 114;

  function buildCheckRows(s) {
    CHECKS.forEach((item, index) => {
      const k = index + 1;
      const y = rowTop(k);
      const delay = index * 0.08;
      card(s, `r${k}-bg`, { x: 690, y, w: 830, h: 100, fill: COLOR.skeleton, elevation: 0, z: 1 }, { delay });
      card(s, `r${k}-card`, { x: 80, y, w: 580, h: 100, text: item.title, sub: item.sub, size: 18, subSize: 13, align: "left", pad: 72, alpha: UNLIT }, { delay });
      pill(s, `r${k}-n`, { x: 100, y: y + 36, w: 28, h: 28, padX: 0, text: String(k), alpha: UNLIT }, { delay });
    });
  }

  function enterCheck(s, k, playScene) {
    if (k > 1) fadeGroup(s, `r${k - 1}-`);
    lightGroup(s, `r${k}-`);
    playScene(s, rowTop(k) + 50);
  }

  function scanScene(s, cy) {
    const start = 736;
    const speed = 300;
    for (let index = 0; index < 6; index++) {
      const x = 770 + index * 80;
      card(s, `r1-b${index}`, { x, y: cy - 24, w: 62, h: 48, r: 10, text: String(index + 1), size: 16, mono: true, stroke: COLOR.line, lw: 1.5 }, { delay: 0.05 * index });
      s.tween(s.get(`r1-b${index}`), { fill: COLOR.lockSoft, stroke: COLOR.lock, lw: 2.5 }, { delay: 0.5 + (x + 31 - start) / speed, dur: 0.25 });
    }
    const arrive = send(s, [[start, cy - 38], [1206, cy - 38]], { text: "SELECT", at: 0.5, speed });
    pill(s, "r1-all", { x: 1290, y: cy - 14, w: 190, h: 28, text: "EXPLAIN type: ALL", fill: COLOR.badSoft, color: COLOR.bad, elevation: 0 }, { delay: arrive });
  }

  function crossScene(s, cy) {
    drawCrossLanes(s, "r2", { ox: 787, cy, delay: 0.2 });
  }

  function isolationScene(s, cy) {
    const cardY = cy - 17;
    const cards = [["10", 860], ["9", 1000], ["8", 1140]];
    cards.forEach(([value, x], index) => {
      card(s, `r3-c${value}`, { x, y: cardY, w: 100, h: 34, r: 8, text: value, size: 18, mono: true }, index === 0 ? { delay: 0.1 } : { from: "r3-c10", delay: 0.9 + (index - 1) * 0.5, dur: 0.6 });
    });
    readerMarker(s, "r3-rr", { x: 839, y: cy - 47, text: "REPEATABLE READ", fill: COLOR.ink, w: 142 }, { delay: 0.2 });
    readerMarker(s, "r3-rc", { x: 843, y: cy + 23, text: "READ COMMITTED", fill: COLOR.accentInk, w: 134 }, { delay: 0.2 });
    s.tween(s.get("r3-rc"), { x: 1123 }, { delay: 2.2, dur: 0.9 });
    label(s, "r3-rr-note", { x: 1000, y: cy - 35, text: "처음 놓은 스냅샷 선을 끝까지 쓴다", size: 13, color: COLOR.muted, weight: 500, align: "left" }, { delay: 2.4 });
    label(s, "r3-rc-note", { x: 1270, y: cy + 35, text: "문장마다 스냅샷 선을 새로 놓는다", size: 13, color: COLOR.muted, weight: 500, align: "left" }, { delay: 3.0 });
  }

  function longLockScene(s, cy) {
    const barA = { x: 750, y: cy - 34, h: 26 };
    const barB = { x: 800, y: cy + 4, h: 24 };
    const grow = 2.4;
    pill(s, "r4-ta", { x: 700, y: cy - 33, w: 30, h: 24, text: "A", padX: 0, size: 13 });
    pill(s, "r4-tb", { x: 700, y: cy + 4, w: 30, h: 24, text: "B", padX: 0, size: 13 });
    s.box("r4-bar-a", { x: barA.x, y: barA.y, w: 6, h: barA.h, r: 8, fill: COLOR.lockSoft, stroke: COLOR.lock, lw: 1.5, z: 5 }, { delay: 0.2, dur: 0.01 });
    s.tween(s.get("r4-bar-a"), { w: 650 }, { delay: 0.4, dur: grow, ease: "linear" });
    s.box("r4-bar-b", { x: barB.x, y: barB.y, w: 6, h: barB.h, r: 8, fill: COLOR.skeleton, stroke: COLOR.faint, lw: 1.5, dash: [5, 4], z: 5 }, { delay: 0.2, dur: 0.01 });
    s.tween(s.get("r4-bar-b"), { w: 600 }, { delay: 0.55, dur: grow - 0.15, ease: "linear" });
    lockIcon(s, "r4-lock", { x: 770, y: cy - 19, size: 24 }, { delay: 0.3 });
    label(s, "r4-hold", { x: 834, y: cy - 21, text: "락 보유", size: 13, color: COLOR.lockInk }, { delay: 0.7 });
    label(s, "r4-wait", { x: 868, y: cy + 16, text: "대기", size: 13, color: COLOR.muted }, { delay: 0.9 });
    s.box("r4-api-zone", { x: 870, y: cy - 37, w: 490, h: 32, r: 8, fill: null, stroke: COLOR.faint, lw: 1.5, dash: [5, 4], z: 6 }, { delay: 1.0 });
    pill(s, "r4-api", { x: 1050, y: cy - 33, w: 130, h: 24, text: "외부 API 3초", mono: false, size: 13, elevation: 0, fill: COLOR.white }, { delay: 1.0 });
    const end = 0.4 + grow;
    pill(s, "r4-commit", { x: 1412, y: cy - 33, w: 72, h: 24, text: "COMMIT", size: 12, padX: 0 }, { delay: end });
    s.after(end, () => {
      s.set("r4-lock", { open: true, fill: COLOR.faint });
      s.set("r4-bar-b", { dash: null });
    });
    s.tween(s.get("r4-bar-a"), { fill: COLOR.skeleton, stroke: COLOR.line }, { delay: end, dur: 0.4 });
    s.tween(s.get("r4-bar-b"), { fill: COLOR.lockSoft, stroke: COLOR.lock }, { delay: end, dur: 0.4 });
  }

  function retryScene(s, cy) {
    const boxY = cy - 14;
    const pillY = cy + 3;
    const addTransaction = (id, x) => {
      card(s, `${id}-box`, { x, y: boxY, w: 250, h: 60, r: 12, text: "", stroke: COLOR.line, lw: 1.5, elevation: 0 }, { delay: 0.1 });
      pill(s, `${id}-ins`, { x: x + 10, y: pillY, w: 108, h: 26, text: "INSERT 이력", mono: false, size: 12, stroke: COLOR.hairline, lw: 1.5, elevation: 0 }, { delay: 0.1 });
      pill(s, `${id}-upd`, { x: x + 130, y: pillY, w: 96, h: 26, text: "UPDATE", size: 12, stroke: COLOR.hairline, lw: 1.5, elevation: 0 }, { delay: 0.1 });
    };
    addTransaction("r5a", 700);
    addTransaction("r5b", 1130);
    pill(s, "r5-backoff", { x: 985, y: cy + 3, w: 100, h: 26, text: "잠시 쉬었다가", mono: false, size: 12, elevation: 0, fill: COLOR.white, stroke: COLOR.hairline, lw: 1.5 }, { delay: 0.2 });
    wire(s, "r5-w1", [[950, cy + 16], [985, cy + 16]], { color: COLOR.faint, lw: 2, head: true }, { delay: 0.2, noFade: false });
    wire(s, "r5-w2", [[1085, cy + 16], [1130, cy + 16]], { color: COLOR.faint, lw: 2, head: true }, { delay: 0.2, noFade: false });
    pill(s, "r5-count", { x: 1396, y: cy + 3, w: 100, h: 26, text: "시도 1/3", mono: false, size: 13, elevation: 0, fill: COLOR.white, stroke: COLOR.hairline, lw: 1.5 }, { delay: 0.2 });

    send(s, [[716, cy + 16], [878, cy + 16]], { at: 0.6, speed: 200 });
    s.tween(s.get("r5a-ins"), { stroke: COLOR.ok, lw: 2 }, { delay: 0.95, dur: 0.3 });
    pill(s, "r5-err", { x: 800, y: cy - 46, w: 104, h: 26, text: "ERROR 1213", size: 12, fill: COLOR.badSoft, color: COLOR.bad, elevation: 0 }, { delay: 1.45 });
    s.tween(s.get("r5a-box"), { stroke: COLOR.bad, lw: 2 }, { delay: 1.55, dur: 0.3 });
    s.tween(s.get("r5a-ins"), { alpha: DIM }, { delay: 1.8, dur: 0.4 });
    s.tween(s.get("r5a-upd"), { alpha: DIM }, { delay: 1.8, dur: 0.4 });
    const arrive = send(s, [[950, cy + 16], [1150, cy + 16]], { text: "재시도", at: 2.3, speed: 250 });
    s.after(arrive, () => s.set("r5-count", { text: "시도 2/3" }));
    s.tween(s.get("r5b-ins"), { stroke: COLOR.ok, lw: 2 }, { delay: arrive + 0.1, dur: 0.3 });
    s.tween(s.get("r5b-upd"), { stroke: COLOR.ok, lw: 2 }, { delay: arrive + 0.4, dur: 0.3 });
    s.tween(s.get("r5b-box"), { stroke: COLOR.ok, lw: 2 }, { delay: arrive + 0.4, dur: 0.3 });
  }

  defineChapter({
    n: 51,
    eyebrow: "통합과 마무리",
    title: "잠그는 쿼리를 쓸 때 확인할 것은 다섯 가지다",
    steps: [
      {
        caption: "락을 쓰는 쿼리마다 이 다섯 가지를 확인한다",
        note: "락을 쓰는 쿼리를 쓸 때는 다섯 가지를 확인합니다. 인덱스, 락 순서, 격리 수준, 트랜잭션 길이, 재시도 순서로 하나씩 보겠습니다.",
        enter(s) {
          buildCheckRows(s);
        },
      },
      {
        caption: "1. 어느 인덱스를 타는지 EXPLAIN 으로 확인한다",
        note: "첫째, 이 쿼리가 어느 인덱스를 타는지 EXPLAIN 으로 확인합니다. 인덱스를 못 타고 풀 스캔이 되면 훑는 레코드를 하나씩 모두 잠그게 되고, REPEATABLE READ 에서는 그 락을 커밋까지 쥡니다.",
        enter: (s) => enterCheck(s, 1, scanScene),
      },
      {
        caption: "2. 같은 row 를 건드리는 경로들이 같은 순서로 잠근다",
        note: "둘째, 같은 row 를 건드리는 경로들이 같은 순서로 잠그는지 봅니다. 배치는 PRIMARY 다음 uk_token_key 순서로, API 는 반대 순서로 잠그면 서로의 락을 기다리는 사이클이 생깁니다.",
        enter: (s) => enterCheck(s, 2, crossScene),
      },
      {
        caption: "3. 격리 수준에 따라 스냅샷 선과 락 범위가 달라진다",
        note: "셋째, 격리 수준입니다. 사내 기본은 READ COMMITTED 입니다. 같은 체인을 읽어도 READ COMMITTED 는 문장마다 스냅샷 선을 새로 놓고, REPEATABLE READ 는 처음 놓은 스냅샷 선을 끝까지 씁니다. 거는 락의 범위도 달라집니다.",
        enter: (s) => enterCheck(s, 3, isolationScene),
      },
      {
        caption: "4. 락은 커밋 때 풀리므로 트랜잭션 안에서 오래 걸리는 일을 하지 않는다",
        note: "넷째, 트랜잭션 안에서 오래 걸리는 일을 하지 않는지 봅니다. 락은 커밋 때 풀리기 때문에, 외부 API 호출이 3초 걸리면 락도 3초 동안 유지되고 다른 트랜잭션은 그만큼 기다립니다.",
        enter: (s) => enterCheck(s, 4, longLockScene),
      },
      {
        caption: "5. 1213 을 받으면 트랜잭션 전체를 다시 시도한다",
        note: "다섯째, 1213 을 받으면 트랜잭션 전체를 다시 시도하는지 봅니다. 1213 은 데드락으로 롤백될 때 받는 에러 번호입니다. 문장 하나만 다시 보내면 앞에서 한 일이 빠지므로, 간격을 두고 횟수를 제한해서 처음부터 다시 실행합니다.",
        enter: (s) => enterCheck(s, 5, retryScene),
      },
    ],
  });

  /* ---------- 52장: 오늘의 세 문장 ---------- */

  const SENTENCES = [
    "읽기와 쓰기 충돌은 버전으로,\n쓰기와 쓰기 충돌은 락으로 풉니다.",
    "락은 row 가 아니라 인덱스 레코드와 구간에 걸리고,\n무엇이 잠길지는 실행 계획과 격리 수준이 정합니다.",
    "데드락의 대표 원인은 엇갈린 락 순서이고,\n같은 순서로 잠그고 1213 은 트랜잭션 전체를 재시도합니다.",
  ];
  const sentenceTop = (k) => 215 + (k - 1) * 172;

  function buildSentenceCards(s) {
    SENTENCES.forEach((text, index) => {
      const k = index + 1;
      const y = sentenceTop(k);
      const delay = index * 0.1;
      card(s, `t${k}-bg`, { x: 800, y, w: 720, h: 150, fill: COLOR.skeleton, elevation: 0, z: 1 }, { delay });
      card(s, `t${k}-card`, { x: 80, y, w: 690, h: 150, text, size: 20, align: "left", pad: 84, alpha: UNLIT }, { delay });
      pill(s, `t${k}-n`, { x: 100, y: y + 61, w: 28, h: 28, padX: 0, text: String(k), alpha: UNLIT }, { delay });
    });
  }

  function enterSentence(s, k, playScene) {
    if (k > 1) fadeGroup(s, `t${k - 1}-`);
    lightGroup(s, `t${k}-`);
    playScene(s, sentenceTop(k) + 75);
  }

  function versionAndLockScene(s, cy) {
    const readY = cy - 36;
    const writeY = cy + 36;
    pill(s, "t1-pr", { x: 816, y: readY - 14, w: 120, h: 28, text: "읽기 · 쓰기", mono: false, size: 14 }, { delay: 0.1 });
    wire(s, "t1-wr", [[936, readY], [1030, readY]], { color: COLOR.faint, lw: 2, head: true }, { delay: 0.2, noFade: false });
    [["8", 1030], ["9", 1128], ["10", 1226]].forEach(([value, x]) => {
      const uncommitted = value === "8";
      card(s, `t1-c${value}`, {
        x, y: readY - 17, w: 74, h: 34, r: 8, text: value, size: 17, mono: true,
        fill: uncommitted ? COLOR.skeleton : COLOR.white, elevation: uncommitted ? 0 : 1, stroke: uncommitted ? COLOR.faint : null, lw: 1.5, dash: uncommitted ? [5, 4] : null,
      }, { delay: 0.2 });
    });
    wire(s, "t1-p1", [[1104, readY], [1128, readY]], { color: COLOR.faint, lw: 2, head: true }, { delay: 0.3, noFade: false });
    wire(s, "t1-p2", [[1202, readY], [1226, readY]], { color: COLOR.faint, lw: 2, head: true }, { delay: 0.3, noFade: false });
    const readArrive = send(s, [[936, readY], [1165, readY]], { text: "읽기", at: 0.8, speed: 340 });
    s.after(readArrive, () => s.set("t1-c9", { stroke: COLOR.accent, lw: 2.5 }));
    pill(s, "t1-mvcc", { x: 1330, y: readY - 14, w: 160, h: 28, text: "버전을 골라 읽는다", mono: false, size: 13, elevation: 0, fill: COLOR.gapSoft, color: COLOR.accentInk }, { delay: readArrive });

    pill(s, "t1-pw", { x: 816, y: writeY - 14, w: 120, h: 28, text: "쓰기 · 쓰기", mono: false, size: 14 }, { delay: 0.1 });
    wire(s, "t1-ww", [[936, writeY], [990, writeY]], { color: COLOR.faint, lw: 2 }, { delay: 0.2, noFade: false });
    wire(s, "t1-ww2", [[1082, writeY], [1096, writeY]], { color: COLOR.faint, lw: 2, head: true }, { delay: 0.2, noFade: false });
    const firstArrive = send(s, [[936, writeY], [1100, writeY]], { text: "쓰기 A", at: readArrive + 0.2, speed: 340 });
    lockIcon(s, "t1-lock", { x: 1124, y: writeY, size: 30, text: "1" }, { delay: firstArrive });
    const secondArrive = send(s, [[936, writeY], [1030, writeY]], { text: "쓰기 B", at: firstArrive + 0.2, speed: 340 });
    pill(s, "t1-wait", { x: 990, y: writeY - 13, w: 92, h: 26, text: "B 대기", mono: false, size: 13, fill: COLOR.skeleton, elevation: 0 }, { delay: secondArrive });
    pill(s, "t1-lockpill", { x: 1330, y: writeY - 14, w: 160, h: 28, text: "락으로 줄 세운다", mono: false, size: 13, elevation: 0, fill: COLOR.lockSoft, color: COLOR.lockInk }, { delay: secondArrive });
  }

  function recordAndGapScene(s, cy) {
    const itemY = cy - 12;
    const itemH = 46;
    let cursor = 930;
    const place = (id, width, props) => {
      const box = { x: cursor, cx: cursor + width / 2 };
      s.box(`t2-${id}`, { x: cursor, y: itemY, w: width, h: itemH, ...props }, { delay: 0.1 });
      cursor += width + 6;
      return box;
    };
    const gapStyle = { r: 10, fill: null, stroke: COLOR.faint, lw: 1.2, dash: [5, 5], z: 4 };
    const recordStyle = (value) => ({ r: 10, fill: COLOR.white, elevation: 1, text: value, size: 15, mono: true, color: COLOR.ink, z: 6 });
    place("g0", 48, gapStyle);
    place("r100", 64, recordStyle("100"));
    const gapBefore = place("g1", 48, gapStyle);
    const record = place("r200", 64, recordStyle("200"));
    place("g2", 48, gapStyle);
    place("r300", 64, recordStyle("300"));
    place("g3", 48, gapStyle);

    pill(s, "t2-level", { x: 816, y: cy - 60, w: 84, h: 28, text: "격리 수준", mono: false, size: 13 }, { delay: 0.4 });
    pill(s, "t2-plan", { x: 1396, y: cy - 60, w: 84, h: 28, text: "실행 계획", mono: false, size: 13 }, { delay: 0.4 });
    const levelWire = elbow([858, cy - 32], [gapBefore.cx, itemY], "vhv", cy - 21);
    const planWire = elbow([1438, cy - 32], [record.cx, itemY], "vhv", cy - 21);
    growWire(s, "t2-w-level", levelWire, { color: COLOR.accent, lw: 2, head: true }, { delay: 0.8, dur: 0.6 });
    growWire(s, "t2-w-plan", planWire, { color: COLOR.lock, lw: 2, head: true }, { delay: 1.0, dur: 0.6 });

    lockIcon(s, "t2-lock-gap", { x: gapBefore.cx, y: cy + 56, size: 24, color: COLOR.gap }, { delay: 1.7 });
    lockIcon(s, "t2-lock-record", { x: record.cx, y: cy + 56, size: 24 }, { delay: 1.9 });
    s.after(1.7, () => s.set("t2-g1", { fill: COLOR.gapSoft, stroke: COLOR.gap }));
    s.after(1.9, () => s.set("t2-r200", { fill: COLOR.lockSoft, stroke: COLOR.lock, lw: 2 }));
  }

  function orderAndRetryScene(s, cy) {
    const laneCenter = cy - 20;
    const lanes = { ox: 842, cy: laneCenter };
    const drawn = drawCrossLanes(s, "t3", { ...lanes, delay: 0.1 });
    const fixed = reorderLanes(s, "t3", { ...lanes, delay: drawn + 0.4 });

    const stripY = cy + 44;
    const stripCenter = stripY + 13;
    const stripAt = fixed + 0.3;
    pill(s, "t3-s1", { x: 860, y: stripY, w: 104, h: 26, text: "ERROR 1213", size: 12, fill: COLOR.badSoft, color: COLOR.bad, elevation: 0 }, { delay: stripAt });
    growWire(s, "t3-sw1", [[964, stripCenter], [1004, stripCenter]], { color: COLOR.faint, lw: 2, head: true }, { delay: stripAt + 0.2, dur: 0.3 });
    pill(s, "t3-s2", { x: 1004, y: stripY, w: 116, h: 26, text: "트랜잭션 전체", mono: false, size: 13 }, { delay: stripAt + 0.4 });
    growWire(s, "t3-sw2", [[1120, stripCenter], [1160, stripCenter]], { color: COLOR.faint, lw: 2, head: true }, { delay: stripAt + 0.6, dur: 0.3 });
    pill(s, "t3-s3", { x: 1160, y: stripY, w: 150, h: 26, text: "쉬었다가 다시 실행", mono: false, size: 13 }, { delay: stripAt + 0.8 });
  }

  defineChapter({
    n: 52,
    eyebrow: "통합과 마무리",
    title: "오늘의 세 문장",
    steps: [
      {
        caption: "오늘 본 내용을 세 문장으로 줄인다",
        note: "마지막으로 오늘 내용을 세 문장으로 정리하겠습니다.",
        enter(s) {
          buildSentenceCards(s);
        },
      },
      {
        caption: "읽기와 쓰기 충돌은 버전으로, 쓰기와 쓰기 충돌은 락으로 푼다",
        note: "첫째, 읽기와 쓰기 충돌은 버전으로, 쓰기와 쓰기 충돌은 락으로 풉니다.",
        enter: (s) => enterSentence(s, 1, versionAndLockScene),
      },
      {
        caption: "락은 인덱스 레코드와 구간에 걸리고, 실행 계획과 격리 수준이 범위를 정한다",
        note: "둘째, 락은 row 가 아니라 인덱스 레코드와 구간에 걸리고, 무엇이 잠길지는 실행 계획과 격리 수준이 정합니다.",
        enter: (s) => enterSentence(s, 2, recordAndGapScene),
      },
      {
        caption: "락 순서를 같게 하고, 1213 은 트랜잭션 전체를 재시도한다",
        note: "셋째, 데드락의 대표 원인은 엇갈린 락 순서이고, 같은 순서로 잠그고 1213 은 트랜잭션 전체를 재시도합니다.",
        enter: (s) => enterSentence(s, 3, orderAndRetryScene),
      },
    ],
  });

  defineStatement({
    n: 53,
    eyebrow: "마무리",
    title: '감사합니다.<br><span class="blue">질문 받겠습니다.</span>',
    sub: "준비한 내용은 여기까지입니다",
    note: "준비한 내용은 여기까지입니다. 질문 받겠습니다.",
  });
})();

export default {};
</script>
