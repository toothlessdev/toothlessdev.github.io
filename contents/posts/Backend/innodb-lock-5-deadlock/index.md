---
title: InnoDB 락과 MVCC 5 - B+Tree 인덱스의 락 순서에 의해 발생하는 데드락
createdAt: 2026-12-19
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

:::info 🎬 InnoDB 락과 MVCC 시리즈

1. [락 vs MVCC, 그리고 둘의 경계를 정하는 격리 수준](../innodb-lock-1-version-chain/index.md)
2. [락을 걸고 읽으면 벌어지는 일 (FOR UPDATE, 공유락과 배타락)](../innodb-lock-2-locking-read/index.md)
3. [B+Tree 와 인덱스 레코드 락](../innodb-lock-3-index-record-lock/index.md)
4. [DB를 활용한 작업 큐와 SKIP LOCKED](../innodb-lock-4-job-queue/index.md)
5. **B+Tree 인덱스의 락 순서에 의해 발생하는 데드락**

:::

[이전 글](../innodb-lock-4-job-queue/index.md)에서는 `SKIP LOCKED` 로 작업 큐를 만들면서 락을 기다리지 않고 건너뛰는 방법을 봤습니다. <br/>
이번 글에서는 락을 **기다리다가 서로 막혀 버리는** 경우, 데드락을 다룹니다.

<br/>

배송이 끝난 주문은 일정 기간이 지나면 **구매확정**이 됩니다.<br/>
`orders` 테이블을 건드리는 경로가 두 개 있다고 해 보겠습니다.

1. **구매확정 배치** : 배송 완료 후 7일이 지난 주문을 찾아 `CONFIRMED` 로 바꿉니다.
2. **반품 신청 API** : 고객이 반품을 신청하면 `order_no` 로 주문을 찾아 `RETURNING` 으로 바꿉니다.

```sql
-- 구매확정 배치
UPDATE orders SET status = 'CONFIRMED'
WHERE status = 'DELIVERED' AND delivered_at < 250;

-- 반품 신청 API
UPDATE orders SET status = 'RETURNING' WHERE order_no = 'o1';
```

7일째 되는 날 고객이 반품 신청을 누르면, 두 경로가 **같은 주문 row** 을 수정합니다 <br/>
`orders` 에는 인덱스가 셋 있습니다.

1. `PRIMARY`
2. 주문번호의 `uk_order_no`
3. `(status, delivered_at)` 의 `idx_status_delivered_at` 입니다.

[3편](../innodb-lock-3-index-record-lock/index.md)에서 본 것처럼 락은 row 가 아니라 **인덱스 레코드**에 걸리고, <br/>
어느 인덱스로 찾느냐에 따라 **잠그는 순서**가 달라집니다.

- **구매확정배치**
    - `idx_status_delivered_at` 에서 시작해 `PRIMARY` 로 내려갑니다
    - `status` 만 바꾸고 `order_no` 는 그대로라서 `uk_order_no` 는 잠그지 않습니다
- **반품 신청 API**
    - `uk_order_no` 에서 시작해 `PRIMARY` 를 잠급니다
    - `status` 도 바꾸므로 마지막에 `idx_status_delivered_at` 레코드까지 잠급니다.

같은 row 의 `PRIMARY` 레코드와 `idx_status_delivered_at` 레코드를 <br/>
한쪽은 `idx_status_delivered_at` 부터, 다른 쪽은 `PRIMARY` 부터 잠그게 됩니다
**이 엇갈림은 격리 수준과 상관없이 생깁니다.**

<Ch43OppositeLockOrder />

## ☠️ 데드락

엇갈리는 두 레코드만 보겠습니다. <br/>
같은 row 의 `PRIMARY` 1번 레코드와 `idx_status_delivered_at` 의 1번 주문 레코드입니다.

<Ch44WaitForEachOther />

1. 배치가 `idx_status_delivered_at` 의 1번 주문 레코드를 잠급니다.
2. 그 사이 API 가 `uk_order_no` 에서 `o1` 을 찾아 `PRIMARY` 의 1번 레코드를 잠급니다.
3. API 는 `status` 를 바꾸려고 `idx_status_delivered_at` 의 1번 주문 레코드를 잠그려고 하지만 배치가 쥐고 있어서 **기다립니다.** 여기까지는 줄을 선 것이라서, 배치가 끝나면 풀립니다.
4. 이번에는 배치가 `PRIMARY` 의 1번 레코드를 잠그려는데 API 가 쥐고 있습니다.

4번에서 한 바퀴가 완성됩니다. 둘 다 상대가 끝나기를 기다리므로 **어느 쪽도 끝나지 않는 데드락**이 발생하게 됩니다.

## 📜 데드락 기록 읽기

데드락은 `SHOW ENGINE INNODB STATUS` 로 확인합니다. <br/>
출력에는 **가장 최근에 감지된 데드락 하나만** 남고, 전부 남기려면 `innodb_print_all_deadlocks` 를 켭니다.

