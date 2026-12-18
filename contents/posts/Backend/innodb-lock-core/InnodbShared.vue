<script lang="ts">
// @ts-nocheck
/**
 * 락 / MVCC 장면 공용 도구입니다. 색, 카드, 연결선, 트리와 SQL 블록처럼 장 여러 개가 같이 쓰는 그림 부품을 모았습니다.
 * 무대는 1600x900 이고 그림은 AREA 안에 그립니다. 연결선은 가로와 세로 선분만 써서 90도로 꺾습니다.
 */
/**
 * lock-mvcc-deck 공용 도구입니다. build.mjs 가 engine.js 다음에 이 파일, 그 다음 parts/*.js 를 한 스크립트로 이어 붙입니다.
 * 각 part 파일은 defineChapter / defineStatement 로 장을 등록하기만 하고, 순서는 파일 이름의 숫자가 정합니다.
 *
 * 무대는 1600x900 입니다. 제목과 눈썹 줄이 위쪽 190px 쯤을, 캡션과 꼬리말이 아래쪽 100px 쯤을 씁니다. 그림은 AREA 안에 그립니다.
 * 모든 연결선은 가로와 세로 선분으로만 그리고 90도로 꺾습니다(elbow, wire). 곡선과 사선을 쓰지 않습니다.
 * 키 한 번은 step 하나이고, 장 하나는 step 여러 개입니다. step.enter(s, index) 는 이 키에서 일어나는 변화만 씁니다.
 * 앞 키에서 만든 도형은 그대로 남아 있고, 앞으로 가기와 뒤로 가기는 엔진이 enter 를 처음부터 즉시 모드로 다시 실행합니다.
 * 그래서 enter 는 같은 id 로 upsert 하는 식으로 써야 하고, 타이머 상태를 바깥 변수에 쌓으면 안 됩니다.
 */
const COLOR = {
  ink: "#202020", body: "#424242", muted: "#6e6f6f", faint: "#8d8d8d", line: "#d4d4d4", hairline: "#e8e8e8",
  skeleton: "#f0f0f0", white: "#ffffff", accent: "#00bcff", accentInk: "#0369a1", dark: "#262626", subOnDark: "#b0b0b0",
  lock: "#ff8904", lockInk: "#b45309", gap: "#00bcff", gapSoft: "#e0f5ff", lockSoft: "#fff1e0",
  ok: "#00c950", bad: "#fb2c36", badSoft: "#ffe4e6",
};
const AREA = { x: 80, y: 205, w: 1440, h: 590 };
const DIM = 0.4;
const DECK_STEPS = [];

/**
 * 장 하나를 등록합니다. steps 의 첫 원소가 장의 첫 키입니다.
 * keep 에 id 패턴("rowBox", "tree-*")을 주면 앞 장에서 그 도형을 지우지 않고 이어받습니다. 나머지는 첫 키에서 사라집니다.
 * step: { enter(s, index), caption?, sub?, note }
 */
const CHAPTER_KEEP = {};
function defineChapter({ n, eyebrow, title, keep = [], steps }) {
  CHAPTER_KEEP[n] = keep;
  steps.forEach((step, index) => {
    DECK_STEPS.push({
      chapter: n,
      ...(index === 0 ? { title, eyebrow } : {}),
      caption: step.caption,
      sub: step.sub,
      note: step.note,
      enter(s) {
        if (index === 0) s.clear(keep, { dur: 0.35 });
        step.enter(s, index);
      },
    });
  });
}

/** 표지와 마무리처럼 글자만 있는 장입니다. 앞 장의 그림은 모두 지웁니다. */
function defineStatement({ n, eyebrow, title, sub, note }) {
  CHAPTER_KEEP[n] = [];
  DECK_STEPS.push({ kind: "statement", chapter: n, eyebrow, title, sub, note, enter(s) { s.clear([], { dur: 0.2 }); } });
}

function buildSteps() {
  return DECK_STEPS;
}

/* ---------- 글자 폭 ---------- */

const isHangul = (character) => /[가-힣ㄱ-ㅎㅏ-ㅣ]/.test(character);

