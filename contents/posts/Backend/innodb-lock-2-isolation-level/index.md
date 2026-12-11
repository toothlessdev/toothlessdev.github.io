---
title: InnoDB 락 2 - 격리 수준
createdAt: 2026-12-05
category: Backend
description: READ COMMITTED 와 REPEATABLE READ 가 스냅샷 선을 어디에 놓는지, 격리 수준이 스냅샷 선과 락 범위를 정하는 설정임을 봅니다
comment: true
head:
    - - meta
      - name: keywords
        content: InnoDB, 격리 수준, READ COMMITTED, REPEATABLE READ, MVCC
---

<script setup>
import Ch10ReadCommittedSnapshot from "./Ch10ReadCommittedSnapshot.vue";
import Ch11RepeatableReadSnapshot from "./Ch11RepeatableReadSnapshot.vue";
import Ch12TwoReadersTwoVersions from "./Ch12TwoReadersTwoVersions.vue";
import Ch13SerializableAndReadUncommitted from "./Ch13SerializableAndReadUncommitted.vue";
import Ch14IsolationLevelKnobs from "./Ch14IsolationLevelKnobs.vue";
</script>

[이전 글](../innodb-lock-1-version-chain/index.md)에서는 MVCC 와 Lock 에 대해서 살펴봤습니다.

MVCC 는 UndoLog 체인을 통해 변경이 일어날 때 마다 이전 버전을 저장하고, 트랜잭션에서 어떤 버전을 읽을지를 결정하게 됩니다. <br/>
트랜잭션에서 어떤 버전을 읽을지는 격리 수준에 따라 달라지게 됩니다.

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
