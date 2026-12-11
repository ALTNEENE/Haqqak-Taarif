import { prisma } from '../db/prisma.js';
import type { AuditSeverity, Role } from '../generated/prisma/enums.js';

interface LogAuditInput {
  actorId?: string | null;
  actorRole?: Role | null;
  actorName?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  severity?: AuditSeverity;
  details?: Record<string, unknown>;
  ipAddress?: string | null;
}

export async function logAudit(input: LogAuditInput) {
  try {
    return await prisma.auditLog.create({
      data: {
        actorId: input.actorId ?? null,
        actorRole: input.actorRole ?? null,
        actorName: input.actorName ?? null,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        severity: input.severity ?? 'INFO',
        details: (input.details ?? {}) as object,
        ipAddress: input.ipAddress ?? null,
      },
    });
  } catch (err) {
    console.error('Failed to write audit log:', err);
    return null;
  }
}