/** 캔버스에 그리기 전에 알약과 카드 폭을 정할 때 쓰는 근사값입니다. */
function textWidth(text, size, { mono = false } = {}) {
  return Array.from(String(text)).reduce((total, character) => {
    if (isHangul(character)) return total + size * 1.0;
    if (mono) return total + size * 0.6;
    return total + size * (character === " " ? 0.3 : 0.57);
  }, 0);
}

/* ---------- 도형 ---------- */

/** 흰 카드. 기본은 elevation 1, 반지름 12. text 는 굵은 제목, sub 는 회색 보조 글자입니다. */
function card(s, id, { x, y, w, h, text = "", sub = "", r = 12, fill = COLOR.white, elevation = 1, size = 17, subSize = 13, color = COLOR.ink, z = 5, ...rest }, options) {
  return s.box(id, { x, y, w, h, r, fill, elevation, text, sub, size, subSize, color, subColor: COLOR.muted, z, ...rest }, options);
}

/** 알약. 폭은 글자에서 계산합니다. x, y 는 왼쪽 위 모서리입니다. */
function pill(s, id, { x, y, text, h = 28, size = 14, mono = true, fill = COLOR.white, color = COLOR.ink, elevation = 1, padX = 14, w, z = 8, ...rest }, options) {
  const width = w ?? textWidth(text, size, { mono }) + padX * 2;
  return s.box(id, { x, y, w: width, h, r: 999, fill, elevation, text, size, mono, weight: 500, color, z, ...rest }, options);
}

/** 가운데 기준 글자. x, y 가 글자의 중심입니다. */
function label(s, id, { x, y, text, size = 15, color = COLOR.ink, mono = false, weight = 600, align = "center", z = 9, ...rest }, options) {
  return s.text(id, { x, y, text, size, color, mono, weight, align, z, ...rest }, options);
}

/** 회색 스켈레톤 막대입니다. 내용 자리를 비워 둘 때 씁니다. */
function skeleton(s, id, { x, y, w, h = 10, fill = COLOR.skeleton, z = 4 }, options) {
  return s.box(id, { x, y, w, h, r: h / 2, fill, z }, options);
}

/** 자물쇠. x, y 는 중심, size 는 전체 높이, text 는 잠그는 순서 번호입니다. */
function lockIcon(s, id, { x, y, size = 26, color = COLOR.lock, text = "", open = false, z = 30 }, options) {
  return s.box(id, { kind: "lock", x, y, w: 0, h: 0, size, fill: color, text, open, z }, options);
}

/* ---------- 직각선 ---------- */

/**
 * 두 점을 가로와 세로 선분으로만 잇는 점 배열을 만듭니다.
 * mode "hv": 가로로 갔다가 세로로, "vh": 세로로 갔다가 가로로, "hvh": 가로 세로 가로(가운데 x 는 mid), "vhv": 세로 가로 세로(가운데 y 는 mid).
 */
function elbow(from, to, mode = "hvh", mid) {
  if (mode === "hv") return [from, [to[0], from[1]], to];
  if (mode === "vh") return [from, [from[0], to[1]], to];
  if (mode === "vhv") {
    const middleY = mid ?? (from[1] + to[1]) / 2;
    return [from, [from[0], middleY], [to[0], middleY], to];
  }
  const middleX = mid ?? (from[0] + to[0]) / 2;
  return [from, [middleX, from[1]], [middleX, to[1]], to];
}

/**
 * 꺾임선 하나. 곧바로 보이게 둡니다(reveal 1). options 에 noFade: false 를 주면 서서히 나타납니다.
 * 같은 도형의 같은 속성(alpha, reveal)을 만들 때 준 값과 다른 값으로 s.tween 하지 마세요. 만들 때 걸린 트윈이 나중에 값을 되돌립니다.
 * 처음부터 다른 값에서 시작하려면 만든 직후 sprite.reveal = 0 처럼 직접 놓습니다(growWire 가 그렇게 합니다).
 */
function wire(s, id, points, { color = COLOR.line, lw = 2, dash = null, head = false, z = 2, alpha = 1, reveal = 1 } = {}, options) {
  return s.line(id, { kind: "poly", pts: points, stroke: color, lw, dash, head, z, alpha, reveal }, { noFade: true, ...options });
}

