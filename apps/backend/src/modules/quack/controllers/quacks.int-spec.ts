import { PrismaService } from '@/core/prisma/prisma.service';
import {
  cleanDatabase,
  createIntegrationApp,
  signUpAndSignIn,
} from '@/test/integration-app';
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';

describe('GET /api/quacks (integration)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    const ctx = await createIntegrationApp();
    app = ctx.app;
    prisma = ctx.prisma;
  });

  beforeEach(async () => {
    await cleanDatabase(prisma);
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns 401 when signed out', async () => {
    await request(app.getHttpServer()).get('/api/quacks').expect(401);
  });

  it('returns 200 when signed in', async () => {
    const agent = await signUpAndSignIn(app);

    const response = await agent.get('/api/quacks').expect(200);
    expect(Array.isArray(response.body)).toBe(true);
  });

  // Case 2.1
  it('returns 401 when signed-out visitor likes or unlikes a quack', async () => {
    const agent = await signUpAndSignIn(app);
    const created = await agent
      .post('/api/quacks')
      .send({ text: 'Hello' })
      .expect(201);
    const quackId = (created.body as { id: string }).id;

    await request(app.getHttpServer())
      .post(`/api/quacks/${quackId}/like`)
      .expect(401);
    await request(app.getHttpServer())
      .delete(`/api/quacks/${quackId}/like`)
      .expect(401);
  });

  // Case 2.2
  it('likes a quack and reflects likeCount and likedByMe in the feed', async () => {
    const agent = await signUpAndSignIn(app);
    const created = await agent
      .post('/api/quacks')
      .send({ text: 'Like me' })
      .expect(201);
    const quackId = (created.body as { id: string }).id;

    const likeRes = await agent.post(`/api/quacks/${quackId}/like`).expect(200);
    expect(likeRes.body).toEqual({ likeCount: 1, likedByMe: true });

    const feedRes = await agent.get('/api/quacks').expect(200);
    const item = (
      feedRes.body as Array<{
        id: string;
        likeCount: number;
        likedByMe: boolean;
      }>
    ).find((q) => q.id === quackId);
    expect(item?.likeCount).toBe(1);
    expect(item?.likedByMe).toBe(true);
  });

  // Case 2.3
  it('liking the same quack twice is idempotent', async () => {
    const agent = await signUpAndSignIn(app);
    const created = await agent
      .post('/api/quacks')
      .send({ text: 'Idempotent like' })
      .expect(201);
    const quackId = (created.body as { id: string }).id;

    await agent.post(`/api/quacks/${quackId}/like`).expect(200);
    const secondRes = await agent
      .post(`/api/quacks/${quackId}/like`)
      .expect(200);
    expect(secondRes.body).toEqual({ likeCount: 1, likedByMe: true });
  });

  // Case 2.4
  it('unlikes a quack and decrements likeCount', async () => {
    const agent = await signUpAndSignIn(app);
    const created = await agent
      .post('/api/quacks')
      .send({ text: 'Unlike me' })
      .expect(201);
    const quackId = (created.body as { id: string }).id;

    await agent.post(`/api/quacks/${quackId}/like`).expect(200);
    const unlikeRes = await agent
      .delete(`/api/quacks/${quackId}/like`)
      .expect(200);
    expect(unlikeRes.body).toEqual({ likeCount: 0, likedByMe: false });

    const feedRes = await agent.get('/api/quacks').expect(200);
    const item = (
      feedRes.body as Array<{
        id: string;
        likeCount: number;
        likedByMe: boolean;
      }>
    ).find((q) => q.id === quackId);
    expect(item?.likeCount).toBe(0);
    expect(item?.likedByMe).toBe(false);
  });

  // Case 2.5
  it('unliking a quack not liked by the user is idempotent', async () => {
    const agent = await signUpAndSignIn(app);
    const created = await agent
      .post('/api/quacks')
      .send({ text: 'Not liked' })
      .expect(201);
    const quackId = (created.body as { id: string }).id;

    const unlikeRes = await agent
      .delete(`/api/quacks/${quackId}/like`)
      .expect(200);
    expect(unlikeRes.body).toEqual({ likeCount: 0, likedByMe: false });
  });

  // Case 2.6
  it('accumulates likes from multiple users independently', async () => {
    const alice = await signUpAndSignIn(app, {
      email: 'alice@example.com',
      name: 'Alice',
    });
    const bob = await signUpAndSignIn(app, {
      email: 'bob@example.com',
      name: 'Bob',
    });

    const created = await alice
      .post('/api/quacks')
      .send({ text: 'Popular quack' })
      .expect(201);
    const quackId = (created.body as { id: string }).id;

    await alice.post(`/api/quacks/${quackId}/like`).expect(200);
    await bob.post(`/api/quacks/${quackId}/like`).expect(200);

    const aliceFeed = await alice.get('/api/quacks').expect(200);
    const aliceItem = (
      aliceFeed.body as Array<{
        id: string;
        likeCount: number;
        likedByMe: boolean;
      }>
    ).find((q) => q.id === quackId);
    expect(aliceItem?.likeCount).toBe(2);
    expect(aliceItem?.likedByMe).toBe(true);

    await alice.delete(`/api/quacks/${quackId}/like`).expect(200);

    const bobFeed = await bob.get('/api/quacks').expect(200);
    const bobItem = (
      bobFeed.body as Array<{
        id: string;
        likeCount: number;
        likedByMe: boolean;
      }>
    ).find((q) => q.id === quackId);
    expect(bobItem?.likeCount).toBe(1);
    expect(bobItem?.likedByMe).toBe(true);
  });

  // Case 2.7
  it('likes a reply and persists on replies endpoint', async () => {
    const agent = await signUpAndSignIn(app);
    const parent = await agent
      .post('/api/quacks')
      .send({ text: 'Parent' })
      .expect(201);
    const parentId = (parent.body as { id: string }).id;

    const reply = await agent
      .post(`/api/quacks/${parentId}/replies`)
      .send({ text: 'Reply' })
      .expect(201);
    const replyId = (reply.body as { id: string }).id;

    const likeRes = await agent.post(`/api/quacks/${replyId}/like`).expect(200);
    expect(likeRes.body).toEqual({ likeCount: 1, likedByMe: true });

    const repliesRes = await agent
      .get(`/api/quacks/${parentId}/replies`)
      .expect(200);
    const item = (
      repliesRes.body as Array<{
        id: string;
        likeCount: number;
        likedByMe: boolean;
      }>
    ).find((r) => r.id === replyId);
    expect(item?.likeCount).toBe(1);
    expect(item?.likedByMe).toBe(true);
  });

  // Case 2.8
  it('returns 404 when liking or unliking a non-existent quack', async () => {
    const agent = await signUpAndSignIn(app);

    await agent.post('/api/quacks/non-existent-id/like').expect(404);
    await agent.delete('/api/quacks/non-existent-id/like').expect(404);
  });

  // Case 2.9
  it('rejects liking a deleted (tombstoned) quack', async () => {
    const agent = await signUpAndSignIn(app);
    const parent = await agent
      .post('/api/quacks')
      .send({ text: 'Parent to delete' })
      .expect(201);
    const parentId = (parent.body as { id: string }).id;

    await agent
      .post(`/api/quacks/${parentId}/replies`)
      .send({ text: 'Keep parent as tombstone' })
      .expect(201);
    await agent.delete(`/api/quacks/${parentId}`).expect(204);

    await agent.post(`/api/quacks/${parentId}/like`).expect(400);
  });
});
