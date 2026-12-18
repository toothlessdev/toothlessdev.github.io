---
title: InnoDB 락과 MVCC 3 - B+Tree 와 인덱스 레코드 락
createdAt: 2026-12-16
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

:::info 🎬 InnoDB 락과 MVCC 시리즈

1. [락 vs MVCC, 그리고 둘의 경계를 정하는 격리 수준](../innodb-lock-1-version-chain/index.md)
2. [락을 걸고 읽으면 벌어지는 일 (FOR UPDATE, 공유락과 배타락)](../innodb-lock-2-locking-read/index.md)
3. **B+Tree 와 인덱스 레코드 락**
4. [DB를 활용한 작업 큐와 SKIP LOCKED](../innodb-lock-4-job-queue/index.md)
5. [B+Tree 인덱스의 락 순서에 의해 발생하는 데드락](../innodb-lock-5-deadlock/index.md)

:::

[이전 글](../innodb-lock-2-locking-read/index.md)에서는 `FOR UPDATE` 로 행에 락을 걸고 읽는 방법을 봤습니다. <br/>
그런데 InnoDB 의 락은 사실 "행" 이 아니라 **인덱스 레코드**에 걸립니다. <br/>
어떤 컬럼으로 조회했는지에 따라 락이 걸리는 자리와 범위가 달라지고, 의도하지 않은 곳까지 잠기기도 합니다.

이번 글에서는 락이 걸리는 대상인 B+Tree 인덱스의 구조부터 보고, 그 위에 걸리는 락의 종류(Record, Gap, Next-Key)와 범위 조건에서 격리 수준별로 락이 어디까지 걸리는지를 확인해 보겠습니다. <br/>

## 💾 InnoDB 의 Clustered Index

MySQL(InnoDB) 는 테이블 자체가 PK 기반 B+Tree (Clustered Index) 로 구성되어 있습니다. <br/>
테이블의 row 는 따로 떠 있는 것이 아니라, 이 트리의 가장 아래층인 Leaf Node 에 저장됩니다.

<Ch21RowInTree />

Leaf Node 에는 PK 뿐 아니라 row 전체가 들어 있어서, PK 인덱스 자체가 곧 테이블입니다. <br/>
그래서 `WHERE id = 3` 같은 쿼리를 실행하면 루트 노드에서 시작해 한 층씩 비교하며 Leaf Node 까지 내려가 row 를 찾습니다. <br/>
Leaf Node 끼리는 값 순서대로 이어져 있어서, Range Query는 찾은 위치에서 옆 Leaf Node 로 연속적으로 읽을 수 있습니다.

## 💾 InnoDB 의 Secondary Index

Unique Key 나 PK 가 아닌 Column 에 인덱스를 걸면, <br/>
해당 인덱스로 구성된 Secondary Index B+Tree 가 따로 만들어집니다. <br/>

Secondary Index 의 Leaf Node 에는 row 전체가 아니라 **인덱스 컬럼 값과 PK 값**만 들어 있습니다.

<Ch24SecondaryIndexLeaf />

그래서 Secondary Index 로 조회하면 트리를 두 번 탑니다. <br/>
먼저 Secondary Index 의 Leaf Node 에서 PK 값을 찾고, 그 PK 로 Clustered Index 를 처음부터 한 번 더 탐색해서 row 전체를 가져옵니다.

<Ch25SecondaryLookup />

같은 row 라도 PK 로 찾으면 트리를 한 번, Secondary Index 로 찾으면 두 번 탑니다. <br/>
어떤 인덱스를 타는지가 뒤에서 볼 락의 범위를 결정하는데 영향을 미칩니다.

<Ch26WhichTreeToWalk />

`token` 테이블에는 인덱스가 세 개(`PRIMARY`, `uk_token_key`, `idx_expires_at`) 있습니다. <br/>
`id = 2` 인 row 하나는 세 트리에 각각 `2`, `k2`, `200` 이라는 항목으로 저장됩니다.

Leaf Node 에 들어 있는 이 항목 하나를 **인덱스 레코드(Index Record)** 라고 부릅니다. <br/>
같은 row 인데 인덱스 레코드는 세 개이고, **InnoDB 의 락은 row 가 아니라 이 인덱스 레코드에 걸립니다.**

<Ch27ThreeIndexRecords />

## 🔐 락은 인덱스 레코드에 어떤 순서대로 걸릴까 ?

`FOR UPDATE` 로 row 를 잠그면, 조회를 위해 탐색한 경로의 인덱스 레코드에 순서대로 락이 걸립니다.

1. `WHERE id = 2` : `PRIMARY` 의 `2` 하나에 락이 걸립니다.
2. `WHERE token_key = 'k2'` : `uk_token_key` 의 `k2` 에 먼저 걸리고, 거기서 꺼낸 PK 로 `PRIMARY` 의 `2` 에 한 번 더 걸립니다.
3. `WHERE expires_at = 200` : `idx_expires_at` 의 `200` 에 먼저 걸리고, `PRIMARY` 의 `2` 에 걸립니다.

같은 row 를 잠가도 **어떤 인덱스로 찾았느냐**에 따라 잠기는 레코드와 순서가 달라집니다. <br/>