/** 꺾임선이 처음 점에서 끝 점으로 그려지며 자랍니다. 새 id 일 때 씁니다. */
function growWire(s, id, points, style = {}, { delay = 0, dur = 0.7 } = {}) {
  const sprite = wire(s, id, points, style, { delay, dur, ease: "settle" });
  if (!s.instant) sprite.reveal = 0;
  return sprite;
}

/** 꺾임선 위로 조각 하나를 보냅니다. 도착 시각을 돌려줍니다. 길이에 비례해 시간이 걸립니다. */
function send(s, points, { text = "", at = 0, speed = 520, minDur = 0.3, fill, color, mono = true, size, onArrive, z } = {}) {
  const dur = Math.max(minDur, s.pathLength(points) / speed);
  return s.chip({ path: points, at, dur, text, fill, color, mono, size: size ?? 16, onArrive, z: z ?? 40, ease: "linear" });
}

/* ---------- B+Tree ---------- */

/**
 * B+Tree 를 그립니다. levels[0] 이 루트이고 마지막이 리프입니다. 노드는 { id, keys: ["3", "5"], children: [자식 id] } 입니다.
 * 부모는 수직으로 내려와 가로로 갈라지는 직각 연결선으로 자식과 이어지고, 리프끼리는 가로 연결선으로 이어집니다.
 * 반환값의 nodes[id] = { x, y, w, h, cx, cy, cells: [{ x, y, w, h, cx, cy, key }] } 로 자물쇠나 조각을 놓을 자리를 찾습니다.
 * 도형 id 는 `${prefix}-${nodeId}`(카드), `${prefix}-${nodeId}-k${i}`(키 글자), `${prefix}-e-${부모}-${자식}`(연결선), `${prefix}-l-${왼쪽 리프}-${오른쪽 리프}`(리프 연결) 입니다.
 */
function drawTree(s, prefix, { x, y, w, levels, nodeH = 40, levelGap = 92, cellW = 54, leafGap = 24, pad = 8, z = 6, delay = 0, dur = 0.5 }) {
  const nodes = {};
  const widthOf = (node) => node.keys.length * cellW + pad * 2;
  const leaves = levels[levels.length - 1];
  const leavesWidth = leaves.reduce((total, node) => total + widthOf(node), 0);
  const gap = leaves.length > 1 ? Math.max(leafGap, (w - leavesWidth) / (leaves.length - 1)) : 0;
  const usedWidth = leavesWidth + gap * (leaves.length - 1);
  let cursorX = x + (w - usedWidth) / 2;

  leaves.forEach((node) => {
    nodes[node.id] = { x: cursorX, y: y + (levels.length - 1) * levelGap, w: widthOf(node), h: nodeH, node };
    cursorX += widthOf(node) + gap;
  });
  for (let levelIndex = levels.length - 2; levelIndex >= 0; levelIndex--) {
    levels[levelIndex].forEach((node) => {
      const childBoxes = node.children.map((childId) => nodes[childId]);
      const left = Math.min(...childBoxes.map((box) => box.x));
      const right = Math.max(...childBoxes.map((box) => box.x + box.w));
      const nodeWidth = widthOf(node);
      nodes[node.id] = { x: (left + right) / 2 - nodeWidth / 2, y: y + levelIndex * levelGap, w: nodeWidth, h: nodeH, node };
    });
  }

  const edgeIds = [];
  const linkIds = [];
  Object.entries(nodes).forEach(([nodeId, box]) => {
    box.cx = box.x + box.w / 2;
    box.cy = box.y + box.h / 2;
    box.cells = box.node.keys.map((key, index) => {
      const cellX = box.x + pad + index * cellW;
      return { x: cellX, y: box.y, w: cellW, h: box.h, cx: cellX + cellW / 2, cy: box.cy, key };
    });
  });

  levels.forEach((level, levelIndex) => {
    level.forEach((node, nodeIndex) => {
      const box = nodes[node.id];
      const appearDelay = delay + (levels.length - 1 - levelIndex) * 0.12 + nodeIndex * 0.05;
      card(s, `${prefix}-${node.id}`, { x: box.x, y: box.y, w: box.w, h: box.h, r: 8, z }, { delay: appearDelay, dur });
      box.cells.forEach((cell, cellIndex) => {
        label(s, `${prefix}-${node.id}-k${cellIndex}`, { x: cell.cx, y: cell.cy, text: cell.key, size: 15, mono: true, z: z + 1 }, { delay: appearDelay, dur });
        if (cellIndex > 0) s.line(`${prefix}-${node.id}-d${cellIndex}`, { x: cell.x, y: cell.y + 8, x2: cell.x, y2: cell.y + cell.h - 8, stroke: COLOR.hairline, lw: 1, z: z + 1 }, { delay: appearDelay, dur });
      });
      (node.children || []).forEach((childId) => {
        const child = nodes[childId];
        const edgeId = `${prefix}-e-${node.id}-${childId}`;
        const points = elbow([box.cx, box.y + box.h], [child.cx, child.y], "vhv", box.y + box.h + (levelGap - nodeH) / 2);
        wire(s, edgeId, points, { color: COLOR.line, lw: 2, z: z - 2 }, { delay: appearDelay, dur, noFade: false });
        edgeIds.push(edgeId);
      });
    });
  });
  leaves.slice(1).forEach((node, index) => {
    const left = nodes[leaves[index].id];
    const right = nodes[node.id];
    const linkId = `${prefix}-l-${leaves[index].id}-${node.id}`;
    wire(s, linkId, [[left.x + left.w, left.cy], [right.x, right.cy]], { color: COLOR.faint, lw: 2, head: true, z: z - 2 }, { delay: delay + 0.3, dur, noFade: false });
    linkIds.push(linkId);
  });

  return { nodes, edgeIds, linkIds, leafIds: leaves.map((node) => node.id), prefix };
}

