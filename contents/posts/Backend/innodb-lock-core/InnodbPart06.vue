<script lang="ts">
// @ts-nocheck
/** 파트 7, 8: 락의 이름과 범위, 격리 수준 (32~39장) */
import { COLOR, AREA, DIM, DECK_STEPS, defineChapter, defineStatement, buildSteps, isHangul, textWidth, card, pill, label, skeleton, lockIcon, elbow, wire, growWire, send, drawTree, treeCell, versionCard, chainPointer, SQL_COLOR, SQL_KEYWORDS, highlightSql, sqlBlock, chainSlot, snapshotLine, moveSnapshotLine, readerMarker, ROW_SCENE, ROW_ANCHOR, buildBase, setRowValue, buildLocals, readPath, writePath, TOKEN_ROWS, TOKEN_TREE_FRAME, tokenTreeLevels, drawTokenTrees, tokenEntry, lockAt, leafLine, CHAPTER_KEEP } from "./InnodbShared.vue";

(() => {
  const LINE_Y = 420;
  const LINE_H = 64;
  const LOCK_Y = LINE_Y + LINE_H + 38;
  const STOP_Y = 574;
  const TAG_Y = LINE_Y - 44;
  const REQUESTER = { x: 120, y: 706, w: 320, h: 60 };

  const slot = (s, prefix, key, y, h = LINE_H) => {
    const sprite = s.get(`${prefix}-${key}`);
    return { x: sprite.x, y, w: sprite.w, h, cx: sprite.x + sprite.w / 2, cy: y + h / 2, bottom: y + h };
  };

  function resetLine(s, prefix, count) {
    const standard = new RegExp(`^${prefix}-(inf|sup|g\\d+|r\\d+)$`);
    s.ids().filter((id) => id.startsWith(`${prefix}-`) && !standard.test(id)).forEach((id) => s.hide(id));
    for (let index = 1; index <= count; index++) s.set(`${prefix}-r${index}`, { stroke: null, fill: COLOR.white, dash: null, lw: 1.5 });
    for (let index = 0; index <= count; index++) s.set(`${prefix}-g${index}`, { fill: null, stroke: COLOR.faint, dash: [5, 5], lw: 1.2 });
    s.ids().filter((id) => standard.test(id)).forEach((id) => {
      const sprite = s.get(id);
      if (sprite.alpha < 1) s.tween(sprite, { alpha: 1 }, { dur: 0.3 });
    });
  }

  function buildLine(s) {
    leafLine(s, "line");
    resetLine(s, "line", 4);
  }

  const markRecord = (s, id, { dashed = false } = {}, options) => s.box(id, { fill: COLOR.lockSoft, stroke: COLOR.lock, lw: 3, dash: dashed ? [6, 4] : null }, options);
  const unmarkRecord = (s, id, options, fill = COLOR.white) => s.box(id, { fill, stroke: null, lw: 1.5, dash: null }, options);
  const markGap = (s, id, options) => s.box(id, { fill: COLOR.gapSoft, stroke: COLOR.gap, lw: 2.2 }, options);

  function placeLock(s, id, { x, y, color = COLOR.lock, text = "", size = 30 }, options = {}) {
    const existed = Boolean(s.get(id));
    const lock = lockIcon(s, id, { x, y, size, color, text }, { dur: 0.4, ...options });
    if (!existed && !s.instant) lock.y = y - 16;
    return lock;
  }

  const TAG_STYLE = {
    lock: { fill: COLOR.lockSoft, color: COLOR.lockInk, elevation: 0 },
    gap: { fill: COLOR.gapSoft, color: COLOR.accentInk, elevation: 0 },
    bad: { fill: COLOR.badSoft, color: COLOR.bad, elevation: 0 },
    ok: { fill: COLOR.white, color: COLOR.ink, stroke: COLOR.ok, lw: 1.5, elevation: 0 },
    plain: { fill: COLOR.white, color: COLOR.ink },
  };

  function tag(s, id, cx, y, text, { style = "plain", mono = false, delay = 0 } = {}) {
    const width = textWidth(text, 14, { mono }) + 28;
    return pill(s, id, { x: cx - width / 2, y, text, mono, size: 14, w: width, ...TAG_STYLE[style] }, { delay, dur: 0.4 });
  }

  function requesterCard(s, id) {
    card(s, id, { ...REQUESTER, text: "트랜잭션 B", size: 19 });
  }

  const requestPath = (rank, targetX, endY) => {
    const startX = 170 + rank * 80;
    const busY = 622 + rank * 30;
    return [[startX, REQUESTER.y], [startX, busY], [targetX, busY], [targetX, endY]];
  };

  function blockedRequest(s, key, path, { text, stuckText, at = 0.2 }) {
    const end = path[path.length - 1];
    growWire(s, `${key}-wire`, path, { color: COLOR.faint, head: true }, { delay: at, dur: 0.5 });
    send(s, path, { text, at: at + 0.25, onArrive: () => tag(s, `${key}-stuck`, end[0], end[1] - 14, stuckText, { style: "bad", mono: true }) });
  }

  function passingRequest(s, key, path, { text, resultText, resultCx, at = 0.2 }) {
    growWire(s, `${key}-wire`, path, { color: COLOR.faint, head: true }, { delay: at, dur: 0.5 });
    send(s, path, { text, at: at + 0.25, onArrive: () => tag(s, `${key}-pass`, resultCx, TAG_Y, resultText, { style: "ok" }) });
  }

  /* ---------- 32장 ---------- */

  defineChapter({
    n: 32,
    eyebrow: "락의 이름",
    title: "Record Lock 은 레코드 하나만 잠근다",
    keep: ["line-*"],
    steps: [
      {
        caption: "같은 리프 줄 위에서 락이 무엇을 잠그는지 본다",
        note: "앞에서 본 인덱스 리프를 값 순서대로 한 줄로 펴 놓았습니다. 락의 이름은 이 줄에서 무엇을 잠그느냐로 갈립니다. 가장 단순한 락부터 보겠습니다.",
        enter(s) {
          buildLine(s);
          requesterCard(s, "c32-req");
        },
      },
      {
        caption: "Record Lock: 레코드 200 하나만 잠근다",
        note: "트랜잭션 A 가 레코드 200 에 락을 걸었습니다. 이렇게 인덱스 레코드 하나만 잠그는 락을 Record Lock 이라고 합니다.",
        enter(s) {
          const record = slot(s, "line", "r2", LINE_Y);
          markRecord(s, "line-r2", {}, { dur: 0.4 });
          placeLock(s, "c32-lock", { x: record.cx, y: LOCK_Y, text: "A" }, { delay: 0.3 });
          tag(s, "c32-name", record.cx, TAG_Y, "Record Lock", { style: "lock", delay: 0.3 });
        },
      },
      {
        caption: "200 을 건드리는 요청은 기다리고, 옆 구간으로 들어오는 INSERT 는 통과한다",
        note: "다른 트랜잭션이 레코드 200 을 수정하려 하면 락이 풀릴 때까지 기다립니다. 반면 100 과 200 사이로 새 row 를 넣는 INSERT 는 그대로 들어갑니다. 구간은 잠겨 있지 않기 때문입니다. data_locks 에는 이 락이 X,REC_NOT_GAP 으로 나옵니다.",
        enter(s) {
          const gap = slot(s, "line", "g1", LINE_Y);
          const record = slot(s, "line", "r2", LINE_Y);
          blockedRequest(s, "c32-update", requestPath(1, record.cx, STOP_Y), { text: "200 수정", stuckText: "200 수정 대기", at: 0.1 });
          passingRequest(s, "c32-insert", requestPath(0, gap.cx, gap.cy), { text: "INSERT 150", resultText: "들어감", resultCx: gap.cx, at: 1.5 });
        },
      },
    ],
  });

  /* ---------- 33장 ---------- */

  defineChapter({
    n: 33,
    eyebrow: "락의 이름",
    title: "Gap Lock 은 구간만 잠가서 INSERT 만 막는다",
    keep: ["line-*"],
    steps: [
      {
        caption: "이번에는 레코드 사이의 구간을 잠가 본다",
        note: "같은 줄에서 이번에는 레코드가 아니라 레코드 사이의 구간을 잠그는 락을 보겠습니다.",
        enter(s) {
          buildLine(s);
          requesterCard(s, "c33-req");
        },
      },
      {
        caption: "Gap Lock: 100 과 200 사이 구간만 잠근다",
        note: "트랜잭션 A 가 100 과 200 사이 구간에 락을 걸었습니다. 구간 하나만 잠그는 락을 Gap Lock 이라고 합니다. 구간 양쪽 레코드는 잠그지 않습니다.",
        enter(s) {
          const gap = slot(s, "line", "g1", LINE_Y);
          markGap(s, "line-g1", { dur: 0.4 });
          placeLock(s, "c33-lock", { x: gap.cx, y: LOCK_Y, color: COLOR.gap, text: "A" }, { delay: 0.3 });
          tag(s, "c33-name", gap.cx, TAG_Y, "Gap Lock", { style: "gap", delay: 0.3 });
        },
      },
      {
        caption: "100 과 200 사이로 들어오는 INSERT 150 은 락 때문에 기다린다",
        note: "100 과 200 사이로 150 을 INSERT 하려는 트랜잭션은 락이 풀릴 때까지 기다립니다. 새 row 가 끼어드는 자리를 막는 락입니다.",
        enter(s) {
          const gap = slot(s, "line", "g1", LINE_Y);
          markGap(s, "line-g1");
          blockedRequest(s, "c33-insert", requestPath(0, gap.cx, STOP_Y), { text: "INSERT 150", stuckText: "INSERT 150 대기" });
        },
      },
      {
        caption: "레코드 200 을 읽거나 바꾸는 요청은 막히지 않는다",
        note: "같은 상태에서 레코드 200 을 수정하는 요청은 그대로 통과합니다. 구간 락은 레코드를 막지 않고 새 row 가 끼어드는 것만 막기 때문입니다.",
        enter(s) {
          const gap = slot(s, "line", "g1", LINE_Y);
          const record = slot(s, "line", "r2", LINE_Y);
          blockedRequest(s, "c33-insert", requestPath(0, gap.cx, STOP_Y), { text: "INSERT 150", stuckText: "INSERT 150 대기", at: 0 });
          passingRequest(s, "c33-update", requestPath(1, record.cx, record.cy), { text: "200 수정", resultText: "통과", resultCx: record.cx });
        },
      },
    ],
  });

  /* ---------- 34장 ---------- */

  defineChapter({
    n: 34,
    eyebrow: "락의 이름",
    title: "Next-Key Lock 은 앞 구간과 레코드를 묶어서 잠근다",
    keep: ["line-*"],
    steps: [
      {
        caption: "이번에는 구간과 레코드를 함께 잠가 본다",
        note: "마지막으로 구간과 레코드를 함께 잠그는 락을 보겠습니다.",
        enter(s) {
          buildLine(s);
          requesterCard(s, "c34-req");
        },
      },
      {
        caption: "Next-Key Lock: (200, 300] 구간과 레코드를 함께 잠근다",
        note: "200 과 300 사이 구간과 레코드 300 을 한꺼번에 잠갔습니다. 앞 구간과 레코드를 묶어서 잠그는 락을 Next-Key Lock 이라고 하고, 범위로는 (200, 300] 이라고 씁니다. 여는 괄호는 200 을 포함하지 않고, 닫는 대괄호는 300 을 포함한다는 뜻입니다.",
        enter(s) {
          const gap = slot(s, "line", "g2", LINE_Y);
          const record = slot(s, "line", "r3", LINE_Y);
          s.box("c34-group", { x: gap.x - 8, y: LINE_Y - 10, w: record.x + record.w - gap.x + 16, h: LINE_H + 20, r: 18, fill: null, stroke: COLOR.accent, lw: 2.5, dash: [9, 6], z: 3 }, { dur: 0.5 });
          markGap(s, "line-g2", { delay: 0.35, dur: 0.4 });
          markRecord(s, "line-r3", {}, { delay: 0.35, dur: 0.4 });
          placeLock(s, "c34-lock-gap", { x: gap.cx, y: LOCK_Y, color: COLOR.gap, text: "A" }, { delay: 0.6 });
          placeLock(s, "c34-lock-record", { x: record.cx, y: LOCK_Y, text: "A" }, { delay: 0.8 });
          tag(s, "c34-name", (gap.x + record.x + record.w) / 2, TAG_Y, "Next-Key Lock  (200, 300]", { style: "gap", delay: 0.6 });
        },
      },
      {
        caption: "200 과 300 사이로 들어오는 INSERT 250 은 기다린다",
        note: "200 과 300 사이인 250 을 INSERT 하려는 트랜잭션은 락이 풀릴 때까지 기다립니다.",
        enter(s) {
          const gap = slot(s, "line", "g2", LINE_Y);
          blockedRequest(s, "c34-insert250", requestPath(0, gap.cx, STOP_Y), { text: "INSERT 250", stuckText: "INSERT 250 대기" });
        },
      },
      {
        caption: "300 뒤 구간으로 들어오는 INSERT 350 은 막히지 않는다",
        note: "Next-Key Lock 은 앞 구간만 포함합니다. 300 뒤 구간은 잠기지 않아서 350 을 INSERT 하는 트랜잭션은 그대로 들어갑니다.",
        enter(s) {
          const blockedGap = slot(s, "line", "g2", LINE_Y);
          const openGap = slot(s, "line", "g3", LINE_Y);
          blockedRequest(s, "c34-insert250", requestPath(0, blockedGap.cx, STOP_Y), { text: "INSERT 250", stuckText: "INSERT 250 대기", at: 0 });
          passingRequest(s, "c34-insert350", requestPath(1, openGap.cx, openGap.cy), { text: "INSERT 350", resultText: "들어감", resultCx: openGap.cx });
        },
      },
    ],
  });

  /* ---------- 35장 ---------- */

  const MINI = { x: 100, record: 52, gap: 44, space: 4, h: 44, lockDy: 26 };
  const MINI_ROW = { x: 720, w: 760, h: 80 };
  const MINI_CENTERS = [320, 450, 580];
  const MINI_VALUES = [100, 200, 300, 400];
  const LOCK_MODES = ["X,REC_NOT_GAP", "X,GAP", "X"];
  const LOCK_NAMES = ["Record Lock", "Gap Lock", "Next-Key Lock"];

  function miniLine(s, prefix, centerY) {
    const y = centerY - MINI.h / 2;
    const parts = {};
    let cursor = MINI.x;
    for (let index = 0; index <= 4; index++) {
      parts[`g${index}`] = { x: cursor, y, w: MINI.gap, h: MINI.h, cx: cursor + MINI.gap / 2, bottom: y + MINI.h };
      s.box(`${prefix}-g${index}`, { x: cursor, y, w: MINI.gap, h: MINI.h, r: 8, fill: null, stroke: COLOR.faint, lw: 1.2, dash: [4, 4], z: 4 }, { delay: 0.1 * index * 0.3 });
      cursor += MINI.gap + MINI.space;
      if (index < 4) {
        parts[`r${index + 1}`] = { x: cursor, y, w: MINI.record, h: MINI.h, cx: cursor + MINI.record / 2, bottom: y + MINI.h };
        s.box(`${prefix}-r${index + 1}`, { x: cursor, y, w: MINI.record, h: MINI.h, r: 8, fill: COLOR.white, elevation: 1, text: String(MINI_VALUES[index]), size: 15, mono: true, z: 6 }, { delay: 0.1 * index * 0.3 });
        cursor += MINI.record + MINI.space;
      }
    }
    return parts;
  }

  function miniGeometry(centerY) {
    const y = centerY - MINI.h / 2;
    const parts = {};
    let cursor = MINI.x;
    for (let index = 0; index <= 4; index++) {
      parts[`g${index}`] = { x: cursor, y, w: MINI.gap, h: MINI.h, cx: cursor + MINI.gap / 2, bottom: y + MINI.h };
      cursor += MINI.gap + MINI.space;
      if (index < 4) {
        parts[`r${index + 1}`] = { x: cursor, y, w: MINI.record, h: MINI.h, cx: cursor + MINI.record / 2, bottom: y + MINI.h };
        cursor += MINI.record + MINI.space;
      }
    }
    return parts;
  }

  function focusLockMode(s, active) {
    s.ids().forEach((id) => {
      const group = id.match(/^c35-(?:line|row|name|wire)(\d)/);
      if (!group) return;
      s.tween(s.get(id), { alpha: Number(group[1]) === active ? 1 : DIM }, { dur: 0.4 });
    });
    for (let index = 1; index <= 3; index++) s.set(`c35-row${index}`, { stroke: index === active ? COLOR.accent : null, lw: 2 });
  }

  function connectLockMode(s, index, onArrive) {
    const centerY = MINI_CENTERS[index - 1];
    const path = [[MINI_ROW.x, centerY], [MINI.x + 5 * MINI.gap + 4 * MINI.record + 8 * MINI.space + 6, centerY]];
    growWire(s, `c35-wire${index}`, path, { color: COLOR.accent, head: true }, { dur: 0.5 });
    send(s, path, { at: 0.35, minDur: 0.5, onArrive });
  }

  defineChapter({
    n: 35,
    eyebrow: "락의 이름",
    title: "data_locks 의 LOCK_MODE 로 세 락을 구분한다",
    keep: [],
    steps: [
      {
        caption: "data_locks 는 지금 걸려 있는 락을 보여 주는 테이블이다",
        note: "data_locks 는 지금 걸려 있는 락을 보여 주는 테이블입니다. 이 테이블의 LOCK_MODE 값으로 방금 본 세 락을 구분할 수 있습니다.",
        enter(s) {
          pill(s, "c35-table", { x: MINI_ROW.x, y: 222, text: "data_locks", size: 14, w: 130, h: 30 });
          label(s, "c35-colhead", { x: MINI_ROW.x + 28, y: 268, text: "LOCK_MODE", size: 13, color: COLOR.muted, mono: true, weight: 500, align: "left" });
          LOCK_MODES.forEach((mode, index) => {
            const centerY = MINI_CENTERS[index];
            const delay = 0.15 * index;
            miniLine(s, `c35-line${index + 1}`, centerY);
            pill(s, `c35-name${index + 1}`, { x: MINI.x, y: centerY - MINI.h / 2 - 38, text: LOCK_NAMES[index], mono: false, size: 14, ...TAG_STYLE[index === 0 ? "lock" : "gap"] }, { delay });
            card(s, `c35-row${index + 1}`, { x: MINI_ROW.x, y: centerY - MINI_ROW.h / 2 + 12, w: MINI_ROW.w, h: MINI_ROW.h, text: mode, size: 22, mono: true, align: "left", pad: 28, r: 12 }, { delay });
          });
        },
      },
      {
        caption: "X,REC_NOT_GAP 은 Record Lock 이다",
        note: "X,REC_NOT_GAP 은 레코드 하나만 잠그는 Record Lock 입니다.",
        enter(s) {
          focusLockMode(s, 1);
          const record = miniGeometry(MINI_CENTERS[0]).r2;
          connectLockMode(s, 1, () => {
            markRecord(s, "c35-line1-r2", {}, { dur: 0.4 });
            placeLock(s, "c35-line1-lock", { x: record.cx, y: record.bottom + MINI.lockDy, size: 24 });
          });
        },
      },
      {
        caption: "X,GAP 은 Gap Lock 이다",
        note: "X,GAP 은 구간만 잠그는 Gap Lock 입니다.",
        enter(s) {
          focusLockMode(s, 2);
          const gap = miniGeometry(MINI_CENTERS[1]).g1;
          connectLockMode(s, 2, () => {
            markGap(s, "c35-line2-g1", { dur: 0.4 });
            placeLock(s, "c35-line2-lock", { x: gap.cx, y: gap.bottom + MINI.lockDy, color: COLOR.gap, size: 24 });
          });
        },
      },
      {
        caption: "그냥 X 라고만 나오면 Next-Key Lock 이다",
        note: "아무 표시 없이 X 라고만 나오면 레코드 하나가 아니라 Next-Key Lock 입니다. 구간과 레코드를 함께 잠근다는 뜻입니다.",
        enter(s) {
          focusLockMode(s, 3);
          const parts = miniGeometry(MINI_CENTERS[2]);
          connectLockMode(s, 3, () => {
            s.box("c35-line3-group", { x: parts.g2.x - 5, y: parts.g2.y - 5, w: parts.r3.x + parts.r3.w - parts.g2.x + 10, h: MINI.h + 10, r: 12, fill: null, stroke: COLOR.accent, lw: 2, dash: [7, 5], z: 3 }, { dur: 0.4 });
            markGap(s, "c35-line3-g2", { dur: 0.4 });
            markRecord(s, "c35-line3-r3", {}, { dur: 0.4 });
            placeLock(s, "c35-line3-lock-gap", { x: parts.g2.cx, y: parts.g2.bottom + MINI.lockDy, color: COLOR.gap, size: 24 });
            placeLock(s, "c35-line3-lock-record", { x: parts.r3.cx, y: parts.r3.bottom + MINI.lockDy, size: 24 }, { delay: 0.2 });
          });
        },
      },
    ],
  });

  /* ---------- 36~38장: expires_at < 250 FOR UPDATE ---------- */

  const RANGE = { lineY: 330, scanY: 306, pkY: 592, pkH: 56, pkW: 110, insertBusY: 715 };
  const RANGE_BOTTOM = RANGE.lineY + LINE_H;
  const MODE_PILL_CX = 1396;

  function rangeTargets(s) {
    const record = (index) => slot(s, "ex", `r${index}`, RANGE.lineY);
    const indexTarget = (index, order) => ({ lockId: `rs-lock-i${index}`, targetId: `ex-r${index}`, x: record(index).cx + 38, y: RANGE_BOTTOM + 24, order });
    const primaryTarget = (index, order) => ({ lockId: `rs-lock-p${index}`, targetId: `rs-pk${index}`, x: record(index).cx, y: RANGE.pkY + RANGE.pkH + 28, order });
    return { i1: indexTarget(1, 1), p1: primaryTarget(1, 2), i2: indexTarget(2, 3), p2: primaryTarget(2, 4), i3: indexTarget(3, 5) };
  }

  function attachRangeLock(s, target, { dashed = false, delay = 0 } = {}) {
    markRecord(s, target.targetId, { dashed }, { delay, dur: 0.4 });
    placeLock(s, target.lockId, { x: target.x, y: target.y, text: String(target.order) }, { delay });
  }

  function noteOutsideRange(s, text) {
    const record = slot(s, "ex", "r3", RANGE.lineY);
    tag(s, "rs-note3", record.cx, RANGE.lineY - 42, text, { style: "lock", delay: 0.2 });
  }

  function buildRangeScene(s, { endOfScan = false } = {}) {
    leafLine(s, "ex", { y: RANGE.lineY });
    resetLine(s, "ex", 4);
    sqlBlock(s, "rs-sql", { x: 87, y: 212, w: 440, source: "WHERE expires_at < 250 FOR UPDATE", size: 18 });
    pill(s, "rs-idxname", { x: 560, y: 232, text: "idx_expires_at", size: 14, h: 30 });
    s.box("rs-pkbox", { x: 290, y: 548, w: 980, h: 150, r: 16, fill: COLOR.skeleton, z: 1 });
    pill(s, "rs-pkname", { x: 306, y: 560, text: "PRIMARY", size: 14, h: 28 });
    for (let index = 1; index <= 4; index++) {
      const record = slot(s, "ex", `r${index}`, RANGE.lineY);
      card(s, `rs-pk${index}`, { x: record.cx - RANGE.pkW / 2, y: RANGE.pkY, w: RANGE.pkW, h: RANGE.pkH, text: `id ${index}`, sub: "row 전체", size: 20, subSize: 12, mono: true, r: 10, fill: COLOR.white, stroke: null, lw: 1.5, dash: null });
      wire(s, `rs-wire${index}`, [[record.cx, RANGE_BOTTOM], [record.cx, RANGE.pkY]], { color: COLOR.line, lw: 2, head: true });
      s.set(`rs-pk${index}`, { stroke: null, fill: COLOR.white, dash: null });
    }
    s.ids().filter((id) => id.startsWith("rs-")).forEach((id) => {
      const sprite = s.get(id);
      if (sprite.alpha < 1) s.tween(sprite, { alpha: 1 }, { dur: 0.3 });
    });
    if (endOfScan) {
      const targets = rangeTargets(s);
      attachRangeLock(s, targets.i1);
      attachRangeLock(s, targets.p1);
      attachRangeLock(s, targets.i2);
      attachRangeLock(s, targets.p2);
      attachRangeLock(s, targets.i3, { dashed: true });
      noteOutsideRange(s, "조건 밖: 여기서 멈춤");
    }
  }

  const scanHop = (s, fromIndex, toIndex) => {
    const to = slot(s, "ex", `r${toIndex}`, RANGE.lineY);
    if (fromIndex === 0) return [[200, 276], [200, RANGE.scanY], [to.cx, RANGE.scanY]];
    const from = slot(s, "ex", `r${fromIndex}`, RANGE.lineY);
    return [[from.cx, RANGE.scanY], [to.cx, RANGE.scanY]];
  };

  const lookupPath = (s, index) => {
    const record = slot(s, "ex", `r${index}`, RANGE.lineY);
    return [[record.cx, RANGE_BOTTOM], [record.cx, RANGE.pkY]];
  };

  defineChapter({
    n: 36,
    eyebrow: "범위와 격리 수준",
    title: "범위 조건은 조건 밖의 첫 레코드까지 읽는다",
    keep: [],
    steps: [
      {
        caption: "expires_at 이 250 보다 작은 row 를 FOR UPDATE 로 잠근다",
        note: "이번에는 expires_at 이 250 보다 작은 row 를 FOR UPDATE 로 잠그는 범위 조회를 보겠습니다. 읽는 순서를 따라가면서 어떤 레코드가 잠기는지 확인합니다.",
        enter(s) {
          buildRangeScene(s);
        },
      },
      {
        caption: "100 과 200 을 읽고, 레코드마다 PRIMARY 로 내려가 락이 순서대로 붙는다",
        note: "인덱스 레코드 100 을 읽으면 그 레코드를 잠그고, 레코드에 적힌 PK 로 PRIMARY 의 id 1 로 내려가 그 row 도 잠급니다. 200 도 같은 순서로 잠급니다.",
        enter(s) {
          const targets = rangeTargets(s);
          let time = 0.2;
          time = send(s, scanHop(s, 0, 1), { text: "읽기", at: time, onArrive: () => attachRangeLock(s, targets.i1) });
          time = send(s, lookupPath(s, 1), { text: "id 1", at: time + 0.2, onArrive: () => attachRangeLock(s, targets.p1) });
          time = send(s, scanHop(s, 1, 2), { text: "읽기", at: time + 0.2, onArrive: () => attachRangeLock(s, targets.i2) });
          send(s, lookupPath(s, 2), { text: "id 2", at: time + 0.2, onArrive: () => attachRangeLock(s, targets.p2) });
        },
      },
      {
        caption: "조건 밖인 300 까지 읽어야 범위가 끝난 걸 안다",
        note: "250 보다 작은지는 레코드를 읽어 봐야 알 수 있습니다. 그래서 조건 밖인 300 까지 읽고서야 범위가 끝난 것을 압니다. 이 300 에도 일단 락이 붙습니다. 결과는 두 건인데 잠그는 대상은 인덱스 레코드 여러 개입니다.",
        enter(s) {
          const targets = rangeTargets(s);
          send(s, scanHop(s, 2, 3), { text: "읽기", at: 0.2, onArrive: () => {
            attachRangeLock(s, targets.i3, { dashed: true });
            noteOutsideRange(s, "조건 밖: 여기서 멈춤");
          } });
        },
      },
    ],
  });

  function setModePill(s, id, text) {
    tag(s, id, MODE_PILL_CX, 232, text, { style: "plain", mono: true });
  }

  function requesterForRange(s, id) {
    card(s, id, { x: 100, y: 730, w: 200, h: 50, text: "트랜잭션 B", size: 18 });
  }

  const insertPathToGap = (targetX, endY) => [[200, 730], [200, RANGE.insertBusY], [targetX, RANGE.insertBusY], [targetX, endY]];

  const DIMMED_AFTER_RELEASE = ["ex-inf", "ex-sup", "ex-g0", "ex-g1", "ex-g2", "ex-g3", "ex-g4", "ex-r3", "ex-r4", "rs-pk3", "rs-pk4", "rs-wire3", "rs-wire4"];

  defineChapter({
    n: 37,
    eyebrow: "범위와 격리 수준",
    title: "READ COMMITTED 는 조건에 안 맞는 레코드의 락을 바로 푼다",
    keep: ["ex-*", "rs-*"],
    steps: [
      {
        caption: "같은 쿼리를 READ COMMITTED 격리 수준에서 실행한 경우다",
        note: "같은 쿼리를 READ COMMITTED 격리 수준에서 실행한다고 해 보겠습니다. 사내 기본값이 READ COMMITTED 입니다. 장표에서 DB Platform 에 확인한 내용입니다.",
        enter(s) {
          buildRangeScene(s, { endOfScan: true });
          requesterForRange(s, "c37-req");
          setModePill(s, "c37-mode", "READ COMMITTED");
        },
      },
      {
        caption: "조건에 안 맞는 300 의 락이 바로 풀린다",
        note: "READ COMMITTED 는 조건에 맞지 않는 레코드의 락을 읽은 직후에 풉니다. 300 에 붙었던 락이 풀렸습니다.",
        enter(s) {
          s.set("rs-lock-i3", { open: true });
          s.hide("rs-lock-i3", { delay: 0.3 });
          s.hide("rs-note3", { delay: 0.3 });
          unmarkRecord(s, "ex-r3");
        },
      },
      {
        caption: "남는 락은 idx_expires_at 의 100, 200 과 PRIMARY 의 1, 2 네 개다 (이 예제 기준)",
        note: "남은 락은 인덱스 레코드 100, 200 과 PRIMARY 의 id 1, 2 네 개입니다. 네 개라는 숫자는 이 예제 데이터 기준이고 규칙이 아닙니다.",
        enter(s) {
          DIMMED_AFTER_RELEASE.forEach((id) => s.tween(s.get(id), { alpha: DIM }, { dur: 0.4 }));
          tag(s, "c37-count", MODE_PILL_CX, 270, "남은 락 4개", { style: "lock", delay: 0.3 });
        },
      },
      {
        caption: "빈 구간은 잠기지 않아서 150 INSERT 가 들어간다: phantom 이 생길 수 있다",
        note: "빈 구간에는 락이 없어서 150 을 INSERT 하는 트랜잭션은 기다리지 않고 들어갑니다. 같은 조건으로 다시 읽었더니 없던 row 가 생긴 것이 되는데, 이것을 phantom 이라고 합니다.",
        enter(s) {
          const gap = slot(s, "ex", "g1", RANGE.lineY);
          s.tween(s.get("ex-g1"), { alpha: 1 }, { dur: 0.4 });
          const path = insertPathToGap(gap.cx, gap.cy);
          growWire(s, "c37-wire", path, { color: COLOR.faint, head: true }, { delay: 0.1, dur: 0.5 });
          send(s, path, { text: "INSERT 150", at: 0.35, onArrive: () => {
            card(s, "c37-new", { x: gap.cx - 36, y: gap.cy - 22, w: 72, h: 44, text: "150", size: 18, mono: true, r: 10, stroke: COLOR.ok, lw: 2, z: 7 }, { dur: 0.4 });
            tag(s, "c37-phantom", gap.cx, RANGE.lineY - 42, "phantom 가능", { style: "bad", delay: 0.2 });
          } });
        },
      },
    ],
  });

  const GAP_LOCK_GAPS = [0, 1, 2];

  defineChapter({
    n: 38,
    eyebrow: "범위와 격리 수준",
    title: "REPEATABLE READ 는 300 과 구간 셋을 커밋까지 쥔다",
    keep: ["ex-*", "rs-*"],
    steps: [
      {
        caption: "같은 쿼리를 REPEATABLE READ 격리 수준에서 실행한 경우다",
        note: "이번에는 같은 쿼리를 REPEATABLE READ 격리 수준에서 실행한다고 해 보겠습니다. 읽는 순서는 앞과 같습니다.",
        enter(s) {
          buildRangeScene(s, { endOfScan: true });
          requesterForRange(s, "c38-req");
          setModePill(s, "c38-mode", "REPEATABLE READ");
        },
      },
      {
        caption: "300 의 락은 풀리지 않고 Next-Key Lock 으로 커밋까지 남는다",
        note: "REPEATABLE READ 는 조건에 안 맞는 300 의 락도 풀지 않고 Next-Key Lock 으로 커밋까지 쥡니다.",
        enter(s) {
          markRecord(s, "ex-r3", {}, { dur: 0.4 });
          s.hide("rs-note3");
          const record = slot(s, "ex", "r3", RANGE.lineY);
          tag(s, "c38-note3", record.cx, RANGE.lineY - 42, "Next-Key Lock 으로 유지", { style: "lock", delay: 0.2 });
        },
      },
      {
        caption: "구간 세 곳에도 락이 붙는다: 레코드 다섯 개와 구간 세 곳은 이 예제 기준이다",
        note: "100 앞 구간, 100 과 200 사이, 200 과 300 사이 구간에도 락이 붙습니다. 레코드 다섯 개와 구간 세 곳은 이 예제 데이터 기준이고 규칙이 아닙니다.",
        enter(s) {
          GAP_LOCK_GAPS.forEach((index, order) => {
            const gap = slot(s, "ex", `g${index}`, RANGE.lineY);
            markGap(s, `ex-g${index}`, { delay: 0.25 * order, dur: 0.4 });
            placeLock(s, `c38-lock-g${index}`, { x: gap.cx, y: RANGE_BOTTOM + 24, color: COLOR.gap }, { delay: 0.25 * order });
          });
          tag(s, "c38-gaps", slot(s, "ex", "g1", RANGE.lineY).cx, RANGE.lineY - 42, "구간 3곳", { style: "gap", delay: 0.6 });
        },
      },
      {
        caption: "150 INSERT 는 구간 락에 막혀 기다린다",
        note: "100 과 200 사이로 150 을 INSERT 하면 구간 락에 막혀 기다립니다. READ COMMITTED 와 달리, 같은 조건으로 다시 읽어도 없던 row 가 생기지 않습니다.",
        enter(s) {
          const gap = slot(s, "ex", "g1", RANGE.lineY);
          const path = insertPathToGap(gap.cx, 480);
          growWire(s, "c38-wire", path, { color: COLOR.faint, head: true }, { delay: 0.1, dur: 0.5 });
          send(s, path, { text: "INSERT 150", at: 0.35, onArrive: () => tag(s, "c38-stuck", gap.cx, 466, "INSERT 150 대기", { style: "bad", mono: true }) });
        },
      },
    ],
  });

  /* ---------- 39장: 인덱스 없이 PRIMARY 를 처음부터 훑는 풀 스캔 ---------- */

  const FULL = { lineY: 400, scanY: 374, lockDy: 34 };
  const FULL_BOTTOM = FULL.lineY + LINE_H;
  const FULL_MEMO = ["a", "b", "c", "d"];

  const fullSlot = (s, key) => slot(s, "pk", key, FULL.lineY);
  const fullScanPath = (s, fromKey, toKey) => {
    const to = fullSlot(s, toKey);
    if (fromKey === null) return [[200, 276], [200, FULL.scanY], [to.cx, FULL.scanY]];
    return [[fullSlot(s, fromKey).cx, FULL.scanY], [to.cx, FULL.scanY]];
  };
  const FULL_KEYS = ["r1", "r2", "r3", "r4", "sup"];

  function lockFullRecord(s, prefix, key) {
    const target = fullSlot(s, key);
    markRecord(s, `pk-${key}`, {}, { dur: 0.4 });
    placeLock(s, `${prefix}-lock-${key}`, { x: target.cx, y: FULL_BOTTOM + FULL.lockDy });
  }

  const unmarkFullRecord = (s, key) => unmarkRecord(s, `pk-${key}`, undefined, key === "sup" ? COLOR.skeleton : COLOR.white);

  function releaseFullRecord(s, prefix, key) {
    s.set(`${prefix}-lock-${key}`, { open: true });
    s.hide(`${prefix}-lock-${key}`, { delay: 0.2 });
    unmarkFullRecord(s, key);
  }

  function scanFullTable(s, { at = 0.2, pause = 0.2, onVisit }) {
    let time = at;
    FULL_KEYS.forEach((key, order) => {
      const path = fullScanPath(s, order === 0 ? null : FULL_KEYS[order - 1], key);
      time = send(s, path, { text: "읽기", at: order === 0 ? time : time + pause, onArrive: () => onVisit(key, order) });
    });
    return time;
  }

  function clearFullMarks(s) {
    FULL_KEYS.forEach((key) => unmarkFullRecord(s, key));
  }

  defineChapter({
    n: 39,
    eyebrow: "범위와 격리 수준",
    title: "인덱스를 못 타면 훑은 레코드를 모두 잠근다",
    keep: [],
    steps: [
      {
        caption: "memo 에는 인덱스가 없어서 PRIMARY 를 처음부터 훑어야 한다",
        note: "이번에는 memo 로 조회합니다. memo 에는 인덱스가 없어서 PRIMARY 의 리프를 처음부터 훑는 수밖에 없습니다.",
        enter(s) {
          leafLine(s, "pk", { values: [1, 2, 3, 4], y: FULL.lineY });
          resetLine(s, "pk", 4);
          FULL_MEMO.forEach((memo, index) => s.set(`pk-r${index + 1}`, { text: `id ${index + 1}`, sub: `memo ${memo}`, subSize: 13 }));
          sqlBlock(s, "c39-sql", { x: 87, y: 212, w: 340, source: "WHERE memo = 'b' FOR UPDATE", size: 18 });
          pill(s, "c39-name", { x: 460, y: 232, text: "PRIMARY 리프", mono: false, size: 14, h: 30 });
        },
      },
      {
        caption: "memo = 'b' 를 찾으려고 리프를 처음부터 끝까지 훑는다",
        note: "memo 로 찾을 방법이 없어서 id 1 부터 끝까지 한 건씩 읽으며 조건을 확인합니다. 이렇게 테이블 전체를 훑는 것을 풀 스캔이라고 합니다.",
        enter(s) {
          scanFullTable(s, { onVisit: (key) => {
            if (key === "r2") tag(s, "c39-hit", fullSlot(s, "r2").cx, FULL.lineY - 74, "memo 가 b 로 일치", { style: "ok" });
          } });
        },
      },
      {
        caption: "READ COMMITTED: 하나씩 잠갔다 풀어서 id 2 만 남는다",
        note: "READ COMMITTED 에서는 읽은 레코드를 일단 잠그고, 조건에 안 맞으면 바로 풉니다. 끝까지 훑고 나면 조건에 맞는 id 2 에 건 락만 남습니다.",
        enter(s) {
          setModePill(s, "c39-mode-rc", "READ COMMITTED");
          scanFullTable(s, { pause: 0.55, onVisit: (key) => {
            if (key === "sup") return;
            lockFullRecord(s, "c39-rc", key);
            if (key !== "r2") s.after(0.45, () => releaseFullRecord(s, "c39-rc", key));
          } });
        },
      },
      {
        caption: "REPEATABLE READ: id 1 부터 4 와 supremum 이 전부 잠긴다",
        note: "REPEATABLE READ 에서는 조건에 안 맞아도 훑은 레코드의 락을 풀지 않습니다. id 1 부터 4 까지와 supremum 까지 모두 커밋까지 잠깁니다. supremum 은 마지막 레코드 뒤를 나타내는 자리입니다.",
        enter(s) {
          s.hide("c39-rc-*");
          s.hide("c39-mode-rc");
          clearFullMarks(s);
          setModePill(s, "c39-mode-rr", "REPEATABLE READ");
          scanFullTable(s, { at: 0.6, pause: 0.35, onVisit: (key) => lockFullRecord(s, "c39-rr", key) });
        },
      },
      {
        caption: "훑는 길에 남이 잠근 row 를 만나면 조건에 안 맞아도 기다린다",
        note: "다른 트랜잭션이 id 3 을 이미 잠가 두었다면, memo 가 b 가 아니어도 훑다가 거기서 기다리게 됩니다.",
        enter(s) {
          s.hide("c39-rr-*");
          s.hide("c39-mode-rr");
          s.hide("c39-hit");
          clearFullMarks(s);
          const blocked = fullSlot(s, "r3");
          markRecord(s, "pk-r3", {}, { delay: 0.2, dur: 0.4 });
          placeLock(s, "c39-b-lock", { x: blocked.cx, y: FULL_BOTTOM + FULL.lockDy, text: "B" }, { delay: 0.2 });
          tag(s, "c39-b-name", blocked.cx, FULL_BOTTOM + FULL.lockDy + 34, "트랜잭션 B 가 먼저 잠금", { style: "lock", delay: 0.4 });
          let time = 0.9;
          time = send(s, fullScanPath(s, null, "r1"), { text: "읽기", at: time });
          time = send(s, fullScanPath(s, "r1", "r2"), { text: "읽기", at: time + 0.2 });
          send(s, fullScanPath(s, "r2", "r3"), { text: "읽기", at: time + 0.2, onArrive: () => tag(s, "c39-wait", blocked.cx, FULL.scanY - 14, "조건 밖인데 대기", { style: "bad", mono: true }) });
        },
      },
      {
        caption: "인덱스가 있어도 풀 스캔이 될 수 있어서 EXPLAIN 으로 확인한다",
        note: "인덱스가 있는 컬럼으로 조회해도 실행 계획에 따라 풀 스캔이 될 수 있습니다. 그래서 잠그는 쿼리는 EXPLAIN 으로 확인하고, type 이 ALL 이면 테이블 전체를 훑는다는 뜻입니다.",
        enter(s) {
          s.hide("c39-b-*");
          s.hide("c39-wait");
          unmarkRecord(s, "pk-r3");
          const first = fullSlot(s, "inf");
          const last = fullSlot(s, "sup");
          const barY = FULL_BOTTOM + 22;
          growWire(s, "c39-sweep", [[first.x, barY], [last.x + last.w, barY]], { color: COLOR.accent, lw: 5 }, { delay: 0.3, dur: 1.2 });
          sqlBlock(s, "c39-explain", { x: 1010, y: 590, w: 360, source: "EXPLAIN SELECT * FROM token\nWHERE memo = 'b';\n-- type: ALL", size: 17 }, { delay: 0.2 });
          growWire(s, "c39-explain-wire", [[1190, 590], [1190, barY + 3]], { color: COLOR.faint, head: true }, { delay: 1.2, dur: 0.5 });
          tag(s, "c39-all", 500, barY + 30, "처음부터 끝까지 훑음", { style: "bad", delay: 1.5 });
        },
      },
    ],
  });
})();

export default {};
</script>
