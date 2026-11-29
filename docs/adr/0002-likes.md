# 2. QuackLike join table for quack likes

## Status

Accepted

## Context

Users want to show they like a quack (or reply) without having to reply. Every non-deleted quack and reply needs a like button and a like count, each user may like a given quack at most once, and users can take their like back.

From our test specification (`cases.md`), the data model must support:

1. **Per-user uniqueness and `likedByMe` state:** Knowing whether the currently signed-in user has liked each quack across reloads and enforcing at most one like per `(quackId, userId)`.
2. **Idempotent like and unlike operations:** Repeated `POST /api/quacks/:id/like` or `DELETE /api/quacks/:id/like` requests must leave the count and state accurate without errors or negative counts.
3. **Consistency on deletions:** Deleting a quack (hard delete) or a user must clean up associated likes without leaving stale counts.
4. **Replies as likeable quacks:** Replies live in the `quack` table (`replyToId`), so likes must apply uniformly to both top-level quacks and replies while rejecting likes on tombstoned (`deletedAt !== null`) quacks.

## Decision

Store likes in a dedicated `QuackLike` join table (`quack_like`) with a composite unique constraint on `(quackId, userId)` and derive `likeCount` and `likedByMe` at query time:

- **Schema:** Add `model QuackLike` with `id`, `quackId` (FK to `Quack.id`, `onDelete: Cascade`), `userId` (FK to `User.id`, `onDelete: Cascade`), `createdAt`, `@@unique([quackId, userId])`, and `@@index([quackId])` (mirroring `PollVote` in `prisma/schema.prisma`).
- **Counting and user state:** Derive `likeCount` via Prisma `_count: { select: { likes: true } }` and `likedByMe` via a filtered `likes: { where: { userId }, select: { id: true } }` check on quack/reply queries.
- **Idempotency:** Like creation handles duplicate `(quackId, userId)` cleanly (e.g. `upsert` or catching unique violation `P2002`), and unlike uses `deleteMany({ where: { quackId, userId } })`.

## Options considered

- **Option 1: `QuackLike` join table with `@@unique([quackId, userId])`, count derived at query time (Chosen)**
  - Guarantees a single source of truth so `likeCount` can never drift out of sync with actual likes (including on cascading user or quack deletions).
  - Enforces one-like-per-user at the database level, makes idempotent like/unlike straightforward, and preserves per-user rows for any future features (such as listing who liked a quack).
- **Option 2: Counter column (`likeCount`) on `Quack` only (Rejected)**
  - Cannot enforce the one-like-per-user rule, cannot compute `likedByMe` across page reloads, and cannot support idempotent like/unlike. Retroactively adding per-user tracking later would not recover historical likes.
- **Option 3: `QuackLike` join table + denormalized `likeCount` column on `Quack` (Rejected)**
  - Requires transactional counter updates on every like/unlike and risks counter drift on cascading `User` deletions or concurrent writes. The added complexity is unnecessary at our current scale when `@@index([quackId])` keeps query-time counts fast, and a cached counter can still be added later without data loss if read volume ever demands it.

## Consequences

1. **Query-time aggregation:** Feed, single-quack, and reply queries include `_count.likes` and a `userId`-filtered `likes` selection to populate `likeCount` and `likedByMe`.
2. **Database migration required:** Adding `quack_like` with `@@unique([quackId, userId])` and `@@index([quackId])` requires a new Prisma migration.
3. **Tombstone and deletion handling:** Service-layer checks must reject likes on quacks where `deletedAt !== null`, and when a quack is scrubbed into a tombstone, its existing `QuackLike` rows should be deleted (mirroring attached polls).
4. **Reversibility:** Adding a denormalized `likeCount` column later is a low-risk additive migration backfilled from `quack_like`; no data or capability is locked out.
