// @ts-nocheck
/** 파트 4: B+Tree 와 인덱스 타기 (21~26장) */
import { COLOR, AREA, DIM, DECK_STEPS, defineChapter, defineStatement, buildSteps, isHangul, textWidth, card, pill, label, skeleton, lockIcon, elbow, wire, growWire, send, drawTree, treeCell, versionCard, chainPointer, SQL_COLOR, SQL_KEYWORDS, highlightSql, sqlBlock, chainSlot, snapshotLine, moveSnapshotLine, readerMarker, ROW_SCENE, ROW_ANCHOR, buildBase, setRowValue, buildLocals, readPath, writePath, TOKEN_ROWS, TOKEN_TREE_FRAME, tokenTreeLevels, drawTokenTrees, tokenEntry, lockAt, leafLine, CHAPTER_KEEP } from "./shared";

(() => {
  const NO_DRAW = { box: () => ({}), line: () => ({}), text: () => ({}) };
  const LAYOUT = drawTokenTrees(NO_DRAW);
  const EYEBROW = "B+Tree 와 인덱스 타기";
  const REST_Y = 560;
  const CHANNEL_X = 550;
  const CARD_Y = 210;
  const LOWER_Y = 610;

  const rootOf = (name) => LAYOUT[name].nodes.root;
  const leafKey = (rowId) => (rowId <= 2 ? "l0" : "l1");
  const leafOf = (name, rowId) => LAYOUT[name].nodes[leafKey(rowId)];
  const rowOf = (rowId) => TOKEN_ROWS[rowId - 1];

  const queryToRoot = (name) => {
    const root = rootOf(name);
    return elbow([root.x - 60, CARD_Y + 22], [root.x, root.cy], "vh");
  };
  const rootToLeaf = (name, rowId) => {
    const root = rootOf(name);
    const leaf = leafOf(name, rowId);
    const bottom = root.y + root.h;
    return elbow([root.cx, bottom], [leaf.cx, leaf.y], "vhv", bottom + (leaf.y - bottom) / 2);
  };
  const leafToCell = (name, rowId) => {
    const leaf = leafOf(name, rowId);
    const cell = tokenEntry(LAYOUT, name, rowId);
    return elbow([leaf.cx, leaf.y], [cell.cx, cell.cy], "vh");
  };
  const routeToPrimary = (fromCell) => {
    const root = rootOf("pk");
    return [...elbow([fromCell.cx, REST_Y], [CHANNEL_X, root.cy], "hv"), [root.x + root.w, root.cy]];
  };

  /** 조각 여러 개를 이어서 보냅니다. leg 마다 path, onArrive, text, fill, speed 를 줄 수 있고 마지막 도착 시각을 돌려줍니다. */
  function runChips(s, legs, { at = 0, text, fill } = {}) {
    let time = at;
    legs.forEach((leg) => {
      time = send(s, leg.path, { text: leg.text ?? text, fill: leg.fill ?? fill, speed: leg.speed ?? 520, at: time, onArrive: leg.onArrive });
    });
    return time;
  }

  /** 노드 위에 얹는 파란 테두리입니다. 트리가 그린 도형에는 손대지 않고 따로 만든 덮개를 켜고 끕니다. */
  function markNode(s, name, nodeId, on) {
    const id = `mk-${name}-${nodeId}`;
    const box = LAYOUT[name].nodes[nodeId];
    if (on) s.box(id, { x: box.x, y: box.y, w: box.w, h: box.h, r: 8, fill: null, stroke: COLOR.accent, lw: 2.5, z: 8, alpha: 1 }, { dur: 0.25 });
    else if (s.get(id)) s.tween(s.get(id), { alpha: 0 }, { dur: 0.25 });
  }

  function hitCell(s, id, cell) {
    return s.box(id, { x: cell.x + 4, y: cell.y + 6, w: cell.w - 8, h: cell.h - 12, r: 7, fill: COLOR.gapSoft, stroke: COLOR.accent, lw: 2, z: 6.4 }, { dur: 0.4 });
  }

  function bubble(s, id, { x, y, text }) {
    return pill(s, id, { x, y, text, mono: false, size: 13, h: 26, fill: COLOR.gapSoft, color: COLOR.accentInk, elevation: 0, z: 20 }, { dur: 0.4 });
  }
  const bubbleWidth = (text) => textWidth(text, 13) + 28;
  const bubbleRightOfRoot = (s, id, name, text) => {
    const root = rootOf(name);
    return bubble(s, id, { x: root.x + root.w + 18, y: root.cy + 14, text });
  };
  const bubbleBelowLeaf = (s, id, leaf, text, row = 0) => bubble(s, id, { x: leaf.cx - bubbleWidth(text) / 2, y: leaf.y + leaf.h + 10 + row * 34, text });

  function queryCard(s, id, name, text) {
    const root = rootOf(name);
    const w = Math.round(textWidth(text, 16, { mono: true }) + 40);
    return card(s, id, { x: root.x - 60 - w / 2, y: CARD_Y, w, h: 44, text, mono: true, size: 16, r: 10, fill: COLOR.dark, color: COLOR.white, elevation: 1, z: 8 }, { dur: 0.5 });
  }

  /** 세컨더리 리프 칸의 "PK n" 줄 뒤에 깔리는 파란 알약입니다. 글자는 트리가 그린 것을 그대로 두고 바탕만 깝니다. */
  function markPkValues(s, name, delay = 0) {
    ["l0", "l1"].forEach((nodeId) => {
      LAYOUT[name].nodes[nodeId].cells.forEach((cell, index) => {
        s.box(`pkchip-${name}-${nodeId}-${index}`, { x: cell.cx - 27, y: cell.cy - 0.4, w: 54, h: 20, r: 10, fill: COLOR.gapSoft, z: 6.5 }, { delay, dur: 0.5 });
      });
    });
  }

  function counterCard(s, id, { x, y, w = 440, value, sub }) {
    return card(s, id, { x, y, w, h: 84, text: String(value), sub, size: 34, subSize: 14, mono: true, z: 5 }, { dur: 0.5 });
  }

  /** 21장 둘째 키에서 PRIMARY 리프 하나를 위로 줄기 없이 먼저 그립니다. 나중에 drawTokenTrees 가 같은 자리에 다시 그리므로 위치가 같습니다. */
  function drawPkLeaf(s, nodeId, delay) {
    const box = LAYOUT.pk.nodes[nodeId];
    const node = tokenTreeLevels("pk")[1][nodeId === "l0" ? 0 : 1];
    return drawTree(s, "pk", { x: box.x, y: box.y, w: box.w, levels: [[node]], nodeH: box.h, levelGap: 110, cellW: 84, delay });
  }

  /* ---------- 21장: 페이지 모핑. row 상자가 PRIMARY 리프의 한 칸이 되고 트리가 자란다 ---------- */

  defineChapter({
    n: 21,
    eyebrow: EYEBROW,
    title: "그 row 는 트리의 맨 아래 항목으로 저장돼 있다",
    keep: ["row", "rowTitle", "rowValue"],
    steps: [
      {
        caption: "지금까지 하나의 상자로 그린 이 row 가 실제로는 어디에 있을까요",
        note: "지금까지는 재고 row 를 설명하려고 상자 하나로 그렸습니다. 실제로 이 row 가 어디에 저장되어 있는지 보겠습니다. 여기서부터는 token 테이블의 값으로 이어 가겠습니다.",
        enter(s) {
          const value = s.get("rowValue")?.text ?? "8";
          card(s, "row", { ...ROW_SCENE.row, elevation: 2, r: 16 });
          label(s, "rowTitle", { x: ROW_SCENE.row.x + ROW_SCENE.row.w / 2, y: ROW_SCENE.row.y + 28, text: "재고 row", size: 16, color: COLOR.muted });
          label(s, "rowValue", { x: ROW_SCENE.row.x + ROW_SCENE.row.w / 2, y: ROW_SCENE.row.y + 92, text: value, size: 56, mono: true });
        },
      },
      {
        caption: "row 가 줄어들어 트리 맨 아래 층의 항목 하나가 된다",
        note: "InnoDB 에서 row 는 따로 떠 있는 상자가 아니라, 인덱스 트리의 맨 아래 층에 항목으로 들어 있습니다. 맨 아래 층의 노드를 리프 노드라고 하고, 실제 값이 담기는 곳입니다. 이 row 의 PK 는 2 라고 하겠습니다.",
        enter(s) {
          const target = tokenEntry(LAYOUT, "pk", 2);
          s.box("row", { x: target.x, y: target.y, w: target.w, h: target.h, r: 8, elevation: 1 }, { delay: 0.3, dur: 1.0 });
          s.tween(s.get("rowTitle"), { alpha: 0 }, { dur: 0.3 });
          s.tween(s.get("rowValue"), { x: target.cx, y: target.cy, size: 15 }, { delay: 0.3, dur: 1.0 });
          s.after(0.8, () => s.set("rowValue", { text: "2" }));
          const tagText = "PK 2 인 row";
          const tagWidth = Math.round(textWidth(tagText, 14) + 28);
          pill(s, "rowTag", { x: target.cx - tagWidth / 2, y: target.y - 48, text: tagText, mono: false, w: tagWidth }, { delay: 1.2, dur: 0.4 });
        },
      },
      {
        caption: "옆에 다른 row 의 항목이 PK 순서로 놓이고 리프끼리 이어진다",
        note: "같은 층에는 다른 row 의 항목이 PK 순서로 놓이고, 리프 노드끼리는 옆으로 이어져 있습니다.",
        enter(s) {
          drawPkLeaf(s, "l0", 0.1);
          drawPkLeaf(s, "l1", 0.9);
          const left = LAYOUT.pk.nodes.l0;
          const right = LAYOUT.pk.nodes.l1;
          growWire(s, "pk-l-l0-l1", [[left.x + left.w, left.cy], [right.x, right.cy]], { color: COLOR.faint, lw: 2, head: true, z: 4 }, { delay: 1.6, dur: 0.5 });
          s.hide("rowTag", { dur: 0.3 });
          s.hide("rowTitle", { dur: 0.2 });
          s.hide("row", { delay: 0.8, dur: 0.4 });
          s.hide("rowValue", { delay: 0.8, dur: 0.4 });
        },
      },
      {
        caption: "위로 루트 노드가 자라 트리 모양이 된다",
        note: "그 위에 길을 안내하는 루트 노드가 생겨서 전체가 트리 모양이 됩니다. 이런 구조를 B+Tree 라고 합니다. 이 트리는 PK 로 만든 클러스터드 인덱스이고, 리프에 row 전체가 들어 있는 인덱스라는 뜻입니다. 락은 row 가 아니라 이 트리의 항목에 걸립니다. 그 트리부터 보겠습니다.",
        enter(s) {
          drawTokenTrees(s, { only: ["pk"] });
        },
      },
    ],
  });

  /* ---------- 22장: 루트에서 리프로 내려가 찾는다 ---------- */

  defineChapter({
    n: 22,
    eyebrow: EYEBROW,
    title: "값은 루트에서 리프로 내려가며 찾는다",
    keep: ["pk-*"],
    steps: [
      {
        caption: "id = 3 인 row 를 찾는 쿼리가 이 트리를 어떻게 타는지 봅니다",
        note: "이제 id 가 3 인 row 를 찾는 쿼리가 이 트리를 어떻게 타는지 보겠습니다.",
        enter(s) {
          drawTokenTrees(s, { only: ["pk"] });
          queryCard(s, "q-pk", "pk", "WHERE id = 3");
        },
      },
      {
        caption: "루트에서 3 과 비교한다: 3 이상이면 뒤쪽 리프로 내려간다",
        note: "먼저 루트 노드의 키와 비교합니다. 루트에는 3 이 있고, 찾는 값 3 은 그 이상이니 3 이상의 값을 모아 둔 쪽으로 내려갑니다.",
        enter(s) {
          runChips(s, [{
            path: queryToRoot("pk"),
            onArrive: () => {
              markNode(s, "pk", "root", true);
              bubbleRightOfRoot(s, "cmp-root", "pk", "3 ≥ 3 이니 뒤쪽 리프로");
            },
          }], { text: "id = 3", at: 0.1 });
        },
      },
      {
        caption: "한 층 내려오면 리프 노드다",
        note: "한 층을 내려오면 바로 리프 노드입니다. 비교를 한 번 했을 뿐인데 후보가 리프 하나로 줄었습니다. 층이 더 많은 트리도 한 층에서 한 번씩 비교하며 내려가는 방식은 같습니다.",
        enter(s) {
          runChips(s, [{
            path: rootToLeaf("pk", 3),
            onArrive: () => {
              markNode(s, "pk", "root", false);
              markNode(s, "pk", "l1", true);
              bubbleBelowLeaf(s, "cmp-leaf", leafOf("pk", 3), "이 리프 안에 3 이 있다");
            },
          }], { text: "id = 3", at: 0.1 });
        },
      },
      {
        caption: "리프에서 3 을 찾는다: 리프는 정렬되어 옆 리프와 이어져 있다",
        note: "리프 안에서 3 을 찾았습니다. 리프 노드는 값 순서대로 정렬되어 있고 옆 리프와 이어져 있어서, 범위로 찾을 때는 이 연결을 따라 옆 리프를 이어서 읽을 수 있습니다.",
        enter(s) {
          const left = LAYOUT.pk.nodes.l0;
          const right = LAYOUT.pk.nodes.l1;
          const linkPath = [[left.x + left.w, left.cy], [right.x, right.cy]];
          const arrival = runChips(s, [{
            path: leafToCell("pk", 3),
            onArrive: () => {
              hitCell(s, "hit-pk", tokenEntry(LAYOUT, "pk", 3));
              bubbleBelowLeaf(s, "cmp-hit", leafOf("pk", 3), "3 = 3 찾았다", 1);
            },
          }], { text: "id = 3", at: 0.1 });
          s.after(arrival + 0.3, () => {
            s.line("mk-link", { x: linkPath[0][0], y: linkPath[0][1], x2: linkPath[1][0], y2: linkPath[1][1], stroke: COLOR.accent, lw: 3, head: true, z: 5 }, { dur: 0.3 });
            bubble(s, "cmp-link", { x: left.x, y: left.y + left.h + 10, text: "리프끼리 정렬되어 이어져 있다" });
          });
          send(s, linkPath, { at: arrival + 0.4, fill: COLOR.accent, size: 14 });
        },
      },
    ],
  });

  /* ---------- 23장: 클러스터드 인덱스의 리프에는 row 전체가 있다 ---------- */

  const ENTRY = { x: 620, y: 520, w: 880, h: 140 };
  const ENTRY_COLUMNS = ["id", "token_key", "expires_at", "memo"];

  defineChapter({
    n: 23,
    eyebrow: EYEBROW,
    title: "클러스터드 인덱스의 리프에는 row 전체가 들어 있다",
    keep: ["pk-*"],
    steps: [
      {
        caption: "PK 트리의 리프 항목 하나를 열어 봅니다",
        note: "PK 로 만든 이 트리를 클러스터드 인덱스라고 합니다. 리프에 무엇이 들어 있는지 항목 하나를 열어 보겠습니다.",
        enter(s) {
          drawTokenTrees(s, { only: ["pk"] });
        },
      },
      {
        caption: "id 2 항목을 열면 컬럼 전체가 들어 있다",
        note: "PK 2 항목을 열어 보면 id 뿐 아니라 token_key, expires_at, memo 까지 row 전체가 이 항목 안에 들어 있습니다.",
        enter(s) {
          const cell = tokenEntry(LAYOUT, "pk", 2);
          const row = rowOf(2);
          const values = [String(row.id), row.key, String(row.expires), row.memo];
          hitCell(s, "hit-pk", cell);
          growWire(s, "entry-wire", elbow([cell.cx, cell.y + cell.h], [ENTRY.x, ENTRY.y + ENTRY.h / 2], "vh"), { color: COLOR.accent, lw: 2, head: true }, { delay: 0.2, dur: 0.8 });
          s.box("entry", { ...ENTRY, r: 14, fill: COLOR.white, elevation: 2, z: 5 }, { from: { x: cell.x, y: cell.y, w: cell.w, h: cell.h, r: 8 }, delay: 0.6, dur: 0.9 });
          pill(s, "entry-title", { x: ENTRY.x, y: ENTRY.y - 42, text: "PK 2 항목 하나", mono: false, size: 14 }, { delay: 1.3, dur: 0.4 });
          const columnWidth = ENTRY.w / ENTRY_COLUMNS.length;
          ENTRY_COLUMNS.forEach((name, index) => {
            const columnX = ENTRY.x + index * columnWidth;
            const columnDelay = 1.3 + index * 0.15;
            label(s, `entry-h${index}`, { x: columnX + columnWidth / 2, y: ENTRY.y + 40, text: name, size: 15, color: COLOR.muted, mono: true, weight: 500 }, { delay: columnDelay, dur: 0.4 });
            label(s, `entry-v${index}`, { x: columnX + columnWidth / 2, y: ENTRY.y + 94, text: values[index], size: 30, mono: true }, { delay: columnDelay, dur: 0.4 });
            if (index > 0) s.line(`entry-d${index}`, { x: columnX, y: ENTRY.y + 24, x2: columnX, y2: ENTRY.y + ENTRY.h - 24, stroke: COLOR.hairline, lw: 1, z: 6 }, { delay: columnDelay, dur: 0.4 });
          });
        },
      },
      {
        caption: "InnoDB 에서는 PK 인덱스가 곧 테이블이다",
        note: "그래서 InnoDB 에서는 PK 인덱스가 곧 테이블입니다. 테이블 데이터가 따로 있고 인덱스가 그것을 가리키는 구조가 아니라, 이 트리의 리프가 데이터 자체입니다.",
        enter(s) {
          const text = "테이블 = 이 트리";
          const width = Math.round(textWidth(text, 14) + 28);
          pill(s, "table-pill", { x: 404, y: 270, h: 30, text, mono: false, w: width, fill: COLOR.accentInk, color: COLOR.white, elevation: 0 }, { dur: 0.5 });
          s.tween(s.get("pk-l0"), { fill: COLOR.gapSoft }, { dur: 0.6 });
          s.tween(s.get("pk-l1"), { fill: COLOR.gapSoft }, { dur: 0.6 });
          s.set("entry", { stroke: COLOR.accent, lw: 2 });
        },
      },
    ],
  });

  /* ---------- 24장: 세컨더리 인덱스의 리프에는 값과 PK 만 있다 ---------- */

  const emptySlot = (s, id, name) => {
    const frame = TOKEN_TREE_FRAME[name];
    card(s, id, { x: frame.x, y: frame.y, w: frame.w, h: 240, text: "비어 있는 자리", sub: "세컨더리 인덱스가 들어올 곳", size: 16, subSize: 13, color: COLOR.faint, fill: null, elevation: 0, stroke: COLOR.line, lw: 1.5, dash: [6, 6], r: 16, z: 2 }, { dur: 0.5 });
  };

  defineChapter({
    n: 24,
    eyebrow: EYEBROW,
    title: "세컨더리 인덱스의 리프에는 값과 PK 만 있다",
    keep: ["pk-*"],
    steps: [
      {
        caption: "PK 가 아닌 컬럼에 만든 인덱스를 보겠습니다",
        note: "token 테이블에는 token_key 와 expires_at 에도 인덱스가 있습니다. PK 가 아닌 컬럼에 만든 이런 인덱스를 세컨더리 인덱스라고 합니다. 이 둘이 어떻게 생겼는지 보겠습니다.",
        enter(s) {
          drawTokenTrees(s, { only: ["pk"] });
          emptySlot(s, "slot-uk", "uk");
          emptySlot(s, "slot-ex", "ex");
        },
      },
      {
        caption: "uk_token_key 의 리프에는 token_key 값과 PK 만 있다",
        note: "uk_token_key 는 token_key 로 만든 유니크 인덱스입니다. 리프에는 row 전체가 아니라 token_key 값과 그 row 의 PK 값만 들어 있습니다.",
        enter(s) {
          s.hide("slot-uk", { dur: 0.4 });
          drawTokenTrees(s, { only: ["uk"], delay: 0.3 });
          markPkValues(s, "uk", 1.1);
        },
      },
      {
        caption: "idx_expires_at 도 같은 모양이다",
        note: "expires_at 으로 만든 idx_expires_at 도 같습니다. PK 가 아닌 컬럼의 인덱스는 row 전체가 아니라 PK 값만 갖고 있습니다.",
        enter(s) {
          s.hide("slot-ex", { dur: 0.4 });
          drawTokenTrees(s, { only: ["ex"], delay: 0.3 });
          markPkValues(s, "ex", 1.1);
        },
      },
    ],
  });

  /* ---------- 25장: 세컨더리로 찾으면 PRIMARY 를 한 번 더 찾는다 ---------- */

  const settleTrees = (s) => {
    drawTokenTrees(s);
    markPkValues(s, "uk");
    markPkValues(s, "ex");
  };

  defineChapter({
    n: 25,
    eyebrow: EYEBROW,
    title: "세컨더리로 찾으면 PRIMARY 를 한 번 더 찾는다",
    keep: ["pk-*", "uk-*", "ex-*", "pkchip-*"],
    steps: [
      {
        caption: "token_key 가 k2 인 row 를 찾아 보겠습니다",
        note: "이번에는 PK 가 아니라 token_key 가 k2 인 row 를 찾습니다.",
        enter(s) {
          settleTrees(s);
          queryCard(s, "q-uk", "uk", "WHERE token_key = 'k2'");
          counterCard(s, "counter", { x: 580, y: LOWER_Y, value: 0, sub: "지나간 트리 수" });
        },
      },
      {
        caption: "uk_token_key 를 루트에서 리프까지 내려가 k2 를 찾는다",
        note: "먼저 uk_token_key 트리를 루트에서 리프로 내려갑니다. 여기까지는 앞에서 본 것과 같은 방식입니다.",
        enter(s) {
          const cell = tokenEntry(LAYOUT, "uk", 2);
          runChips(s, [
            {
              path: queryToRoot("uk"),
              onArrive: () => {
                markNode(s, "uk", "root", true);
                s.set("counter", { text: "1" });
                bubbleRightOfRoot(s, "cmp-uk", "uk", "k2 < k3 이니 앞쪽 리프로");
              },
            },
            {
              path: rootToLeaf("uk", 2),
              onArrive: () => {
                markNode(s, "uk", "root", false);
                markNode(s, "uk", "l0", true);
              },
            },
            {
              path: leafToCell("uk", 2),
              onArrive: () => hitCell(s, "hit-uk", cell),
            },
          ], { text: "token_key = 'k2'", at: 0.1 });
        },
      },
      {
        caption: "리프에서 나오는 건 row 가 아니라 PK 2 다",
        note: "그런데 리프에서 나오는 것은 row 가 아니라 PK 값 2 입니다. 이 인덱스에는 row 전체가 없기 때문입니다.",
        enter(s) {
          const cell = tokenEntry(LAYOUT, "uk", 2);
          runChips(s, [{
            path: [[cell.cx, cell.cy], [cell.cx, REST_Y]],
            onArrive: () => pill(s, "pkval", { x: cell.cx - 31, y: REST_Y - 14, text: "PK 2", w: 62, fill: COLOR.accentInk, color: COLOR.white }, { dur: 0.3 }),
          }], { text: "PK 2", fill: COLOR.accentInk, at: 0.1 });
        },
      },
      {
        caption: "PK 2 를 들고 PRIMARY 트리로 이동해 루트부터 다시 내려간다",
        note: "그래서 이 PK 값을 들고 PRIMARY 트리로 가서, 루트부터 다시 내려갑니다.",
        enter(s) {
          const cell = tokenEntry(LAYOUT, "uk", 2);
          const route = routeToPrimary(cell);
          const pkCell = tokenEntry(LAYOUT, "pk", 2);
          const routeSeconds = s.pathLength(route) / 520;
          s.hide("pkval", { dur: 0.2 });
          growWire(s, "route", route, { color: COLOR.accent, lw: 2.5, dash: [7, 5], head: true, z: 3 }, { dur: routeSeconds });
          markNode(s, "uk", "l0", false);
          runChips(s, [
            {
              path: route,
              onArrive: () => {
                markNode(s, "pk", "root", true);
                s.set("counter", { text: "2" });
                bubbleRightOfRoot(s, "cmp-pk", "pk", "2 < 3 이니 앞쪽 리프로");
              },
            },
            {
              path: rootToLeaf("pk", 2),
              onArrive: () => {
                markNode(s, "pk", "root", false);
                markNode(s, "pk", "l0", true);
              },
            },
            {
              path: leafToCell("pk", 2),
              onArrive: () => hitCell(s, "hit-pk", pkCell),
            },
          ], { text: "PK 2", fill: COLOR.accentInk, at: 0.1 });
        },
      },
      {
        caption: "PRIMARY 리프에서 row 전체를 얻는다: 트리를 두 번 탔다",
        note: "PRIMARY 의 리프에 와서야 row 전체를 얻습니다. 트리를 두 번 탔습니다. 세컨더리 인덱스로 찾으면 이렇게 두 번 찾습니다.",
        enter(s) {
          const pkCell = tokenEntry(LAYOUT, "pk", 2);
          const row = rowOf(2);
          runChips(s, [{
            path: [[pkCell.cx, pkCell.cy], [pkCell.cx, LOWER_Y]],
            onArrive: () => {
              card(s, "rowfull", { x: 80, y: LOWER_Y, w: 440, h: 84, text: `${row.id} · ${row.key} · ${row.expires} · ${row.memo}`, sub: "id · token_key · expires_at · memo", size: 24, subSize: 14, mono: true, z: 5 }, { dur: 0.4 });
              s.set("counter", { stroke: COLOR.accent, lw: 2 });
            },
          }], { text: "row", fill: COLOR.accentInk, at: 0.1 });
        },
      },
    ],
  });

  /* ---------- 26장: 어느 컬럼으로 찾느냐에 따라 타는 트리가 다르다 ---------- */

  defineChapter({
    n: 26,
    eyebrow: EYEBROW,
    title: "어느 컬럼으로 찾느냐에 따라 타는 트리가 다르다",
    keep: ["pk-*", "uk-*", "ex-*", "pkchip-*"],
    steps: [
      {
        caption: "같은 row 를 PK 로 찾을 때와 expires_at 으로 찾을 때를 비교합니다",
        note: "같은 row 를 PK 로 찾을 때와 expires_at 으로 찾을 때, 트리를 몇 번 타는지 비교해 보겠습니다.",
        enter(s) {
          settleTrees(s);
          queryCard(s, "q-pk", "pk", "WHERE id = 3");
          queryCard(s, "q-ex", "ex", "WHERE expires_at = 300");
          counterCard(s, "count-pk", { x: 80, y: LOWER_Y, value: 0, sub: "id = 3 으로 지나간 트리 수" });
          counterCard(s, "count-ex", { x: 1080, y: LOWER_Y, value: 0, sub: "expires_at = 300 으로 지나간 트리 수" });
        },
      },
      {
        caption: "id = 3 은 PRIMARY 만 한 번 타고 끝난다",
        note: "PK 로 찾으면 PRIMARY 트리 하나만 타고 끝납니다. 트리를 한 번 탔습니다.",
        enter(s) {
          runChips(s, [
            {
              path: queryToRoot("pk"),
              onArrive: () => {
                markNode(s, "pk", "root", true);
                s.set("count-pk", { text: "1" });
              },
            },
            {
              path: rootToLeaf("pk", 3),
              onArrive: () => {
                markNode(s, "pk", "root", false);
                markNode(s, "pk", "l1", true);
              },
            },
            {
              path: leafToCell("pk", 3),
              onArrive: () => {
                markNode(s, "pk", "l1", false);
                hitCell(s, "hit-pk", tokenEntry(LAYOUT, "pk", 3));
              },
            },
          ], { text: "id = 3", at: 0.1 });
        },
      },
      {
        caption: "expires_at = 300 은 idx_expires_at 을 타고 PRIMARY 를 한 번 더 탄다",
        note: "expires_at 으로 찾으면 idx_expires_at 트리를 타고, 거기서 나온 PK 로 PRIMARY 트리를 한 번 더 탑니다. 같은 row 인데 트리를 두 번 탔습니다. 쿼리가 어느 인덱스를 타는지가 다음 파트의 열쇠입니다.",
        enter(s) {
          const exCell = tokenEntry(LAYOUT, "ex", 3);
          const pkCell = tokenEntry(LAYOUT, "pk", 3);
          const root = rootOf("pk");
          const route = [[exCell.cx, exCell.cy], [exCell.cx, REST_Y], [CHANNEL_X, REST_Y], [CHANNEL_X, root.cy], [root.x + root.w, root.cy]];
          const routeSpeed = 760;
          growWire(s, "route", route, { color: COLOR.accent, lw: 2.5, dash: [7, 5], head: true, z: 3 }, { delay: 1.9, dur: s.pathLength(route) / routeSpeed });
          runChips(s, [
            {
              path: queryToRoot("ex"),
              onArrive: () => {
                markNode(s, "ex", "root", true);
                s.set("count-ex", { text: "1" });
              },
            },
            {
              path: rootToLeaf("ex", 3),
              onArrive: () => {
                markNode(s, "ex", "root", false);
                markNode(s, "ex", "l1", true);
              },
            },
            {
              path: leafToCell("ex", 3),
              onArrive: () => hitCell(s, "hit-ex", exCell),
            },
            {
              path: route,
              text: "PK 3",
              fill: COLOR.accentInk,
              speed: routeSpeed,
              onArrive: () => {
                markNode(s, "ex", "l1", false);
                markNode(s, "pk", "root", true);
                s.set("count-ex", { text: "2" });
              },
            },
            {
              path: rootToLeaf("pk", 3),
              text: "PK 3",
              fill: COLOR.accentInk,
              onArrive: () => {
                markNode(s, "pk", "root", false);
                markNode(s, "pk", "l1", true);
              },
            },
            {
              path: leafToCell("pk", 3),
              text: "PK 3",
              fill: COLOR.accentInk,
              onArrive: () => {
                markNode(s, "pk", "l1", false);
                hitCell(s, "hit-pk", pkCell);
              },
            },
          ], { text: "expires_at = 300", at: 0.1 });
        },
      },
    ],
  });
})();