<Ch28LocksAlongPath />

### data_locks 로 락 확인하기

현재 걸려 있는 락은 `performance_schema.data_locks` 로 확인할 수 있습니다

```sql
SELECT index_name, lock_type, lock_mode, lock_data
FROM performance_schema.data_locks
WHERE object_name = 'token';
```

- `index_name` : 어느 인덱스의 레코드인지 (`PRIMARY`, `uk_token_key` ...)
- `lock_data` : 어느 레코드인지 (Secondary Index 는 인덱스 값과 PK)
- `lock_mode` : 어떤 락인지

<Ch29DataLocksMapping />

## ⛓️‍💥 Index 레코드 사이의 구간 (Gap)

락의 종류를 보기 전에, 정렬된 Leaf Node 에서 레코드 사이의 **구간(Gap)** 을 알아야 합니다. <br/>
`idx_expires_at` 의 Leaf Node 를 값 순서대로 펴 보면 `100, 200, 300, 400` 이 놓입니다. <br/>
Gap 은 양쪽 레코드를 포함하지 않는, 두 레코드 사이에 값이 들어갈 수 있는 자리입니다. (예: 100 과 200 사이에는 150 이 들어갈 수 있습니다)

맨 앞과 맨 뒤에는 가상의 표식이 있습니다.

- `infimum` : 가장 작은 레코드보다 앞
- `supremum` : 가장 큰 레코드보다 뒤

그래서 100 앞의 구간과 400 뒤의 구간도 양쪽이 모두 정해져 있습니다.

<Ch30GapsBetweenRecords />

레코드로 없는 값도 들어갈 구간은 항상 하나로 정해집니다. <br/>
150 은 (100, 200), 250 은 (200, 300), 500 은 (400, supremum), 50 은 (infimum, 100) 구간에 들어갑니다.

<Ch31MissingValueGap />

## 🔐 InnoDB 의 세 가지 락 : Record, Gap, Next-Key

락의 이름은 정렬된 줄에서 **무엇을 잠그느냐**로 갈립니다.

### 1. Record Lock

인덱스 레코드 **하나만** 잠그는 락입니다. <br/>
레코드 `200` 에 Record Lock 이 걸리면 다른 트랜잭션은 그 레코드를 수정하려 할 때 기다리지만, (100, 200) 구간에 새 row 를 `INSERT` 하는 것은 막지 않습니다.

<Ch32RecordLock />

### 2. Gap Lock

레코드가 아니라 레코드 사이의 **구간만** 잠그는 락입니다. <br/>
(100, 200) 에 Gap Lock 이 걸리면 그 사이로 `150` 을 `INSERT` 하는 트랜잭션은 기다립니다. 새 row 가 끼어드는 자리를 막는 락입니다. <br/>
반대로 양쪽 레코드는 잠그지 않아서, 레코드 `200` 을 수정하는 요청은 그대로 통과합니다.

<Ch33GapLock />

### 3. Next-Key Lock

**앞 구간과 레코드를 묶어서** 잠그는 락입니다. 범위는 `(200, 300]` 처럼 씁니다. <br/>
(200 을 포함하지 않고, 300 을 포함)

`(200, 300]` 에 Next-Key Lock 이 걸리면 `250` 을 `INSERT` 하는 트랜잭션은 기다리지만, 300 뒤 구간은 잠기지 않아서 `350` 은 그대로 들어갑니다.

<Ch34NextKeyLock />

### data_locks 의 lock_mode 로 구분하기

`data_locks` 의 `lock_mode` 로 세 락을 구분할 수 있습니다.

| lock_mode       | 락            | 잠그는 대상      |
| --------------- | ------------- | ---------------- |
| `X,REC_NOT_GAP` | Record Lock   | 레코드 하나      |
| `X,GAP`         | Gap Lock      | 구간만           |
| `X`             | Next-Key Lock | 앞 구간과 레코드 |

<Ch35LockModeInDataLocks />

## 🤔 범위 조건에서는 락이 어디까지 걸릴까

이제 범위 조건에서 락이 어디까지 걸리는지 보겠습니다. 쿼리는 아래와 같습니다.

```sql
SELECT * FROM token WHERE expires_at < 250 FOR UPDATE;
```

결과는 `expires_at` 이 100, 200 인 두 건입니다. <br/>
하지만 InnoDB 는 `250` 보다 작은지를 **레코드를 읽어 봐야** 알 수 있어서, 조건 밖인 `300` 까지 읽고서야 범위가 끝났다는 것을 압니다. <br/>
읽는 순서는 이렇습니다.

1. `idx_expires_at` 의 `100` 을 읽고 잠그고, 거기 적힌 PK 로 `PRIMARY` 의 `1` 도 잠급니다.
2. `200` 도 같은 순서로 잠급니다. (`PRIMARY` 의 `2`)
3. 조건에 안 맞는 `300` 까지 읽고, 이 레코드에도 일단 락이 붙습니다.

결과는 두 건인데, 잠그는 대상은 인덱스 레코드 여러 개입니다. <br/>
여기서 `300` 의 락을 언제 풀지가 **격리 수준**에 따라 갈립니다.

