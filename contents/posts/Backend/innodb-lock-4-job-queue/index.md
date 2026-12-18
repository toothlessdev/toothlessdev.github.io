---
title: InnoDB 락과 MVCC 4 - DB를 활용한 작업 큐와 SKIP LOCKED
createdAt: 2026-12-18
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

:::info 🎬 InnoDB 락과 MVCC 시리즈

1. [락 vs MVCC, 그리고 둘의 경계를 정하는 격리 수준](../innodb-lock-1-version-chain/index.md)
2. [락을 걸고 읽으면 벌어지는 일 (FOR UPDATE, 공유락과 배타락)](../innodb-lock-2-locking-read/index.md)
3. [B+Tree 와 인덱스 레코드 락](../innodb-lock-3-index-record-lock/index.md)
4. **DB를 활용한 작업 큐와 SKIP LOCKED**
5. [B+Tree 인덱스의 락 순서에 의해 발생하는 데드락](../innodb-lock-5-deadlock/index.md)

:::

[이전 글](../innodb-lock-3-index-record-lock/index.md)에서는 락이 row 가 아니라 인덱스 레코드에 걸리고, 어떤 인덱스를 타느냐에 따라 잠기는 범위가 달라지는 것을 봤습니다. <br/>
이번 글에서는 이 락을 실무에서 가장 많이 쓰는 곳 중 하나인 **작업 큐**에 적용해 보겠습니다.

## 🛠️ 작업 큐

서버가 여러 대 떠 있고, 처리할 작업이 `job` 테이블에 쌓여 있습니다. <br/>
서버들은 `READY` 상태인 작업을 하나씩 가져가 처리하는데, 이때 **같은 작업을 두 서버가 가져가면 안 되고**, **서버가 중간에 죽어도 작업이 사라지면 안 됩니다.**

:::details 🤔 메시지 브로커를 활용한 작업큐 ?

작업 큐라고 하면 Kafka 같은 메시지 브로커를 먼저 떠올리기도 합니다. <br/>
처리량이 아주 크거나, 이벤트를 여러 소비자가 각자 읽거나, 같은 키의 순서를 보장해야 한다면 브로커가 맞습니다. <br/>

반대로 작업을 만드는 일이 **DB 변경과 같은 트랜잭션**이어야 하거나, 작업마다 실패, 재시도, 지연 실행 같은 상태를 SQL 로 관리해야 하거나, 인프라를 늘리고 싶지 않다면 **DB 테이블을 큐로 쓰는 방식**이 충분히 현실적입니다.
:::

<br/>

가장 단순한 방법은 `READY` 인 작업 하나를 조회해서 가져가는 것입니다.

```sql
SELECT * FROM job WHERE status = 'READY' LIMIT 1;
```

일반 `SELECT` 는 락을 걸지 않기 때문에, 두 서버가 동시에 조회하면 둘 다 같은 1번 작업을 받아 같은 작업이 중복으로 처리될 수 있습니다

<br/>

### 배타락을 사용하면 ?

`FOR UPDATE` 를 붙이면 먼저 온 서버 A 가 1번 작업을 잠그고, 서버 B 는 같은 1번을 잠그려다 기다립니다. <br/>
중복은 막았지만, 2번 작업이 비어 있는데도 B 는 1번이 잡고있는 락이 풀리기를 기다리며 한 줄로 서게 되고, 서버를 늘려도 처리량이 늘지 않습니다.

### SKIP LOCKED

MySQL 8.0 부터 지원하는 `SKIP LOCKED` 는 다른 트랜잭션이 잠가 둔 row 를 **기다리지 않고 건너뛰는** 옵션입니다

```sql
SELECT * FROM job
WHERE status = 'READY'
LIMIT 1
FOR UPDATE SKIP LOCKED;
```

