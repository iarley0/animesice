import type { RoomQueueItemStatus, RoomStatus } from '@prisma/client';

export type RoomQueueItemDto = {
  id: string;
  roomId: string;
  animeSlug: string;
  episodeNumber: number;
  position: number;
  status: RoomQueueItemStatus;
  addedById: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export interface RoomParticipantPayload {
  userId: string;
  userName: string | null;
  name: string | null;
  avatar: string | null;
  isHost: boolean;
  isGuest?: boolean;
  isVip?: boolean;
  vipTier?: string | null;
  vipMonths?: number;
  vipNameStyle?: string | null;
  vipAvatarFrame?: string | null;
}

export interface RoomStatusChangedEvent {
  roomId: string;
  slug: string;
  previousStatus: RoomStatus;
  status: RoomStatus;
  startedAt?: string;
  endedAt?: string;
}

export interface HostChangedEvent {
  roomId: string;
  slug: string;
  previousHostId: string;
  newHostId: string;
  host: {
    id: string;
    userName: string | null;
    name: string | null;
    avatar: string | null;
  } | null;
}

export interface QueueUpdatedEvent {
  roomId: string;
  slug: string;
  animeSlug: string;
  episodeNumber: number;
  queue: number[];
  queueItems: RoomQueueItemDto[];
  reason: 'add' | 'remove' | 'reorder' | 'next' | 'auto-next';
}

export interface RoomLockChangedEvent {
  roomId: string;
  slug: string;
  controlLocked: boolean;
}

export interface PermissionDeniedEvent {
  action: string;
  message: string;
}
