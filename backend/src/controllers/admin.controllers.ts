import type { Request, Response } from 'express';
import { prisma } from '../db/prisma.js';
import { generateInviteCode } from '../utils/crypto.js';
import { logAudit } from '../utils/audit.js';

export async function getAdminDashboard(_req: Request, res: Response) {
  const [violations, appeals, suspiciousCount, warningCount, payments] = await Promise.all([
    prisma.violation.findMany({
      include: { violationType: { select: { name: true, scope: true } } },
    }),
    prisma.appeal.count({ where: { status: 'PENDING' } }),
    prisma.auditLog.count({ where: { severity: 'SUSPICIOUS' } }),
    prisma.auditLog.count({ where: { severity: 'WARNING' } }),
    prisma.payment.findMany({ where: { status: 'PAID' } }),
  ]);

  const totalViolations = violations.length;
  const paidCount = violations.filter((v) => v.status === 'PAID').length;
  const unpaidCount = violations.filter((v) => v.status === 'UNPAID').length;
  const underAppealCount = violations.filter((v) => v.status === 'UNDER_APPEAL').length;
  const waivedCount = violations.filter((v) => v.status === 'WAIVED').length;

  const totalCollected = violations
    .filter((v) => v.status === 'PAID')
    .reduce((sum, v) => sum + Number(v.amount), 0);

  const totalPendingAmount = violations
    .filter((v) => v.status === 'UNPAID' || v.status === 'UNDER_APPEAL')
    .reduce((sum, v) => sum + Number(v.amount), 0);

  const channelBreakdown = {
    BOK: payments.filter((p) => p.channel === 'BOK').reduce((s, p) => s + Number(p.amount), 0),
    OCASH: payments.filter((p) => p.channel === 'OCASH').reduce((s, p) => s + Number(p.amount), 0),
  };

  const typeMap = new Map<string, { name: string; count: number; total: number }>();
  for (const v of violations) {
    const existing = typeMap.get(v.name) || { name: v.name, count: 0, total: 0 };
    existing.count += 1;
    existing.total += Number(v.amount);
    typeMap.set(v.name, existing);
  }

  return res.json({
    kpis: {
      totalViolations,
      paidCount,
      unpaidCount,
      underAppealCount,
      waivedCount,
      totalCollected,
      totalPendingAmount,
      pendingAppealsCount: appeals,
      suspiciousAlertsCount: suspiciousCount,
      warningAlertsCount: warningCount,
    },
    channelBreakdown,
    byViolationType: Array.from(typeMap.values()).sort((a, b) => b.count - a.count),
  });
}