읽을 곳은 네 군데입니다.

1. 두 트랜잭션이 실행하던 **쿼리** : 1번은 배치의 `UPDATE`, 2번은 API 의 `UPDATE` 입니다.
2. `HOLDS THE LOCK(S)` 아래의 인덱스 이름 : 이미 **쥐고 있는** 락입니다. 1번은 `idx_status_delivered_at`, 2번은 `PRIMARY` 입니다.
3. `WAITING FOR` 아래의 인덱스 이름 : **기다리는** 락입니다. 1번은 `PRIMARY`, 2번은 `idx_status_delivered_at` 을 기다립니다.
4. 마지막 줄 : 어느 트랜잭션을 롤백했는지 나옵니다.

인덱스 이름 네 개만 따라가면 누가 무엇을 쥐고 무엇을 기다리는지 읽힙니다. <br/>
서로 상대가 쥔 락을 기다리는 모양이면 데드락이 맞습니다.

<Ch45ReadDeadlockLog />

## 🔐 Innodb 는 데드락을 어떻게 처리할까 ?

InnoDB 는 락 대기 관계를 따라가다가 **사이클이 닫힌 것을 바로 알아냅니다.** <br/>
락 대기 타임아웃(`innodb_lock_wait_timeout`, 기본 50초)이 지나기를 기다리지 않고, 그 시계가 시작하기도 전에 한쪽이 정해집니다.

InnoDB 는 한쪽을 골라 롤백합니다. 이번에는 바꾼 row 가 적은 반품 신청 API 가 `ERROR 1213` 으로 롤백됩니다.

```text
ERROR 1213 (40001): Deadlock found when trying to get lock; try restarting transaction
```

여기서 중요한 점은 롤백이 실패한 쿼리 하나가 아니라 **그 트랜잭션 전체**라는 것입니다. <br/>
남은 배치는 기다리던 락을 얻어서 계속 진행하고, 끝나면 락이 풀립니다.

<Ch46DeadlockVictim />

### 데드락 이후 트랜잭션 재시도

데드락이 나도 DB 가 멈추지는 않지만, **요청 하나가 실패하므로** 재시도가 필요합니다.

이력 `INSERT` 와 `UPDATE` 가 한 트랜잭션에 들어 있고 `UPDATE` 가 1213 을 받았다고 해 보겠습니다. 롤백은 트랜잭션 전체이므로, 앞에서 성공했던 `INSERT` 도 함께 사라집니다.

- **`UPDATE` 한 문장만 다시 보내면** 상태는 바뀌지만, 롤백된 `INSERT` 는 되살아나지 않습니다. 상태 변경 이력이 빠진 채로 값만 바뀝니다.
- **트랜잭션 전체를 처음부터 다시 실행해야** 이력과 상태 변경이 모두 반영됩니다.

다시 실행하기 전에는 `backoff` 를 둡니다. 재시도 사이에 두는 대기 시간으로, 같은 충돌이 곧바로 다시 일어나는 것을 줄입니다. 횟수 제한도 반드시 둡니다.

<Ch47RetryOn1213 />

## ✅ 해결법 !

원인은 **엇갈린 락 순서**입니다. 모든 경로가 같은 순서로 잠그면 사이클이 만들어질 수 없습니다.

반품 신청 API 가 `uk_order_no` 부터 잠그므로, 배치도 `uk_order_no` 부터 잠그게 바꿉니다. 구매확정 배치를 세 단계로 나눕니다.

```sql
-- 1. 락 없이 후보를 고르기
SELECT order_no FROM orders
WHERE status = 'DELIVERED' AND delivered_at < 250;

-- 2. 후보 주문번호로 uk_order_no 부터 락을 건다
SELECT * FROM orders WHERE order_no IN ('o1', 'o2') FOR UPDATE SKIP LOCKED;

-- 3. 조건을 다시 확인하며 확정
UPDATE orders SET status = 'CONFIRMED'
WHERE order_no IN ('o1', 'o2') AND status = 'DELIVERED';
```

1. 일반 `SELECT` 는 락을 걸지 않으므로 이 단계에서는 락이 하나도 걸리지 않습니다
2. 후보 주문번호로 `uk_order_no` 를 바로 찾아 잠급니다. 잠그는 순서가 `uk_order_no`, `PRIMARY` 가 되어 API 와 같아집니다. 이미 잠긴 row 는 `SKIP LOCKED` 로 건너뜁니다.
3. `UPDATE` 에 `status = 'DELIVERED'` 조건을 다시 붙여서, 후보를 고른 뒤 반품 신청처럼 상태가 바뀐 주문은 확정하지 않습니다. `status` 가 바뀌므로 `idx_status_delivered_at` 레코드는 마지막으로 잠깁니다.

이제 API 가 늦게 오면 배치가 끝나기를 **기다리기만 하고**, 서로를 기다리는 사이클은 만들어지지 않습니다.

<Ch48SameLockOrder />