/** 트리의 특정 노드 키 칸 중심을 돌려줍니다. */
function treeCell(layout, nodeId, cellIndex = 0) {
  return layout.nodes[nodeId].cells[cellIndex];
}

/* ---------- 버전 체인 ---------- */

/**
 * row 의 버전 한 개를 나타내는 카드입니다. 값은 크게, 만든 트랜잭션 번호는 보조 글자로 씁니다.
 * 커밋 전(committed: false)은 점선 테두리와 회색 바탕, 커밋 후는 실선 카드입니다.
 */
function versionCard(s, id, { x, y, w = 250, h = 58, value, txn, committed = true, z = 6 }, options) {
  return s.box(id, {
    x, y, w, h, r: 12, text: String(value), sub: `트랜잭션 ${txn}${committed ? " · 커밋됨" : " · 커밋 전"}`, size: 24, subSize: 13, mono: true,
    fill: committed ? COLOR.white : COLOR.skeleton, elevation: committed ? 1 : 0,
    stroke: committed ? null : COLOR.faint, lw: 1.5, dash: committed ? null : [5, 4], color: COLOR.ink, subColor: COLOR.muted, z,
  }, options);
}

/** 위 버전 카드에서 아래(이전) 버전 카드로 가는 직각 포인터입니다. 카드 오른쪽에서 나가 아래로 내려가 아래 카드 오른쪽으로 들어갑니다. */
function chainPointer(s, id, upper, lower, { out = 34, color = COLOR.faint } = {}, options) {
  const start = [upper.x + upper.w, upper.y + upper.h / 2];
  const end = [lower.x + lower.w, lower.y + lower.h / 2];
  return wire(s, id, [start, [start[0] + out, start[1]], [start[0] + out, end[1]], end], { color, lw: 2, head: true, z: 3 }, options);
}

/* ---------- SQL 구문 강조 ---------- */

const SQL_COLOR = { text: "#e5e5e5", keyword: "#7dd3fc", string: "#fcd34d", number: "#fda4af", comment: "#8d8d8d", name: "#c4b5fd" };
const SQL_KEYWORDS = "SELECT|FROM|WHERE|AND|OR|IN|FOR UPDATE|FOR SHARE|SKIP LOCKED|ORDER BY|LIMIT|DELETE|UPDATE|SET|INSERT INTO|VALUES|BEGIN|COMMIT|ROLLBACK|NOW|INTERVAL|MINUTE|NULL|ASC|DESC|AS|SHOW ENGINE INNODB STATUS|EXPLAIN";

