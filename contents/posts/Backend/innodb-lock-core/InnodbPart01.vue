<script lang="ts">
// @ts-nocheck
/** 시작과 파트 1: 락은 왜 필요한가 (1~5장) */
import { COLOR, AREA, DIM, DECK_STEPS, defineChapter, defineStatement, buildSteps, isHangul, textWidth, card, pill, label, skeleton, lockIcon, elbow, wire, growWire, send, drawTree, treeCell, versionCard, chainPointer, SQL_COLOR, SQL_KEYWORDS, highlightSql, sqlBlock, chainSlot, snapshotLine, moveSnapshotLine, readerMarker, ROW_SCENE, ROW_ANCHOR, buildBase, setRowValue, buildLocals, readPath, writePath, TOKEN_ROWS, TOKEN_TREE_FRAME, tokenTreeLevels, drawTokenTrees, tokenEntry, lockAt, leafLine, CHAPTER_KEEP } from "./InnodbShared.vue";


defineStatement({
  n: 1,
  eyebrow: "InnoDB 락",
  title: '락을 알기 전에<br><span class="blue">버전 체인</span>과 <span class="blue">인덱스 트리</span>를 먼저 본다',
  sub: "MVCC, B+Tree, 인덱스 레코드에 거는 락, 그리고 데드락까지 이어서 봅니다",
  note: "안녕하세요. 오늘은 FOR UPDATE 를 더 정확히 쓰려고, 그 아래에 있는 버전과 인덱스부터 보겠습니다. 읽는 쪽과 쓰는 쪽의 충돌은 버전으로, 쓰는 쪽끼리의 충돌은 락으로 풉니다. 그 락이 row 가 아니라 인덱스 레코드에 걸린다는 것까지 오늘의 목표입니다.",
});

defineChapter({
  n: 2,
  eyebrow: "오늘의 지도",
  title: "두 트랜잭션이 같은 row 를 건드리면 충돌은 두 종류다",
  steps: [
    {
      caption: "오늘은 이 한 개의 row 를 열어 보는 이야기입니다",
      note: "두 트랜잭션이 같은 재고 row 를 건드리는 장면에서 시작합니다. 오늘은 이 row 를 열어서 안쪽 구조를 보고, 그 위에서 락이 어디에 걸리는지를 따라갑니다.",
      enter(s) {
        buildBase(s);
        const order = ["락이 필요한 이유", "MVCC", "격리 수준", "락", "인덱스 트리", "락의 이름", "데드락"];
        order.forEach((name, index) => pill(s, `plan${index}`, { x: 190 + index * 178, y: 725, text: name, mono: false, size: 14, w: 160 }, { delay: 0.4 + index * 0.06 }));
      },
    },
    {
      caption: "A 가 row 를 읽는다",
      note: "트랜잭션 A 가 재고를 읽습니다.",
      enter(s) {
        growWire(s, "wireA", [[ROW_SCENE.txA.x + ROW_SCENE.txA.w, 450], [ROW_ANCHOR.leftMid[0], 450]], { color: COLOR.faint, head: true });
        pill(s, "tagA", { x: 420, y: 408, text: "읽기", mono: false, size: 14 }, { delay: 0.5 });
        send(s, [[ROW_SCENE.txA.x + ROW_SCENE.txA.w, 450], [ROW_ANCHOR.leftMid[0], 450]], { at: 0.3, speed: 420 });
      },
    },
    {
      caption: "B 가 같은 row 를 쓴다: 읽기와 쓰기가 부딪힌다",
      note: "그런데 B 가 같은 row 를 바꾸려 하면, 읽는 쪽에게 어떤 값을 보여 줄지가 문제가 됩니다. 읽기와 쓰기의 충돌입니다.",
      enter(s) {
        growWire(s, "wireB", [[ROW_SCENE.txB.x, 450], [ROW_ANCHOR.rightMid[0], 450]], { color: COLOR.faint, head: true });
        pill(s, "tagB", { x: 1085, y: 408, text: "쓰기", mono: false, size: 14 }, { delay: 0.5 });
        send(s, [[ROW_SCENE.txB.x, 450], [ROW_ANCHOR.rightMid[0], 450]], { at: 0.3, speed: 420 });
        pill(s, "conflict", { x: 690, y: 330, text: "읽기 · 쓰기 충돌", mono: false, size: 15, h: 32, fill: COLOR.lockSoft, color: COLOR.lockInk, elevation: 0, w: 190 }, { delay: 1.0 });
      },
    },
    {
      caption: "A 도 쓰면 쓰기와 쓰기가 부딪힌다",
      note: "A 도 쓰기를 하면 이번에는 쓰는 쪽끼리 부딪힙니다. 값이 틀어지는 문제입니다. 오늘은 이 두 충돌이 각각 무엇으로 풀리는지 봅니다.",
      enter(s) {
        s.set("tagA", { text: "쓰기" });
        s.set("conflict", { text: "쓰기 · 쓰기 충돌" });
        s.tween(s.get("conflict"), { fill: COLOR.badSoft, color: COLOR.bad }, { dur: 0.5 });
        send(s, [[ROW_SCENE.txA.x + ROW_SCENE.txA.w, 450], [ROW_ANCHOR.leftMid[0], 450]], { at: 0.3, speed: 420 });
      },
    },
  ],
});

