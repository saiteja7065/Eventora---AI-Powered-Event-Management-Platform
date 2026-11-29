import { PrismaClient } from '@prisma/client';
import '../config/env';

/** Single shared Prisma client (one connection pool for the whole server). */
export const prisma = new PrismaClient();
