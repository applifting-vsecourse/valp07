import { Poll } from './poll';

export type Mood = 'happy' | 'sad' | 'angry' | 'silly';

export type QuackAuthor = {
  id: string;
  name: string;
  username: string;
};

export type QuackLikeSummary = {
  likeCount: number;
  likedByMe: boolean;
};

export type Quack = {
  id: string;
  text: string;
  mood?: Mood | null;
  userId: string;
  createdAt: Date;
  updatedAt: Date;
  user?: QuackAuthor;
  poll?: Poll | null;
  replyToId?: string | null;
  replyCount?: number;
  likeCount?: number;
  likedByMe?: boolean;
  deletedAt?: Date | null;
};
