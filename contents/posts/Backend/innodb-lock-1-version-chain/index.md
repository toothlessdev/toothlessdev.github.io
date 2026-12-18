---
title: InnoDB 락과 MVCC 1 - 락 vs MVCC, 그리고 둘의 경계를 정하는 격리 수준
createdAt: 2026-12-12
category: Backend
description: 두 트랜잭션이 같은 row 를 건드릴 때의 충돌과, MVCC 가 버전 체인과 스냅샷 선으로 읽기를 푸는 방법, 격리 수준이 스냅샷 선을 어디에 놓는지 봅니다
comment: true
head:
    - - meta
      - name: keywords
        content: InnoDB, MVCC, 버전 체인, Undo Log, Snapshot, Lost Update, 격리 수준, READ COMMITTED, REPEATABLE READ
---

<script setup>
import Ch02TwoConflicts from "./Ch02TwoConflicts.vue";
import Ch03LostUpdate from "./Ch03LostUpdate.vue";
import Ch04CancelAndCallback from "./Ch04CancelAndCallback.vue";
import Ch05ReadWriteVsWriteWrite from "./Ch05ReadWriteVsWriteWrite.vue";
import Ch06TwoKindsOfReads from "./Ch06TwoKindsOfReads.vue";
import Ch07VersionChain from "./Ch07VersionChain.vue";
import Ch08SelectPicksVersion from "./Ch08SelectPicksVersion.vue";
import Ch09SnapshotLinePosition from "./Ch09SnapshotLinePosition.vue";
import Ch10ReadCommittedSnapshot from "./Ch10ReadCommittedSnapshot.vue";
import Ch11RepeatableReadSnapshot from "./Ch11RepeatableReadSnapshot.vue";
import Ch12TwoReadersTwoVersions from "./Ch12TwoReadersTwoVersions.vue";
import Ch13SerializableAndReadUncommitted from "./Ch13SerializableAndReadUncommitted.vue";
import Ch14IsolationLevelKnobs from "./Ch14IsolationLevelKnobs.vue";
</script>

:::info 🎬 InnoDB 락과 MVCC 시리즈

1. **락 vs MVCC, 그리고 둘의 경계를 정하는 격리 수준**
2. [락을 걸고 읽으면 벌어지는 일 (FOR UPDATE, 공유락과 배타락)](../innodb-lock-2-locking-read/index.md)
3. [B+Tree 와 인덱스 레코드 락](../innodb-lock-3-index-record-lock/index.md)
4. [DB를 활용한 작업 큐와 SKIP LOCKED](../innodb-lock-4-job-queue/index.md)
5. [B+Tree 인덱스의 락 순서에 의해 발생하는 데드락](../innodb-lock-5-deadlock/index.md)

:::

관계형 데이터베이스에서 Lock 과 MVCC 는 같은 목표 (동시성 제어) 를 위해 서로 다른 방식으로 접근합니다. 락은 기다리게 해서, MVCC 는 버전을 나눠서 충돌을 피합니다.

이번 시리즈에서는 InnoDB (MySQL) 을 기준으로 MVCC 와 Lock 이 어떤 문제를 해결하기 위해 나왔는지 살펴보고<br/>
MVCC 가 각 격리 수준별로 어떤 방식으로 동시성을 제어하는지 먼저 알아봅니다.

그리고 InnoDB 의 B+Tree 기반 Clustered Index 와 Secondary Index 를 중심으로 Record Lock , Gap Lock , Next-Key Lock 에 대해 알아보고<br/>이로 인해 Deadlock 이 발생하는 경우와 락을 걸 때 주의해야 할 점을 살펴봅니다.

## 💿 데이터베이스의 동시성

데이터베이스에서는 ACID (Atomicity, Consistency, Isolation, Durability) 를 보장하기 위해 동시성 제어가 필요합니다.
여러 요청이 동시에 들어오면, 각각이 어떤 데이터까지 읽고 쓰는지에 따라 결과가 달라질 수 있습니다. 따라서 동시성 제어를 통해 데이터의 일관성을 유지해야 합니다.

## 🤔 트랜잭션이란?