<br/>

같은 구매확정배치를 다시 돌려 보겠습니다 <br/>
주문은 `o1`, `o2` 두 개이고 둘 다 배송 완료 시각이 250 보다 작아서 배치의 구매확정 후보입니다. API 는 그중 `o1` 의 반품을 신청합니다.

- API 는 `uk_order_no` 의 `o1` 부터 잠그므로 기다릴 일이 없고, `o1` 의 `status` 를 `RETURNING` 으로 바꿉니다.
- 배치는 `FOR UPDATE SKIP LOCKED` 로 잠그다가 API 가 쥔 `o1` 을 건너뛰고, 잠글 수 있는 `o2` 만 확정합니다.
- 다음 회차에는 `o1` 의 `status` 가 이미 `RETURNING` 이라서 확정 후보에서 빠집니다.

기다림이 없으니 사이클도 생기지 않고, 에러 없이 끝납니다. <br/>
반대로 배치가 먼저 `o1` 을 확정했다면, 늦게 온 반품 신청은 이미 `CONFIRMED` 인 주문을 보게 되므로 업무적으로 "반품 불가" 로 응답하면 됩니다.

### 한계

데드락이 완전히 사라졌다고 말할 수는 없습니다. <br/>
조건을 더 붙이면 옵티마이저가 **다른 인덱스를 골라서** 잠그는 순서가 다시 엇갈릴 수 있습니다.

<Ch49RerunWithoutError />

<br/>
<br/>
<br/>

## 마무리..

- 재고 row 는 PK 트리의 맨 아래 **리프에 레코드**로 저장됩니다. 이 레코드가 그 row 의 가장 최신 버전이고, 버전 체인은 따로 있는 것이 아니라 이 레코드에서 시작합니다.
- 이전 버전은 undo 로그에 있고, 최신 버전에서 포인터로 이어집니다.
- **일반 `SELECT`** 는 락 없이 이 레코드를 찾아가 포인터를 따라 내려가면서, 스냅샷 선 아래에서 가장 새로 커밋된 버전을 읽습니다.
- **잠금 읽기**는 체인으로 내려가지 않고 그 레코드에 락만 걸고 최신 값을 읽습니다. 그래서 같은 레코드를 잠그려는 다른 트랜잭션이 기다리게 됩니다.

버전은 읽기를 위한 것이고, 락은 쓰기끼리의 충돌을 위한 것입니다. 데드락은 그 락이 걸리는 **레코드의 순서**에서 나옵니다.

<Ch50ChainFromLeaf />

### 📋 락을 걸때 주의사항

락을 쓰는 쿼리를 작성할 때는 다섯 가지를 확인합니다.

1. **인덱스** : `EXPLAIN` 으로 어느 인덱스를 타는지 봅니다. 풀 스캔이면 훑는 레코드를 모두 잠그고, `REPEATABLE READ` 에서는 그 락을 커밋까지 쥡니다.
2. **락 순서** : 같은 row 를 건드리는 경로들이 같은 순서로 잠그는지 봅니다.
3. **격리 수준** : `READ COMMITTED` 는 문장마다 스냅샷 선을 새로 놓고, `REPEATABLE READ` 는 처음 놓은 선을 끝까지 씁니다. 거는 락의 범위도 달라집니다.
4. **트랜잭션 길이** : 락은 커밋 때 풀리므로, 트랜잭션 안에서 외부 API 호출 같은 오래 걸리는 일을 하지 않습니다. 3초 걸리면 락도 3초 동안 유지됩니다.
5. **재시도** : 1213 을 받으면 간격을 두고 횟수를 제한해서 트랜잭션 전체를 처음부터 다시 실행합니다.

<Ch51FiveChecklist />

<br/>

1. 같은 row 를 건드리는 두 경로가 인덱스 레코드를 **반대 순서로** 잠그면, 서로의 락을 기다리는 사이클, 데드락이 생깁니다.
2. 데드락 기록은 쥔 락과 기다리는 락의 인덱스 이름 네 개를 따라가면 읽힙니다.
3. InnoDB 는 사이클을 바로 찾아 한쪽을 `ERROR 1213` 으로 롤백하고, 롤백은 트랜잭션 전체입니다.
4. 1213 은 간격을 두고 횟수를 제한해서 **트랜잭션 전체**를 다시 실행합니다.
5. 근본 해결은 모든 경로가 **같은 순서로** 잠그게 만드는 것입니다.

## <br/>

<br/>

> 읽기와 쓰기 충돌은 버전으로, 쓰기와 쓰기 충돌은 락으로 풉니다. <br/>
> 락은 row 가 아니라 인덱스 레코드와 구간에 걸리고, 무엇이 잠길지는 실행 계획과 격리 수준이 정합니다. <br/>
> 데드락의 대표 원인은 엇갈린 락 순서이고, 같은 순서로 잠그고 1213 은 트랜잭션 전체를 재시도합니다.

<Ch52ThreeSentences />
