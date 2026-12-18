---
title: InnoDB 락과 MVCC 2 - 락을 걸고 읽으면 벌어지는 일 (FOR UPDATE, 공유락과 배타락)
createdAt: 2026-12-13
category: Backend
description: 잠금 읽기와 공유, 배타 락의 동작, 락이 풀리는 시점과 충돌을 확인하는 도구를 봅니다
comment: true
head:
    - - meta
      - name: keywords
        content: InnoDB, FOR UPDATE, 공유 락, 배타 락, 잠금 읽기
---

<script setup>
import Ch15LockingRead from "./Ch15LockingRead.vue";
import Ch16SharedAndExclusiveLock from "./Ch16SharedAndExclusiveLock.vue";
import Ch17ForUpdateQueue from "./Ch17ForUpdateQueue.vue";
import Ch18LockReleaseAtCommit from "./Ch18LockReleaseAtCommit.vue";
import Ch19ThreeWaysToBlock from "./Ch19ThreeWaysToBlock.vue";
import Ch20ToolsForConflicts from "./Ch20ToolsForConflicts.vue";
</script>

:::info 🎬 InnoDB 락과 MVCC 시리즈

1. [락 vs MVCC, 그리고 둘의 경계를 정하는 격리 수준](../innodb-lock-1-version-chain/index.md)
2. **락을 걸고 읽으면 벌어지는 일 (FOR UPDATE, 공유락과 배타락)**
3. [B+Tree 와 인덱스 레코드 락](../innodb-lock-3-index-record-lock/index.md)
4. [DB를 활용한 작업 큐와 SKIP LOCKED](../innodb-lock-4-job-queue/index.md)
5. [B+Tree 인덱스의 락 순서에 의해 발생하는 데드락](../innodb-lock-5-deadlock/index.md)

:::

[이전 글](../innodb-lock-1-version-chain/index.md)에서는 MVCC 의 버전 체인과 격리 수준에 대해서 알아봤습니다. <br/>
일반 SELECT 는 락 없이 스냅샷을 읽기 때문에 다른 트랜잭션과 부딪히지 않았습니다.

하지만 재고를 읽고 차감하는 것처럼 **읽은 값을 바탕으로 다시 쓰는** 작업에서는 읽은 뒤에 다른 트랜잭션이 그 행을 바꾸면 안 됩니다. <br/>
이때 쓰는 것이 `FOR UPDATE` 처럼 락을 걸고 읽는 SELECT 입니다.

## 📚 일반 SELECT 와 FOR UPDATE 는 읽는 값이 다르다

같은 버전 체인에서 두 SELECT 가 어떻게 다른지 보겠습니다. <br/>
REPEATABLE READ 트랜잭션이 이미 SELECT 로 스냅샷 선을 놓았고, 체인에는 8, 9, 10 이 쌓여 있습니다. (맨 위가 가장 최근에 커밋된 버전입니다)

<Ch15LockingRead />

1. 일반 SELECT 는 스냅샷 선 **아래**에서 가장 새로 커밋된 버전을 읽습니다. 선 위에 있는 8, 9 는 보이지 않으므로 10 을 읽습니다.
2. 같은 트랜잭션에서 `FOR UPDATE` 를 붙이면 스냅샷 선을 쓰지 않고 가장 최신 커밋 버전인 8 을 읽습니다. 잠금 읽기는 예전 스냅샷이 아니라 **지금 값**에 락을 거는 읽기이기 때문입니다.
3. 읽은 최신 버전에 **배타 락**이 걸립니다. 이 락이 풀리기 전까지 다른 트랜잭션은 이 행을 바꾸지 못하고 기다립니다.

이렇게 같은 트랜잭션 안에서도 일반 SELECT 는 10, `FOR UPDATE` 는 8 을 읽을 수 있습니다. <br/>
일반 SELECT 처럼 스냅샷을 읽는 방식을 **스냅샷 읽기**, `FOR UPDATE` 처럼 최신 값을 읽고 락을 거는 방식을 **잠금 읽기**라고 부르겠습니다.