export async function getAdminAnomalies(_req: Request, res: Response) {
  const [alerts, failedPaymentsCount, duplicateBlocks, tamperAttempts] = await Promise.all([
    prisma.auditLog.findMany({
      where: { severity: { in: ['SUSPICIOUS', 'WARNING'] } },
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
    prisma.paymentBatch.count({ where: { status: 'FAILED' } }),
    prisma.auditLog.count({ where: { action: 'PAYMENT_DUPLICATE_BLOCKED' } }),
    prisma.auditLog.count({ where: { action: 'VIOLATION_AMOUNT_TAMPER_ATTEMPT' } }),
  ]);

  return res.json({
    summary: {
      duplicateBlocks,
      tamperAttempts,
      failedPaymentsCount,
      totalAlerts: alerts.length,
    },
    alerts,
  });
}

export async function getAdminViolations(req: Request, res: Response) {
  const status = req.query.status ? String(req.query.status) : undefined;
  const search = req.query.search ? String(req.query.search).trim() : undefined;

  const violations = await prisma.violation.findMany({
    where: {
      ...(status && status !== 'ALL' ? { status: status as any } : {}),
      ...(search
        ? {
            OR: [
              { referenceNumber: { contains: search, mode: 'insensitive' } },
              { name: { contains: search, mode: 'insensitive' } },
              { plateNumberSnapshot: { contains: search, mode: 'insensitive' } },
              { citizen: { name: { contains: search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: 'desc' },
    include: {
      citizen: { select: { name: true, nationalNumber: true, phone: true } },
      officer: { select: { name: true, badgeNumber: true } },
      vehicle: { select: { plateNumber: true, model: true, color: true } },
      payments: { orderBy: { createdAt: 'desc' }, take: 1 },
      receipts: { orderBy: { issuedAt: 'desc' } },
      appeals: { orderBy: { createdAt: 'desc' }, take: 1 },
    },
  });

  return res.json({
    violations: violations.map((v) => ({
      ...v,
      amount: Number(v.amount),
      payments: v.payments.map((p) => ({ ...p, amount: Number(p.amount) })),
      receipts: v.receipts.map((r) => ({ ...r, amount: Number(r.amount) })),
    })),
  });
}

export async function getAdminAppeals(_req: Request, res: Response) {
  const appeals = await prisma.appeal.findMany({
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    include: {
      user: { select: { name: true, nationalNumber: true, phone: true } },
      violation: {
        select: {
          id: true,
          referenceNumber: true,
          name: true,
          amount: true,
          status: true,
          plateNumberSnapshot: true,
          location: true,
          createdAt: true,
          officer: { select: { name: true, badgeNumber: true } },
        },
      },
      reviewedBy: { select: { name: true, badgeNumber: true } },
      receipt: true,
    },
  });

  return res.json({
    appeals: appeals.map((a) => ({
      ...a,
      violation: { ...a.violation, amount: Number(a.violation.amount) },
      receipt: a.receipt ? { ...a.receipt, amount: Number(a.receipt.amount) } : null,
    })),
  });
}

export async function reviewAppeal(req: Request, res: Response) {
  if (!req.user) return res.status(401).json({ message: 'غير مصرح' });
  const appealId = String(req.params.id || '');
  const { decision, adminResponse } = req.body as {
    decision?: 'ACCEPTED' | 'REJECTED';
    adminResponse?: string;
  };

  if (!decision || !['ACCEPTED', 'REJECTED'].includes(decision)) {
    return res.status(400).json({ message: 'يرجى تحديد قرار صحيح (قبول أو رفض)' });
  }
  if (!adminResponse || !adminResponse.trim()) {
    return res.status(400).json({ message: 'يرجى كتابة تعليل القرار الإداري للمواطن' });
  }

  const appeal = await prisma.appeal.findUnique({
    where: { id: appealId },
    include: { violation: true },
  });

  if (!appeal) {
    return res.status(404).json({ message: 'الاعتراض غير موجود' });
  }
  if (appeal.status !== 'PENDING') {
    return res.status(400).json({ message: 'تم البتّ في هذا الاعتراض مسبقاً' });
  }

  const nextViolationStatus = decision === 'ACCEPTED' ? 'WAIVED' : 'UNPAID';

  const updated = await prisma.$transaction(async (tx) => {
    const updAppeal = await tx.appeal.update({
      where: { id: appeal.id },
      data: {
        status: decision,
        adminResponse: adminResponse.trim(),
        reviewedById: req.user!.userId,
        reviewedAt: new Date(),
      },
    });

    // Preserve original Violation record always — never delete!
    await tx.violation.update({
      where: { id: appeal.violationId },
      data: { status: nextViolationStatus },
    });

    return updAppeal;
  });

  await logAudit({
    actorId: req.user.userId,
    actorRole: 'ADMIN',
    actorName: req.user.name,
    action: decision === 'ACCEPTED' ? 'APPEAL_ACCEPTED' : 'APPEAL_REJECTED',
    entityType: 'Appeal',
    entityId: appeal.referenceNumber,
    severity: 'INFO',
    details: {
      violationReference: appeal.violation.referenceNumber,
      newViolationStatus: nextViolationStatus,
      adminResponse: adminResponse.trim(),
    },
    ipAddress: req.ip,
  });

  return res.json({
    message:
      decision === 'ACCEPTED'
        ? 'تم قبول الاعتراض وإسقاط المطالبة مع الاحتفاظ بسجل المخالفة الأصلي'
        : 'تم رفض الاعتراض وإعادة المخالفة لحالة بانتظار السداد',
    appeal: updated,
  });
}

export async function getFeeSchedule(_req: Request, res: Response) {
  const fees = await prisma.violationType.findMany({
    orderBy: [{ scope: 'asc' }, { createdAt: 'asc' }],
  });
  return res.json({
    fees: fees.map((f) => ({ ...f, fixedAmount: Number(f.fixedAmount) })),
  });
}

export async function createFeeType(req: Request, res: Response) {
  if (!req.user) return res.status(401).json({ message: 'غير مصرح' });
  const { code, name, description, scope, fixedAmount } = req.body as {
    code?: string;
    name?: string;
    description?: string;
    scope?: 'VEHICLE' | 'DRIVER_IN_PERSON';
    fixedAmount?: number;
  };

  if (!code || !name || !scope || !fixedAmount || Number(fixedAmount) <= 0) {
    return res.status(400).json({ message: 'يرجى إكمال بيانات فئة المخالفة والمبلغ الثابت' });
  }

  const created = await prisma.violationType.create({
    data: {
      code: code.trim().toUpperCase(),
      name: name.trim(),
      description: description?.trim() || null,
      scope,
      fixedAmount: Number(fixedAmount),
    },
  });

  await logAudit({
    actorId: req.user.userId,
    actorRole: 'ADMIN',
    actorName: req.user.name,
    action: 'FEE_SCHEDULE_CREATED',
    entityType: 'ViolationType',
    entityId: created.code,
    severity: 'WARNING',
    details: { name: created.name, fixedAmount: Number(created.fixedAmount), scope: created.scope },
    ipAddress: req.ip,
  });

  return res.status(201).json({ fee: { ...created, fixedAmount: Number(created.fixedAmount) } });
}

export async function updateFeeType(req: Request, res: Response) {
  if (!req.user) return res.status(401).json({ message: 'غير مصرح' });
  const id = String(req.params.id || '');
  const { name, description, fixedAmount, isActive } = req.body as {
    name?: string;
    description?: string;
    fixedAmount?: number;
    isActive?: boolean;
  };

  const existing = await prisma.violationType.findUnique({ where: { id } });
  if (!existing) return res.status(404).json({ message: 'فئة المخالفة غير موجودة' });

  const updated = await prisma.violationType.update({
    where: { id },
    data: {
      ...(name !== undefined ? { name: name.trim() } : {}),
      ...(description !== undefined ? { description: description.trim() } : {}),
      ...(fixedAmount !== undefined ? { fixedAmount: Number(fixedAmount) } : {}),
      ...(isActive !== undefined ? { isActive } : {}),
    },
  });

  await logAudit({
    actorId: req.user.userId,
    actorRole: 'ADMIN',
    actorName: req.user.name,
    action: 'FEE_SCHEDULE_UPDATED',
    entityType: 'ViolationType',
    entityId: updated.code,
    severity: 'WARNING',
    details: {
      oldAmount: Number(existing.fixedAmount),
      newAmount: Number(updated.fixedAmount),
      oldActive: existing.isActive,
      newActive: updated.isActive,
    },
    ipAddress: req.ip,
  });

  return res.json({ fee: { ...updated, fixedAmount: Number(updated.fixedAmount) } });
}

export async function getOfficersAndInvites(_req: Request, res: Response) {
  const [officers, invites] = await Promise.all([
    prisma.user.findMany({
      where: { role: 'OFFICER' },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        phone: true,
        nationalNumber: true,
        badgeNumber: true,
        isActive: true,
        totpEnabled: true,
        faceAuthEnabled: true,
        passkeyEnabled: true,
        createdAt: true,
        _count: { select: { issuedViolations: true } },
      },
    }),
    prisma.officerInvite.findMany({
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  return res.json({ officers, invites });
}

export async function inviteOfficer(req: Request, res: Response) {
  if (!req.user) return res.status(401).json({ message: 'غير مصرح' });
  const { name, phone, nationalNumber, badgeNumber } = req.body as {
    name?: string;
    phone?: string;
    nationalNumber?: string;
    badgeNumber?: string;
  };

  if (!name || !phone || !nationalNumber || !badgeNumber) {
    return res.status(400).json({ message: 'يرجى إكمال الاسم والهاتف والرقم الوطني والرقم الوظيفي' });
  }

  const cleanBadge = badgeNumber.trim().toUpperCase();
  const exists = await prisma.user.findFirst({
    where: {
      OR: [{ badgeNumber: cleanBadge }, { phone: phone.trim() }, { nationalNumber: nationalNumber.trim() }],
    },
  });
  if (exists) {
    return res.status(409).json({ message: 'يوجد مستخدم مسجل بالفعل بنفس الرقم الوظيفي أو الهاتف أو الرقم الوطني' });
  }

  const invite = await prisma.officerInvite.create({
    data: {
      code: generateInviteCode(),
      name: name.trim(),
      phone: phone.trim(),
      nationalNumber: nationalNumber.trim(),
      badgeNumber: cleanBadge,
      createdById: req.user.userId,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    },
  });

  await logAudit({
    actorId: req.user.userId,
    actorRole: 'ADMIN',
    actorName: req.user.name,
    action: 'OFFICER_INVITED',
    entityType: 'OfficerInvite',
    entityId: invite.code,
    severity: 'INFO',
    details: { badgeNumber: invite.badgeNumber, name: invite.name },
    ipAddress: req.ip,
  });

  return res.status(201).json({
    message: 'تم إنشاء دعوة التفعيل لرجل المرور بنجاح',
    invite,
  });
}

export async function getAuditLogs(req: Request, res: Response) {
  const severity = req.query.severity ? String(req.query.severity) : undefined;
  const action = req.query.action ? String(req.query.action) : undefined;

  const logs = await prisma.auditLog.findMany({
    where: {
      ...(severity && severity !== 'ALL' ? { severity: severity as any } : {}),
      ...(action ? { action: { contains: action, mode: 'insensitive' } } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: 150,
  });

  return res.json({ logs });
}
