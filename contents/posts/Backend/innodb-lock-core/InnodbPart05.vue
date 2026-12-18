<script lang="ts">
// @ts-nocheck
/** 파트 5, 6: 인덱스 레코드에 거는 락과 레코드 사이 구간 (27~31장) */
import { COLOR, AREA, DIM, DECK_STEPS, defineChapter, defineStatement, buildSteps, isHangul, textWidth, card, pill, label, skeleton, lockIcon, elbow, wire, growWire, send, drawTree, treeCell, versionCard, chainPointer, SQL_COLOR, SQL_KEYWORDS, highlightSql, sqlBlock, chainSlot, snapshotLine, moveSnapshotLine, readerMarker, ROW_SCENE, ROW_ANCHOR, buildBase, setRowValue, buildLocals, readPath, writePath, TOKEN_ROWS, TOKEN_TREE_FRAME, tokenTreeLevels, drawTokenTrees, tokenEntry, lockAt, leafLine, CHAPTER_KEEP } from "./InnodbShared.vue";

(() => {
  const TREE_NAMES = ["pk", "uk", "ex"];
  const LEAF_LABEL_PATTERN = /^(pk|uk|ex)-l\d-k\d$/;
  const treeCenter = (name) => TOKEN_TREE_FRAME[name].x + TOKEN_TREE_FRAME[name].w / 2;
  const KEEP_TREES = ["pk-*", "uk-*", "ex-*"];

  const QUERY_LAYOUT = {
    plain: { queryY: 650, lane1: 610, lane2: 552 },
    table: { queryY: 590, lane1: 572, lane2: 552 },
  };
  const TABLE = { x: 80, y: 640, w: 640, headerY: 674, headerH: 30, bodyY: 708, rowH: 30, cols: [134, 320, 540] };

  const SCENARIOS = {
    pk: {
      sql: "SELECT * FROM token WHERE id = 2 FOR UPDATE",
      locks: [{ tree: "pk", rowId: 2, indexName: "PRIMARY", lockData: "2" }],
    },
    uk: {
      sql: "SELECT * FROM token WHERE token_key = 'k2' FOR UPDATE",
      locks: [
        { tree: "uk", rowId: 2, indexName: "uk_token_key", lockData: "'k2', 2" },
        { tree: "pk", rowId: 2, indexName: "PRIMARY", lockData: "2" },
      ],
    },
    ex: {
      sql: "SELECT * FROM token WHERE expires_at = 200 FOR UPDATE",
      readCommitted: true,
      locks: [
        { tree: "ex", rowId: 2, indexName: "idx_expires_at", lockData: "200, 2" },
        { tree: "pk", rowId: 2, indexName: "PRIMARY", lockData: "2" },
      ],
    },
  };

  const PIECES = [
    { value: 150, gap: 1, compare: "100 < 150 < 200" },
    { value: 250, gap: 2, compare: "200 < 250 < 300" },
    { value: 500, gap: 4, compare: "400 < 500 < supremum" },
    { value: 50, gap: 0, compare: "infimum < 50 < 100" },
  ];

  let trees = null;
  let leafGeometry = null;

  /** 가운데 x 를 기준으로 알약을 놓습니다. 폭은 글자에서 계산합니다. */
  function centeredPill(s, id, centerX, y, text, style = {}, options) {
    const size = style.size ?? 13;
    const mono = style.mono ?? false;
    const width = textWidth(text, size, { mono }) + 28;
    return pill(s, id, { x: centerX - width / 2, y, text, w: width, h: 28, size, mono, ...style }, options);
  }

  /** 앞 장에서 흐리게 만든 리프 글자를 되돌립니다. */
  function restoreLeafLabels(s) {
    s.ids().filter((id) => LEAF_LABEL_PATTERN.test(id)).forEach((id) => s.tween(s.get(id), { alpha: 1 }, { dur: 0.4 }));
  }

  /** 인덱스 레코드 칸에 주황 테두리를 두르고 그 아래에 번호가 붙은 자물쇠를 놓습니다. */
  function attachLock(s, tag, order, cell) {
    s.box(`${tag}-hl${order}`, { x: cell.x + 3, y: cell.y + 4, w: cell.w - 6, h: cell.h - 8, r: 8, fill: COLOR.lockSoft, stroke: COLOR.lock, lw: 2, z: 6.5 }, { dur: 0.3 });
    lockAt(s, `${tag}-lk${order}`, cell, { text: String(order) }, { dur: 0.3 });
  }

  /**
   * 쿼리 알약에서 첫 인덱스 레코드까지, 거기서 둘째 인덱스 레코드까지 조각이 직각선을 따라 이동하며 자물쇠를 붙입니다.
   * 도형 id 는 모두 `${tag}-` 로 시작해서 s.hide(`${tag}-*`) 한 번으로 초기화됩니다. onLock(번호, 락 정보)는 자물쇠가 붙는 순간 불립니다.
   */
  function runQuery(s, layouts, tag, scenario, mode, startAt, onLock) {
    const frame = QUERY_LAYOUT[mode];
    const queryWidth = textWidth(scenario.sql, 14, { mono: true }) + 28;
    const centerX = treeCenter(scenario.locks[0].tree);
    const queryX = Math.min(Math.max(centerX - queryWidth / 2, AREA.x), AREA.x + AREA.w - queryWidth);
    pill(s, `${tag}-q`, { x: queryX, y: frame.queryY, text: scenario.sql, size: 14, mono: true, h: 34, w: queryWidth }, { delay: startAt, dur: 0.4 });
    if (scenario.readCommitted) {
      const readCommittedWidth = textWidth("격리 수준 READ COMMITTED", 13) + 28;
      pill(s, `${tag}-rc`, { x: queryX - 14 - readCommittedWidth, y: frame.queryY + 3, text: "격리 수준 READ COMMITTED", w: readCommittedWidth, h: 28, size: 13, mono: false, fill: COLOR.gapSoft, color: COLOR.accentInk, elevation: 0 }, { delay: startAt, dur: 0.4 });
    }

    let at = startAt + 0.5;
    let previousCell = null;
    scenario.locks.forEach((lock, index) => {
      const order = index + 1;
      const cell = tokenEntry(layouts, lock.tree, lock.rowId);
      const end = [cell.cx, cell.y + cell.h];
      const points = previousCell
        ? [[previousCell.cx + 26, previousCell.y + previousCell.h], [previousCell.cx + 26, frame.lane2], [cell.cx, frame.lane2], end]
        : elbow([queryX + queryWidth / 2, frame.queryY], end, "vhv", frame.lane1);
      growWire(s, `${tag}-w${order}`, points, { color: COLOR.line, head: true }, { delay: at });
      const arrival = send(s, points, {
        at: at + 0.1,
        speed: previousCell ? 900 : 520,
        onArrive: () => {
          attachLock(s, tag, order, cell);
          if (onLock) onLock(order, lock);
        },
      });
      at = arrival + 0.25;
      previousCell = cell;
    });
  }

  /* ---------- data_locks 표 ---------- */

  function buildLockTable(s) {
    pill(s, "dl-title", { x: TABLE.x, y: TABLE.y, text: "performance_schema.data_locks", size: 14, mono: true, h: 28 }, { delay: 0.2 });
    label(s, "dl-desc", { x: TABLE.x + textWidth("performance_schema.data_locks", 14, { mono: true }) + 42, y: TABLE.y + 14, text: "지금 걸려 있는 락을 한 줄씩 보여 줍니다", size: 13, color: COLOR.muted, weight: 500, align: "left" }, { delay: 0.3 });
    card(s, "dl-body", { x: TABLE.x, y: TABLE.bodyY, w: TABLE.w, h: TABLE.rowH * 2 + 8, r: 10 }, { delay: 0.2 });
    s.box("dl-th", { x: TABLE.x, y: TABLE.headerY, w: TABLE.w, h: TABLE.headerH, r: 8, fill: COLOR.skeleton, z: 4 }, { delay: 0.2 });
    ["index_name", "lock_mode", "lock_data"].forEach((name, column) => {
      label(s, `dl-h${column}`, { x: TABLE.cols[column], y: TABLE.headerY + TABLE.headerH / 2, text: name, size: 13, mono: true, color: COLOR.muted, weight: 600, align: "left" }, { delay: 0.3 });
    });
  }

  function addTableRow(s, tag, index, lock) {
    const centerY = TABLE.bodyY + 4 + index * TABLE.rowH + TABLE.rowH / 2;
    if (index > 0) s.line(`${tag}-s${index}`, { x: TABLE.x + 12, y: centerY - TABLE.rowH / 2, x2: TABLE.x + TABLE.w - 12, y2: centerY - TABLE.rowH / 2, stroke: COLOR.hairline, lw: 1, z: 6 }, { dur: 0.3 });
    lockIcon(s, `${tag}-m${index}`, { x: TABLE.x + 26, y: centerY, size: 22, text: String(index + 1), z: 8 }, { dur: 0.3 });
    [lock.indexName, "X,REC_NOT_GAP", lock.lockData].forEach((text, column) => {
      label(s, `${tag}-t${index}-${column}`, { x: TABLE.cols[column], y: centerY, text, size: 14, mono: true, weight: 500, align: "left", z: 8 }, { dur: 0.3 });
    });
  }

  /* ---------- 27장 ---------- */

  defineChapter({
    n: 27,
    eyebrow: "락은 인덱스 레코드에 걸린다",
    title: "row 하나는 세 인덱스에 레코드 세 개로 저장된다",
    keep: KEEP_TREES,
    steps: [
      {
        caption: "token 테이블에는 인덱스가 세 개 있습니다",
        note: "token 테이블에는 인덱스가 세 개 있습니다. 기본 키인 PRIMARY, 토큰 값에 건 유니크 인덱스 uk_token_key, 만료 시각에 건 일반 인덱스 idx_expires_at 입니다. 앞에서 본 트리 세 개가 이 테이블 하나에 붙어 있는 모양입니다.",
        enter(s) {
          trees = drawTokenTrees(s);
          restoreLeafLabels(s);
        },
      },
      {
        caption: "id 가 2 인 row 는 세 트리에 각각 항목 하나로 들어 있습니다",
        note: "id 가 2 인 row 하나를 세 트리에서 찾아보겠습니다. PRIMARY 에는 2, uk_token_key 에는 k2, idx_expires_at 에는 200 이라는 항목으로 들어 있습니다. 같은 row 가 세 트리에 각각 항목 하나씩 저장되어 있습니다.",
        enter(s) {
          const sourceTop = [800, 668];
          pill(s, "hl27-src", { x: 800 - (textWidth("id = 2 인 row  (k2 · 200)", 15, { mono: false }) + 28) / 2, y: 668, text: "id = 2 인 row  (k2 · 200)", size: 15, mono: false, h: 34 }, { delay: 0.1, dur: 0.4 });
          TREE_NAMES.forEach((name, order) => {
            const cell = tokenEntry(trees, name, 2);
            const points = elbow(sourceTop, [cell.cx, cell.y + cell.h], "vhv", 600);
            growWire(s, `hl27-w-${name}`, points, { color: COLOR.line, head: true }, { delay: 0.3 + order * 0.08 });
            send(s, points, {
              at: 0.6 + order * 0.12,
              speed: 560,
              onArrive: () => {
                s.box(`hl27-box-${name}`, { x: cell.x + 3, y: cell.y + 4, w: cell.w - 6, h: cell.h - 8, r: 8, fill: COLOR.gapSoft, stroke: COLOR.accent, lw: 2, z: 6.5 }, { dur: 0.3 });
                [`${name}-l0-k0`, `${name}-l1-k0`, `${name}-l1-k1`].forEach((id) => s.tween(s.get(id), { alpha: DIM }, { dur: 0.4 }));
              },
            });
          });
        },
      },
      {
        caption: "리프의 항목 하나가 인덱스 레코드입니다",
        note: "트리의 맨 아래 리프에 들어 있는 항목 하나를 인덱스 레코드라고 부릅니다. 같은 row 인데 인덱스 레코드는 세 개입니다. 락이 걸리는 대상이 바로 이 인덱스 레코드입니다.",
        enter(s) {
          TREE_NAMES.forEach((name, order) => {
            const cell = tokenEntry(trees, name, 2);
            centeredPill(s, `hl27-tag-${name}`, cell.cx, cell.y + cell.h + 8, "인덱스 레코드", { fill: COLOR.gapSoft, color: COLOR.accentInk, elevation: 0 }, { delay: order * 0.12, dur: 0.35 });
          });
        },
      },
    ],
  });

  /* ---------- 28장 ---------- */

  defineChapter({
    n: 28,
    eyebrow: "락은 인덱스 레코드에 걸린다",
    title: "락은 찾아간 경로의 인덱스 레코드에 순서대로 걸린다",
    keep: KEEP_TREES,
    steps: [
      {
        caption: "FOR UPDATE 쿼리가 지나간 인덱스 레코드를 봅니다",
        note: "이번에는 FOR UPDATE 쿼리를 하나씩 실행하면서 락이 걸리는 자리를 보겠습니다. 락이 걸리는 순서대로 번호를 붙여 가며 보겠습니다.",
        enter(s) {
          trees = drawTokenTrees(s);
          restoreLeafLabels(s);
        },
      },
      {
        caption: "id = 2 로 잠그면 PRIMARY 의 2 에 락이 하나 걸립니다",
        note: "id 가 2 인 row 를 FOR UPDATE 로 잠그면 PRIMARY 트리에서 2 를 찾습니다. 그 인덱스 레코드 하나에 락이 걸립니다.",
        enter(s) {
          runQuery(s, trees, "a1", SCENARIOS.pk, "plain", 0);
        },
      },
      {
        caption: "token_key 로 잠그면 uk_token_key 의 k2, PRIMARY 의 2 순서로 걸립니다",
        note: "락을 모두 풀고 이번에는 token_key 가 k2 인 row 를 잠급니다. uk_token_key 에서 k2 를 먼저 찾으니 거기에 1번 락이 걸립니다. 거기서 꺼낸 PK 로 PRIMARY 를 한 번 더 찾아서 2 에 2번 락이 걸립니다.",
        enter(s) {
          s.hide("a1-*", { dur: 0.3 });
          runQuery(s, trees, "a2", SCENARIOS.uk, "plain", 0.4);
        },
      },
      {
        caption: "expires_at 으로 잠그면 idx_expires_at 의 200, PRIMARY 의 2 순서입니다",
        note: "다시 초기화하고, 이번에는 격리 수준을 READ COMMITTED 로 바꿔서 expires_at 이 200 인 row 를 잠급니다. idx_expires_at 의 200 에 1번, PRIMARY 의 2 에 2번 락이 걸립니다. 같은 row 를 잠가도 어느 인덱스로 찾았느냐에 따라 잠기는 레코드와 순서가 달라집니다. 격리 수준을 바꾼 이유는 뒤에서 다룹니다.",
        enter(s) {
          s.hide("a2-*", { dur: 0.3 });
          runQuery(s, trees, "a3", SCENARIOS.ex, "plain", 0.4);
        },
      },
    ],
  });

  /* ---------- 29장 ---------- */

  const runWithTable = (s, tag, scenario, startAt) => runQuery(s, trees, tag, scenario, "table", startAt, (order, lock) => addTableRow(s, tag, order - 1, lock));

  defineChapter({
    n: 29,
    eyebrow: "락은 인덱스 레코드에 걸린다",
    title: "data_locks 의 한 줄이 트리의 자물쇠 하나에 대응한다",
    keep: KEEP_TREES,
    steps: [
      {
        caption: "data_locks 는 지금 걸려 있는 락을 한 줄씩 보여 줍니다",
        note: "performance_schema.data_locks 는 지금 걸려 있는 락을 한 줄씩 보여 주는 MySQL 테이블입니다. 락이 하나 걸릴 때마다 줄이 하나씩 생기고, index_name 과 lock_data 로 어느 인덱스의 어느 레코드인지 알 수 있습니다. 여기서는 인덱스 레코드에 걸린 락만 추렸습니다.",
        enter(s) {
          trees = drawTokenTrees(s);
          restoreLeafLabels(s);
          buildLockTable(s);
        },
      },
      {
        caption: "id = 2 로 잠그면 줄이 하나 생깁니다",
        note: "id 가 2 인 row 를 잠그면 PRIMARY 의 2 에 락이 걸리고, 표에도 줄이 하나 생깁니다. index_name 은 PRIMARY 이고 lock_data 는 2 입니다. lock_mode 에 나온 X,REC_NOT_GAP 이 어떤 락인지는 뒤에서 이름을 붙여 설명합니다.",
        enter(s) {
          runWithTable(s, "d1", SCENARIOS.pk, 0);
        },
      },
      {
        caption: "token_key 로 잠그면 줄이 두 개 생깁니다",
        note: "초기화하고 token_key 로 잠가 보겠습니다. 락이 걸리는 순서대로 uk_token_key 줄과 PRIMARY 줄이 생깁니다. 세컨더리 인덱스 줄의 lock_data 에는 인덱스 값과 PK 가 함께 나옵니다.",
        enter(s) {
          s.hide("d1-*", { dur: 0.3 });
          runWithTable(s, "d2", SCENARIOS.uk, 0.4);
        },
      },
      {
        caption: "expires_at 으로 잠가도 락 하나에 줄 하나입니다",
        note: "다시 초기화하고 READ COMMITTED 에서 expires_at 으로 잠급니다. idx_expires_at 줄과 PRIMARY 줄이 순서대로 생깁니다. 락이 하나 걸릴 때마다 줄이 하나씩 늘어난다는 점은 어느 경우에나 같습니다.",
        enter(s) {
          s.hide("d2-*", { dur: 0.3 });
          runWithTable(s, "d3", SCENARIOS.ex, 0.4);
        },
      },
      {
        caption: "표의 줄 하나가 트리의 인덱스 레코드 하나를 가리킵니다",
        note: "표의 줄 하나를 골라 보겠습니다. 이 줄은 idx_expires_at 의 200 레코드에 걸린 락입니다. 이 표로 지금 어떤 레코드가 잠겨 있는지 직접 확인할 수 있습니다.",
        enter(s) {
          const cell = tokenEntry(trees, "ex", 2);
          const rowCenterY = TABLE.bodyY + 4 + TABLE.rowH / 2;
          s.box("d4-rowhl", { x: TABLE.x + 4, y: TABLE.bodyY + 4, w: TABLE.w - 8, h: TABLE.rowH, r: 6, fill: null, stroke: COLOR.accent, lw: 2, z: 10 }, { dur: 0.3 });
          ["d3-w1", "d3-w2"].forEach((id) => s.tween(s.get(id), { alpha: 0.25 }, { dur: 0.4 }));
          const lockY = cell.y + cell.h + 26;
          const points = [
            [TABLE.x + TABLE.w, rowCenterY], [TABLE.x + TABLE.w + 22, rowCenterY], [TABLE.x + TABLE.w + 22, 562],
            [cell.cx - 24, 562], [cell.cx - 24, lockY], [cell.cx - 14, lockY],
          ];
          growWire(s, "d4-wire", points, { color: COLOR.accent, head: true, z: 3 }, { delay: 0.2, dur: 0.9 });
          send(s, points, {
            at: 0.4,
            speed: 620,
            fill: COLOR.accent,
            onArrive: () => {
              const pointer = s.box("d4-ptr", { x: cell.x - 2, y: cell.y - 2, w: cell.w + 4, h: cell.h + 4, r: 10, fill: null, stroke: COLOR.accent, lw: 3, z: 9 }, { noFade: true });
              [0, 1].forEach((round) => {
                s.tween(pointer, { alpha: 0.15 }, { delay: round * 0.6, dur: 0.3 });
                s.tween(pointer, { alpha: 1 }, { delay: round * 0.6 + 0.3, dur: 0.3 });
              });
            },
          });
        },
      },
    ],
  });

  /* ---------- 30장 ---------- */

  defineChapter({
    n: 30,
    eyebrow: "레코드 사이 구간",
    title: "정렬된 리프에서 레코드 사이에는 값이 들어갈 구간이 있다",
    keep: ["ex-*"],
    steps: [
      {
        caption: "idx_expires_at 의 리프를 값 순서대로 한 줄로 폅니다",
        note: "idx_expires_at 트리에서 리프만 떼어 값 순서대로 한 줄로 펴 보겠습니다. 리프에 있던 레코드 네 개가 100, 200, 300, 400 순서로 놓입니다.",
        enter(s) {
          trees = drawTokenTrees(s, { only: ["ex"] });
          leafGeometry = leafLine(s, "line", { delay: 0, dur: 0 });
          [leafGeometry.inf, leafGeometry.sup, ...leafGeometry.gaps].forEach((box) => s.tween(s.get(box.id), { alpha: 0 }, { dur: 0 }));
          leafGeometry.records.forEach((record, index) => {
            const cell = tokenEntry(trees, "ex", index + 1);
            const sprite = s.get(record.id);
            s.tween(sprite, { x: cell.x, y: cell.y, w: cell.w, h: cell.h }, { dur: 0 });
            s.tween(sprite, { x: record.x, y: record.y, w: record.w, h: record.h }, { delay: 0.4 + index * 0.1, dur: 1.0 });
            s.tween(s.get(`ex-l${index < 2 ? 0 : 1}-k${index % 2}`), { alpha: 0 }, { dur: 0 });
          });
          s.hide("ex-*", { delay: 0.2, dur: 0.7 });
          centeredPill(s, "ln30-title", AREA.x + AREA.w / 2, 366, "idx_expires_at 의 리프를 값 순서대로 편 줄", { size: 14, elevation: 0, fill: COLOR.skeleton, color: COLOR.muted }, { delay: 1.3, dur: 0.4 });
        },
      },
      {
        caption: "레코드 사이에는 값이 들어갈 구간이 있습니다",
        note: "레코드 사이에는 값이 들어갈 자리가 있습니다. 이 자리를 구간, 영어로 gap 이라고 부릅니다. 구간은 양쪽 레코드를 포함하지 않고, 그 사이에 들어갈 수 있는 값의 자리입니다. 예를 들어 100 과 200 사이에는 150 이 들어갈 수 있습니다.",
        enter(s) {
          const middleGaps = leafGeometry.gaps.slice(1, 4);
          middleGaps.forEach((gap, index) => {
            s.tween(s.get(gap.id), { alpha: 1 }, { delay: index * 0.12, dur: 0.4 });
            label(s, `ln30-gl${index + 1}`, { x: gap.cx, y: gap.cy, text: "구간", size: 13, color: COLOR.faint, weight: 500, z: 5 }, { delay: index * 0.12 + 0.2, dur: 0.3 });
          });
          const anchor = leafGeometry.gaps[2];
          card(s, "ln30-gapcard", { x: anchor.cx - 230, y: 570, w: 460, h: 92, text: "구간 (gap)", sub: "양쪽 레코드를 포함하지 않는,\n값이 들어갈 자리", size: 18, subSize: 14, fill: null, elevation: 0, stroke: COLOR.faint, lw: 1.2, dash: [5, 4] }, { delay: 0.6, dur: 0.4 });
          growWire(s, "ln30-gapwire", [[anchor.cx, anchor.y + anchor.h + 4], [anchor.cx, 570]], { color: COLOR.faint, head: true }, { delay: 0.5, dur: 0.4 });
        },
      },
      {
        caption: "맨 앞과 맨 뒤에는 infimum 과 supremum 이 있습니다",
        note: "맨 앞과 맨 뒤에도 자리가 있습니다. infimum 은 가장 작은 레코드보다도 앞을, supremum 은 가장 큰 레코드보다도 뒤를 나타내는 가상의 표식입니다. 그래서 100 앞의 구간도 400 뒤의 구간도 양쪽이 모두 정해져 있습니다.",
        enter(s) {
          [leafGeometry.inf, leafGeometry.sup].forEach((box, index) => s.tween(s.get(box.id), { alpha: 1 }, { delay: index * 0.15, dur: 0.4 }));
          [0, 4].forEach((gapIndex, index) => {
            const gap = leafGeometry.gaps[gapIndex];
            s.tween(s.get(gap.id), { alpha: 1 }, { delay: 0.3 + index * 0.15, dur: 0.4 });
            label(s, `ln30-gl${gapIndex}`, { x: gap.cx, y: gap.cy, text: "구간", size: 13, color: COLOR.faint, weight: 500, z: 5 }, { delay: 0.5 + index * 0.15, dur: 0.3 });
          });
          const infCard = { x: 87, y: 570, w: 420, h: 92 };
          const supCard = { x: 1093, y: 570, w: 420, h: 92 };
          card(s, "ln30-infcard", { ...infCard, text: "infimum", sub: "가장 작은 레코드보다도 앞을\n나타내는 가상의 표식", size: 18, subSize: 14, mono: true, fill: null, elevation: 0, stroke: COLOR.faint, lw: 1.2, dash: [5, 4] }, { delay: 0.7, dur: 0.4 });
          card(s, "ln30-supcard", { ...supCard, text: "supremum", sub: "가장 큰 레코드보다도 뒤를\n나타내는 가상의 표식", size: 18, subSize: 14, mono: true, fill: null, elevation: 0, stroke: COLOR.faint, lw: 1.2, dash: [5, 4] }, { delay: 0.85, dur: 0.4 });
          const infBottom = [leafGeometry.inf.cx, leafGeometry.inf.y + leafGeometry.inf.h + 4];
          const supBottom = [leafGeometry.sup.cx, leafGeometry.sup.y + leafGeometry.sup.h + 4];
          growWire(s, "ln30-infwire", elbow(infBottom, [infCard.x + infCard.w / 2, infCard.y], "vhv", 529), { color: COLOR.faint, head: true }, { delay: 0.6, dur: 0.5 });
          growWire(s, "ln30-supwire", elbow(supBottom, [supCard.x + supCard.w / 2, supCard.y], "vhv", 529), { color: COLOR.faint, head: true }, { delay: 0.75, dur: 0.5 });
        },
      },
    ],
  });

  /* ---------- 31장 ---------- */

  const pieceStep = (index) => ({
    caption: [
      "150 은 100 과 200 사이 구간에 들어갑니다",
      "250 은 200 과 300 사이 구간에 들어갑니다",
      "500 은 400 과 supremum 사이 구간에 들어갑니다",
      "50 은 infimum 과 100 사이 구간에 들어갑니다",
    ][index],
    note: [
      "먼저 150 을 넣어 보겠습니다. 150 은 레코드로 없는 값이지만 100 과 200 사이 구간에 들어갑니다.",
      "250 은 200 과 300 사이 구간에 들어갑니다.",
      "500 은 가장 큰 레코드인 400 뒤, supremum 앞 구간에 들어갑니다.",
      "50 은 가장 작은 레코드인 100 앞, infimum 뒤 구간에 들어갑니다. 어떤 값이든 들어갈 구간은 하나로 정해집니다. 이 구간에 거는 락이 다음 이야기이고, 오늘은 구간의 위치만 기억해 두면 됩니다.",
    ][index],
    enter(s) {
      const piece = PIECES[index];
      const tag = `ln31-p${index + 1}`;
      if (index > 0) {
        s.hide(`ln31-p${index}-*`, { dur: 0.3 });
        s.box(leafGeometry.gaps[PIECES[index - 1].gap].id, { fill: null, stroke: COLOR.faint, lw: 1.2 }, { dur: 0.3 });
      }
      const gap = leafGeometry.gaps[piece.gap];
      const sourceX = leafGeometry.gaps[2].cx;
      const points = [[sourceX, 278], [sourceX, 350], [gap.cx, 350], [gap.cx, gap.cy]];
      growWire(s, `${tag}-w`, points, { color: COLOR.line, head: true }, { delay: 0.1 });
      send(s, points, {
        text: String(piece.value),
        at: 0.3,
        onArrive: () => {
          s.box(gap.id, { fill: COLOR.gapSoft, stroke: COLOR.gap, lw: 2.2 }, { dur: 0.3 });
          pill(s, `${tag}-pc`, { x: gap.cx - 36, y: gap.cy - 15, text: String(piece.value), w: 72, h: 30, size: 16, mono: true, fill: COLOR.accentInk, color: COLOR.white, elevation: 0, z: 9 }, { dur: 0.3 });
          centeredPill(s, `${tag}-cmp`, gap.cx, gap.y + gap.h + 14, piece.compare, { size: 14, mono: true, fill: COLOR.gapSoft, color: COLOR.accentInk, elevation: 0 }, { dur: 0.3 });
        },
      });
    },
  });

  defineChapter({
    n: 31,
    eyebrow: "레코드 사이 구간",
    title: "없는 값도 들어갈 자리는 하나로 정해져 있다",
    keep: ["line-*"],
    steps: [
      {
        caption: "레코드에 없는 값은 어느 구간에 들어갈까요",
        note: "이제 레코드로 없는 값을 하나씩 넣어 보겠습니다. 그 값이 어느 구간에 들어가는지 항상 정해져 있는지 확인합니다.",
        enter(s) {
          leafGeometry = leafLine(s, "line", { delay: 0, dur: 0 });
          centeredPill(s, "ln31-src", leafGeometry.gaps[2].cx, 250, "넣어 볼 값", { size: 14, h: 30 }, { delay: 0.2, dur: 0.4 });
        },
      },
      pieceStep(0),
      pieceStep(1),
      pieceStep(2),
      pieceStep(3),
    ],
  });
})();

export default {};
</script>
