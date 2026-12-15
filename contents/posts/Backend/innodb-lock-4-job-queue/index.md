---
title: InnoDB 락 4 - 작업 큐
createdAt: 2026-12-05
category: Backend
description: SKIP LOCKED 로 서버 여러 대가 작업을 나눠 가지는 방법과 lease, 버전 번호로 늦게 온 완료 기록을 거르는 방법을 봅니다
comment: true
head:
    - - meta
      - name: keywords
        content: InnoDB, SKIP LOCKED, 작업 큐, lease, 낙관적 락
---

<script setup>
import Ch40SkipLocked from "./Ch40SkipLocked.vue";
import Ch41LeaseOnRow from "./Ch41LeaseOnRow.vue";
import Ch42VersionFence from "./Ch42VersionFence.vue";
</script>

<Ch40SkipLocked />

<Ch41LeaseOnRow />

<Ch42VersionFence />
