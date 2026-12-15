---
title: InnoDB 락 5 - 데드락
createdAt: 2026-12-05
category: Backend
description: 락 순서가 엇갈려 생기는 데드락과 기록 읽는 법, 롤백과 재시도, 같은 순서로 잠그는 해결까지 정리합니다
comment: true
head:
    - - meta
      - name: keywords
        content: InnoDB, 데드락, 1213, 락 순서, 재시도
---

<script setup>
import Ch43OppositeLockOrder from "./Ch43OppositeLockOrder.vue";
import Ch44WaitForEachOther from "./Ch44WaitForEachOther.vue";
import Ch45ReadDeadlockLog from "./Ch45ReadDeadlockLog.vue";
import Ch46DeadlockVictim from "./Ch46DeadlockVictim.vue";
import Ch47RetryOn1213 from "./Ch47RetryOn1213.vue";
import Ch48SameLockOrder from "./Ch48SameLockOrder.vue";
import Ch49RerunWithoutError from "./Ch49RerunWithoutError.vue";
import Ch50ChainFromLeaf from "./Ch50ChainFromLeaf.vue";
import Ch51FiveChecklist from "./Ch51FiveChecklist.vue";
import Ch52ThreeSentences from "./Ch52ThreeSentences.vue";
</script>

<Ch43OppositeLockOrder />

<Ch44WaitForEachOther />

<Ch45ReadDeadlockLog />

<Ch46DeadlockVictim />

<Ch47RetryOn1213 />

<Ch48SameLockOrder />

<Ch49RerunWithoutError />

<Ch50ChainFromLeaf />

<Ch51FiveChecklist />

<Ch52ThreeSentences />
