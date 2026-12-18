<script lang="ts">
// @ts-nocheck
/** 파트 2: MVCC 와 격리 수준 (6~14장) */
import { COLOR, AREA, DIM, DECK_STEPS, defineChapter, defineStatement, buildSteps, isHangul, textWidth, card, pill, label, skeleton, lockIcon, elbow, wire, growWire, send, drawTree, treeCell, versionCard, chainPointer, SQL_COLOR, SQL_KEYWORDS, highlightSql, sqlBlock, chainSlot, snapshotLine, moveSnapshotLine, readerMarker, ROW_SCENE, ROW_ANCHOR, buildBase, setRowValue, buildLocals, readPath, writePath, TOKEN_ROWS, TOKEN_TREE_FRAME, tokenTreeLevels, drawTokenTrees, tokenEntry, lockAt, leafLine, CHAPTER_KEEP } from "./InnodbShared.vue";

(() => {
  const EYEBROW = "MVCC 와 격리 수준";
  const CHAIN = { x: 675, y: 290, w: 250, h: 58, pitch: 96 };
  const VERSIONS = [
    { id: "ver-8", value: 8, txn: 25 },
    { id: "ver-9", value: 9, txn: 21 },
    { id: "ver-10", value: 10, txn: 10 },
  ];
  const LINE_Y = { top: 266, mid: 367, low: 463 };
  const LINE_X = 540;
  const LINE_W = 430;
  const RAIL_X = 470;
  const BRANCH_END = 565;
  const READ_Y = { A: 600, B: 700 };
  const SIDE_BOX = { A: { x: 120, y: 340, w: 210, h: 100 }, B: { x: 120, y: 470, w: 210, h: 100 } };
  const CHAIN_KEEP = ["txA", "txB", "ver-*", "ptr-*", "rail*", "read-*"];

  const slot = (index) => chainSlot(index, CHAIN);
  const centerY = (index) => slot(index).y + CHAIN.h / 2;

  const putCard = (s, versionIndex, slotIndex, committed = true, options) => {
    const version = VERSIONS[versionIndex];
    return versionCard(s, version.id, { ...slot(slotIndex), value: version.value, txn: version.txn, committed }, options);
  };

  const POINTER_INSET = 14;

  const pointer = (s, index, options) => {
    const upper = slot(index);
    const lower = slot(index + 1);
    return chainPointer(s, `ptr-${index}`, { ...upper, y: upper.y + POINTER_INSET }, { ...lower, y: lower.y - POINTER_INSET }, {}, options);
  };

  const growPointer = (s, index, delay = 0) => {
    pointer(s, index, { delay, dur: 0.6, ease: "settle" });
    if (!s.instant) s.get(`ptr-${index}`).reveal = 0;
  };

  const regrowPointer = (s, index, delay) => {
    const id = `ptr-${index}`;
    if (!s.get(id)) {
      growPointer(s, index, delay);
      return;
    }
    s.tween(s.get(id), { alpha: 0 }, { dur: 0.25 });
    s.after(Math.max(0, delay - 0.05), () => s.set(id, { alpha: 1, reveal: 0 }));
    s.tween(s.get(id), { reveal: 1 }, { delay, dur: 0.6, ease: "settle" });
  };

  const ladder = (s, branches, bottom = 640) => {
    wire(s, "rail", [[RAIL_X, 262], [RAIL_X, bottom]], { color: COLOR.line, lw: 2, z: 1 });
    branches.forEach((index) => wire(s, `rail-${index}`, [[RAIL_X, centerY(index)], [BRANCH_END, centerY(index)]], { color: COLOR.line, lw: 2, z: 1 }));
  };

  const readout = (s, id, y, text, sub = "아직 읽지 않음") =>
    card(s, id, { x: 675, y, w: 250, h: 70, text, sub, size: 15, subSize: 22, subColor: COLOR.ink, r: 10, elevation: 0, fill: COLOR.skeleton, stroke: null, lw: 1.5 });

  const valuePath = (index, readoutY) => [[BRANCH_END, centerY(index)], [RAIL_X, centerY(index)], [RAIL_X, readoutY + 35], [675, readoutY + 35]];

  const readers = (s, { subA = "", subB = "", boxA = ROW_SCENE.txA, boxB = ROW_SCENE.txB, textB = "트랜잭션 B" } = {}) => {
    card(s, "txA", { ...boxA, text: "트랜잭션 A", sub: subA, size: 19 });
    card(s, "txB", { ...boxB, text: textB, sub: subB, size: 19 });
  };

  const tag = (s, id, cx, y, text, { mono = false, size = 13, ...rest } = {}, options) => {
    const w = textWidth(text, size, { mono }) + 28;
    return pill(s, id, { x: cx - w / 2, y, text, mono, size, w, h: 28, ...rest }, options);
  };

  const markerBoxFor = (index, text) => {
    const w = textWidth(text, 13) + 28;
    return { x: CHAIN.x - 14 - w, y: slot(index).y + 15, w };
  };

  const marker = (s, id, index, text, { fill = COLOR.ink, delay = 0 } = {}) => {
    const box = markerBoxFor(index, text);
    return readerMarker(s, id, { x: box.x, y: box.y, text, w: box.w, fill }, { delay });
  };

  const moveMarker = (s, id, index, delay = 0) => s.tween(s.get(id), { y: slot(index).y + 15 }, { dur: 0.8, delay });

  const ring = (s, slotIndex, on, { committed = true, color = COLOR.accent } = {}) => {
    const id = VERSIONS[slotIndex].id;
    if (on) s.set(id, { stroke: color, lw: 2.5, dash: committed ? null : [5, 4] });
    else s.set(id, committed ? { stroke: null, lw: 1.5, dash: null } : { stroke: COLOR.faint, lw: 1.5, dash: [5, 4] });
  };

  const fadeCards = (s, indexes, alpha, delay = 0) => indexes.forEach((index) => {
    const sprite = s.get(VERSIONS[index].id);
    if (sprite) s.tween(sprite, { alpha }, { dur: 0.4, delay });
  });

  const placeLine = (s, id, y, { delay = 0, text = "스냅샷 선" } = {}) => {
    snapshotLine(s, id, { x: LINE_X, y, w: LINE_W, text }, { delay, dur: 0.8 });
    if (!s.instant) s.get(id).x2 = s.get(id).x;
  };

  const placeQuietLine = (s, id, y, { delay = 0, text }) => {
    s.line(id, { x: LINE_X, y, x2: LINE_X + LINE_W, y2: y, stroke: COLOR.body, lw: 2.5, dash: [9, 6], z: 12 }, { delay, dur: 0.8 });
    if (!s.instant) s.get(id).x2 = s.get(id).x;
    tag(s, `${id}-tag`, LINE_X + LINE_W + 10 + (textWidth(text, 13) + 28) / 2, y - 14, text, { fill: COLOR.skeleton, color: COLOR.body, elevation: 0, z: 13 }, { delay, dur: 0.8 });
  };

  const travel = (s, id, points, { at = 0, speed = 480, pauses = {} } = {}) => {
    const sprite = s.get(id);
    const times = [at];
    let time = at;
    points.slice(1).forEach((point, index) => {
      const from = points[index];
      const dur = Math.max(0.15, Math.hypot(point[0] - from[0], point[1] - from[1]) / speed);
      s.tween(sprite, { x: point[0] - sprite.w / 2, y: point[1] - sprite.h / 2 }, { delay: time, dur, ease: "linear" });
      time += dur;
      times.push(time);
      time += pauses[index + 1] ?? 0;
    });
    return { times, end: time };
  };

  const startRead = (s, { lineId = "snap", markerId = "mk-A", markerText = "트랜잭션 A", readId = "read-A", readY = READ_Y.A, lineY, index, value, fromY = 460, fill, tagText = "스냅샷 선", request = true, onSee }) => {
    const arrival = request ? send(s, elbow([330, fromY], [LINE_X, lineY], "hvh", RAIL_X), { text: "SELECT", at: 0.1 }) : 0.1;
    placeLine(s, lineId, lineY, { delay: arrival, text: tagText });
    const markerAt = arrival + 0.9;
    marker(s, markerId, index, markerText, { delay: markerAt, fill });
    const valueAt = markerAt + 0.4;
    send(s, valuePath(index, readY), { text: String(value), at: valueAt, onArrive: () => { s.set(readId, { sub: String(value) }); if (onSee) onSee(); } });
    return valueAt;
  };

  const moveRead = (s, { lineId = "snap", markerId = "mk-A", readId = "read-A", readY = READ_Y.A, lineY, index, value, at = 0, onSee, readText, readSub }) => {
    moveSnapshotLine(s, lineId, lineY, { delay: at });
    moveMarker(s, markerId, index, at);
    send(s, valuePath(index, readY), { text: String(value), at: at + 0.9, onArrive: () => { s.set(readId, { sub: readSub ?? String(value), ...(readText ? { text: readText } : {}) }); if (onSee) onSee(); } });
  };

  defineChapter({
    n: 6,
    eyebrow: EYEBROW,
    title: "읽기는 락을 거는 읽기와 안 거는 읽기 두 가지다",
    steps: [
      {
        caption: "읽는 방법은 두 가지다",
        note: "읽기에는 두 종류가 있습니다. 락을 걸지 않고 읽는 일반 SELECT 가 있고, 락을 걸면서 읽는 잠금 읽기가 있습니다. 둘이 어떻게 다른지부터 보겠습니다.",
        enter(s) {
          buildBase(s);
        },
      },
      {
        caption: "일반 SELECT 는 락 없이 읽는다",
        note: "일반 SELECT 는 읽기만 합니다. 락을 걸지 않고, 다른 트랜잭션이 쥔 락을 기다리지도 않습니다.",
        enter(s) {
          const path = [[330, 430], [620, 430]];
          growWire(s, "wirePlain", path, { color: COLOR.faint, head: true });
          tag(s, "tagPlain", 475, 388, "SELECT", { mono: true }, { delay: 0.4 });
          send(s, path, { text: "SELECT", at: 0.3, speed: 420 });
        },
      },
      {
        caption: "잠금 읽기는 읽으면서 락을 건다",
        note: "SELECT 뒤에 FOR UPDATE 를 붙인 잠금 읽기는 읽으면서 그 row 에 락도 겁니다. 이 락이 풀리기 전에는 다른 트랜잭션의 잠금 읽기나 쓰기가 기다리게 됩니다.",
        enter(s) {
          const path = [[330, 490], [620, 490]];
          growWire(s, "wireLock", path, { color: COLOR.lock, head: true });
          tag(s, "tagLock", 475, 446, "SELECT ... FOR UPDATE", { mono: true, fill: COLOR.lockSoft, color: COLOR.lockInk, elevation: 0 }, { delay: 0.4 });
          lockIcon(s, "iconLock", { x: 603, y: 490, size: 26 }, { delay: 0.9 });
          send(s, path, { text: "FOR UPDATE", at: 0.3, speed: 420, fill: COLOR.lockInk });
        },
      },
      {
        caption: "다른 트랜잭션이 락을 쥐어도 일반 SELECT 는 통과한다",
        note: "다른 트랜잭션이 락을 쥐고 있어도 일반 SELECT 는 막히지 않고 읽습니다. 반면 잠금 읽기는 락이 풀릴 때까지 기다립니다. 락을 안 보는 읽기가 어떤 값을 읽는지는 row 안을 열어 봐야 알 수 있습니다.",
        enter(s) {
          const holder = [[1270, 490], [980, 490]];
          growWire(s, "wireHolder", holder, { color: COLOR.lock, head: true });
          tag(s, "tagHolder", 1125, 446, "SELECT ... FOR UPDATE", { mono: true, fill: COLOR.lockSoft, color: COLOR.lockInk, elevation: 0 }, { delay: 0.4 });
          const holderArrival = send(s, holder, { text: "FOR UPDATE", at: 0.3, speed: 420, fill: COLOR.lockInk, onArrive: () => {
            lockIcon(s, "rowLock", { x: 800, y: 392, size: 30 });
            s.set("row", { stroke: COLOR.lock, lw: 3 });
          } });
          send(s, [[330, 430], [620, 430]], { text: "SELECT", at: holderArrival + 0.3, speed: 420, onArrive: () => tag(s, "tagPass", 475, 348, "막힘 없이 읽음", { fill: COLOR.white }) });
          send(s, [[330, 490], [525, 490]], { text: "FOR UPDATE", at: holderArrival + 0.7, speed: 420, fill: COLOR.lockInk, onArrive: () => {
            tag(s, "stuck", 525, 476, "FOR UPDATE", { mono: true, fill: COLOR.lockInk, color: COLOR.white, elevation: 1, z: 20 });
            tag(s, "tagWait", 475, 514, "락이 풀릴 때까지 대기", { fill: COLOR.lockSoft, color: COLOR.lockInk, elevation: 0 });
          } });
        },
      },
    ],
  });

  defineChapter({
    n: 7,
    eyebrow: EYEBROW,
    title: "row 를 열면 이전 버전들이 포인터로 이어진 체인이 나온다",
    keep: ["txA", "txB", "row", "rowTitle", "rowValue"],
    steps: [
      {
        caption: "재고 row 한 개를 열어 본다",
        note: "일반 SELECT 가 어떤 값을 읽는지 알려면 row 안을 열어 봐야 합니다. row 를 열면 값 하나가 아니라 버전들이 이어진 체인이 나옵니다.",
        enter(s) {
          s.set("row", { stroke: null, lw: 1.5 });
          readers(s);
          buildBase(s);
        },
      },
      {
        caption: "row 가 버전 카드 하나로 열린다",
        note: "row 를 열면 버전이 하나 있습니다. 값은 10 이고, 이 값을 만든 트랜잭션 번호와 커밋 여부가 붙어 있습니다. 여기 나오는 번호와 값은 설명을 위한 예시입니다.",
        enter(s) {
          putCard(s, 2, 0, true, { from: "row", dur: 0.9, noFade: true });
          s.set("ver-10", { text: "", sub: "" });
          s.tween(s.get("rowValue"), { x: CHAIN.x + CHAIN.w / 2, y: slot(0).y + 20.2, size: 24 }, { dur: 0.9 });
          s.tween(s.get("rowTitle"), { x: 800, y: 250, size: 15 }, { dur: 0.9 });
          s.hide("row", { dur: 0.1, delay: 0.1 });
          s.after(0.9, () => {
            s.set("rowValue", { alpha: 0 });
            s.set("rowTitle", { text: "재고 row 의 버전 체인" });
            s.set("ver-10", { text: "10", sub: "트랜잭션 10 · 커밋됨" });
          });
        },
      },
      {
        caption: "B 가 9 로 바꾸면 위에 새 버전이 생긴다",
        note: "트랜잭션 B 가 값을 9 로 바꾸면 기존 값을 덮어쓰지 않고 맨 위에 새 버전이 생깁니다. 아직 커밋 전이라서 다른 트랜잭션에게는 확정된 값이 아닙니다. 새 버전은 이전 버전을 포인터로 가리키는데, InnoDB 는 보통 이전 버전을 undo 로그, 즉 변경 전 값을 보관하는 기록에 두고 포인터로 이어 갑니다.",
        enter(s) {
          s.set("txB", { text: "트랜잭션 B", sub: "트랜잭션 번호 21" });
          send(s, elbow([ROW_SCENE.txB.x, 460], [CHAIN.x + CHAIN.w, slot(0).y + 12], "hvh", 1100), {
            text: "9", at: 0.2,
            onArrive: () => {
              putCard(s, 2, 1, true, { dur: 0.7 });
              putCard(s, 1, 0, false, { delay: 0.35, dur: 0.5 });
              growPointer(s, 0, 0.95);
            },
          });
        },
      },
      {
        caption: "B 가 커밋하면 새 버전이 확정된다",
        note: "B 가 커밋하면 이 버전은 확정됩니다. 이제 다른 트랜잭션도 읽을 수 있는 커밋된 버전입니다.",
        enter(s) {
          send(s, elbow([ROW_SCENE.txB.x, 460], [CHAIN.x + CHAIN.w, slot(0).y + 12], "hvh", 1100), {
            text: "COMMIT", at: 0.2,
            onArrive: () => putCard(s, 1, 0, true, { dur: 0.5 }),
          });
        },
      },
      {
        caption: "C 가 8 을 커밋하면 체인이 세 개가 된다",
        note: "또 다른 트랜잭션 C 가 값을 8 로 바꾸고 커밋하면 체인은 세 개가 됩니다. 최신 버전이 맨 위에 있고, 이전 버전은 포인터를 따라 내려갑니다. 이 모양은 Git 로그와 닮았습니다. 최신 커밋에서 부모 방향으로 따라가기 때문입니다. 다른 점은 InnoDB 는 이전 버전이 더 필요하지 않게 되면 지운다는 것입니다.",
        enter(s) {
          card(s, "txC", { x: 1270, y: 250, w: 210, h: 100, text: "트랜잭션 C", sub: "트랜잭션 번호 25", size: 19 });
          send(s, [[1270, slot(0).y + 12], [CHAIN.x + CHAIN.w, slot(0).y + 12]], {
            text: "8", at: 0.7,
            onArrive: () => {
              putCard(s, 2, 2, true, { dur: 0.8 });
              putCard(s, 1, 1, true, { dur: 0.8 });
              putCard(s, 0, 0, true, { delay: 0.4, dur: 0.5 });
              regrowPointer(s, 0, 1.0);
              growPointer(s, 1, 1.4);
            },
          });
        },
      },
    ],
  });

  defineChapter({
    n: 8,
    eyebrow: EYEBROW,
    title: "일반 SELECT 는 체인을 따라가서 볼 수 있는 버전을 고른다",
    keep: CHAIN_KEEP,
    steps: [
      {
        caption: "B 는 9 로 바꿨지만 아직 커밋하지 않았다",
        note: "앞에서 만든 체인으로 돌아가 보겠습니다. 이번에는 트랜잭션 B 가 값을 9 로 바꿨지만 아직 커밋하지 않은 상태입니다. 이 시점에 트랜잭션 A 가 일반 SELECT 를 실행합니다.",
        enter(s) {
          readers(s, { subB: "9 로 변경, 커밋 전" });
          s.hide("ver-8");
          s.hide("ptr-0");
          putCard(s, 2, 2, true);
          putCard(s, 1, 1, false);
          fadeCards(s, [1, 2], 1);
          pointer(s, 1);
          ladder(s, [1, 2]);
          readout(s, "read-A", READ_Y.A, "A 가 읽은 값");
        },
      },
      {
        caption: "A 가 SELECT 를 시작하면 체인에 스냅샷 선이 놓인다",
        note: "A 가 SELECT 를 시작하면, 읽을 때 기준으로 삼는 그 순간의 커밋 상태가 정해집니다. 이것을 스냅샷이라고 부릅니다. 이 스냅샷이 가리키는 시점을 체인에 가로선으로 표시하고 스냅샷 선이라고 부르겠습니다. B 는 아직 커밋하지 않았으므로 B 의 버전은 스냅샷 선 이후에 생긴 버전으로 취급되고, A 에게 보이지 않습니다.",
        enter(s) {
          const arrival = send(s, elbow([330, 460], [LINE_X, LINE_Y.low], "hvh", RAIL_X), { text: "SELECT", at: 0.1 });
          placeLine(s, "snap", LINE_Y.low, { delay: arrival });
        },
      },
      {
        caption: "커밋 전 버전은 건너뛴다",
        note: "읽기는 체인의 맨 위에서 시작해 아래로 내려갑니다. 커밋되지 않은 버전은 스냅샷 선 이후에 생긴 것이므로 읽지 않고 건너뜁니다. 그 버전이 커밋되기를 기다리지도 않습니다.",
        enter(s) {
          pill(s, "mk-A", { x: 225 - 39, y: 396, text: "SELECT", w: 78, fill: COLOR.dark, color: COLOR.white, z: 40 }, { dur: 0, noFade: true });
          const endX = markerBoxFor(2, "트랜잭션 A").x + markerBoxFor(2, "트랜잭션 A").w / 2;
          const { times } = travel(s, "mk-A", [[225, 410], [225, 262], [RAIL_X, 262], [RAIL_X, centerY(1)], [RAIL_X, centerY(2)], [endX, centerY(2)]], { at: 0.1, pauses: { 3: 0.8 } });
          tag(s, "skip", 590, centerY(1) - 14, "커밋 전, 건너뜀", { fill: COLOR.badSoft, color: COLOR.bad, elevation: 0 }, { delay: times[3] });
          fadeCards(s, [1], 0.5, times[3]);
        },
      },
      {
        caption: "선 아래에서 가장 새로 커밋된 10 에서 멈춘다",
        note: "건너뛴 다음, 선 아래에서 가장 새로 커밋된 버전은 10 입니다. A 는 10 을 읽습니다. B 가 아직 커밋하지 않았어도 A 는 막히지 않고 이전 버전을 읽습니다.",
        enter(s) {
          const box = markerBoxFor(2, "트랜잭션 A");
          s.set("mk-A", { text: "트랜잭션 A", mono: false, size: 13 });
          s.tween(s.get("mk-A"), { x: box.x, y: box.y, w: box.w }, { dur: 0.4 });
          send(s, valuePath(2, READ_Y.A), { text: "10", at: 0.5, onArrive: () => { s.set("read-A", { sub: "10" }); ring(s, 2, true); } });
        },
      },
    ],
  });

  defineChapter({
    n: 9,
    eyebrow: EYEBROW,
    title: "스냅샷 선이 어디 놓이느냐에 따라 보이는 버전이 달라진다",
    keep: CHAIN_KEEP,
    steps: [
      {
        caption: "커밋된 버전이 세 개 있다",
        note: "이번에는 커밋된 버전이 세 개 있습니다. 값은 8, 9, 10 이고 체인 맨 위가 가장 최근입니다. 이 중 어느 버전이 보이는지는 스냅샷 선이 놓이는 자리가 정합니다.",
        enter(s) {
          readers(s);
          putCard(s, 0, 0, true, { delay: 0.2 });
          putCard(s, 1, 1, true);
          putCard(s, 2, 2, true);
          fadeCards(s, [1, 2], 1);
          pointer(s, 1);
          growPointer(s, 0, 0.7);
          ladder(s, [0, 1, 2]);
          readout(s, "read-A", READ_Y.A, "A 가 읽은 값");
        },
      },
      {
        caption: "선이 맨 아래에 놓이면 10 이 보인다",
        note: "선이 가장 아래쪽에 놓이면 선 아래에는 10 만 있습니다. 그래서 읽는 값은 10 입니다.",
        enter(s) {
          startRead(s, { lineY: LINE_Y.low, index: 2, value: 10, onSee: () => ring(s, 2, true) });
          fadeCards(s, [0, 1], DIM, 1.2);
        },
      },
      {
        caption: "선을 한 칸 올리면 9 가 보인다",
        note: "선을 한 칸 올리면 선 아래에서 가장 새로 커밋된 버전이 9 가 됩니다. 선을 움직였을 뿐인데 읽는 값도 같이 바뀝니다.",
        enter(s) {
          moveRead(s, { lineY: LINE_Y.mid, index: 1, value: 9, onSee: () => { ring(s, 2, false); ring(s, 1, true); } });
          fadeCards(s, [1], 1, 0.2);
          fadeCards(s, [2], 1, 0.2);
        },
      },
      {
        caption: "선을 맨 위로 올리면 8 이 보인다",
        note: "선이 가장 위에 놓이면 모든 버전이 선 아래에 있으므로 가장 최근인 8 이 보입니다. 정리하면 스냅샷 선 아래에서 가장 새로 커밋된 버전이 보이는 값입니다.",
        enter(s) {
          moveRead(s, { lineY: LINE_Y.top, index: 0, value: 8, onSee: () => { ring(s, 1, false); ring(s, 0, true); } });
          fadeCards(s, [0], 1, 0.2);
        },
      },
    ],
  });

  const singleVersionSetup = (s, sub) => {
    readers(s, { subA: sub });
    s.hide("ver-8");
    s.hide("ver-9");
    s.hide("ptr-0");
    s.hide("ptr-1");
    s.hide("rail-0");
    s.hide("rail-1");
    putCard(s, 2, 2, true);
    fadeCards(s, [2], 1);
    ladder(s, [2]);
    readout(s, "read-A", READ_Y.A, "A 가 읽은 값");
  };

  const commitNine = (s, delay = 0) => {
    s.set("txB", { text: "트랜잭션 B", sub: "트랜잭션 번호 21" });
    send(s, elbow([ROW_SCENE.txB.x, 460], [CHAIN.x + CHAIN.w, slot(1).y + 12], "hvh", 1100), {
      text: "COMMIT 9", at: delay + 0.2,
      onArrive: () => {
        putCard(s, 1, 1, true, { dur: 0.5 });
        wire(s, "rail-1", [[RAIL_X, centerY(1)], [BRANCH_END, centerY(1)]], { color: COLOR.line, lw: 2, z: 1 }, { dur: 0.5, noFade: false });
        growPointer(s, 1, 0.3);
        fadeCards(s, [1], DIM, 0.8);
      },
    });
  };

  defineChapter({
    n: 10,
    eyebrow: EYEBROW,
    title: "READ COMMITTED 는 문장마다 스냅샷 선을 새로 놓는다",
    keep: CHAIN_KEEP,
    steps: [
      {
        caption: "체인에는 10 하나만 있다",
        note: "READ COMMITTED 부터 보겠습니다. 이 격리 수준에서는 스냅샷 선을 언제 놓느냐가 핵심입니다. 지금 체인에는 10 하나만 있습니다.",
        enter(s) {
          singleVersionSetup(s, "READ COMMITTED");
        },
      },
      {
        caption: "첫 SELECT 에서 선이 놓여 10 을 읽는다",
        note: "A 가 첫 SELECT 를 실행하면 그 순간 선이 놓이고, A 는 10 을 읽습니다.",
        enter(s) {
          startRead(s, { lineY: LINE_Y.low, index: 2, value: 10, onSee: () => ring(s, 2, true) });
        },
      },
      {
        caption: "그 사이 다른 트랜잭션이 9 를 커밋한다",
        note: "그 사이 트랜잭션 B 가 9 를 커밋해서 체인 위에 새 버전이 붙었습니다. 이 버전은 A 의 스냅샷 선 이후에 생긴 것이라서, A 에게는 아직 보이지 않습니다.",
        enter(s) {
          commitNine(s);
        },
      },
      {
        caption: "둘째 SELECT 에서 선이 새로 올라가 9 가 보인다",
        note: "A 가 같은 row 를 한 번 더 읽습니다. READ COMMITTED 는 문장마다 선을 새로 놓기 때문에 선이 위로 올라가고, 이번에는 9 가 보입니다. 같은 트랜잭션 안에서 같은 row 를 두 번 읽었는데 값이 달라지는 이 현상을 non-repeatable read 라고 합니다.",
        enter(s) {
          const arrival = send(s, elbow([330, 460], [LINE_X, LINE_Y.low], "hvh", RAIL_X), { text: "SELECT", at: 0.1 });
          moveRead(s, { lineY: LINE_Y.mid, index: 1, value: 9, at: arrival, readSub: "10 → 9", onSee: () => { ring(s, 2, false); ring(s, 1, true); } });
          fadeCards(s, [1], 1, arrival);
          tag(s, "nonRepeatable", 1035, READ_Y.A + 21, "non-repeatable read", { mono: true, fill: COLOR.badSoft, color: COLOR.bad, elevation: 0 }, { delay: arrival + 1.8 });
        },
      },
    ],
  });

  defineChapter({
    n: 11,
    eyebrow: EYEBROW,
    title: "REPEATABLE READ 는 첫 읽기에서 놓은 스냅샷 선을 끝까지 쓴다",
    keep: CHAIN_KEEP,
    steps: [
      {
        caption: "같은 시나리오를 REPEATABLE READ 로 본다",
        note: "같은 시나리오를 REPEATABLE READ 로 보겠습니다. 체인에는 10 하나만 있고, A 는 아직 아무것도 읽지 않았습니다.",
        enter(s) {
          singleVersionSetup(s, "REPEATABLE READ");
        },
      },
      {
        caption: "첫 SELECT 에서 선이 놓여 10 을 읽는다",
        note: "A 가 첫 SELECT 를 실행하면 선이 놓이고 10 을 읽습니다.",
        enter(s) {
          startRead(s, { lineY: LINE_Y.low, index: 2, value: 10, onSee: () => ring(s, 2, true) });
        },
      },
      {
        caption: "9 가 커밋돼 카드가 붙어도 선은 그대로다",
        note: "B 가 9 를 커밋해서 체인 위에 버전이 붙었습니다. 그래도 선은 처음 놓인 자리에 그대로 있습니다.",
        enter(s) {
          commitNine(s);
          tag(s, "fixedLine", 1043.5, LINE_Y.low + 16, "선은 그대로 둔다", { fill: COLOR.gapSoft, color: COLOR.accentInk, elevation: 0 }, { delay: 1.6 });
        },
      },
      {
        caption: "둘째 SELECT 도 10 이다",
        note: "A 가 다시 읽어도 선이 그대로이므로 이번에도 10 이 보입니다. 이 선은 트랜잭션이 시작될 때가 아니라 첫 일반 SELECT 를 실행할 때 놓입니다. 그 뒤로는 트랜잭션이 끝날 때까지 같은 선을 씁니다.",
        enter(s) {
          const arrival = send(s, elbow([330, 460], [LINE_X, LINE_Y.low], "hvh", RAIL_X), { text: "SELECT", at: 0.1 });
          send(s, valuePath(2, READ_Y.A), { text: "10", at: arrival + 0.2, onArrive: () => s.set("read-A", { sub: "10 → 10" }) });
          tag(s, "sameValue", 1035, READ_Y.A + 21, "같은 값을 읽음", { fill: COLOR.gapSoft, color: COLOR.accentInk, elevation: 0 }, { delay: arrival + 1.6 });
        },
      },
    ],
  });

  defineChapter({
    n: 12,
    eyebrow: EYEBROW,
    title: "같은 체인을 두 독자가 서로 다른 버전으로 본다",
    keep: CHAIN_KEEP,
    steps: [
      {
        caption: "A 는 READ COMMITTED, B 는 REPEATABLE READ 로 읽는다",
        note: "같은 체인을 READ COMMITTED 로 읽는 A 와 REPEATABLE READ 로 읽는 B 가 함께 봅니다. 체인에는 커밋된 버전이 세 개 있습니다.",
        enter(s) {
          readers(s, { subA: "READ COMMITTED", subB: "REPEATABLE READ", boxA: SIDE_BOX.A, boxB: SIDE_BOX.B });
          putCard(s, 0, 0, true);
          putCard(s, 1, 1, true);
          putCard(s, 2, 2, true);
          fadeCards(s, [1, 2], 1);
          [2, 1, 0].forEach((index) => ring(s, index, false));
          pointer(s, 0);
          pointer(s, 1);
          ladder(s, [0, 1, 2], 745);
          readout(s, "read-A", READ_Y.A, "A 가 읽은 값 · 문장 1");
          readout(s, "read-B", READ_Y.B, "B 가 읽은 값");
        },
      },
      {
        caption: "A 의 스냅샷 선은 문장마다 올라가 8 을 읽는다",
        note: "A 는 문장마다 선을 새로 놓습니다. 문장을 실행할 때마다 선이 최신 쪽으로 올라가서, 마지막 문장에서는 8 을 읽습니다.",
        enter(s) {
          const fill = COLOR.accentInk;
          startRead(s, { lineId: "snap-A", markerId: "mk-A", lineY: LINE_Y.low, index: 2, value: 10, fromY: 390, fill, tagText: "A 의 스냅샷 선", request: false, onSee: () => ring(s, 2, true) });
          moveRead(s, { lineId: "snap-A", markerId: "mk-A", lineY: LINE_Y.mid, index: 1, value: 9, at: 2.7, readText: "A 가 읽은 값 · 문장 2", onSee: () => { ring(s, 2, false); ring(s, 1, true); } });
          moveRead(s, { lineId: "snap-A", markerId: "mk-A", lineY: LINE_Y.top, index: 0, value: 8, at: 5.4, readText: "A 가 읽은 값 · 문장 3", onSee: () => { ring(s, 1, false); ring(s, 0, true); } });
        },
      },
      {
        caption: "B 의 스냅샷 선은 처음 놓은 자리에서 10 을 읽는다",
        note: "B 는 첫 읽기에서 놓은 선을 그대로 씁니다. 같은 체인인데도 B 는 10 을 읽습니다.",
        enter(s) {
          placeQuietLine(s, "snap-B", LINE_Y.low, { delay: 0.2, text: "B 의 스냅샷 선" });
          marker(s, "mk-B", 2, "트랜잭션 B", { delay: 1.1, fill: COLOR.dark });
          send(s, valuePath(2, READ_Y.B), { text: "10", at: 1.5, onArrive: () => { s.set("read-B", { sub: "10" }); ring(s, 2, true, { color: COLOR.body }); } });
        },
      },
      {
        caption: "같은 체인에서 읽은 값이 8 과 10 으로 나란히 남는다",
        note: "같은 체인에서 A 는 8 을, B 는 10 을 읽었습니다. 격리 수준이 정하는 것은 스냅샷 선을 언제 놓느냐입니다.",
        enter(s) {
          s.set("read-A", { stroke: COLOR.accent, lw: 2 });
          s.set("read-B", { stroke: COLOR.body, lw: 2 });
          fadeCards(s, [1], DIM);
          const bracket = [[925, READ_Y.A + 35], [965, READ_Y.A + 35], [965, READ_Y.B + 35], [925, READ_Y.B + 35]];
          growWire(s, "bracket", bracket, { color: COLOR.accent, lw: 2.5 });
          tag(s, "bracketTag", 1100, 668, "한 체인에서 읽은 서로 다른 값", { fill: COLOR.gapSoft, color: COLOR.accentInk, elevation: 0 }, { delay: 0.6 });
        },
      },
    ],
  });

  defineChapter({
    n: 13,
    eyebrow: EYEBROW,
    title: "나머지 둘은 체인을 고르지 않는다",
    keep: CHAIN_KEEP,
    steps: [
      {
        caption: "C 가 8 로 바꾸고 아직 커밋하지 않았다",
        note: "나머지 두 격리 수준은 스냅샷 선으로 버전을 고르지 않습니다. 확인을 위해, 트랜잭션 C 가 값을 8 로 바꿨지만 아직 커밋하지 않은 체인을 쓰겠습니다.",
        enter(s) {
          readers(s, { subA: "READ UNCOMMITTED", subB: "8 로 변경, 커밋 전", textB: "트랜잭션 C" });
          s.hide("read-B");
          putCard(s, 0, 0, false);
          putCard(s, 1, 1, true);
          putCard(s, 2, 2, true);
          fadeCards(s, [0, 1, 2], 1);
          [2, 1].forEach((index) => ring(s, index, false));
          ring(s, 0, false, { committed: false });
          pointer(s, 0);
          pointer(s, 1);
          ladder(s, [0, 1, 2]);
          readout(s, "read-A", READ_Y.A, "A 가 읽은 값");
          tag(s, "noLine", 800, 238, "스냅샷 선 없음", { fill: COLOR.skeleton, color: COLOR.muted, elevation: 0 });
        },
      },
      {
        caption: "READ UNCOMMITTED 는 커밋 전 카드도 읽는다",
        note: "READ UNCOMMITTED 는 스냅샷 선 없이 체인의 맨 위를 읽습니다. 그래서 커밋되지 않은 8 도 읽히는데, 이렇게 커밋되지 않은 값을 읽는 현상을 dirty read 라고 합니다.",
        enter(s) {
          const arrival = send(s, [[330, 460], [RAIL_X, 460], [RAIL_X, centerY(0)], [BRANCH_END, centerY(0)]], { text: "SELECT", at: 0.1 });
          marker(s, "mk-A", 0, "트랜잭션 A", { delay: arrival + 0.2 });
          send(s, valuePath(0, READ_Y.A), { text: "8", at: arrival + 0.7, onArrive: () => { s.set("read-A", { sub: "8" }); ring(s, 0, true, { committed: false, color: COLOR.bad }); } });
          tag(s, "dirty", 1100, centerY(0) - 14, "dirty read: 커밋 전 값을 읽음", { fill: COLOR.badSoft, color: COLOR.bad, elevation: 0 }, { delay: arrival + 1.6 });
        },
      },
      {
        caption: "SERIALIZABLE 은 마커 대신 읽기에 락을 건다",
        note: "SERIALIZABLE 은 체인에서 버전을 고르는 방식이 아닙니다. InnoDB 는 보통 이 격리 수준에서 일반 SELECT 도 읽으면서 락을 거는 읽기처럼 처리합니다. 그래서 체인에서 버전을 고르는 대신 읽는 동작 자체에 락을 걸게 됩니다.",
        enter(s) {
          s.set("txA", { sub: "SERIALIZABLE" });
          s.hide("dirty");
          s.hide("noLine");
          s.tween(s.get("mk-A"), { x: 520, alpha: 0 }, { dur: 0.5 });
          s.set("read-A", { sub: "아직 읽지 않음" });
          ring(s, 0, false, { committed: false });
          const path = [[330, 460], [RAIL_X, 460], [RAIL_X, centerY(0)], [CHAIN.x, centerY(0)]];
          growWire(s, "readArrow", path, { color: COLOR.faint, head: true, lw: 3, z: 3 }, { delay: 0.5 });
          send(s, path, { text: "SELECT", at: 0.6 });
          s.tween(s.get("readArrow"), { stroke: COLOR.lock }, { delay: 1.9, dur: 0.4 });
          lockIcon(s, "readLock", { x: 622, y: centerY(0), size: 28 }, { delay: 1.9 });
          tag(s, "readLockTag", 580, centerY(0) + 22, "읽을 때도 락", { fill: COLOR.lockSoft, color: COLOR.lockInk, elevation: 0 }, { delay: 2.2 });
        },
      },
    ],
  });

  const MINI = { x: 1170, y: 350, w: 200, h: 44, pitch: 70 };
  const miniSlot = (index) => ({ x: MINI.x, y: MINI.y + index * MINI.pitch, w: MINI.w, h: MINI.h });
  const MINI_LINE = { x: 1040, w: 380, top: 332, mid: 407, low: 477 };
  const TABLE_ROWS = [
    { name: "READ UNCOMMITTED", cells: ["없음", "발생", "발생"] },
    { name: "READ COMMITTED", cells: ["문장마다 새로", "없음", "발생"] },
    { name: "REPEATABLE READ", cells: ["첫 읽기에서 고정", "없음", "없음"] },
    { name: "SERIALIZABLE", cells: ["없음, 읽기에 락", "없음", "없음"] },
  ];
  const TABLE_COLUMNS = [{ cx: 405, header: "스냅샷 선" }, { cx: 575, header: "dirty read" }, { cx: 725, header: "non-repeatable read" }, { cx: 875, header: "phantom" }];
  const rowTop = (index) => 296 + index * 88;

  const lightRow = (s, active) => TABLE_ROWS.forEach((_, index) => s.set(`row-${index}`, index === active ? { stroke: COLOR.accent, lw: 2 } : { stroke: null, lw: 1.5 }));

  const fillRow = (s, index) => TABLE_ROWS[index].cells.forEach((text, column) => {
    const color = text === "발생" ? COLOR.bad : COLOR.body;
    label(s, `cell-${index}-${column}`, { x: TABLE_COLUMNS[column].cx, y: rowTop(index) + 38, text, size: 16, weight: 500, color }, { delay: 0.15 });
  });

  const setMiniValue = (s, text) => s.set("mini-val", { text });

  const miniRing = (s, active, color = COLOR.accent) => [0, 1, 2].forEach((index) => {
    const id = `mini-${index}`;
    if (index === active) s.set(id, { stroke: color, lw: 2.5, dash: index === 0 ? [5, 4] : null });
    else s.set(id, index === 0 ? { stroke: COLOR.faint, lw: 1.5, dash: [5, 4] } : { stroke: null, lw: 1.5, dash: null });
  });

  defineChapter({
    n: 14,
    eyebrow: EYEBROW,
    title: "격리 수준은 스냅샷 선과 락 범위를 정하는 설정이다",
    steps: [
      {
        caption: "격리 수준 네 개를 한 표로 묶는다",
        note: "격리 수준 네 개를 한 표로 묶어 보겠습니다. 표를 채우면서 격리 수준마다 스냅샷 선이 언제 정해지는지도 같이 보겠습니다.",
        enter(s) {
          label(s, "head-name", { x: 96, y: 268, text: "격리 수준", size: 13, color: COLOR.muted, align: "left" });
          TABLE_COLUMNS.forEach((column, index) => label(s, `head-${index}`, { x: column.cx, y: 268, text: column.header, size: 13, color: COLOR.muted }));
          TABLE_ROWS.forEach((row, index) => {
            card(s, `row-${index}`, { x: 80, y: rowTop(index), w: 850, h: 76, r: 12, stroke: null }, { delay: index * 0.08 });
            label(s, `name-${index}`, { x: 100, y: rowTop(index) + 38, text: row.name, size: 16, mono: true, align: "left" }, { delay: index * 0.08 });
          });
          tag(s, "mini-name", 1270, 262, "체인 축소판", { mono: false, fill: COLOR.white });
          [0, 1, 2].forEach((index) => {
            const version = VERSIONS[index];
            card(s, `mini-${index}`, { ...miniSlot(index), text: String(version.value), sub: index === 0 ? "커밋 전" : "커밋됨", size: 18, subSize: 12, mono: true, r: 10, elevation: index === 0 ? 0 : 1, fill: index === 0 ? COLOR.skeleton : COLOR.white, stroke: index === 0 ? COLOR.faint : null, dash: index === 0 ? [5, 4] : null, lw: 1.5 });
          });
          [0, 1].forEach((index) => chainPointer(s, `mini-p${index}`, { ...miniSlot(index), y: miniSlot(index).y + 10 }, { ...miniSlot(index + 1), y: miniSlot(index + 1).y - 10 }, { out: 20 }));
          label(s, "mini-val", { x: 1270, y: 590, text: "보이는 값", size: 20, color: COLOR.body });
        },
      },
      {
        caption: "READ UNCOMMITTED: 스냅샷 선이 없어 커밋 전 값까지 읽는다",
        note: "READ UNCOMMITTED 는 스냅샷 선이 없어서 커밋 전 값까지 읽습니다. 그래서 dirty read 도, non-repeatable read 도 생길 수 있습니다.",
        enter(s) {
          lightRow(s, 0);
          fillRow(s, 0);
          tag(s, "mini-none", 1270, 308, "스냅샷 선 없음", { fill: COLOR.skeleton, color: COLOR.muted, elevation: 0 });
          miniRing(s, 0, COLOR.bad);
          setMiniValue(s, "보이는 값 8 (커밋 전)");
        },
      },
      {
        caption: "READ COMMITTED: 문장마다 스냅샷 선이 새로 놓인다",
        note: "READ COMMITTED 는 문장마다 스냅샷 선을 새로 놓습니다. 커밋되지 않은 값은 보이지 않지만, 같은 row 를 다시 읽으면 값이 달라질 수 있습니다.",
        enter(s) {
          lightRow(s, 1);
          fillRow(s, 1);
          s.hide("mini-none");
          s.line("mini-line", { x: MINI_LINE.x, y: MINI_LINE.mid, x2: MINI_LINE.x + MINI_LINE.w, y2: MINI_LINE.mid, stroke: COLOR.accent, lw: 2.5, dash: [9, 6], z: 12 }, { delay: 0.2, dur: 0.7 });
          if (!s.instant) s.get("mini-line").x2 = MINI_LINE.x;
          tag(s, "mini-tag", MINI_LINE.x + MINI_LINE.w + 10 + 33.5, MINI_LINE.mid - 14, "스냅샷 선", { fill: COLOR.gapSoft, color: COLOR.accentInk, elevation: 0, z: 13 }, { delay: 0.2, dur: 0.7 });
          miniRing(s, 1);
          setMiniValue(s, "보이는 값 9");
        },
      },
      {
        caption: "REPEATABLE READ: 첫 읽기에서 놓은 스냅샷 선을 끝까지 쓴다",
        note: "REPEATABLE READ 는 첫 읽기에서 놓은 선을 끝까지 씁니다. 같은 row 를 다시 읽어도 값이 같습니다.",
        enter(s) {
          lightRow(s, 2);
          fillRow(s, 2);
          s.tween(s.get("mini-line"), { y: MINI_LINE.low, y2: MINI_LINE.low }, { dur: 0.8 });
          s.tween(s.get("mini-tag"), { y: MINI_LINE.low - 14 }, { dur: 0.8 });
          miniRing(s, 2);
          setMiniValue(s, "보이는 값 10");
        },
      },
      {
        caption: "SERIALIZABLE: 스냅샷 선 대신 읽기에 락을 건다",
        note: "SERIALIZABLE 은 스냅샷 선 대신 읽기에 락을 겁니다. 표에 적은 값은 표준 SQL 이 말하는 기준을 단순하게 옮긴 것이고, InnoDB 는 보통 이렇게 동작하지만 세부 동작은 다를 수 있습니다.",
        enter(s) {
          lightRow(s, 3);
          fillRow(s, 3);
          s.tween(s.get("mini-line"), { alpha: 0 }, { dur: 0.4 });
          s.tween(s.get("mini-tag"), { alpha: 0 }, { dur: 0.4 });
          miniRing(s, -1);
          growWire(s, "mini-arrow", [[1090, 372], [MINI.x, 372]], { color: COLOR.lock, head: true, lw: 3, z: 3 }, { delay: 0.3 });
          lockIcon(s, "mini-lock", { x: 1130, y: 372, size: 24 }, { delay: 0.8 });
          setMiniValue(s, "읽기에 락을 건다");
        },
      },
      {
        caption: "phantom 은 체인으로 안 보여서 뒤 파트로 이어진다",
        note: "phantom 은 처음에는 없던 row 가 같은 조건으로 다시 읽을 때 나타나는 현상입니다. 새로 끼어드는 row 에서 생기는 문제라서, 이미 있는 row 의 버전을 따라가는 체인으로는 보이지 않습니다. 뒤에서 레코드 사이 구간으로 설명하겠습니다.",
        enter(s) {
          lightRow(s, -1);
          TABLE_ROWS.forEach((_, index) => label(s, `cell-${index}-3`, { x: TABLE_COLUMNS[3].cx, y: rowTop(index) + 38, text: "?", size: 24, mono: true, color: COLOR.accentInk }, { delay: 0.1 + index * 0.12 }));
          const text = "파트 6 · 레코드 사이 구간";
          const pillX = 960;
          const pillW = textWidth(text, 14) + 28;
          growWire(s, "phantom-wire", [[TABLE_COLUMNS[3].cx, rowTop(3) + 76], [TABLE_COLUMNS[3].cx, 714], [pillX, 714]], { color: COLOR.accent, head: true, lw: 2.5 }, { delay: 0.7 });
          tag(s, "phantom-next", pillX + pillW / 2, 700, text, { size: 14, fill: COLOR.gapSoft, color: COLOR.accentInk, elevation: 0 }, { delay: 1.3 });
        },
      },
    ],
  });
})();

export default {};
</script>
