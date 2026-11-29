# Quack Likes — Test Cases

Feature: Users can like a quack (or reply) once, see the like count and whether they liked it, and take their like back.

---

## 1. Rules (Unit Tests)

### Backend service rules

#### 1.1 Liking a quack increments like count and marks it as liked

- **Given** a signed-in user and an existing non-deleted quack with 0 likes
- **When** the user likes the quack
- **Then** the repository records the like for `(quackId, userId)` and returns the updated like state (`likeCount: 1`, `likedByMe: true`)

#### 1.2 Liking an own quack is allowed

- **Given** a signed-in user who authored a quack
- **When** the user likes their own quack
- **Then** the like is recorded and `likeCount` increases by 1

#### 1.3 Liking a reply is allowed

- **Given** a signed-in user and an existing non-deleted reply (`replyToId` is set)
- **When** the user likes the reply
- **Then** the like is recorded for the reply and its `likeCount` increases by 1

#### 1.4 Liking a non-existent quack throws NotFoundException

- **Given** a signed-in user and a quack ID that does not exist
- **When** the user attempts to like the quack
- **Then** a `NotFoundException` is thrown and no like is recorded

#### 1.5 Liking a deleted (tombstoned) quack is rejected

- **Given** a signed-in user and a quack with `deletedAt` set (tombstone)
- **When** the user attempts to like the deleted quack
- **Then** a `BadRequestException` (or `NotFoundException`) is thrown and no like is recorded

#### 1.6 Unliking a quack decrements like count and clears liked state

- **Given** a signed-in user who has previously liked a quack (`likeCount: 1`, `likedByMe: true`)
- **When** the user unlikes the quack
- **Then** the repository removes the like for `(quackId, userId)` and returns `likeCount: 0`, `likedByMe: false`

#### 1.7 Unliking a non-existent quack throws NotFoundException

- **Given** a signed-in user and a quack ID that does not exist
- **When** the user attempts to unlike the quack
- **Then** a `NotFoundException` is thrown

### Frontend component rules

#### 1.8 Quack renders like button and count (including 0)

- **Given** a non-deleted quack with `likeCount: 0` and `likedByMe: false`
- **When** the quack item is rendered
- **Then** the like button is visible, not pressed (`aria-pressed="false"`), and displays `0`

#### 1.9 Quack renders active liked state when already liked

- **Given** a non-deleted quack with `likeCount: 3` and `likedByMe: true`
- **When** the quack item is rendered
- **Then** the like button is visible in the liked state (`aria-pressed="true"`) and displays `3`

#### 1.10 Clicking like button triggers like/unlike callback

- **Given** a rendered quack item with `likedByMe: false` (or `true`)
- **When** the user clicks the like button
- **Then** the like handler is called when `likedByMe` is `false`, or the unlike handler is called when `likedByMe` is `true`

#### 1.11 Deleted (tombstoned) quack does not render a like button

- **Given** a tombstoned quack (`deletedAt` is set)
- **When** the quack item is rendered
- **Then** no like button is rendered on the tombstone

---

## 2. API Behaviour (Integration Tests)

### 2.1 Signed-out visitor cannot like or unlike a quack

- **Given** a signed-out visitor and an existing quack
- **When** the visitor sends `POST /api/quacks/:id/like` or `DELETE /api/quacks/:id/like`
- **Then** the API returns `401 Unauthorized`

### 2.2 Liking a quack returns updated state and updates the feed

- **Given** a signed-in user and an existing quack with `likeCount: 0`
- **When** the user sends `POST /api/quacks/:id/like`
- **Then** the API returns `200 OK` (or `201`) with `likeCount: 1` and `likedByMe: true`, and `GET /api/quacks` reflects `likeCount: 1` and `likedByMe: true` for that user

### 2.3 Liking the same quack twice is idempotent

- **Given** a signed-in user who has already liked a quack (`likeCount: 1`)
- **When** the user sends `POST /api/quacks/:id/like` a second time
- **Then** the API succeeds (`200 OK`) without error, no duplicate row is created in the database, and `likeCount` remains `1` with `likedByMe: true`

### 2.4 Unliking a quack removes the like and decrements count

- **Given** a signed-in user who has liked a quack (`likeCount: 1`)
- **When** the user sends `DELETE /api/quacks/:id/like`
- **Then** the API returns `200 OK` with `likeCount: 0` and `likedByMe: false`, and `GET /api/quacks` reflects `likeCount: 0` and `likedByMe: false`

### 2.5 Unliking a quack not liked by the user is idempotent

- **Given** a signed-in user who has not liked a quack (`likeCount: 0`)
- **When** the user sends `DELETE /api/quacks/:id/like`
- **Then** the API succeeds (`200 OK`), `likeCount` remains `0` (never negative), and `likedByMe` is `false`

### 2.6 Multiple users liking the same quack accumulate counts independently

- **Given** two signed-in users (Alice and Bob) and a quack with `likeCount: 0`
- **When** Alice likes the quack and Bob likes the quack
- **Then** `GET /api/quacks` returns `likeCount: 2` and `likedByMe: true` for both; when Alice unlikes it, `GET /api/quacks` returns `likeCount: 1` with `likedByMe: false` for Alice and `likedByMe: true` for Bob

### 2.7 Liking a reply works and persists

- **Given** a signed-in user and an existing reply to a quack
- **When** the user sends `POST /api/quacks/:replyId/like`
- **Then** the API returns `200 OK` with `likeCount: 1` and `likedByMe: true`, and `GET /api/quacks/:parentId/replies` includes `likeCount: 1` and `likedByMe: true` for that reply

### 2.8 Liking or unliking a non-existent quack returns 404

- **Given** a signed-in user and a non-existent quack ID
- **When** the user sends `POST /api/quacks/:id/like` or `DELETE /api/quacks/:id/like`
- **Then** the API returns `404 Not Found`

### 2.9 Liking a deleted (tombstoned) quack is rejected

- **Given** a signed-in user and a parent quack that was deleted while having active replies (tombstoned)
- **When** the user sends `POST /api/quacks/:id/like`
- **Then** the API returns `400 Bad Request` (or `404 Not Found`) and does not record a like

---

## 3. End-to-End Flows (Playwright)

### 3.1 User likes a quack, reloads the page, and takes the like back

- **Given** a signed-in user on the `/quacks` feed viewing a quack with `0` likes
- **When** the user clicks the like button on that quack
- **Then** the like button shows the active liked state and the count updates from `0` to `1`
- **When** the user reloads the page
- **Then** the quack still shows `1` and the like button remains in the active liked state
- **When** the user clicks the like button again
- **Then** the like button returns to the unliked state and the count drops from `1` to `0`

### 3.2 Two users like the same quack and see the combined count

- **Given** Alice and Bob are signed in on separate browser pages viewing the same quack with `0` likes
- **When** Alice likes the quack and Bob likes the quack
- **Then** after refreshing, both Alice and Bob see a like count of `2` in the active liked state
- **When** Alice unlikes the quack and Bob refreshes
- **Then** Alice sees `1` (unliked) and Bob sees `1` (still liked)
