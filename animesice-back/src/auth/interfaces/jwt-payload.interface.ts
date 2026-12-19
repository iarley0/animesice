import { Role } from '@prisma/client';

export interface JwtPayload {
  sub: string;
  email: string;
  sid: string;
  role: Role;
}