defineChapter({
  n: 3,
  eyebrow: "락은 왜 필요한가",
  title: "둘 다 10 을 읽고 각자 9 를 쓰면 차감 하나가 사라진다",
  keep: ["txA", "txB", "row", "rowTitle", "rowValue"],
  steps: [
    {
      caption: "재고는 10, 두 요청이 동시에 하나씩 차감한다",
      note: "재고가 10개 있고, 주문이 들어오면 하나씩 뺍니다. 트랜잭션 A 와 B 가 동시에 하나씩 차감하려고 합니다.",
      enter(s) {
        setRowValue(s, "10");
        buildLocals(s);
      },
    },
    {
      caption: "A 가 10 을 읽는다",
      note: "A 가 재고 10 을 읽습니다.",
      enter(s) {
        send(s, readPath("A"), { text: "10", at: 0.1, onArrive: () => s.set("localA", { sub: "10" }) });
      },
    },
    {
      caption: "B 도 10 을 읽는다",
      note: "A 가 쓰기 전에 B 도 같은 10 을 읽었습니다.",
      enter(s) {
        send(s, readPath("B"), { text: "10", at: 0.1, onArrive: () => s.set("localB", { sub: "10" }) });
      },
    },
    {
      caption: "A 가 10 - 1 = 9 를 계산해 쓴다",
      note: "A 가 애플리케이션에서 1 을 빼서 9 를 씁니다.",
      enter(s) {
        s.set("localA", { sub: "10 - 1 = 9" });
        send(s, writePath("A"), { text: "9", at: 0.3, onArrive: () => setRowValue(s, "9") });
      },
    },
    {
      caption: "B 도 9 를 써서 row 는 9 로 남는다. 8 이어야 한다",
      note: "그런데 B 도 자기가 읽은 10 에서 계산한 9 를 씁니다. 두 개가 팔렸는데 재고는 9 입니다. 차감 한 번이 사라졌습니다. 이걸 갱신 분실, Lost Update 라고 합니다.",
      enter(s) {
        s.set("localB", { sub: "10 - 1 = 9" });
        send(s, writePath("B"), { text: "9", at: 0.3, onArrive: () => setRowValue(s, "9") });
        pill(s, "expected", { x: 690, y: 565, text: "8 이어야 한다", mono: false, size: 15, h: 32, fill: COLOR.white, color: COLOR.muted, elevation: 0, stroke: COLOR.faint, dash: [4, 4], lw: 1.2, w: 180 }, { delay: 1.0 });
        pill(s, "lost", { x: 668, y: 612, text: "차감 1건이 사라짐", mono: false, size: 15, h: 32, fill: COLOR.badSoft, color: COLOR.bad, elevation: 0, w: 224 }, { delay: 1.3 });
      },
    },
  ],
});

defineChapter({
  n: 4,
  eyebrow: "락은 왜 필요한가",
  title: "주문 취소와 결제 완료 콜백도 같은 모양이다",
  keep: ["txA", "txB", "row", "rowTitle", "rowValue", "localA", "localB"],
  steps: [
    {
      caption: "이번에는 주문 row 의 상태 값이다",
      note: "재고가 아니어도 읽고 판단해서 쓰는 곳이면 같은 일이 생깁니다. 주문 상태로 바꿔 보겠습니다.",
      enter(s) {
        s.set("txA", { text: "결제 완료 콜백" });
        s.set("txB", { text: "취소 요청" });
        s.set("rowTitle", { text: "주문 row 의 status" });
        setRowValue(s, "PENDING", 38);
        s.set("localA", { sub: "아직 없음" });
        s.set("localB", { sub: "아직 없음" });
        s.set("expected", { alpha: 0 });
        s.set("lost", { alpha: 0 });
        s.hide("expected");
        s.hide("lost");
      },
    },
    {
      caption: "두 요청이 둘 다 PENDING 을 읽는다",
      note: "결제 완료 콜백과 취소 요청이 둘 다 PENDING 을 읽고, 각자 상태를 바꿔도 되는지 판단합니다.",
      enter(s) {
        send(s, readPath("A"), { text: "PENDING", at: 0.1, onArrive: () => s.set("localA", { sub: "PENDING" }) });
        send(s, readPath("B"), { text: "PENDING", at: 0.3, onArrive: () => s.set("localB", { sub: "PENDING" }) });
      },
    },
    {
      caption: "콜백이 PAID 를 쓴다",
      note: "콜백이 PAID 를 씁니다.",
      enter(s) {
        s.set("localA", { sub: "PAID" });
        send(s, writePath("A"), { text: "PAID", at: 0.2, onArrive: () => setRowValue(s, "PAID", 38) });
      },
    },
    {
      caption: "취소가 CANCELED 로 덮어쓴다: 콜백의 변경이 사라진다",
      note: "취소가 CANCELED 를 씁니다. 콜백의 변경은 사라지고, 결제는 됐는데 주문은 취소 상태로 남습니다.",
      enter(s) {
        s.set("localB", { sub: "CANCELED" });
        send(s, writePath("B"), { text: "CANCELED", at: 0.2, onArrive: () => setRowValue(s, "CANCELED", 34) });
        pill(s, "lost2", { x: 650, y: 575, text: "PAID 변경이 사라짐", mono: false, size: 15, h: 32, fill: COLOR.badSoft, color: COLOR.bad, elevation: 0, w: 224 }, { delay: 1.2 });
      },
    },
  ],
});

