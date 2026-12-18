<script lang="ts">
// @ts-nocheck
/** 파트 3: 락 (15~20장) */
import { COLOR, AREA, DIM, DECK_STEPS, defineChapter, defineStatement, buildSteps, isHangul, textWidth, card, pill, label, skeleton, lockIcon, elbow, wire, growWire, send, drawTree, treeCell, versionCard, chainPointer, SQL_COLOR, SQL_KEYWORDS, highlightSql, sqlBlock, chainSlot, snapshotLine, moveSnapshotLine, readerMarker, ROW_SCENE, ROW_ANCHOR, buildBase, setRowValue, buildLocals, readPath, writePath, TOKEN_ROWS, TOKEN_TREE_FRAME, tokenTreeLevels, drawTokenTrees, tokenEntry, lockAt, leafLine, CHAPTER_KEEP } from "./InnodbShared.vue";

(() => {
  /** 이미 있는 도형의 투명도를 낮춥니다. 없는 id 는 건너뜁니다. */
  const dimIds = (s, ids, alpha = DIM) => ids.forEach((id) => {
    const sprite = s.get(id);
    if (sprite) s.tween(sprite, { alpha }, { dur: 0.4 });
  });

  /** 점선 테두리 설명 카드(jakub 스타일)입니다. */
  const noteCard = (s, id, { x, y, w, h, text, sub = "" }, options) => s.box(id, {
    x, y, w, h, r: 12, fill: COLOR.white, elevation: 0, stroke: COLOR.faint, lw: 1.2, dash: [5, 5],
    text, sub, size: 17, subSize: 14, color: COLOR.ink, subColor: COLOR.muted, z: 5,
  }, options);

  /** 시계 아이콘입니다. 원 하나와 시침, 분침 선 둘입니다. id, `${id}-h`, `${id}-m` 을 만듭니다. */
  const clockIcon = (s, id, { x, y, r = 13, color = COLOR.lockInk }, options) => {
    s.box(id, { x: x - r, y: y - r, w: r * 2, h: r * 2, r, fill: COLOR.white, stroke: color, lw: 2, z: 20 }, options);
    s.line(`${id}-h`, { x, y, x2: x, y2: y - r * 0.6, stroke: color, lw: 2, z: 21 }, options);
    s.line(`${id}-m`, { x, y, x2: x + r * 0.45, y2: y, stroke: color, lw: 2, z: 21 }, options);
  };

  /* =====================================================================
   * 15장: 잠금 읽기는 스냅샷 선을 안 쓰고 최신 버전에 락을 건다
   * ===================================================================== */

  const CHAIN_SLOTS = [chainSlot(0), chainSlot(1), chainSlot(2)];
  const CHAIN_VERSIONS = [
    { id: "c15-v0", value: 8, txn: 25 },
    { id: "c15-v1", value: 9, txn: 21 },
    { id: "c15-v2", value: 10, txn: 10 },
  ];
  const SNAPSHOT_Y = (CHAIN_SLOTS[1].y + CHAIN_SLOTS[1].h + CHAIN_SLOTS[2].y) / 2;
  const READER_MARKER_W = 136;
  const LOCKING_MARKER_W = 122;
  const READ_LANE_X = 430;
  const SESSION_TOP = 590;
  const PLAIN_READ_PATH = [
    [READ_LANE_X, SESSION_TOP],
    [READ_LANE_X, CHAIN_SLOTS[2].y + 29],
    [CHAIN_SLOTS[2].x - 14 - READER_MARKER_W - 10, CHAIN_SLOTS[2].y + 29],
  ];
  const LOCKING_READ_PATH = [
    [READ_LANE_X, SESSION_TOP],
    [READ_LANE_X, CHAIN_SLOTS[0].y + 29],
    [CHAIN_SLOTS[0].x - 14 - LOCKING_MARKER_W / 2, CHAIN_SLOTS[0].y + 29],
  ];
  const SQL_PLAIN = "SELECT stock FROM stock WHERE id = 1;";
  const SQL_LOCKING = "SELECT stock FROM stock WHERE id = 1 FOR UPDATE;";
  const CHAIN_DIMMABLE = ["c15-v1", "c15-v2", "c15-ptr0", "c15-ptr1", "c15-snap", "c15-snap-tag", "c15-reader", "c15-ann0"];

  /** 12장 체인 장면과 같은 모양입니다. 맨 위가 최신 버전이고, 스냅샷 선은 `10` 카드 바로 위에서 체인을 가릅니다. */
  function buildChain15(s) {
    CHAIN_VERSIONS.forEach((version, index) => versionCard(s, version.id, { ...CHAIN_SLOTS[index], value: version.value, txn: version.txn }));
    chainPointer(s, "c15-ptr0", CHAIN_SLOTS[0], CHAIN_SLOTS[1]);
    chainPointer(s, "c15-ptr1", CHAIN_SLOTS[1], CHAIN_SLOTS[2]);
    snapshotLine(s, "c15-snap", { x: 400, y: SNAPSHOT_Y, w: 520 });
    readerMarker(s, "c15-reader", { x: CHAIN_SLOTS[2].x - 14 - READER_MARKER_W, y: CHAIN_SLOTS[2].y + 15, text: "REPEATABLE READ", w: READER_MARKER_W });
  }

  function showSession15(s, { locking = false, plainResult = null, lockingResult = null }) {
    const lines = [SQL_PLAIN.padEnd(SQL_LOCKING.length) + (plainResult === null ? "" : ` -- ${plainResult}`)];
    if (locking) lines.push(SQL_LOCKING + (lockingResult === null ? "" : ` -- ${lockingResult}`));
    sqlBlock(s, "c15-sql", { x: 90, y: SESSION_TOP, w: 560, source: lines.join("\n"), size: 15 });
  }

  defineChapter({
    n: 15,
    eyebrow: "락",
    title: "잠금 읽기는 스냅샷 선을 안 쓰고 최신 버전에 락을 건다",
    steps: [
      {
        caption: "일반 SELECT 는 스냅샷 선 아래에서 가장 새로 커밋된 10 을 읽는다",
        note: "앞에서 본 버전 체인입니다. REPEATABLE READ 트랜잭션은 스냅샷 선을 이미 놓았고, 일반 SELECT 는 그 선 아래에서 가장 새로 커밋된 값인 10 을 읽습니다.",
        enter(s) {
          buildChain15(s);
          showSession15(s, {});
          noteCard(s, "c15-ann0", { x: 1040, y: 290, w: 440, h: 96, text: "일반 SELECT", sub: "스냅샷 선 아래에서 가장 새로 커밋된 버전을 읽는다" }, { delay: 0.3 });
          send(s, PLAIN_READ_PATH, { text: "SELECT", at: 0.5, onArrive: () => showSession15(s, { plainResult: 10 }) });
        },
      },
      {
        caption: "FOR UPDATE 는 스냅샷 선을 건너뛰고 가장 최신 버전인 8 을 읽는다",
        note: "같은 트랜잭션이 FOR UPDATE 를 실행하면 스냅샷 선과 상관없이 가장 최근에 커밋된 버전을 읽습니다. 일반 SELECT 가 10 을 봐도 FOR UPDATE 는 최신 값인 8 을 읽습니다. 잠금 읽기는 예전 스냅샷이 아니라 지금 값에 락을 걸기 때문입니다.",
        enter(s) {
          showSession15(s, { locking: true, plainResult: 10 });
          noteCard(s, "c15-ann1", { x: 1040, y: 410, w: 440, h: 96, text: "FOR UPDATE", sub: "스냅샷 선을 쓰지 않고 가장 최신 커밋 버전을 읽는다" }, { delay: 0.6 });
          s.after(0.5, () => dimIds(s, ["c15-snap", "c15-snap-tag"], 0.25));
          send(s, LOCKING_READ_PATH, {
            text: "FOR UPDATE", at: 0.2, fill: COLOR.lockSoft, color: COLOR.lockInk,
            onArrive: () => {
              readerMarker(s, "c15-locker", { x: CHAIN_SLOTS[0].x - 14 - LOCKING_MARKER_W, y: CHAIN_SLOTS[0].y + 15, text: "FOR UPDATE", w: LOCKING_MARKER_W, fill: COLOR.lockSoft, color: COLOR.lockInk }, { dur: 0.3 });
              showSession15(s, { locking: true, plainResult: 10, lockingResult: 8 });
              dimIds(s, CHAIN_DIMMABLE);
            },
          });
        },
      },
      {
        caption: "읽은 최신 버전에 배타 락이 걸린다",
        note: "읽은 최신 버전에 배타 락이 걸립니다. 이 락이 풀리기 전까지 다른 트랜잭션은 이 row 를 바꾸지 못하고 기다립니다.",
        enter(s) {
          dimIds(s, ["c15-ann1"]);
          s.set("c15-v0", { stroke: COLOR.lock, lw: 2.5 });
          lockIcon(s, "c15-lock", { x: 840, y: 252, size: 32, text: "X" }, { dur: 0.35 });
          noteCard(s, "c15-ann2", { x: 1040, y: 530, w: 440, h: 96, text: "배타 락", sub: "읽은 버전에 걸려 다른 트랜잭션의 쓰기를 기다리게 한다" }, { delay: 0.4 });
        },
      },
    ],
  });

  /* =====================================================================
   * 16장: 공유 락끼리는 함께 걸리고 배타 락은 모두를 기다리게 한다
   * ===================================================================== */

  const ROW_MID_Y = 460;
  const ENTER_ROW_PATH_B = [[ROW_SCENE.txB.x, ROW_MID_Y], [940, ROW_MID_Y]];
  const STALL_PATH_B = [[ROW_SCENE.txB.x, ROW_MID_Y], [1030, ROW_MID_Y]];
  const MATRIX = { x: 560, headerY: 596, rowY: [636, 698], headW: 130, cellW: 160, cellH: 54, gap: 10 };
  const LOCK_KINDS = ["S", "X"];
  const cellOf = (holder, request) => `c16-cell-${holder}${request}`;

  function buildMatrix(s) {
    LOCK_KINDS.forEach((kind, request) => {
      const x = MATRIX.x + MATRIX.headW + MATRIX.gap + request * (MATRIX.cellW + MATRIX.gap);
      label(s, `c16-colHead${request}`, { x: x + MATRIX.cellW / 2, y: MATRIX.headerY + 14, text: `요청 ${kind}`, size: 15, color: COLOR.muted });
    });
    LOCK_KINDS.forEach((kind, holder) => {
      label(s, `c16-rowHead${holder}`, { x: MATRIX.x + MATRIX.headW / 2, y: MATRIX.rowY[holder] + MATRIX.cellH / 2, text: `보유 ${kind}`, size: 15, color: COLOR.muted });
      LOCK_KINDS.forEach((requestKind, request) => {
        const x = MATRIX.x + MATRIX.headW + MATRIX.gap + request * (MATRIX.cellW + MATRIX.gap);
        s.box(cellOf(holder, request), { x, y: MATRIX.rowY[holder], w: MATRIX.cellW, h: MATRIX.cellH, r: 10, fill: COLOR.skeleton, text: "", size: 16, weight: 600, color: COLOR.ink, z: 5 });
      });
    });
  }

  function markCell(s, holder, request, { passes }) {
    LOCK_KINDS.forEach((holderKind, h) => LOCK_KINDS.forEach((requestKind, r) => s.set(cellOf(h, r), { stroke: null })));
    s.box(cellOf(holder, request), {
      text: passes ? "함께 통과" : "대기", fill: passes ? COLOR.white : COLOR.lockSoft, color: passes ? COLOR.ink : COLOR.lockInk,
      elevation: passes ? 1 : 0, stroke: COLOR.accent, lw: 2,
    }, { dur: 0.3 });
  }

  function stallRequest(s, { text, holder, request }) {
    send(s, STALL_PATH_B, {
      text, at: 0.1,
      onArrive: () => {
        pill(s, "c16-waitB", { x: 992, y: ROW_MID_Y - 14, w: 76, text: "대기", mono: false, fill: COLOR.lockSoft, color: COLOR.lockInk, elevation: 0, stroke: COLOR.lock, lw: 1.2 }, { dur: 0.3 });
        markCell(s, holder, request, { passes: false });
      },
    });
  }

  defineChapter({
    n: 16,
    eyebrow: "락",
    title: "공유 락끼리는 함께 걸리고 배타 락은 모두를 기다리게 한다",
    steps: [
      {
        caption: "A 가 FOR SHARE 로 공유 락(S)을 쥔다",
        note: "락은 두 종류입니다. 공유 락(S)은 읽는 쪽끼리 함께 쥘 수 있는 락이고, 배타 락(X)은 한 트랜잭션만 쥘 수 있는 락입니다. 먼저 트랜잭션 A 가 FOR SHARE 로 공유 락을 겁니다.",
        enter(s) {
          card(s, "c16-txA", { ...ROW_SCENE.txA, text: "트랜잭션 A", size: 19 });
          card(s, "c16-txB", { ...ROW_SCENE.txB, text: "트랜잭션 B", size: 19 });
          card(s, "c16-row", { ...ROW_SCENE.row, elevation: 2, r: 16 });
          label(s, "c16-rowTitle", { x: 800, y: ROW_SCENE.row.y + 28, text: "재고 row", size: 16, color: COLOR.muted });
          label(s, "c16-rowValue", { x: 800, y: ROW_SCENE.row.y + 92, text: "10", size: 56, mono: true });
          growWire(s, "c16-wireA", [[ROW_SCENE.txA.x + ROW_SCENE.txA.w, ROW_MID_Y], [ROW_SCENE.row.x, ROW_MID_Y]], { color: COLOR.faint, head: true });
          growWire(s, "c16-wireB", [[ROW_SCENE.txB.x, ROW_MID_Y], [ROW_SCENE.row.x + ROW_SCENE.row.w, ROW_MID_Y]], { color: COLOR.faint, head: true });
          pill(s, "c16-tagA", { x: 160, y: 372, w: 130, text: "S 요청", mono: false }, { delay: 0.3 });
          pill(s, "c16-tagB", { x: 1310, y: 372, w: 130, text: "요청 없음", mono: false, color: COLOR.muted }, { delay: 0.3 });
          buildMatrix(s);
          send(s, [[ROW_SCENE.txA.x + ROW_SCENE.txA.w, ROW_MID_Y], [680, ROW_MID_Y]], {
            text: "S 요청", at: 0.5,
            onArrive: () => {
              lockIcon(s, "c16-lockA", { x: 735, y: 392, size: 36, text: "S" }, { dur: 0.3 });
              s.set("c16-row", { stroke: COLOR.lock, lw: 2.5 });
              s.set("c16-tagA", { text: "S 보유" });
            },
          });
        },
      },
      {
        caption: "B 도 공유 락을 요청하면 기다리지 않고 함께 통과한다",
        note: "여기에 B 가 공유 락을 요청하면 기다리지 않고 함께 통과합니다. 읽는 쪽끼리는 서로 막을 이유가 없습니다.",
        enter(s) {
          s.set("c16-tagB", { text: "S 요청", color: COLOR.ink });
          send(s, ENTER_ROW_PATH_B, {
            text: "S 요청", at: 0.1,
            onArrive: () => {
              lockIcon(s, "c16-lockB", { x: 865, y: 392, size: 36, text: "S" }, { dur: 0.3 });
              markCell(s, 0, 0, { passes: true });
            },
          });
        },
      },
      {
        caption: "A 가 공유 락을 쥔 채 B 가 배타 락을 요청하면 B 는 기다린다",
        note: "A 가 공유 락을 쥐고 있는 동안 B 가 배타 락을 요청하면 B 는 기다립니다. 읽는 쪽이 있으면 쓰려는 쪽은 줄을 서야 합니다. FOR UPDATE, UPDATE, DELETE 는 배타 락을 요청합니다.",
        enter(s) {
          dimIds(s, ["c16-lockB"], 0);
          s.set("c16-tagB", { text: "X 요청" });
          stallRequest(s, { text: "X 요청", holder: 0, request: 1 });
        },
      },
      {
        caption: "A 가 배타 락을 쥐면 B 의 배타 락 요청도 기다린다",
        note: "A 가 배타 락을 쥐고 있으면 B 의 배타 락 요청도 기다립니다. 쓰는 쪽끼리는 한 번에 한 트랜잭션만 통과합니다.",
        enter(s) {
          dimIds(s, ["c16-waitB"], 0);
          s.set("c16-lockA", { text: "X", fill: COLOR.lockInk });
          s.set("c16-tagA", { text: "X 보유" });
          s.set("c16-tagB", { text: "X 요청" });
          stallRequest(s, { text: "X 요청", holder: 1, request: 1 });
        },
      },
      {
        caption: "A 가 배타 락을 쥐면 공유 락 요청도 기다린다",
        note: "배타 락을 쥔 쪽이 있으면 공유 락 요청도 기다립니다. 정리하면 둘이 함께 통과하는 조합은 공유 락과 공유 락뿐입니다.",
        enter(s) {
          dimIds(s, ["c16-waitB"], 0);
          s.set("c16-tagB", { text: "S 요청" });
          stallRequest(s, { text: "S 요청", holder: 1, request: 0 });
        },
      },
    ],
  });

  /* =====================================================================
   * 17장: FOR UPDATE 는 3장의 두 요청을 줄 세운다 (3장과 같은 도형)
   * ===================================================================== */

  const REQUEST_PATH_A = [[ROW_SCENE.txA.x + ROW_SCENE.txA.w, 450], [640, 450]];
  const REQUEST_PATH_B = [[ROW_SCENE.txB.x, 450], [1050, 450]];
  const GRANT_PATH_B = [[1050, 450], [975, 450]];

  function releaseLock17(s, id) {
    s.set(id, { open: true });
    s.tween(s.get(id), { alpha: 0 }, { dur: 0.5, delay: 0.25 });
    s.set("row", { stroke: null });
  }

  defineChapter({
    n: 17,
    eyebrow: "락",
    title: "FOR UPDATE 는 3장의 두 요청을 줄 세운다",
    steps: [
      {
        caption: "3장과 같은 입력이다: 재고 10, 두 요청이 동시에 하나씩 차감한다",
        note: "3장과 같은 장면을 다시 봅니다. 재고는 10이고, A 와 B 가 동시에 하나씩 차감하려고 합니다. 이번에는 둘 다 FOR UPDATE 로 읽습니다.",
        enter(s) {
          buildBase(s);
          buildLocals(s);
          setRowValue(s, "10");
          growWire(s, "c17-reqA", [[ROW_SCENE.txA.x + ROW_SCENE.txA.w, 450], [ROW_ANCHOR.leftMid[0], 450]], { color: COLOR.faint, head: true });
          growWire(s, "c17-reqB", [[ROW_SCENE.txB.x, 450], [ROW_ANCHOR.rightMid[0], 450]], { color: COLOR.faint, head: true });
        },
      },
      {
        caption: "A 가 FOR UPDATE 로 락을 걸고 10 을 읽는다",
        note: "A 가 FOR UPDATE 로 재고를 읽으면서 배타 락을 겁니다. 읽은 값은 10입니다.",
        enter(s) {
          const arrival = send(s, REQUEST_PATH_A, {
            text: "FOR UPDATE", at: 0.1, fill: COLOR.lockSoft, color: COLOR.lockInk,
            onArrive: () => {
              lockIcon(s, "c17-lockA", { x: 665, y: 393, size: 36, text: "X" }, { dur: 0.3 });
              s.set("row", { stroke: COLOR.lock, lw: 2.5 });
            },
          });
          send(s, readPath("A"), { text: "10", at: arrival + 0.15, onArrive: () => s.set("localA", { sub: "10" }) });
        },
      },
      {
        caption: "B 의 요청은 자물쇠 앞에서 기다린다",
        note: "B 도 같은 row 를 FOR UPDATE 로 읽으려 하지만 락이 걸려 있어서 기다립니다. 3장에서는 B 가 곧바로 10 을 읽었습니다.",
        enter(s) {
          send(s, REQUEST_PATH_B, {
            text: "FOR UPDATE", at: 0.1, fill: COLOR.lockSoft, color: COLOR.lockInk,
            onArrive: () => {
              pill(s, "c17-waitB", { x: 989, y: 436, w: 122, text: "FOR UPDATE", fill: COLOR.lockSoft, color: COLOR.lockInk, elevation: 0, stroke: COLOR.lock, lw: 1.2, dash: [4, 3] }, { dur: 0.3 });
              clockIcon(s, "c17-clockB", { x: 1050, y: 402 }, { dur: 0.3 });
              label(s, "c17-waitBLabel", { x: 1050, y: 484, text: "대기 중", size: 14, color: COLOR.lockInk }, { dur: 0.3 });
              s.set("localB", { sub: "대기 중" });
            },
          });
        },
      },
      {
        caption: "A 가 9 를 쓰고 커밋하면 자물쇠가 풀린다",
        note: "A 가 10 에서 1 을 빼서 9 를 쓰고 커밋하면 락이 풀립니다.",
        enter(s) {
          s.set("localA", { sub: "10 - 1 = 9" });
          const arrival = send(s, writePath("A"), { text: "9", at: 0.2, onArrive: () => setRowValue(s, "9") });
          s.after(arrival + 0.3, () => {
            pill(s, "c17-commitA", { x: 185, y: 372, w: 80, text: "커밋", mono: false, stroke: COLOR.ok, lw: 1.5, elevation: 0 }, { dur: 0.3 });
            releaseLock17(s, "c17-lockA");
          });
        },
      },
      {
        caption: "기다리던 B 가 9 를 읽고 8 을 쓴다",
        note: "기다리던 B 가 락을 얻고, 이제 9 를 읽습니다. 거기서 1 을 빼서 8 을 씁니다. 같은 입력인데 이번에는 차감이 하나도 사라지지 않습니다.",
        enter(s) {
          s.hide("c17-waitB*");
          s.hide("c17-clockB*");
          const lockArrival = send(s, GRANT_PATH_B, {
            text: "FOR UPDATE", at: 0.15, fill: COLOR.lockSoft, color: COLOR.lockInk,
            onArrive: () => {
              lockIcon(s, "c17-lockB", { x: 945, y: 393, size: 36, text: "X" }, { dur: 0.3 });
              s.set("row", { stroke: COLOR.lock, lw: 2.5 });
            },
          });
          const readArrival = send(s, readPath("B"), { text: "9", at: lockArrival + 0.15, onArrive: () => s.set("localB", { sub: "9" }) });
          s.after(readArrival + 0.15, () => s.set("localB", { sub: "9 - 1 = 8" }));
          const writeArrival = send(s, writePath("B"), { text: "8", at: readArrival + 0.5, onArrive: () => setRowValue(s, "8") });
          s.after(writeArrival + 0.2, () => {
            pill(s, "c17-done", { x: 640, y: 565, w: 320, h: 32, text: "차감 2건이 모두 반영됨", mono: false, size: 15, fill: COLOR.white, color: COLOR.ink, elevation: 0, stroke: COLOR.ok, lw: 1.5 }, { dur: 0.4 });
            pill(s, "c17-commitB", { x: 1335, y: 372, w: 80, text: "커밋", mono: false, stroke: COLOR.ok, lw: 1.5, elevation: 0 }, { dur: 0.3 });
            releaseLock17(s, "c17-lockB");
          });
        },
      },
    ],
  });

  /* =====================================================================
   * 18장: 락은 쿼리가 끝나도 안 풀리고 커밋 때 풀린다 (시간에 따라 막대가 자란다)
   * ===================================================================== */

  const TIMELINE = { x0: 240, scale: 270, real: 1.2 };
  const timeX = (seconds) => TIMELINE.x0 + TIMELINE.scale * seconds;
  const TIMELINE_PHASES = [
    { id: "begin", t0: 0, t1: 0.3, text: "BEGIN", size: 13, mono: true },
    { id: "fu", t0: 0.3, t1: 0.9, text: "SELECT\nFOR UPDATE", size: 13, mono: true },
    { id: "api", t0: 0.9, t1: 3.9, text: "외부 결제 API 호출 (3초)", size: 17, mono: false },
    { id: "upd", t0: 3.9, t1: 4.2, text: "UPDATE", size: 13, mono: true },
  ];
  const LOCK_START = 0.3;
  const WAIT_START = 2.1;
  const COMMIT_AT = 4.2;

  /** 시간 커서가 fromT 에서 toT 까지 가는 동안 막대를 함께 키웁니다. 걸리는 실제 시간을 돌려줍니다. */
  function runTimeline(s, fromT, toT, { growLockBar = false, growWaitBar = false } = {}) {
    const dur = (toT - fromT) * TIMELINE.real;
    const linear = { dur, ease: "linear" };
    s.tween(s.get("c18-now"), { x: timeX(toT), x2: timeX(toT) }, linear);
    s.tween(s.get("c18-now-tag"), { x: timeX(toT) - 26 }, linear);
    if (growLockBar) {
      const barStart = Math.max(fromT, LOCK_START);
      s.tween(s.get("c18-lockBar"), { w: TIMELINE.scale * (toT - LOCK_START) }, { ...linear, delay: (barStart - fromT) * TIMELINE.real, dur: (toT - barStart) * TIMELINE.real });
    }
    if (growWaitBar) s.tween(s.get("c18-waitBar"), { w: TIMELINE.scale * (toT - WAIT_START) }, linear);
    return dur;
  }

  function lightPhase(s, id, delay = 0) {
    s.box(`c18-p-${id}`, { fill: COLOR.white, elevation: 1, color: COLOR.ink }, { dur: 0.3, delay });
  }

  defineChapter({
    n: 18,
    eyebrow: "락",
    title: "락은 쿼리가 끝나도 안 풀리고 커밋 때 풀린다",
    steps: [
      {
        caption: "A 는 재고를 FOR UPDATE 로 읽고, 외부 결제 API 를 부른 뒤, 갱신하고 커밋한다",
        note: "트랜잭션 A 의 실행 순서를 시간 순으로 펼쳐 보겠습니다. 재고를 FOR UPDATE 로 읽고, 외부 결제 API 를 3초 동안 부르고, 재고를 갱신하고 커밋합니다.",
        enter(s) {
          card(s, "c18-labelA", { x: 90, y: 262, w: 130, h: 56, text: "트랜잭션 A", size: 16, r: 10 });
          card(s, "c18-labelB", { x: 90, y: 440, w: 130, h: 56, text: "트랜잭션 B", size: 16, r: 10 });
          TIMELINE_PHASES.forEach((phase, index) => {
            s.box(`c18-p-${phase.id}`, {
              x: timeX(phase.t0) + 2, y: 262, w: (phase.t1 - phase.t0) * TIMELINE.scale - 4, h: 56, r: 10, fill: COLOR.skeleton,
              text: phase.text, size: phase.size, mono: phase.mono, weight: 500, color: COLOR.body, z: 5,
            }, { delay: index * 0.1 });
          });
          pill(s, "c18-p-commit", { x: timeX(COMMIT_AT) + 6, y: 276, text: "COMMIT", size: 13, fill: COLOR.skeleton, elevation: 0, color: COLOR.body }, { delay: 0.4 });
          wire(s, "c18-axis", [[timeX(0), 700], [timeX(4.4), 700]], { color: COLOR.line, lw: 1.5 });
          [0, 1, 2, 3, 4].forEach((second) => {
            wire(s, `c18-tick${second}`, [[timeX(second), 694], [timeX(second), 706]], { color: COLOR.line, lw: 1.5 });
            label(s, `c18-tickLabel${second}`, { x: timeX(second), y: 726, text: second === 0 ? "0" : `${second}초`, size: 13, color: COLOR.muted, weight: 500 });
          });
          s.box("c18-lockBar", { x: timeX(LOCK_START), y: 330, w: 0, h: 16, r: 8, fill: COLOR.lock, z: 6 });
          s.box("c18-waitBar", { x: timeX(WAIT_START), y: 440, w: 0, h: 56, r: 10, fill: COLOR.lockSoft, stroke: COLOR.lock, lw: 1.2, dash: [5, 4], z: 5 });
          s.line("c18-now", { x: timeX(0), y: 250, x2: timeX(0), y2: 700, stroke: COLOR.accent, lw: 2.5, z: 12 });
          pill(s, "c18-now-tag", { x: timeX(0) - 26, y: 222, w: 52, text: "지금", mono: false, size: 13, fill: COLOR.gapSoft, color: COLOR.accentInk, elevation: 0, z: 13 });
        },
      },
      {
        caption: "FOR UPDATE 에서 락이 걸리고 락을 쥔 구간이 칠해지기 시작한다",
        note: "FOR UPDATE 가 실행되는 순간 락이 걸립니다. 이 시점부터 커밋으로 락이 풀릴 때까지가 A 가 락을 쥐고 있는 시간입니다.",
        enter(s) {
          const delay = LOCK_START * TIMELINE.real;
          lightPhase(s, "begin");
          lightPhase(s, "fu", delay);
          lockIcon(s, "c18-lockT", { x: timeX(LOCK_START) + 15, y: 388, size: 30, text: "X" }, { delay, dur: 0.3 });
          label(s, "c18-lockLabel", { x: timeX(LOCK_START) + 38, y: 388, text: "A 가 락을 쥔 구간", size: 14, color: COLOR.lockInk, weight: 500, align: "left" }, { delay, dur: 0.3 });
          runTimeline(s, 0, 0.9, { growLockBar: true });
        },
      },
      {
        caption: "외부 API 를 부르는 3초 동안에도 락을 쥔 구간은 계속 늘어난다",
        note: "재고를 읽는 쿼리는 이미 끝났지만 락은 그대로입니다. 락은 쿼리가 끝나도 풀리지 않고, 외부 API 를 부르는 3초 동안에도 계속 늘어납니다.",
        enter(s) {
          lightPhase(s, "api");
          runTimeline(s, 0.9, WAIT_START, { growLockBar: true });
        },
      },
      {
        caption: "그동안 B 의 요청이 도착해 기다리면 B 의 대기 구간도 같이 늘어난다",
        note: "이때 B 가 같은 row 에 FOR UPDATE 를 요청하면 기다려야 합니다. A 의 락 구간이 늘어나는 만큼 B 의 대기 시간도 같이 늘어납니다.",
        enter(s) {
          wire(s, "c18-link", [[timeX(WAIT_START), 348], [timeX(WAIT_START), 440]], { color: COLOR.lock, dash: [4, 4], lw: 1.5 }, { noFade: false, dur: 0.3 });
          pill(s, "c18-bReq", { x: timeX(WAIT_START) + 8, y: 408, text: "FOR UPDATE 요청", mono: false, size: 13, fill: COLOR.lockSoft, color: COLOR.lockInk, elevation: 0 }, { dur: 0.3 });
          label(s, "c18-waitLabel", { x: timeX(WAIT_START) + 14, y: 468, text: "락을 기다리는 중", size: 14, color: COLOR.lockInk, weight: 500, align: "left" }, { dur: 0.3 });
          runTimeline(s, WAIT_START, 3.9, { growLockBar: true, growWaitBar: true });
        },
      },
      {
        caption: "커밋에서 락 구간이 끝나고 B 가 락을 얻는다",
        note: "A 가 커밋하는 순간 락이 풀리고 B 가 락을 얻습니다. 트랜잭션 안에서 외부 호출을 하면 락도 그만큼 길어집니다.",
        enter(s) {
          lightPhase(s, "upd");
          lightPhase(s, "commit", (COMMIT_AT - 3.9) * TIMELINE.real);
          const dur = runTimeline(s, 3.9, COMMIT_AT, { growLockBar: true, growWaitBar: true });
          s.after(dur, () => {
            s.set("c18-lockT", { open: true, fill: COLOR.faint });
            s.set("c18-lockLabel", { text: "COMMIT 에서 락이 풀림", color: COLOR.muted });
            pill(s, "c18-bGo", { x: timeX(COMMIT_AT) + 6, y: 454, text: "락을 얻음", mono: false, fill: COLOR.white, stroke: COLOR.ok, lw: 1.5, elevation: 0 }, { dur: 0.3 });
          });
        },
      },
    ],
  });

  /* =====================================================================
   * 19장: 막는 방법은 셋이고 치르는 값이 다르다 (같은 입력, 세 줄, 같은 시간축)
   * ===================================================================== */

  const LANE_LAYOUT = { x: 90, w: 1410, h: 152, timelineX: 400, scale: 200, real: 0.9, rowOffset: [30, 84], segH: 38 };
  const SEG_STYLE = {
    lock: { fill: COLOR.lockSoft, stroke: COLOR.lock, color: COLOR.lockInk, dash: null },
    wait: { fill: COLOR.white, stroke: COLOR.faint, color: COLOR.muted, dash: [4, 4] },
    bad: { fill: COLOR.badSoft, stroke: COLOR.bad, color: COLOR.bad, dash: null },
  };
  const LANES = [
    {
      key: "l1", result: "c19-res1", y: 215, name: "FOR UPDATE", nameMono: true, sub: "읽고, 계산하고, 쓴다", end: 3.6, value: "8", good: true,
      cost: "락을 쥐는 동안\n다른 요청이 기다린다",
      segs: [
        { row: 0, t0: 0, t1: 1.0, kind: "lock", text: "FOR UPDATE · 10", mono: true },
        { row: 0, t0: 1.0, t1: 1.8, kind: "lock", text: "9 쓰기 · 커밋" },
        { row: 1, t0: 0, t1: 1.8, kind: "wait", text: "락 대기" },
        { row: 1, t0: 1.8, t1: 2.8, kind: "lock", text: "FOR UPDATE · 9", mono: true },
        { row: 1, t0: 2.8, t1: 3.6, kind: "lock", text: "8 쓰기 · 커밋" },
      ],
    },
    {
      key: "l2", result: "c19-res2", y: 400, name: "한 문장 UPDATE", nameMono: false, sub: "stock = stock - 1", end: 1.8, value: "8", good: true,
      cost: "읽은 값을 보고\n판단할 수는 없다",
      segs: [
        { row: 0, t0: 0, t1: 0.9, kind: "lock", text: "stock - 1 쓰기" },
        { row: 1, t0: 0, t1: 0.9, kind: "wait", text: "락 대기" },
        { row: 1, t0: 0.9, t1: 1.8, kind: "lock", text: "stock - 1 쓰기" },
      ],
    },
    {
      key: "l3", result: "c19-res3", y: 585, name: "SERIALIZABLE", nameMono: true, sub: "일반 SELECT 도 공유 락을 건다", end: 2.8, value: "9", good: false,
      cost: "한 요청은 ERROR 1213 으로\n롤백되어 다시 시도해야 한다",
      segs: [
        { row: 0, t0: 0, t1: 0.8, kind: "lock", text: "읽기 10", sharedLock: true },
        { row: 0, t0: 0.8, t1: 2.0, kind: "wait", text: "쓰기 대기" },
        { row: 0, t0: 2.0, t1: 2.8, kind: "lock", text: "9 쓰기 · 커밋" },
        { row: 1, t0: 0, t1: 0.8, kind: "lock", text: "읽기 10", sharedLock: true },
        { row: 1, t0: 0.8, t1: 2.0, kind: "wait", text: "쓰기 대기" },
        { row: 1, t0: 2.0, t1: 2.8, kind: "bad", text: "ERROR 1213" },
      ],
    },
  ];
  const segmentId = (lane, index) => `c19-${lane.key}-seg${index}`;
  const segmentRowY = (lane, row) => lane.y + LANE_LAYOUT.rowOffset[row];
  const segmentX = (seconds) => LANE_LAYOUT.timelineX + LANE_LAYOUT.scale * seconds;

  function buildLane(s, lane, order) {
    const delay = order * 0.15;
    s.box(`c19-${lane.key}-bg`, { x: LANE_LAYOUT.x, y: lane.y, w: LANE_LAYOUT.w, h: LANE_LAYOUT.h, r: 16, fill: COLOR.skeleton, z: 1 }, { delay });
    label(s, `c19-${lane.key}-name`, { x: LANE_LAYOUT.x + 24, y: lane.y + 62, text: lane.name, size: 19, mono: lane.nameMono, align: "left" }, { delay });
    label(s, `c19-${lane.key}-sub`, { x: LANE_LAYOUT.x + 24, y: lane.y + 92, text: lane.sub, size: 14, color: COLOR.muted, weight: 500, align: "left" }, { delay });
    ["A", "B"].forEach((name, row) => pill(s, `c19-${lane.key}-tag${name}`, { x: 368, y: segmentRowY(lane, row) + 7, w: 24, h: 24, text: name, size: 12, mono: false, padX: 0, elevation: 0, fill: COLOR.white, z: 6 }, { delay }));
    lane.segs.forEach((seg, index) => {
      const style = SEG_STYLE[seg.kind];
      s.box(segmentId(lane, index), {
        x: segmentX(seg.t0) + 1, y: segmentRowY(lane, seg.row), w: (seg.t1 - seg.t0) * LANE_LAYOUT.scale - 2, h: LANE_LAYOUT.segH, r: 9,
        fill: style.fill, stroke: style.stroke, lw: 1.2, dash: style.dash, fillRatio: 0, text: seg.text, size: 13, mono: Boolean(seg.mono), weight: 500, color: style.color, z: 5,
      }, { delay });
    });
    card(s, lane.result, { x: 1190, y: lane.y + 16, w: 290, h: 120, text: "재고 ?", sub: "", size: 36, subSize: 14, mono: false, r: 14 }, { delay });
  }

  function playLane(s, lane) {
    const real = LANE_LAYOUT.real;
    lane.segs.forEach((seg, index) => {
      s.tween(s.get(segmentId(lane, index)), { fillRatio: 1 }, { delay: seg.t0 * real, dur: (seg.t1 - seg.t0) * real, ease: "linear" });
      if (seg.sharedLock) {
        lockIcon(s, `c19-${lane.key}-lock${seg.row}`, { x: segmentX(seg.t1) - 22, y: segmentRowY(lane, seg.row) + 22, size: 22, text: "S" }, { delay: seg.t1 * real, dur: 0.25 });
      }
    });
    s.after(lane.end * real + 0.2, () => {
      s.box(lane.result, {
        text: `재고 ${lane.value}`, sub: lane.cost, color: lane.good ? COLOR.ink : COLOR.bad, stroke: lane.good ? COLOR.ok : COLOR.bad, lw: 2,
      }, { dur: 0.3 });
    });
  }

  const dimLane = (s, lane) => dimIds(s, s.ids().filter((id) => id.startsWith(`c19-${lane.key}-`)), 0.55);

  defineChapter({
    n: 19,
    eyebrow: "락",
    title: "막는 방법은 셋이고 치르는 값이 다르다",
    steps: [
      {
        caption: "같은 입력으로 세 가지 방법을 비교한다: 재고 10, 차감 요청 A 와 B",
        note: "같은 입력으로 막는 방법 세 가지를 비교해 보겠습니다. 재고는 10이고 차감 요청 A 와 B 가 동시에 들어옵니다. 세 방법을 같은 시간 흐름에 놓고 비교하겠습니다.",
        enter(s) {
          LANES.forEach((lane, order) => buildLane(s, lane, order));
        },
      },
      {
        caption: "FOR UPDATE: B 는 기다렸다가 9 를 읽고 8 을 쓴다",
        note: "FOR UPDATE 로 읽으면 A 가 락을 쥐는 동안 B 는 기다립니다. A 가 9 를 쓰고 커밋하면 B 가 9 를 읽고 8 을 씁니다. 둘 다 성공해서 8 이 됩니다.",
        enter(s) {
          playLane(s, LANES[0]);
        },
      },
      {
        caption: "한 문장 UPDATE: 쓰는 순간 최신 값에서 1 을 빼서 8 이 된다",
        note: "계산이 SQL 한 문장이면 읽기와 쓰기가 한 문장 안에서 일어납니다. 쓰는 순간 최신 값에서 1 을 빼기 때문에 A 가 끝난 뒤 B 가 이어서 실행되고 8 이 됩니다. 락을 쥐는 시간이 가장 짧습니다.",
        enter(s) {
          dimLane(s, LANES[0]);
          playLane(s, LANES[1]);
        },
      },
      {
        caption: "SERIALIZABLE: 서로 기다리다 한쪽이 ERROR 1213 으로 롤백되고 9 가 남는다",
        note: "SERIALIZABLE 에서는 일반 SELECT 도 공유 락을 겁니다. 둘 다 공유 락을 쥔 채 쓰려고 서로 기다리다가 한쪽이 ERROR 1213 으로 롤백되고, 재고에는 차감 하나만 반영되어 9 가 남습니다. 읽고 계산해서 써야 하면 FOR UPDATE 가 맞고, 계산이 SQL 한 문장이면 한 문장이 가장 단순합니다.",
        enter(s) {
          dimLane(s, LANES[1]);
          playLane(s, LANES[2]);
        },
      },
    ],
  });

  /* =====================================================================
   * 20장: 충돌 두 종류에 각각 맡은 도구가 있다 (마지막 키에서 21장이 이어받을 row 카드를 남깁니다)
   * ===================================================================== */

  const TOOL_LEFT = { x: 90, y: 395, w: 230, h: 150 };
  const TOOL_RIGHT = { x: 1280, y: 395, w: 230, h: 150 };
  const CONFLICT_LEFT = { x: 360, y: 430, w: 220, h: 80 };
  const CONFLICT_RIGHT = { x: 1020, y: 430, w: 220, h: 80 };
  const KNOB = { x: 590, y: 650, w: 420, h: 96 };
  const KNOB_MID_Y = KNOB.y + KNOB.h / 2;
  const LEFT_BRANCH_IDS = ["c20-conflictL", "c20-wireRowL", "c20-wireToolL", "c20-toolL", "c20-toolL-name", "c20-toolL-sub", "c20-iconL0", "c20-iconL1", "c20-iconL2", "c20-iconLp0", "c20-iconLp1"];
  const RIGHT_BRANCH_IDS = ["c20-conflictR", "c20-wireRowR", "c20-wireToolR", "c20-toolR", "c20-toolR-name", "c20-toolR-sub", "c20-iconR"];

  /** 21장이 이어받는 row 카드입니다. buildBase 와 같은 자리, 같은 크기, 같은 모양입니다. */
  function buildRowCard(s, value = "10") {
    card(s, "row", { ...ROW_SCENE.row, elevation: 2, r: 16 });
    label(s, "rowTitle", { x: ROW_SCENE.row.x + ROW_SCENE.row.w / 2, y: ROW_SCENE.row.y + 28, text: "재고 row", size: 16, color: COLOR.muted });
    label(s, "rowValue", { x: ROW_SCENE.row.x + ROW_SCENE.row.w / 2, y: ROW_SCENE.row.y + 92, text: value, size: 56, mono: true });
  }

  function drawChainIcon(s, options) {
    const centerX = TOOL_LEFT.x + TOOL_LEFT.w / 2;
    [0, 1, 2].forEach((index) => {
      s.box(`c20-iconL${index}`, { x: centerX - 35, y: 414 + index * 24, w: 70, h: 18, r: 6, fill: COLOR.white, stroke: COLOR.faint, lw: 1.2, z: 6 }, options);
    });
    [0, 1].forEach((index) => {
      const top = 414 + index * 24 + 9;
      wire(s, `c20-iconLp${index}`, [[centerX + 35, top], [centerX + 47, top], [centerX + 47, top + 24], [centerX + 35, top + 24]], { color: COLOR.faint, lw: 1.5, head: true, z: 3 }, { noFade: false, ...options });
    });
  }

  function buildTool(s, side, { name, sub }) {
    const frame = side === "L" ? TOOL_LEFT : TOOL_RIGHT;
    card(s, `c20-tool${side}`, { ...frame, r: 14, elevation: 1 }, { dur: 0.4 });
    label(s, `c20-tool${side}-name`, { x: frame.x + frame.w / 2, y: 502, text: name, size: 20 }, { dur: 0.4 });
    label(s, `c20-tool${side}-sub`, { x: frame.x + frame.w / 2, y: 526, text: sub, size: 14, color: COLOR.muted, weight: 500 }, { dur: 0.4 });
  }

  defineChapter({
    n: 20,
    eyebrow: "락",
    title: "충돌 두 종류에 각각 맡은 도구가 있다",
    steps: [
      {
        caption: "처음에 본 충돌은 두 종류였다",
        note: "처음에 본 충돌은 두 종류였습니다. 읽는 쪽과 쓰는 쪽이 부딪히는 경우, 그리고 쓰는 쪽끼리 부딪히는 경우입니다.",
        enter(s) {
          buildRowCard(s);
          card(s, "c20-conflictL", { ...CONFLICT_LEFT, text: "읽기 · 쓰기", sub: "어떤 값을 보여 줄까", size: 19, subSize: 14 }, { delay: 0.2 });
          card(s, "c20-conflictR", { ...CONFLICT_RIGHT, text: "쓰기 · 쓰기", sub: "값이 틀어진다", size: 19, subSize: 14 }, { delay: 0.35 });
          growWire(s, "c20-wireRowL", [[ROW_SCENE.row.x, 470], [CONFLICT_LEFT.x + CONFLICT_LEFT.w, 470]], { color: COLOR.faint }, { delay: 0.2 });
          growWire(s, "c20-wireRowR", [[ROW_SCENE.row.x + ROW_SCENE.row.w, 470], [CONFLICT_RIGHT.x, 470]], { color: COLOR.faint }, { delay: 0.35 });
        },
      },
      {
        caption: "읽기와 쓰기의 충돌은 MVCC 가 맡는다",
        note: "읽는 쪽에게 어떤 값을 보여 줄지는 버전 체인과 스냅샷 선, 즉 MVCC 가 정합니다.",
        enter(s) {
          dimIds(s, RIGHT_BRANCH_IDS);
          growWire(s, "c20-wireToolL", [[CONFLICT_LEFT.x, 470], [TOOL_LEFT.x + TOOL_LEFT.w, 470]], { color: COLOR.faint, head: true });
          buildTool(s, "L", { name: "MVCC", sub: "버전을 골라 읽는다" });
          send(s, [[CONFLICT_LEFT.x + CONFLICT_LEFT.w / 2, 470], [TOOL_LEFT.x + TOOL_LEFT.w + 10, 470]], {
            text: "버전", mono: false, at: 0.2, speed: 380,
            onArrive: () => drawChainIcon(s, { dur: 0.4 }),
          });
        },
      },
      {
        caption: "쓰기와 쓰기의 충돌은 락이 맡는다",
        note: "쓰는 쪽끼리 부딪히는 문제는 락이 쓰는 쪽을 줄 세워서 풉니다.",
        enter(s) {
          dimIds(s, LEFT_BRANCH_IDS);
          dimIds(s, RIGHT_BRANCH_IDS, 1);
          growWire(s, "c20-wireToolR", [[CONFLICT_RIGHT.x + CONFLICT_RIGHT.w, 470], [TOOL_RIGHT.x, 470]], { color: COLOR.faint, head: true });
          buildTool(s, "R", { name: "락", sub: "쓰는 쪽을 줄 세운다" });
          send(s, [[CONFLICT_RIGHT.x + CONFLICT_RIGHT.w / 2, 470], [TOOL_RIGHT.x - 10, 470]], {
            text: "락", mono: false, at: 0.2, speed: 380,
            onArrive: () => lockIcon(s, "c20-iconR", { x: TOOL_RIGHT.x + TOOL_RIGHT.w / 2, y: 455, size: 54 }, { dur: 0.4 }),
          });
        },
      },
      {
        caption: "격리 수준은 도구가 아니라 두 도구의 설정이다",
        note: "격리 수준은 도구가 아니라 두 도구의 설정입니다. 스냅샷 선을 언제 놓을지, 락을 어디까지 걸지를 정합니다. 다음에는 이 row 가 실제로 어디에 저장되어 있는지 보겠습니다.",
        enter(s) {
          dimIds(s, LEFT_BRANCH_IDS, 1);
          card(s, "c20-knob", { ...KNOB, text: "격리 수준", sub: "스냅샷 선 위치와 락 범위를 정한다", size: 20, subSize: 14, r: 14 }, { dur: 0.4 });
          s.box("c20-knobDial", { x: KNOB.x + 22, y: KNOB_MID_Y - 22, w: 44, h: 44, r: 22, fill: COLOR.white, stroke: COLOR.ink, lw: 2, z: 8 }, { dur: 0.4 });
          s.line("c20-knobHand", { x: KNOB.x + 44, y: KNOB_MID_Y, x2: KNOB.x + 54, y2: KNOB_MID_Y - 14, stroke: COLOR.ink, lw: 3, z: 9 }, { dur: 0.4 });
          const leftPath = elbow([KNOB.x, KNOB_MID_Y], [TOOL_LEFT.x + TOOL_LEFT.w / 2, TOOL_LEFT.y + TOOL_LEFT.h], "hv");
          const rightPath = elbow([KNOB.x + KNOB.w, KNOB_MID_Y], [TOOL_RIGHT.x + TOOL_RIGHT.w / 2, TOOL_RIGHT.y + TOOL_RIGHT.h], "hv");
          growWire(s, "c20-wireKnobL", leftPath, { color: COLOR.faint, head: true }, { delay: 0.3 });
          growWire(s, "c20-wireKnobR", rightPath, { color: COLOR.faint, head: true }, { delay: 0.3 });
          pill(s, "c20-knobTagL", { x: 330, y: KNOB_MID_Y - 14, text: "스냅샷 선 위치", mono: false, size: 14, fill: COLOR.gapSoft, color: COLOR.accentInk, elevation: 0 }, { delay: 0.9 });
          pill(s, "c20-knobTagR", { x: 1160, y: KNOB_MID_Y - 14, text: "락 범위", mono: false, size: 14, fill: COLOR.lockSoft, color: COLOR.lockInk, elevation: 0 }, { delay: 0.9 });
          send(s, leftPath, { text: "스냅샷 선", mono: false, at: 0.5, fill: COLOR.gapSoft, color: COLOR.accentInk });
          send(s, rightPath, { text: "락", mono: false, at: 0.5, fill: COLOR.lockSoft, color: COLOR.lockInk });
          buildRowCard(s);
        },
      },
    ],
  });
})();

export default {};
</script>
