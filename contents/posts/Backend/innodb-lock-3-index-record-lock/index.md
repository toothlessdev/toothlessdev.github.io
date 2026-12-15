---
title: InnoDB 락 3 - B+Tree 와 인덱스 레코드 락
createdAt: 2026-12-05
category: Backend
description: 클러스터드, 세컨더리 인덱스의 B+Tree 구조와 락이 인덱스 레코드에 걸린다는 것, Record, Gap, Next-Key Lock, 범위 조건과 격리 수준별 락 범위를 봅니다
comment: true
head:
    - - meta
      - name: keywords
        content: InnoDB, B+Tree, 클러스터드 인덱스, 세컨더리 인덱스, Record Lock, Gap Lock, Next-Key Lock, data_locks, 인덱스
---

<script setup>
import Ch21RowInTree from "./Ch21RowInTree.vue";
import Ch22TreeDescent from "./Ch22TreeDescent.vue";
import Ch23ClusteredIndexLeaf from "./Ch23ClusteredIndexLeaf.vue";
import Ch24SecondaryIndexLeaf from "./Ch24SecondaryIndexLeaf.vue";
import Ch25SecondaryLookup from "./Ch25SecondaryLookup.vue";
import Ch26WhichTreeToWalk from "./Ch26WhichTreeToWalk.vue";
import Ch27ThreeIndexRecords from "./Ch27ThreeIndexRecords.vue";
import Ch28LocksAlongPath from "./Ch28LocksAlongPath.vue";
import Ch29DataLocksMapping from "./Ch29DataLocksMapping.vue";
import Ch30GapsBetweenRecords from "./Ch30GapsBetweenRecords.vue";
import Ch31MissingValueGap from "./Ch31MissingValueGap.vue";
import Ch32RecordLock from "./Ch32RecordLock.vue";
import Ch33GapLock from "./Ch33GapLock.vue";
import Ch34NextKeyLock from "./Ch34NextKeyLock.vue";
import Ch35LockModeInDataLocks from "./Ch35LockModeInDataLocks.vue";
import Ch36RangeScanBoundary from "./Ch36RangeScanBoundary.vue";
import Ch37ReadCommittedRangeLocks from "./Ch37ReadCommittedRangeLocks.vue";
import Ch38RepeatableReadRangeLocks from "./Ch38RepeatableReadRangeLocks.vue";
import Ch39FullScanLocks from "./Ch39FullScanLocks.vue";
</script>

<Ch21RowInTree />

<Ch22TreeDescent />

<Ch23ClusteredIndexLeaf />

<Ch24SecondaryIndexLeaf />

<Ch25SecondaryLookup />

<Ch26WhichTreeToWalk />

<Ch27ThreeIndexRecords />

<Ch28LocksAlongPath />

<Ch29DataLocksMapping />

<Ch30GapsBetweenRecords />

<Ch31MissingValueGap />

<Ch32RecordLock />

<Ch33GapLock />

<Ch34NextKeyLock />

<Ch35LockModeInDataLocks />

<Ch36RangeScanBoundary />

<Ch37ReadCommittedRangeLocks />

<Ch38RepeatableReadRangeLocks />

<Ch39FullScanLocks />
