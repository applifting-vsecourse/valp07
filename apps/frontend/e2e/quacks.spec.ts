import { expect, test, type Page } from "@playwright/test"

import { signIn } from "./signIn"

const API = "http://localhost:4050/api"

async function findQuackNotBy(page: Page, username: string): Promise<{ id: string }> {
  const quacks: { id: string; user: { username: string } }[] = await (
    await page.request.get(`${API}/quacks`)
  ).json()
  return quacks.find((quack) => quack.user.username !== username)!
}

test("author can post a quack and delete it", async ({ page }) => {
  const text = `E2E quack ${Date.now()}`
  await signIn(page, "caffeinatedduck@example.com", "password1")
  await page.goto("/quacks")

  await page.getByLabel("New quack").fill(text)
  await page.getByRole("button", { name: "Quack", exact: true }).click()
  const quack = page.getByRole("article").filter({ hasText: text })
  await expect(quack).toBeVisible()

  await quack.getByRole("button", { name: "Delete quack" }).click()
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click()
  await expect(quack).toHaveCount(0)
})

test("nobody can delete someone else's quack", async ({ page }) => {
  await signIn(page, "deepduckthoughts@example.com", "password2")
  await page.goto("/quacks")

  const othersQuack = page.getByRole("article").filter({ hasNotText: "@DeepDuckThoughts" }).first()
  await expect(othersQuack.getByRole("button", { name: "Delete quack" })).toHaveCount(0)

  // The button is hidden. Now skip the UI and ask the server directly.
  const notMine = await findQuackNotBy(page, "DeepDuckThoughts")
  const response = await page.request.delete(`${API}/quacks/${notMine.id}`)
  expect(response.status()).toBe(403)
})

test("admin can delete someone else's quack", async ({ browser }) => {
  const text = `Spam ${Date.now()}`
  const author = await browser.newPage()
  await signIn(author, "caffeinatedduck@example.com", "password1")
  await author.request.post(`${API}/quacks`, { data: { text } })

  const admin = await browser.newPage()
  await signIn(admin, "admin@example.com", "adminpassword")
  await admin.goto("/quacks")

  const quack = admin.getByRole("article").filter({ hasText: text })
  await expect(quack).toBeVisible()

  await quack.getByRole("button", { name: "Delete quack" }).click()
  await admin.getByRole("dialog").getByRole("button", { name: "Delete" }).click()
  await expect(quack).toHaveCount(0)
})

// Case 3.1
test("user can like a quack, reload, and take the like back", async ({ page }) => {
  const text = `Likeable quack ${Date.now()}`
  await signIn(page, "caffeinatedduck@example.com", "password1")
  await page.goto("/quacks")

  await page.getByLabel("New quack").fill(text)
  await page.getByRole("button", { name: "Quack", exact: true }).click()
  const quack = page.getByRole("article").filter({ hasText: text })
  await expect(quack).toBeVisible()

  const likeBtn = quack.getByRole("button", { name: /like/i })
  await expect(likeBtn).toHaveAttribute("aria-pressed", "false")
  await expect(likeBtn).toContainText("0")

  await likeBtn.click()
  await expect(likeBtn).toHaveAttribute("aria-pressed", "true")
  await expect(likeBtn).toContainText("1")

  await page.reload()
  const quackAfterReload = page.getByRole("article").filter({ hasText: text })
  const likeBtnAfterReload = quackAfterReload.getByRole("button", { name: /like/i })
  await expect(likeBtnAfterReload).toHaveAttribute("aria-pressed", "true")
  await expect(likeBtnAfterReload).toContainText("1")

  await likeBtnAfterReload.click()
  await expect(likeBtnAfterReload).toHaveAttribute("aria-pressed", "false")
  await expect(likeBtnAfterReload).toContainText("0")
})

// Case 3.2
test("two users like the same quack and see the combined count", async ({ browser }) => {
  const text = `Shared like quack ${Date.now()}`
  const alice = await browser.newPage()
  await signIn(alice, "caffeinatedduck@example.com", "password1")
  await alice.request.post(`${API}/quacks`, { data: { text } })
  await alice.goto("/quacks")

  const bob = await browser.newPage()
  await signIn(bob, "deepduckthoughts@example.com", "password2")
  await bob.goto("/quacks")

  const aliceQuack = alice.getByRole("article").filter({ hasText: text })
  const bobQuack = bob.getByRole("article").filter({ hasText: text })

  await aliceQuack.getByRole("button", { name: /like/i }).click()
  await bobQuack.getByRole("button", { name: /like/i }).click()

  await alice.reload()
  await bob.reload()

  await expect(
    alice
      .getByRole("article")
      .filter({ hasText: text })
      .getByRole("button", { name: /like/i }),
  ).toContainText("2")
  await expect(
    bob
      .getByRole("article")
      .filter({ hasText: text })
      .getByRole("button", { name: /like/i }),
  ).toContainText("2")

  await alice
    .getByRole("article")
    .filter({ hasText: text })
    .getByRole("button", { name: /like/i })
    .click()
  await bob.reload()

  const bobBtn = bob
    .getByRole("article")
    .filter({ hasText: text })
    .getByRole("button", { name: /like/i })
  await expect(bobBtn).toHaveAttribute("aria-pressed", "true")
  await expect(bobBtn).toContainText("1")
})