트랜잭션은 여러 쿼리를 하나의 작업 단위로 묶어, 전부 반영되거나 (Commit) 전부 취소되도록 (Rollback) 하여 데이터베이스에서 원자성을 보장합니다. <br/>

예를 들어 주문 시스템에서

1. 주문을 생성한다 (`INSERT INTO orders ...`)
2. 재고를 차감한다 (`UPDATE products SET stock = stock - 1 WHERE id = ?`)
3. 결제를 진행한다 (`UPDATE payments SET status = 'paid' WHERE order_id = ?`)
   ...

와 같은 작업을 하나의 트랜잭션으로 묶어, 특정 쿼리가 실패하는 경우 전체를 롤백함으로써 데이터의 일관성을 유지합니다.

그런데 이런 트랜잭션 두 개가 같은 row 를 동시에 건드리면 어떻게 될까요 ?

<Ch02TwoConflicts />

크게 두 가지 문제가 발생할 수 있습니다.

**1. 읽기 - 쓰기 충돌** : 트랜잭션 A 가 재고 행을 읽고, 트랜잭션 B 가 같은 재고 행을 수정하는 경우 트랜잭션 A 에는 어떤 값을 보여주어야 할까 ? <br/>
**2. 쓰기 - 쓰기 충돌** : 트랜잭션 A 와 B 가 동시에 같은 재고 행을 수정하는 경우, 어떤 값이 최종적으로 반영되어야 할까 ?

### 쓰기 충돌에서의 Lost Update 문제

재고가 10개 있고, 주문이 들어오면 1씩 차감하는 재고 시스템에서 특정 상품 P행의 재고가 10개라고 했을 때, <br/>

1. 두 트랜잭션 A, B 가 동시에 재고 10을 읽고
2. A B 가 각각 1을 차감 해서 각각 9를 쓰는 경우 최종적으로 두 개가 팔려서 재고는 8이 되어야 하지만, 최종적으로는 9가 되어버립니다.

이 문제를 Lost Update라고 합니다. <br/>
(두 트랜잭션이 동시에 같은 row 를 수정할 때, 한쪽의 수정이 다른쪽의 수정에 의해 덮어씌워지는 문제)

<Ch03LostUpdate />

주문 상태의 경우에도 동일한 문제가 발생할 수 있습니다.

<Ch04CancelAndCallback />

주문 `payments` 테이블의 `status` 컬럼이 `PENDING` 상태일 때, <br/>
PG 사의 결제 완료 콜백과, 고객의 취소 요청이 둘 다 `PENDING` 상태를 읽고

1. 결제 완료 콜백이 `status` 를 `PAID` 로 변경하고,
2. 고객의 취소 요청이 `status` 를 `CANCELED` 로 변경하는 경우

두 트랜잭션이 동시에 같은 row 를 수정하기 때문에, PG사의 결제완료 콜백의 변경은 사라지고 결제는 됐는데 주문은 취소상태로 남을 수 있습니다.

<br/>

이렇게 두 트랜잭션이 동시에 같은 row 를 건드리는 조합은

**1. 읽기 - 쓰기 충돌 (Read - Write Conflict)** <br/>
**2. 쓰기 - 쓰기 충돌 (Write - Write Conflict)**

두 가지가 있습니다.

<Ch05ReadWriteVsWriteWrite />

데이터베이스는 이 문제를 각각 MVCC(Multi Version Concurrency Control) 와 Lock 을 통해 해결합니다

## 🔐 데이터베이스의 Lock

데이터베이스의 읽기에는 두 종류가 있습니다. <br/>
락을 걸지 않고 읽는 일반적인 `SELECT` 가 있고, 락을 걸고 읽는 `SELECT ... FOR UPDATE` (또는 `FOR SHARE`) 가 있습니다. <br/>

<Ch06TwoKindsOfReads />

일반적인 `SELECT` 는 읽기만 합니다. 락을 걸지 않고, 다른 트랜잭션이 쥔 락을 기다리지도 않습니다. <br/>
반면 `SELECT ... FOR UPDATE` 는 읽는 동시에 락을 겁니다. 같은 row 에 락을 걸려는 다른 읽기 (`FOR UPDATE`) 나 쓰기는 락이 풀릴 때까지 기다려야 합니다. <br/>