## 🔐 락의 두 종류 : 공유락과 배타락

락을 거는 방식에는 두가지가 있습니다

<Ch16SharedAndExclusiveLock />

1. FOR SHARE 를 통한 공유락 : "나 이거 읽는 중이니까 수정은 하지마" 로 다른 공유락이 같이 읽는건 괜찮습니다.
2. FOR UPDATE 를 통한 배타락 : "나 이거 쓰는 중이니까 읽지도 쓰지도 마" 로 이 락이 풀릴때까지 다른 공유락과 배타락은 대기하게 됩니다.

(참고로 락을걸지 않는 일반 SELECT 는 락 없이 MVCC 스냅샷을 읽기때문에 배타락이 걸려도 읽을 수 있습니다)

## 🔒 FOR UPDATE 배타락을 통한 재고 행 Lost Update 막기

위의 배타락을 사용하면 두 트랜잭션이 동시에 재고 행을 업데이트하려고 할때, LostUpdate 를 막을 수 있습니다

<Ch17ForUpdateQueue />

트랜잭션 A 가 먼저 재고 행에 FOR UPDATE 로 배타락을 거는 동안, <br/>
트랜잭션 B 는 트랜잭션 A 가 락을 해제 할때까지 기다리게 됩니다

### 락의 생명주기

이때, 트랜잭션이 잡고 있는 락은 해당 트랜잭션이 커밋될때까지 유지됩니다 <br/>
따라서 트랜잭션 중간에 결제 API 호출과 같은 외부 시스템 응답을 기다리게 되면, 해당 응답이 올때까지 락을 풀지 않기 때문에 <br/>
락 대기 요청이 쌓이면서 커넥션 풀이 고갈되고, 락과 무관한 요청까지 영향을 받아 전체 TPS 가 떨어질 수 있습니다

<Ch18LockReleaseAtCommit />

띠리서 외부 호출 처럼 긴 동기 작업은

1. 트랜잭션 밖으로 분리를 하거나
2. 재고를 먼저 선점 하고, 외부 처리 결과에 따라 확정 또는 복구(보상)

하는 방식으로 처리를 해야합니다. <br/>
(이때 락은 조건부 UPDATE 처럼 DB 내부에서 끝나느 최소 구간에서만 짧게 잡아야합니다)

## 🤔 락을 어떻게 잡아야할까 ?

위 예시처럼 재고를 안전하게 차감하는 방법은 크게 세가지 입니다.

<Ch19ThreeWaysToBlock />

### 1. 비관락 (FOR UPDATE)

```sql
START TRANSACTION;
SELECT quantity FROM stock WHERE sku = 1 FOR UPDATE;
UPDATE stock SET quantity = quantity - 1 WHERE sku = 1;
COMMIT;
```

재고 행을 읽는 시점에 배타락을 걸고 트랜잭션이 커밋될때까지 락을 유지하는 방법입니다. <br/>
읽은 값으로 복잡한 분기 처리를 할때는 좋지만, 트랜잭션이 길어질수록 락을 유지하는 시간도 함께 늘어납니다.

### 2. 조건부 UPDATE

```sql
UPDATE stock SET quantity = quantity - 1 WHERE sku = 1 AND quantity >= 1;
```

검증과 변경이 Atomic 하게 한 문장에 있어 먼저 읽을 필요가 없고 락은 해당 SQL 문이 실행되는 동안만 잡습니다. <br/>
Affected Rows 가 0 이면 재고 부족으로 판단합니다.

### 3. SERIALIZABLE

```sql
SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;
START TRANSACTION;

COMMIT;
```

DB 가 트랜잭션을 직렬화하여 순차 실행한것 처럼 보장해주지만, <br/>
충돌시 재시도 로직이 필요하고 락 범위가 넓어 경합이 큰 경우 처리량이 떨어질 수 있습니다.

<Ch20ToolsForConflicts />
