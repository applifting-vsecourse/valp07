import { Mood, Quack } from '@/modules/quack/domain/quack';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PollResponseDto } from './poll.response.dto';

class QuackUserDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  username!: string;
}

export class QuackResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  text!: string;

  @ApiPropertyOptional({
    enum: ['happy', 'sad', 'angry', 'silly'],
    nullable: true,
  })
  mood?: Mood | null;

  @ApiProperty()
  userId!: string;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: Date;

  @ApiProperty({ type: QuackUserDto })
  user!: QuackUserDto;

  @ApiPropertyOptional({ type: PollResponseDto, nullable: true })
  poll?: PollResponseDto | null;

  @ApiPropertyOptional({ nullable: true })
  replyToId?: string | null;

  @ApiProperty({ example: 0 })
  replyCount!: number;

  @ApiProperty({ example: 0 })
  likeCount!: number;

  @ApiProperty({ example: false })
  likedByMe!: boolean;

  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true })
  deletedAt?: Date | null;

  static fromDomain(quack: Quack): QuackResponseDto {
    if (!quack.user) {
      throw new Error(
        `QuackResponseDto.fromDomain expected quack.user to be loaded for quack ${quack.id}`,
      );
    }
    return {
      id: quack.id,
      text: quack.text,
      mood: quack.mood ?? null,
      userId: quack.userId,
      createdAt: quack.createdAt,
      user: {
        id: quack.user.id,
        name: quack.user.name,
        username: quack.user.username,
      },
      poll: quack.poll ? PollResponseDto.fromDomain(quack.poll) : null,
      replyToId: quack.replyToId ?? null,
      replyCount: quack.replyCount ?? 0,
      likeCount: quack.likeCount ?? 0,
      likedByMe: quack.likedByMe ?? false,
      deletedAt: quack.deletedAt ?? null,
    };
  }
}
