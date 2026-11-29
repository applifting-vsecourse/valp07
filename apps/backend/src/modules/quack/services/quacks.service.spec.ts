// Example unit test — the pattern to copy for your own services.
// The repository is mocked, so the test exercises the service in isolation.
import { Poll } from '@/modules/quack/domain/poll';
import { Quack } from '@/modules/quack/domain/quack';
import { QuackRepository } from '@/modules/quack/repositories/quack.repository';
import { Identity } from '@/shared/auth/domain/identity';
import { mock } from 'jest-mock-extended';
import { QuacksService } from './quacks.service';

const aQuack = (overrides: Partial<Quack> = {}): Quack => ({
  id: 'q1',
  text: 'quack quack',
  userId: 'u1',
  createdAt: new Date('2026-01-01T12:00:00Z'),
  updatedAt: new Date('2026-01-01T12:00:00Z'),
  user: { id: 'u1', name: 'Caffeinated Duck', username: 'CaffeinatedDuck' },
  ...overrides,
});

const aPoll = (overrides: Partial<Poll> = {}): Poll => ({
  id: 'p1',
  quackId: 'q1',
  options: [
    {
      id: 'opt1',
      pollId: 'p1',
      text: 'Yes',
      order: 0,
      voteCount: 1,
      percentage: 100,
    },
    {
      id: 'opt2',
      pollId: 'p1',
      text: 'No',
      order: 1,
      voteCount: 0,
      percentage: 0,
    },
  ],
  totalVotes: 1,
  userVotedOptionId: 'opt1',
  createdAt: new Date('2026-01-01T12:00:00Z'),
  updatedAt: new Date('2026-01-01T12:00:00Z'),
  ...overrides,
});