A 가 1번을 잠그고 있으면 B 는 1번을 건너뛰고 2번을 가져갑니다. <br/>
인덱스를 순서대로 읽다가 잠긴 레코드를 만나면 기다리지 않고 다음 레코드로 넘어가고, `LIMIT` 은 건너뛴 row 가 아니라 **락을 얻은 row** 만 셉니다. <br/>
예를 들어 1, 3번이 잠겨 있으면 `LIMIT 2` 는 2, 4번을 가져옵니다. 남은 row 가 부족하면 요청한 개수보다 적게, 0건일 수도 있습니다.

"아무 작업이나 하나만 가져가면 되는" 큐에서는 어느 row 를 먼저 처리하는지가 중요하지 않기 때문에, 건너뛰어도 문제가 없습니다.

<Ch40SkipLocked />

## 🔐 락을 쥔 채로 처리하면 안 된다

그런데 이렇게 가져간 작업을 처리하는 동안 락을 계속 쥐고 있으면 문제가 생깁니다.

- 작업이 오래 걸리면 그만큼 **긴 트랜잭션**이 되고, 커넥션도 그동안 묶여 있습니다.
- 락이 풀리는 시점이 커밋이나 롤백뿐이라서, 처리 상태를 다른 곳에서 알 수 없습니다.

그래서 락은 **작업을 집는 순간에만** 쥐고, "이 작업은 누가 처리 중이다" 라는 사실은 **row 의 값**으로 남깁니다. <br/>
이렇게 처리하겠다고 기한을 걸어 두는 방식을 **lease** 라고 합니다.

## 💸 lease : 점유를 row 에 적는다

`job` 테이블에 컬럼 네 개를 둡니다.

| 컬럼            | 의미                                  |
| --------------- | ------------------------------------- |
| `status`        | `READY`, `RUNNING`, `DONE`            |
| `owner`         | 지금 처리 중인 서버                   |
| `lease_until`   | 이 시각까지는 `owner` 의 작업이다     |
| `lease_version` | 점유가 바뀔 때마다 1 씩 올라가는 번호 |

서버는 `SKIP LOCKED` 로 작업을 집고, 점유를 적고, 바로 `COMMIT` 합니다.

```sql
BEGIN;

-- READY 이거나 lease_until 이 지난 job 을 SKIP LOCKED 로 SELECT
SELECT id, lease_version FROM job
WHERE status = 'READY'
   OR (status = 'RUNNING' AND lease_until < NOW())
LIMIT 1
FOR UPDATE SKIP LOCKED;

-- "A 라는 서버가 실행중이고 5분뒤에 반납" 이라는 마크만 찍고
UPDATE job
SET status = 'RUNNING',
    owner = 'A',
    lease_until = NOW() + INTERVAL 5 MINUTE,
    lease_version = :lease_version + 1
WHERE id = :id;

-- 바로 LOCK 해제 !
COMMIT;
```

서버는 `SELECT` 로 받은 `id` 와 새로 올린 `lease_version`(`:lease_version + 1`)을 **자기 메모리에 보관**해 둡니다. 나중에 완료를 기록할 때 쓰기 위해서입니다.

`COMMIT` 하면 락은 바로 풀리지만, 점유는 row 의 값으로 남아 있습니다. <br/>
이제 A 가 처리하는 동안은 락이 없어도 다른 서버가 이 작업을 가져가지 못합니다. `lease_until` 이 아직 지나지 않았기 때문입니다.

<br/>

### 서버가 멈추면 ??

A 가 12시 정각에 작업을 집고 기한을 12시 5분으로 적었는데, 처리하다가 멈췄다고 해 보겠습니다.

- **12:03** : B 가 조회하지만 `lease_until` 이 12:05 라서 조건에 맞지 않아 건너뜁니다. 멈춘 A 의 작업을 가로채지 않습니다.
- **12:06** : 기한이 지났으므로 B 가 이어받습니다. `owner` 는 B, `lease_version` 은 2 가 됩니다.

락은 커넥션이 끊기면 사라지지만, row 의 값은 남습니다. <br/>
그래서 다른 서버가 그 값을 보고 **기한이 지난 작업만** 이어받을 수 있습니다.