/** SQL 문자열을 줄마다 [글자, 색] 배열로 바꿉니다. 키워드, 문자열, 숫자, 주석, 식별자를 색으로 나눕니다. */
function highlightSql(source) {
  const pattern = new RegExp(`(--.*$)|('[^']*')|(\\b\\d+\\b)|(\\b(?:${SQL_KEYWORDS})\\b)|([A-Za-z_][A-Za-z0-9_]*)|(\\s+|.)`, "gi");
  return source.split("\n").map((line) => {
    const tokens = [];
    for (const match of line.matchAll(pattern)) {
      const [text, comment, string, number, keyword, name] = match;
      if (comment) tokens.push([text, SQL_COLOR.comment]);
      else if (string) tokens.push([text, SQL_COLOR.string]);
      else if (number) tokens.push([text, SQL_COLOR.number]);
      else if (keyword) tokens.push([text, SQL_COLOR.keyword]);
      else if (name) tokens.push([text, /^(token|job|stock|orders|stock_reservation)$/i.test(text) ? SQL_COLOR.name : SQL_COLOR.text]);
      else tokens.push([text, SQL_COLOR.text]);
    }
    return tokens;
  });
}

/** 어두운 카드 위 구문 강조 코드 블록. 높이는 줄 수로 계산합니다. hl 에 줄 번호 배열을 주면 나머지를 흐리게 합니다. */
function sqlBlock(s, id, { x, y, w, source, size = 20, hl = null, z = 8, pad = 18 }, options) {
  const lines = highlightSql(source);
  const h = Math.round(lines.length * size * 1.55 + pad * 2);
  return s.box(id, { kind: "code", x, y, w, h, r: 12, fill: COLOR.dark, elevation: 1, lines, size, hl, pad, z }, options);
}

/* ---------- 버전 체인 배치와 스냅샷 선 ---------- */

/** 체인에서 index 번째 버전 카드 자리입니다. 0 이 맨 위(가장 최근 버전)이고 아래로 pitch 만큼 내려갑니다. */
function chainSlot(index, { x = 600, y = 250, w = 250, h = 58, pitch = 96 } = {}) {
  return { x, y: y + index * pitch, w, h };
}

/**
 * 체인을 가로로 가르는 점선입니다. 선 위쪽(최근)은 안 보이고 아래쪽에서 가장 새로 커밋된 버전이 보입니다.
 * x, y 는 왼쪽 끝이고 w 는 길이입니다. id 로 선을, `${id}-tag` 로 오른쪽 끝 이름표를 만듭니다. 움직일 때는 moveSnapshotLine 을 씁니다.
 */
function snapshotLine(s, id, { x, y, w = 560, text = "스냅샷 선" }, options) {
  s.line(id, { x, y, x2: x + w, y2: y, stroke: COLOR.accent, lw: 2.5, dash: [9, 6], z: 12 }, options);
  pill(s, `${id}-tag`, { x: x + w + 10, y: y - 14, text, mono: false, size: 13, h: 28, fill: COLOR.gapSoft, color: COLOR.accentInk, elevation: 0, z: 13 }, options);
}

function moveSnapshotLine(s, id, y, options) {
  s.tween(s.get(id), { y, y2: y }, { dur: 0.8, ...options });
  s.tween(s.get(`${id}-tag`), { y: y - 14 }, { dur: 0.8, ...options });
}

/** 트랜잭션이 지금 보고 있는 버전 카드 옆에 붙이는 이름표입니다. 카드 왼쪽에 놓습니다. */
function readerMarker(s, id, { x, y, text, fill = COLOR.ink, color = COLOR.white, w }, options) {
  return pill(s, id, { x, y, text, mono: false, size: 13, h: 28, fill, color, elevation: 1, z: 14, w }, options);
}

/* ---------- 기준 화면: 트랜잭션 A, B 와 가운데 row (1~5장, 20장, 21장이 같은 도형 id 를 이어 씁니다) ---------- */