<Ch36RangeScanBoundary />

### READ COMMITTED : 조건에 안 맞는 레코드의 락은 바로 푼다

READ COMMITTED 는 조건에 맞지 않는 레코드의 락을 읽은 직후에 풉니다. <br/>
`300` 의 락이 풀리고, 남는 락은 `idx_expires_at` 의 `100`, `200` 과 `PRIMARY` 의 `1`, `2` 네 개입니다.

빈 구간에는 락이 없어서 `150` 을 `INSERT` 하는 트랜잭션은 기다리지 않고 들어갑니다. <br/>
같은 조건으로 다시 읽었을 때 없던 row 가 생긴 셈이고, 이것을 **Phantom Read** 라고 합니다.

<Ch37ReadCommittedRangeLocks />

### REPEATABLE READ : 조건 밖의 레코드와 구간까지 커밋까지 쥔다

REPEATABLE READ 는 조건에 안 맞는 `300` 의 락도 풀지 않고 **Next-Key Lock** 을 잡습니다. <br/>
`100` 앞, `100` 과 `200` 사이, `200` 과 `300` 사이 구간에도 락이 붙어서, 이 예제에서는 레코드 다섯 개와 구간 세 곳이 잠깁니다.

그래서 `150` 을 `INSERT` 하면 Gap Lock 에 막혀 기다리게 되고, 같은 조건으로 다시 읽어도 없던 row 가 생기지 않습니다. <br/>
대신 **조건에 맞지 않는 값의 INSERT 까지 막힐 수 있다**는 비용을 치릅니다.

<Ch38RepeatableReadRangeLocks />

|                              | READ COMMITTED    | REPEATABLE READ                |
| ---------------------------- | ----------------- | ------------------------------ |
| 조건에 안 맞는 레코드(`300`) | 읽은 직후 락을 풂 | Next-Key Lock 을 커밋까지 유지 |
| 빈 구간                      | 락 없음           | Gap Lock 이 걸림               |
| `150` INSERT                 | 바로 들어감       | 대기                           |
| Phantom Read                 | 발생할 수 있음    | 발생하지 않음                  |

## 🤔 인덱스를 못 타는 FullScan 에서의 락

마지막으로, 인덱스가 없는 컬럼으로 락을 거는 경우입니다.

```sql
SELECT * FROM token WHERE memo = 'b' FOR UPDATE;
```

`memo` 에는 인덱스가 없어서 `PRIMARY` 의 Leaf Node 를 처음부터 끝까지 훑는 수밖에 없고, 이것을 **풀 스캔**이라고 합니다.

- READ COMMITTED : 읽은 레코드에 일단 락을 걸고, 조건에 맞지 않으면 바로 풉니다. 끝까지 훑고 나면 조건에 맞는 `id = 2` 에 건 락만 남습니다.
- REPEATABLE READ : 조건에 안 맞아도 훑은 레코드의 락을 풀지 않습니다. `id` 1 부터 4 까지와 `supremum` 까지 모두 커밋까지 잠깁니다.

다른 트랜잭션이 `id = 3` 에 이미 락을 걸어두었다면, `memo` 가 `'b'` 가 아닌 row 를 찾는 쿼리여도 훑다가 거기서 기다리게 됩니다.

<Ch39FullScanLocks />

인덱스가 있는 컬럼으로 조회해도 옵티마이저의 실행 계획에 따라 풀 스캔이 될 수 있습니다. <br/>
그래서 락을 거는 쿼리는 `EXPLAIN` 으로 확인하고, `type` 이 `ALL` 이면 테이블 전체를 훑는다는 뜻이니 조심해야 합니다.

## 정리

1. InnoDB 의 테이블은 PK 기반 Clustered Index 이고, Leaf Node 에 row 전체가 들어 있습니다. Secondary Index 의 Leaf Node 에는 값과 PK 만 있어서, 조회할 때 트리를 두 번 탑니다.
2. 락은 row 가 아니라 **인덱스 레코드**에 걸리고, 탐색한 경로의 레코드에 순서대로 걸립니다. 어떤 인덱스로 찾느냐에 따라 잠기는 레코드가 달라집니다.
3. 락은 Record Lock(레코드), Gap Lock(구간), Next-Key Lock(앞 구간 + 레코드) 세 가지이고, `data_locks` 의 `lock_mode` 로 구분합니다.
4. 범위 조건은 조건 밖의 첫 레코드까지 읽습니다. READ COMMITTED 는 그 락을 바로 풀고, REPEATABLE READ 는 Next-Key Lock 으로 커밋까지 쥐어서 Phantom Read 를 막습니다.
5. 인덱스를 타지 못하면 풀 스캔으로 훑은 레코드가 모두 잠길 수 있으니, 락을 거는 쿼리는 `EXPLAIN` 으로 확인해야 합니다.

[다음 글](../innodb-lock-4-job-queue/index.md)에서는 이 락을 이용해 `SKIP LOCKED` 로 여러 서버가 작업을 나눠 가지는 작업 큐를 보겠습니다.