기한이 지났다고 해서 무언가 자동으로 풀리는 것은 아닙니다. 풀 락은 `COMMIT` 에서 이미 풀렸고, `lease_until` 은 시간이 지나도 스스로 아무 일도 하지 않는 컬럼일 뿐입니다. <br/>
만료는 **다른 서버가 조회하는 순간** `lease_until < NOW()` 를 비교하면서 판정됩니다.

<Ch41LeaseOnRow />

## ⏰ 완료 기록이 늦는다면 ?!

이어받은 뒤에도 문제가 하나 남아 있습니다. <br/>
멈춘 줄 알았던 A 가 사실은 느리게 돌고 있었다면, 처리를 끝내고 뒤늦게 **완료를 기록**하려고 할 겁니다. <br/>
이미 B 가 이어받아 처리 중인 작업을 A 가 `DONE` 으로 바꿔 버리면 안 됩니다.

완료를 기록할 때 `owner` 와 `lease_version` 을 **조건에 넣으면** 됩니다.

```sql
UPDATE job SET status = 'DONE'
WHERE id = :id
  AND owner = 'A'
  AND lease_version = :lease_version;
```

A 가 보관해 둔 `lease_version` 은 1 이지만, 이 시점의 row 는 `owner = 'B'`, `lease_version = 2` 라서 조건에 맞지 않고, **0건이 갱신됩니다.** <br/>
서버는 갱신된 row 수(affected rows)가 0이면 "내 점유는 이미 넘어갔다" 고 알고 결과를 버립니다.

B 는 자기가 보관한 `owner = 'B'`, `lease_version = 2` 로 같은 쿼리를 보내므로 1건이 갱신됩니다. <br/>
늦게 온 기록은 걸러내고, **현재 점유자의 기록만** 받는 것입니다. <br/>
읽을 때의 버전과 쓸 때의 버전이 같은지 확인하는 이 방식을 **낙관적 락**이라고 합니다.

<Ch42VersionFence />

### 한계

버전 번호가 막는 것은 **늦게 온 완료 기록**뿐입니다. <br/>
처리가 7분 걸리는 작업이라면 5분 기한이 지난 12시 6분에 B 가 이어받아도 A 는 계속 돌고 있어서, 두 서버가 같은 작업을 **겹쳐서 처리**하게 됩니다.

그래서 이 구조에서는 작업을 두 번 처리해도 결과가 같도록 **멱등하게** 만들어 두는 것이 보통 필요합니다. <br/>
기한도 처리 시간보다 넉넉히 잡거나, 처리 중에 `lease_until` 을 연장하는 방법을 함께 씁니다.

## 정리

1. 일반 `SELECT` 는 같은 작업을 두 서버가 가져가고, `FOR UPDATE` 는 중복은 막지만 뒤 서버가 앞 서버의 락을 기다립니다. `SKIP LOCKED` 는 잠긴 row 를 건너뛰어서 서버들이 서로 다른 작업을 나눠 가집니다.
2. 처리하는 동안 락을 쥐면 긴 트랜잭션이 되므로, 락은 작업을 집는 순간에만 쥐고 `owner`, `lease_until` 로 점유를 row 에 적습니다. 이것이 lease 입니다.
3. 서버가 멈추면 락은 사라지지만 row 의 값은 남습니다. 다른 서버는 `lease_until` 이 지난 작업만 이어받습니다.
4. 완료를 기록할 때 `owner` 와 `lease_version` 을 조건에 넣으면, 이미 점유가 넘어간 서버의 늦은 기록은 0건 갱신으로 걸러집니다.
5. 다만 처리 자체는 겹쳐 돌 수 있어서, 두 번 처리해도 결과가 같게 만들어야 합니다.

[다음 글](../innodb-lock-5-deadlock/index.md)에서는 락을 서로 반대 순서로 잡아서 생기는 데드락을 보겠습니다.