const ROW_SCENE = {
  txA: { x: 120, y: 410, w: 210, h: 100 },
  txB: { x: 1270, y: 410, w: 210, h: 100 },
  row: { x: 620, y: 395, w: 360, h: 150 },
  localA: { x: 120, y: 610, w: 210, h: 84 },
  localB: { x: 1270, y: 610, w: 210, h: 84 },
};
const ROW_ANCHOR = {
  leftLow: [620, 520],
  rightLow: [980, 520],
  leftMid: [620, 450],
  rightMid: [980, 450],
};

function buildBase(s, { title = "재고 row", value = "10", valueSize = 56, nameA = "트랜잭션 A", nameB = "트랜잭션 B" } = {}) {
  card(s, "txA", { ...ROW_SCENE.txA, text: nameA, size: 19 });
  card(s, "txB", { ...ROW_SCENE.txB, text: nameB, size: 19 });
  card(s, "row", { ...ROW_SCENE.row, elevation: 2, r: 16 });
  label(s, "rowTitle", { x: ROW_SCENE.row.x + ROW_SCENE.row.w / 2, y: ROW_SCENE.row.y + 28, text: title, size: 16, color: COLOR.muted });
  label(s, "rowValue", { x: ROW_SCENE.row.x + ROW_SCENE.row.w / 2, y: ROW_SCENE.row.y + 92, text: value, size: valueSize, mono: true });
}

function setRowValue(s, value, size = 56) {
  s.set("rowValue", { text: value, size });
}

function buildLocals(s, { textA = "읽은 값", textB = "읽은 값", subA = "아직 없음", subB = "아직 없음" } = {}) {
  card(s, "localA", { ...ROW_SCENE.localA, text: textA, sub: subA, size: 15, subSize: 22, subColor: COLOR.ink, r: 10, elevation: 0, fill: COLOR.skeleton });
  card(s, "localB", { ...ROW_SCENE.localB, text: textB, sub: subB, size: 15, subSize: 22, subColor: COLOR.ink, r: 10, elevation: 0, fill: COLOR.skeleton });
}

/** row 에서 트랜잭션 쪽 읽은 값 상자로 가는 직각 경로(읽기)와 그 반대(쓰기)입니다. */
function readPath(side) {
  return side === "A"
    ? [ROW_ANCHOR.leftLow, [ROW_SCENE.localA.x + ROW_SCENE.localA.w / 2, ROW_ANCHOR.leftLow[1]], [ROW_SCENE.localA.x + ROW_SCENE.localA.w / 2, ROW_SCENE.localA.y]]
    : [ROW_ANCHOR.rightLow, [ROW_SCENE.localB.x + ROW_SCENE.localB.w / 2, ROW_ANCHOR.rightLow[1]], [ROW_SCENE.localB.x + ROW_SCENE.localB.w / 2, ROW_SCENE.localB.y]];
}
const writePath = (side) => readPath(side).slice().reverse();

/* ---------- token 테이블의 세 인덱스 트리 (21~31장, 36~49장이 같은 도형 id 를 이어 씁니다) ---------- */

/** 장표 7장의 token 테이블 값입니다. id 가 PK, token_key 가 유니크 인덱스, expires_at 이 일반 인덱스입니다. */
const TOKEN_ROWS = [
  { id: 1, key: "k1", expires: 100, memo: "a" },
  { id: 2, key: "k2", expires: 200, memo: "b" },
  { id: 3, key: "k3", expires: 300, memo: "c" },
  { id: 4, key: "k4", expires: 400, memo: "d" },
];
const TOKEN_TREE_FRAME = {
  pk: { x: 80, y: 270, w: 440, name: "PRIMARY", sub: "클러스터드 · row 전체" },
  uk: { x: 580, y: 270, w: 440, name: "uk_token_key", sub: "세컨더리 · 값 + PK" },
  ex: { x: 1080, y: 270, w: 440, name: "idx_expires_at", sub: "세컨더리 · 값 + PK" },
};

/**
 * 5편 데드락 장(43~49장)이 쓰는 orders 테이블입니다. id 가 PK, order_no 가 유니크 인덱스,
 * (status, delivered_at) 이 일반 인덱스이고 D 는 DELIVERED 입니다. 트리 자리는 uk, pk, ex 순서입니다.
 */