defineChapter({
  n: 5,
  eyebrow: "락은 왜 필요한가",
  title: "읽기와 쓰기, 쓰기와 쓰기는 서로 다른 문제다",
  steps: [
    {
      caption: "동시에 건드리는 조합은 세 가지다",
      note: "두 트랜잭션이 같은 row 를 건드리는 조합은 읽기와 읽기, 읽기와 쓰기, 쓰기와 쓰기 세 가지입니다.",
      enter(s) {
        const rows = [
          { name: "읽기 · 읽기", sub: "문제 없음" },
          { name: "읽기 · 쓰기", sub: "읽는 쪽에게 어떤 값을 보여 줄까" },
          { name: "쓰기 · 쓰기", sub: "값이 틀어진다" },
        ];
        rows.forEach((row, index) => card(s, `combo${index}`, { x: 140, y: 270 + index * 110, w: 640, h: 84, text: row.name, sub: row.sub, size: 20, subSize: 15 }, { delay: index * 0.12 }));
      },
    },
    {
      caption: "읽기와 쓰기: 읽는 쪽에게 어떤 값을 보여 줄까",
      note: "읽는 쪽과 쓰는 쪽이 부딪히면, 읽는 쪽에게 바뀌기 전 값을 줄지 바뀐 값을 줄지가 문제입니다.",
      enter(s) {
        s.tween(s.get("combo0"), { alpha: DIM }, { dur: 0.4 });
        s.tween(s.get("combo2"), { alpha: DIM }, { dur: 0.4 });
        s.set("combo1", { stroke: COLOR.accent, lw: 2 });
      },
    },
    {
      caption: "쓰기와 쓰기: 값이 틀어진다",
      note: "쓰는 쪽끼리 부딪히면 앞의 3장처럼 값이 틀어집니다.",
      enter(s) {
        s.tween(s.get("combo1"), { alpha: DIM }, { dur: 0.4 });
        s.tween(s.get("combo2"), { alpha: 1 }, { dur: 0.4 });
        s.set("combo1", { stroke: null });
        s.set("combo2", { stroke: COLOR.accent, lw: 2 });
      },
    },
    {
      caption: "앞의 문제는 버전으로, 뒤의 문제는 락으로 푼다",
      note: "앞의 문제는 버전으로, 뒤의 문제는 락으로 풉니다. 먼저 버전부터 보겠습니다.",
      enter(s) {
        s.tween(s.get("combo1"), { alpha: 1 }, { dur: 0.4 });
        s.set("combo1", { stroke: COLOR.accent, lw: 2 });
        card(s, "goalMvcc", { x: 1020, y: 300, w: 400, h: 100, text: "MVCC: 버전을 골라 읽는다", sub: "다음 파트", size: 20, subSize: 14 }, { delay: 0.4 });
        card(s, "goalLock", { x: 1020, y: 482, w: 400, h: 100, text: "락: 쓰는 쪽을 줄 세운다", sub: "그다음 파트", size: 20, subSize: 14 }, { delay: 0.7 });
        growWire(s, "wireMvcc", elbow([780, 422], [1020, 350], "hvh", 900), { color: COLOR.faint, head: true }, { delay: 0.4 });
        growWire(s, "wireLock", elbow([780, 532], [1020, 532], "hvh", 900), { color: COLOR.faint, head: true }, { delay: 0.7 });
      },
    },
  ],
});


export default {};
</script>