## ⛓️‍💥 MVCC 의 버전 체인

MVCC (Multi Version Concurrency Control) 는 락 없이도 읽기가 쓰기를 막지 않고, 쓰기가 읽기를 막지 않도록 해주는 기술입니다. <br/>
MVCC 는 Undo Log 를 이용해 row 의 여러 버전을 관리하고, 읽는 시점의 스냅샷을 기준으로 읽기 작업을 수행합니다.<br/>

:::details 🤔 Undo Log 와 버전 체인

1. InnoDB 는 row 를 수정할 때, 수정하기 전의 값을 undo log 에 남기고, 최신 row 에는 undo 레코드를 가리키는 포인터 (`DB_ROLL_PTR`) 를 남깁니다. <br/>
2. 이 undo record 가 그 앞 버전의 undo record 를 가리키기 때문에, 포인터를 따라가면 row 의 과거 버전들이 이어진 버전 체인을 만들게 됩니다. <br/>
3. 과거 버전은 row 로 따로 저장되어 있는 게 아니라, 최신 row 에 undo 를 거꾸로 적용해서 복원합니다.

:::

<Ch07VersionChain />

각각의 버전에는 그 버전을 만든 트랜잭션 ID 가 붙어 있고, 읽는 쪽은 이 ID 를 스냅샷과 비교해서 자신에게 보이는 버전인지 판단합니다. <br/>
특정 트랜잭션이 값을 변경하면 최신 row 를 새 값으로 바꾸고, 바뀌기 전 값은 undo log 에 남겨 버전 체인으로 연결합니다.

이렇게 하면 트랜잭션 A 가 row 를 읽고 있는 동안, 트랜잭션 B 가 같은 row 를 수정하더라도 트랜잭션 A 는 자신의 스냅샷을 기준으로 읽기 때문에, 트랜잭션 A 는 트랜잭션 B 의 변경사항을 보지 못하고, 트랜잭션 B 는 트랜잭션 A 의 읽기 작업을 방해하지 않습니다.

<Ch08SelectPicksVersion />

1. 트랜잭션 B 가 값을 9 로 바꿨지만 커밋은 안됨
2. 트랜잭션 A 가 락을 잡지 않고 읽으면 읽을 때 기준으로 삼는 순간의 스냅샷의 값을 읽음
3. 트랜잭션 B 는 스냅샷을 만든 시점에 아직 커밋되지 않았으므로 B 의 버전은 A 에게 보이지 않음
4. 트랜잭션 A 는 자신의 스냅샷을 기준으로 읽기 때문에, 트랜잭션 B 의 변경사항을 보지 못하고, 트랜잭션 B 는 트랜잭션 A 의 읽기 작업을 방해하지 않음

<Ch09SnapshotLinePosition />

각각의 트랜잭션은 격리 수준에 따라 MVCC 의 커밋된 버전 체인에서 어느 버전이 보이는지를 정하게 됩니다.

## READ COMMITTED

먼저 Read Committed 부터 살펴보겠습니다.

<Ch10ReadCommittedSnapshot />

1. 트랜잭션 A 의 첫 SELECT 가 실행될때 읽기 기준이 되는 커밋 상태가 정해집니다. 이 스냅샷(InnoDB 내부 이름은 Read View)의 경계를 체인 위에 가로선으로 그리고, 이 글에서는 스냅샷 선이라고 부르겠습니다.
2. 그 사이 트랜잭션 B 가 9를 커밋해서 MVCC 체인 위에 새로운 버전이 붙었습니다. 이 버전은 A 의 ReadView 이후에 생긴 값이라 트랜잭션 A 에는 아직 보이지 않습니다.
3. A 가 같은 행을 다시 읽습니다. READ COMMITTED 는 **SQL 마다 ReadView 를 갱신하기 때문에** 이번에는 9가 보입니다.

이렇게 트랜잭션 내부에서 같은 행을 두번 읽었는데 값이 달라지는 현상을 **Non Repeatable Read** 라고 합니다.