const ORDER_ROWS = [
  { id: 1, key: "o1", delivered: 100 },
  { id: 2, key: "o2", delivered: 200 },
  { id: 3, key: "o3", delivered: 300 },
  { id: 4, key: "o4", delivered: 400 },
];
const ORDER_TREE_FRAME = {
  uk: { x: 80, y: 270, w: 440, name: "uk_order_no", sub: "세컨더리 · 값 + PK" },
  pk: { x: 580, y: 270, w: 440, name: "PRIMARY", sub: "클러스터드 · row 전체" },
  ex: { x: 1080, y: 270, w: 440, name: "idx_status_delivered_at", sub: "세컨더리 · D = DELIVERED" },
};

/** 세 트리의 정본 모양입니다. 리프 둘, 루트 하나입니다. 세컨더리 리프 칸은 "값\nPK n" 두 줄입니다. */
function tokenTreeLevels(name, table = "token") {
  const rows = table === "order" ? ORDER_ROWS : TOKEN_ROWS;
  const cellText = (table === "order"
    ? { pk: (row) => `${row.id}`, uk: (row) => `${row.key}\nPK ${row.id}`, ex: (row) => `D·${row.delivered}\nPK ${row.id}` }
    : { pk: (row) => `${row.id}`, uk: (row) => `${row.key}\nPK ${row.id}`, ex: (row) => `${row.expires}\nPK ${row.id}` })[name];
  const rootText = (table === "order" ? { pk: "3", uk: "o3", ex: "D·300" } : { pk: "3", uk: "k3", ex: "300" })[name];
  return [
    [{ id: "root", keys: [rootText], children: ["l0", "l1"] }],
    [
      { id: "l0", keys: rows.slice(0, 2).map(cellText), children: [] },
      { id: "l1", keys: rows.slice(2, 4).map(cellText), children: [] },
    ],
  ];
}

/**
 * token 테이블의 세 트리를 정해진 자리에 그립니다. only 에 ["pk"] 처럼 주면 그 트리만 그립니다.
 * table 에 "order" 를 주면 orders 테이블의 세 트리를 그립니다.
 * 반환값은 { pk, uk, ex } 이고 각 값은 drawTree 의 반환값입니다. 도형 id 는 `pk-root`, `pk-l0`, `pk-l0-k0` 처럼 트리 이름으로 시작합니다.
 * 이름 알약은 `${이름}-name`, 설명 글자는 `${이름}-sub` 입니다.
 */
function drawTokenTrees(s, { only = ["pk", "uk", "ex"], delay = 0, withNames = true, table = "token" } = {}) {
  const layouts = {};
  const frames = table === "order" ? ORDER_TREE_FRAME : TOKEN_TREE_FRAME;
  only.forEach((name, order) => {
    const frame = frames[name];
    const startDelay = delay + order * 0.25;
    layouts[name] = drawTree(s, name, { x: frame.x, y: frame.y + 60, w: frame.w, levels: tokenTreeLevels(name, table), nodeH: 56, levelGap: 110, cellW: 84, delay: startDelay });
    if (withNames) {
      const nameWidth = Math.max(180, Math.ceil(textWidth(frame.name, 14, { mono: true })) + 40);
      pill(s, `${name}-name`, { x: frame.x + frame.w / 2 - nameWidth / 2, y: frame.y, text: frame.name, size: 14, w: nameWidth, h: 30 }, { delay: startDelay });
      label(s, `${name}-sub`, { x: frame.x + frame.w / 2, y: frame.y + 52, text: frame.sub, size: 13, color: COLOR.muted, weight: 500 }, { delay: startDelay });
    }
  });
  return layouts;
}

/** 트리에서 token row 하나(id 1~4)에 해당하는 리프 칸의 자리({ x, y, w, h, cx, cy })를 돌려줍니다. name 은 "pk" | "uk" | "ex" 입니다. */
function tokenEntry(layouts, name, rowId) {
  const index = rowId - 1;
  return layouts[name].nodes[index < 2 ? "l0" : "l1"].cells[index % 2];
}