describe('QuacksService', () => {
  it('returns quacks from the repository', async () => {
    const quacks = [aQuack()];
    const repository = mock<QuackRepository>();
    repository.getQuacks.mockResolvedValue(quacks);

    const service = new QuacksService(repository);

    await expect(service.getQuacks(undefined, 'u1')).resolves.toEqual(quacks);
    expect(repository.getQuacks).toHaveBeenCalledTimes(1);
    expect(repository.getQuacks).toHaveBeenCalledWith(
      undefined,
      'u1',
      undefined,
    );
  });

  it('passes search query to the repository', async () => {
    const quacks = [aQuack({ text: 'duck pond' })];
    const repository = mock<QuackRepository>();
    repository.getQuacks.mockResolvedValue(quacks);

    const service = new QuacksService(repository);

    await expect(service.getQuacks('duck', 'u1', true)).resolves.toEqual(
      quacks,
    );
    expect(repository.getQuacks).toHaveBeenCalledWith('duck', 'u1', true);
  });

  it('creates a quack owned by the signed-in user', async () => {
    const created = aQuack({ id: 'q2', text: 'hello' });
    const repository = mock<QuackRepository>();
    repository.createQuack.mockResolvedValue(created);

    const service = new QuacksService(repository);
    const user = { id: 'u1' } as Identity;

    await expect(service.createQuack(user, { text: 'hello' })).resolves.toEqual(
      created,
    );
    // the author comes from the session, not from the caller's payload
    expect(repository.createQuack).toHaveBeenCalledWith({
      text: 'hello',
      mood: undefined,
      userId: 'u1',
      pollOptions: undefined,
    });
  });

  it('creates a quack with a mood and poll', async () => {
    const created = aQuack({
      id: 'q3',
      text: 'feeling funny',
      mood: 'silly',
      poll: aPoll(),
    });
    const repository = mock<QuackRepository>();
    repository.createQuack.mockResolvedValue(created);

    const service = new QuacksService(repository);
    const user = { id: 'u1' } as Identity;

    await expect(
      service.createQuack(user, {
        text: 'feeling funny',
        mood: 'silly',
        poll: { options: ['Yes', 'No'] },
      }),
    ).resolves.toEqual(created);
    expect(repository.createQuack).toHaveBeenCalledWith({
      text: 'feeling funny',
      mood: 'silly',
      userId: 'u1',
      pollOptions: ['Yes', 'No'],
    });
  });

  it('casts a vote on a poll', async () => {
    const poll = aPoll();
    const repository = mock<QuackRepository>();
    repository.vote.mockResolvedValue(poll);

    const service = new QuacksService(repository);
    const user = { id: 'u1' } as Identity;

    await expect(service.vote('p1', user, 'opt1')).resolves.toEqual(poll);
    expect(repository.vote).toHaveBeenCalledWith('p1', 'u1', 'opt1');
  });

  it('retracts a vote on a poll', async () => {
    const poll = aPoll({ totalVotes: 0, userVotedOptionId: null });
    const repository = mock<QuackRepository>();
    repository.retractVote.mockResolvedValue(poll);

    const service = new QuacksService(repository);
    const user = { id: 'u1' } as Identity;

    await expect(service.retractVote('p1', user)).resolves.toEqual(poll);
    expect(repository.retractVote).toHaveBeenCalledWith('p1', 'u1');
  });

  it('deletes a quack as author', async () => {
    const repository = mock<QuackRepository>();
    repository.getQuackById.mockResolvedValue({
      id: 'q1',
      userId: 'u1',
    } as Quack);
    repository.countActiveReplies.mockResolvedValue(0);
    repository.deleteQuack.mockResolvedValue();

    const service = new QuacksService(repository);
    const user = { id: 'u1', role: 'user' } as Identity;

    await expect(service.deleteQuack('q1', user)).resolves.toBeUndefined();
    expect(repository.deleteQuack).toHaveBeenCalledWith('q1');
  });

  it('deletes a quack as admin', async () => {
    const repository = mock<QuackRepository>();
    repository.getQuackById.mockResolvedValue({
      id: 'q1',
      userId: 'u1',
    } as Quack);
    repository.countActiveReplies.mockResolvedValue(0);
    repository.deleteQuack.mockResolvedValue();

    const service = new QuacksService(repository);
    const user = { id: 'u2', role: 'admin' } as Identity;

    await expect(service.deleteQuack('q1', user)).resolves.toBeUndefined();
    expect(repository.deleteQuack).toHaveBeenCalledWith('q1');
  });

  it('tombstones a quack when deleting and active replies exist', async () => {
    const repository = mock<QuackRepository>();
    repository.getQuackById.mockResolvedValue({
      id: 'q1',
      userId: 'u1',
    } as Quack);
    repository.countActiveReplies.mockResolvedValue(2);
    repository.tombstoneQuack.mockResolvedValue();

    const service = new QuacksService(repository);
    const user = { id: 'u1', role: 'user' } as Identity;

    await expect(service.deleteQuack('q1', user)).resolves.toBeUndefined();
    expect(repository.tombstoneQuack).toHaveBeenCalledWith('q1');
    expect(repository.deleteQuack).not.toHaveBeenCalled();
  });

  it('creates a reply to an active parent quack', async () => {
    const parent = aQuack({ id: 'q1' });
    const reply = aQuack({ id: 'r1', replyToId: 'q1', text: 'nice quack' });
    const repository = mock<QuackRepository>();
    repository.getQuackById.mockResolvedValue(parent);
    repository.createReply.mockResolvedValue(reply);

    const service = new QuacksService(repository);
    const user = { id: 'u2' } as Identity;

    await expect(
      service.createReply('q1', user, 'nice quack'),
    ).resolves.toEqual(reply);
    expect(repository.createReply).toHaveBeenCalledWith({
      replyToId: 'q1',
      text: 'nice quack',
      userId: 'u2',
    });
  });

  it('rejects replying to a deleted quack', async () => {
    const parent = aQuack({ id: 'q1', deletedAt: new Date() });
    const repository = mock<QuackRepository>();
    repository.getQuackById.mockResolvedValue(parent);

    const service = new QuacksService(repository);
    const user = { id: 'u2' } as Identity;

    await expect(service.createReply('q1', user, 'hello')).rejects.toThrow(
      'Cannot reply to a deleted quack',
    );
  });

  it('rejects replying to another reply', async () => {
    const child = aQuack({ id: 'r1', replyToId: 'q1' });
    const repository = mock<QuackRepository>();
    repository.getQuackById.mockResolvedValue(child);

    const service = new QuacksService(repository);
    const user = { id: 'u2' } as Identity;

    await expect(service.createReply('r1', user, 'nested')).rejects.toThrow(
      'Cannot reply to a reply',
    );
  });

  it('deletes a reply and purges orphaned tombstone parent if 0 replies remain', async () => {
    const reply = aQuack({ id: 'r1', replyToId: 'q1', userId: 'u2' });
    const tombstoneParent = aQuack({ id: 'q1', deletedAt: new Date() });
    const repository = mock<QuackRepository>();
    repository.getQuackById.mockImplementation(async (id: string) => {
      if (id === 'r1') return reply;
      if (id === 'q1') return tombstoneParent;
      return null;
    });
    repository.deleteQuack.mockResolvedValue();
    repository.countActiveReplies.mockResolvedValue(0);

    const service = new QuacksService(repository);
    const user = { id: 'u2', role: 'user' } as Identity;

    await expect(service.deleteQuack('r1', user)).resolves.toBeUndefined();
    expect(repository.deleteQuack).toHaveBeenCalledWith('r1');
    expect(repository.deleteQuack).toHaveBeenCalledWith('q1');
  });

  it('throws ForbiddenException when another user tries to delete quack', async () => {
    const repository = mock<QuackRepository>();
    repository.getQuackById.mockResolvedValue({
      id: 'q1',
      userId: 'u1',
    } as Quack);

    const service = new QuacksService(repository);
    const user = { id: 'u2', role: 'user' } as Identity;

    await expect(service.deleteQuack('q1', user)).rejects.toThrow(
      'You are not authorized to delete this quack',
    );
    expect(repository.deleteQuack).not.toHaveBeenCalled();
  });

  // Case 1.1
  it('likes a quack and returns updated likeCount and likedByMe', async () => {
    const repository = mock<QuackRepository>();
    repository.getQuackById.mockResolvedValue(
      aQuack({ id: 'q1', userId: 'u2' }),
    );
    repository.likeQuack.mockResolvedValue({ likeCount: 1, likedByMe: true });

    const service = new QuacksService(repository);
    const user = { id: 'u1', role: 'user' } as Identity;

    await expect(service.likeQuack('q1', user)).resolves.toEqual({
      likeCount: 1,
      likedByMe: true,
    });
    expect(repository.likeQuack).toHaveBeenCalledWith('q1', 'u1');
  });

  // Case 1.2
  it('allows liking own quack', async () => {
    const repository = mock<QuackRepository>();
    repository.getQuackById.mockResolvedValue(
      aQuack({ id: 'q1', userId: 'u1' }),
    );
    repository.likeQuack.mockResolvedValue({ likeCount: 1, likedByMe: true });

    const service = new QuacksService(repository);
    const user = { id: 'u1', role: 'user' } as Identity;

    await expect(service.likeQuack('q1', user)).resolves.toEqual({
      likeCount: 1,
      likedByMe: true,
    });
    expect(repository.likeQuack).toHaveBeenCalledWith('q1', 'u1');
  });

  // Case 1.3
  it('allows liking a reply', async () => {
    const repository = mock<QuackRepository>();
    repository.getQuackById.mockResolvedValue(
      aQuack({ id: 'r1', replyToId: 'q1', userId: 'u2' }),
    );
    repository.likeQuack.mockResolvedValue({ likeCount: 1, likedByMe: true });

    const service = new QuacksService(repository);
    const user = { id: 'u1', role: 'user' } as Identity;

    await expect(service.likeQuack('r1', user)).resolves.toEqual({
      likeCount: 1,
      likedByMe: true,
    });
    expect(repository.likeQuack).toHaveBeenCalledWith('r1', 'u1');
  });

  // Case 1.4
  it('throws NotFoundException when liking a non-existent quack', async () => {
    const repository = mock<QuackRepository>();
    repository.getQuackById.mockResolvedValue(null);

    const service = new QuacksService(repository);
    const user = { id: 'u1', role: 'user' } as Identity;

    await expect(service.likeQuack('missing', user)).rejects.toThrow(
      'Quack with id missing not found',
    );
    expect(repository.likeQuack).not.toHaveBeenCalled();
  });

  // Case 1.5
  it('rejects liking a deleted (tombstoned) quack', async () => {
    const repository = mock<QuackRepository>();
    repository.getQuackById.mockResolvedValue(
      aQuack({ id: 'q1', deletedAt: new Date() }),
    );

    const service = new QuacksService(repository);
    const user = { id: 'u1', role: 'user' } as Identity;

    await expect(service.likeQuack('q1', user)).rejects.toThrow(
      'Cannot like a deleted quack',
    );
    expect(repository.likeQuack).not.toHaveBeenCalled();
  });

  // Case 1.6
  it('unlikes a quack and returns updated likeCount and likedByMe', async () => {
    const repository = mock<QuackRepository>();
    repository.getQuackById.mockResolvedValue(aQuack({ id: 'q1' }));
    repository.unlikeQuack.mockResolvedValue({
      likeCount: 0,
      likedByMe: false,
    });

    const service = new QuacksService(repository);
    const user = { id: 'u1', role: 'user' } as Identity;

    await expect(service.unlikeQuack('q1', user)).resolves.toEqual({
      likeCount: 0,
      likedByMe: false,
    });
    expect(repository.unlikeQuack).toHaveBeenCalledWith('q1', 'u1');
  });

  // Case 1.7
  it('throws NotFoundException when unliking a non-existent quack', async () => {
    const repository = mock<QuackRepository>();
    repository.getQuackById.mockResolvedValue(null);

    const service = new QuacksService(repository);
    const user = { id: 'u1', role: 'user' } as Identity;

    await expect(service.unlikeQuack('missing', user)).rejects.toThrow(
      'Quack with id missing not found',
    );
    expect(repository.unlikeQuack).not.toHaveBeenCalled();
  });
});