## REPEATABLE READ

같은 시나리오를 Repeatable Read 로 보겠습니다. <br/>
버전 체인에는 10 하나만 있고, 트랜잭션 A 는 아직 아무것도 읽지 않았습니다.

<Ch11RepeatableReadSnapshot />

1. 트랜잭션 A 가 첫 SELECT 를 실행하면 선이 놓이고 10을 읽습니다.
2. 트랜잭션 B 가 9를 커밋해서 버전 체인 위에 새로운 버전이 생겼습니다. **그래도 스냅샷 선은 처음 놓인 자리에 그대로 있습니다**
3. 트랜잭션 A 가 다시 읽어도 선이 그대로이므로 이번에도 10이 보입니다 (처음 SELECT 가 수행된 이후로는 트랜잭션이 끝날 때 까지 같은 스냅샷 선을 사용합니다)

## READ COMMITTED vs REPEATABLE READ

같은 MVCC 버전 체인을 READ COMMITTED 로 읽은 경우(A)와 REPEATABLE READ 로 읽는 경우(B)를 비교해 보겠습니다.

<Ch12TwoReadersTwoVersions />

1. 트랜잭션 A 는 SQL 마다 스냅샷 선을 새로 놓습니다. SQL 구문을 실행할 때 마다 이 선이 최신 버전을 가리켜 마지막에는 8을 읽습니다
2. 트랜잭션 B 는 처음 SELECT 구문이 실행될 때의 스냅샷을 계속 읽습니다. 같은 버전 체인임에도 B 는 10을 읽습니다.

## READ UNCOMMITTED 와 SERIALIZABLE

나머지 두 격리수준도 살펴보겠습니다.

<Ch13SerializableAndReadUncommitted />

1. READ UNCOMMITTED 는 매번 MVCC 체인의 최신 버전을 읽습니다. 그래서 커밋되지 않은 8도 읽는데, 이렇게 **커밋되지 않은 값을 읽는 현상을 Dirty Read** 라고 합니다.
2. SERIALIZABLE 은 체인에서 버전을 고르지 않습니다. InnoDB 는 락을 걸지 않는 SELECT 도 내부적으로 락을 걸어 읽는 것처럼 처리합니다. 말그대로 트랜잭션을 직렬화하여 수행되는 것 처럼 보이게 됩니다.

## 격리 수준 정리 !

정리하면 각각의 격리 수준은 MVCC 의 어떤 버전을 읽느냐가 달라지고, <br/>
이에 따라 발생할 수 있는 읽기 이상현상 (Read phenomena) 이 달라집니다.

<Ch14IsolationLevelKnobs />

1. **READ UNCOMMITTED**

> - 스냅샷 선이 없어서 커밋되지 않은 값도 읽습니다.
> - 그래서 Dirty Read 도 Non Repeatable Read 도 생길 수 있습니다

2. **READ COMMITTED**

> - 트랜잭션에서 SQL 구문에 따라 스냅샷 선을 새로 놓습니다
> - 커밋되지 않은 값은 보이지 않지만, 같은 행을 다시 읽으면 값이 달라질 수 있는 Non Repeatable Read 가 발생할 수 있습니다

3. **REPEATABLE READ**

> - 첫 SELECT 문에서 읽은 선을 끝까지 씁니다
> - 같은 행을 다시 읽어도 값이 동일합니다

4. **SERIALIZABLE**

> - 읽기에 락을 걸어 여러 트랜잭션이 직렬화되어 순차적으로 수행됩니다

:::details 🤔 Phantom Read ?
Phantom Read 는 **처음에 없던 행이 같은 조건으로 다시 읽을때 나타나는 읽기 이상현상**입니다. <br/>
Repeatable Read 의 락을 걸지 않는 SELECT 는 스냅샷 덕분에 Phantom 행이 보이지 않습니다. <br/>
하지만 FOR UPDATE 와 같은 락을 걸고 읽는 SQL 은 최신 값을 읽기 때문에 새로 끼어든 행이 보이게 됩니다.

Record 사이의 구간 (Gap Lock) 에서 다시 살펴보겠습니다
:::