/** 리프 칸 아래에 자물쇠를 놓습니다(위에는 부모 연결선이 지나갑니다). text 는 잠그는 순서입니다. dy 로 아래 간격을 바꿉니다. */
function lockAt(s, id, cell, { text = "", color = COLOR.lock, size = 26, dy = 26 } = {}, options) {
  return lockIcon(s, id, { x: cell.cx, y: cell.y + cell.h + dy, size, color, text }, options);
}

/* ---------- idx_expires_at 리프 줄: 레코드와 그 사이 구간 (30~38장이 같은 도형 id 를 이어 씁니다) ---------- */

/**
 * 인덱스 리프를 값 순서대로 한 줄로 펴서 레코드와 레코드 사이 구간(gap)을 함께 그립니다.
 * 왼쪽부터 infimum, 구간 0, 레코드 1, 구간 1, 레코드 2, ..., 레코드 n, 구간 n, supremum 순서입니다. 구간 i 는 레코드 i 앞쪽 구간이고 마지막 구간은 마지막 레코드와 supremum 사이입니다.
 * 도형 id: `${prefix}-inf`, `${prefix}-sup`, `${prefix}-g${i}`(i = 0..n), `${prefix}-r${i}`(i = 1..n). 레코드는 흰 카드(값 글자), 구간은 점선 테두리 빈 상자입니다.
 * 반환값: { records: [{ id, value, x, y, w, h, cx, cy }], gaps: [...], inf, sup }. 구간에 색을 칠할 때는 s.set(`${prefix}-g1`, { fill: COLOR.gapSoft, stroke: COLOR.gap }) 처럼 합니다.
 */
function leafLine(s, prefix, { values = [100, 200, 300, 400], y = 420, h = 64, delay = 0, dur = 0.5 } = {}) {
  const recordWidth = 120;
  const gapWidth = 136;
  const infimumWidth = 96;
  const supremumWidth = 110;
  const space = 6;
  const count = values.length;
  const totalWidth = infimumWidth + supremumWidth + (count + 1) * gapWidth + count * recordWidth + (2 * count + 2) * space;
  let cursorX = AREA.x + (AREA.w - totalWidth) / 2;
  const result = { records: [], gaps: [], inf: null, sup: null };
  const place = (id, width, style, options = {}) => {
    const box = { id, x: cursorX, y, w: width, h, cx: cursorX + width / 2, cy: y + h / 2 };
    s.box(id, { x: box.x, y, w: width, h, ...style }, { delay, dur, ...options });
    cursorX += width + space;
    return box;
  };

  result.inf = place(`${prefix}-inf`, infimumWidth, { r: 999, fill: COLOR.skeleton, text: "infimum", size: 13, mono: true, weight: 500, color: COLOR.muted, z: 5 });
  for (let index = 0; index <= count; index++) {
    const gap = place(`${prefix}-g${index}`, gapWidth, { r: 12, fill: null, stroke: COLOR.faint, lw: 1.2, dash: [5, 5], z: 4 });
    result.gaps.push(gap);
    if (index < count) {
      const record = place(`${prefix}-r${index + 1}`, recordWidth, { r: 12, fill: COLOR.white, elevation: 1, text: String(values[index]), size: 22, mono: true, color: COLOR.ink, z: 6 });
      result.records.push({ ...record, value: values[index] });
    }
  }
  result.sup = place(`${prefix}-sup`, supremumWidth, { r: 999, fill: COLOR.skeleton, text: "supremum", size: 13, mono: true, weight: 500, color: COLOR.muted, z: 5 });
  return result;
}

export { COLOR, AREA, DIM, DECK_STEPS, defineChapter, defineStatement, buildSteps, isHangul, textWidth, card, pill, label, skeleton, lockIcon, elbow, wire, growWire, send, drawTree, treeCell, versionCard, chainPointer, SQL_COLOR, SQL_KEYWORDS, highlightSql, sqlBlock, chainSlot, snapshotLine, moveSnapshotLine, readerMarker, ROW_SCENE, ROW_ANCHOR, buildBase, setRowValue, buildLocals, readPath, writePath, TOKEN_ROWS, TOKEN_TREE_FRAME, tokenTreeLevels, drawTokenTrees, tokenEntry, lockAt, leafLine, CHAPTER_KEEP };

export default {};
</script>
