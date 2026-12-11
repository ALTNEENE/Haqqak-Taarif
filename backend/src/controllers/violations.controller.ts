import type { Request, Response } from 'express';
import { prisma } from '../db/prisma.js';
import { generateReference, signReceiptPayload } from '../utils/crypto.js';
import { logAudit } from '../utils/audit.js';

export async function getPublicViolationTypes(_req: Request, res: Response) {
  const types = await prisma.violationType.findMany({
    where: { isActive: true },
    orderBy: [{ scope: 'asc' }, { fixedAmount: 'asc' }],
  });
  return res.json({
    types: types.map((t) => ({
      ...t,
      fixedAmount: Number(t.fixedAmount),
    })),
  });
}

export async function inquireByReference(req: Request, res: Response) {
  const ref = String(req.params.referenceNumber || '').trim().toUpperCase();
  if (!ref) return res.status(400).json({ message: 'يرجى إدخال رقم المخالفة المرجعي' });

  const violation = await prisma.violation.findUnique({
    where: { referenceNumber: ref },
    include: {
      violationType: true,
      vehicle: { select: { plateNumber: true, model: true, color: true } },
      officer: { select: { name: true, badgeNumber: true } },
      citizen: { select: { name: true, nationalNumber: true } },
      receipts: { orderBy: { issuedAt: 'desc' } },
      appeals: { orderBy: { createdAt: 'desc' }, take: 1 },
    },
  });

  if (!violation) {
    return res.status(404).json({ message: `لم يتم العثور على مخالفة بالرقم المرجعي (${ref})` });
  }

  return res.json({
    violation: {
      ...violation,
      amount: Number(violation.amount),
      violationType: {
        ...violation.violationType,
        fixedAmount: Number(violation.violationType.fixedAmount),
      },
      receipts: violation.receipts.map((r) => ({ ...r, amount: Number(r.amount) })),
    },
  });
}

export async function verifyReceiptOrTicket(req: Request, res: Response) {
  const code = String(req.params.code || '').trim().toUpperCase();
  if (!code) return res.status(400).json({ message: 'يرجى إدخال رقم الإيصال أو رقم المخالفة للتحقق' });

  let receipt = await prisma.receipt.findUnique({
    where: { receiptNumber: code },
    include: {
      violation: {
        include: {
          vehicle: { select: { plateNumber: true, model: true, color: true } },
          citizen: { select: { name: true, nationalNumber: true } },
          officer: { select: { name: true, badgeNumber: true } },
        },
      },
      payment: true,
      appeal: true,
      issuedBy: { select: { name: true, role: true, badgeNumber: true } },
    },
  });

  if (!receipt) {
    // Allow verifying directly by violation reference number (returns latest payment receipt or violation ticket)
    const violation = await prisma.violation.findUnique({
      where: { referenceNumber: code },
      include: {
        receipts: { orderBy: { issuedAt: 'desc' }, take: 1 },
      },
    });
    if (violation && violation.receipts[0]) {
      receipt = await prisma.receipt.findUnique({
        where: { id: violation.receipts[0].id },
        include: {
          violation: {
            include: {
              vehicle: { select: { plateNumber: true, model: true, color: true } },
              citizen: { select: { name: true, nationalNumber: true } },
              officer: { select: { name: true, badgeNumber: true } },
            },
          },
          payment: true,
          appeal: true,
          issuedBy: { select: { name: true, role: true, badgeNumber: true } },
        },
      });
    }
  }

  if (!receipt) {
    return res.status(404).json({
      valid: false,
      message: `الوثيقة أو الإيصال (${code}) غير مسجل في منظومة حقك تعرف`,
    });
  }

  return res.json({
    valid: true,
    receipt: {
      ...receipt,
      amount: Number(receipt.amount),
      violation: {
        ...receipt.violation,
        amount: Number(receipt.violation.amount),
      },
      payment: receipt.payment ? { ...receipt.payment, amount: Number(receipt.payment.amount) } : null,
    },
  });
}

export async function getMyViolations(req: Request, res: Response) {
  if (!req.user) return res.status(401).json({ message: 'غير مصرح' });

  const citizen = await prisma.user.findUnique({
    where: { id: req.user.userId },
    include: { vehicles: true },
  });
  if (!citizen) return res.status(404).json({ message: 'المواطن غير موجود' });

  const violations = await prisma.violation.findMany({
    where: { citizenId: req.user.userId },
    orderBy: { createdAt: 'desc' },
    include: {
      violationType: true,
      vehicle: { select: { plateNumber: true, model: true, color: true } },
      officer: { select: { name: true, badgeNumber: true } },
      receipts: { orderBy: { issuedAt: 'desc' } },
      payments: { orderBy: { createdAt: 'desc' } },
      appeals: { orderBy: { createdAt: 'desc' } },
    },
  });

  const formatted = violations.map((v) => ({
    ...v,
    amount: Number(v.amount),
    violationType: { ...v.violationType, fixedAmount: Number(v.violationType.fixedAmount) },
    receipts: v.receipts.map((r) => ({ ...r, amount: Number(r.amount) })),
    payments: v.payments.map((p) => ({ ...p, amount: Number(p.amount) })),
  }));

  const unpaidTotal = formatted
    .filter((v) => v.status === 'UNPAID')
    .reduce((sum, v) => sum + v.amount, 0);

  const paidTotal = formatted
    .filter((v) => v.status === 'PAID')
    .reduce((sum, v) => sum + v.amount, 0);

  return res.json({
    citizen: {
      id: citizen.id,
      name: citizen.name,
      nationalNumber: citizen.nationalNumber,
      phone: citizen.phone,
      vehicles: citizen.vehicles,
    },
    stats: {
      totalCount: formatted.length,
      unpaidCount: formatted.filter((v) => v.status === 'UNPAID').length,
      paidCount: formatted.filter((v) => v.status === 'PAID').length,
      underAppealCount: formatted.filter((v) => v.status === 'UNDER_APPEAL').length,
      waivedCount: formatted.filter((v) => v.status === 'WAIVED').length,
      unpaidTotal,
      paidTotal,
    },
    violations: formatted,
  });
}

export async function getMyPayments(req: Request, res: Response) {
  if (!req.user) return res.status(401).json({ message: 'غير مصرح' });

  const batches = await prisma.paymentBatch.findMany({
    where: { citizenId: req.user.userId },
    orderBy: { createdAt: 'desc' },
    include: {
      payments: {
        include: {
          violation: { select: { referenceNumber: true, name: true, plateNumberSnapshot: true } },
          receipt: true,
        },
      },
    },
  });

  return res.json({
    batches: batches.map((b) => ({
      ...b,
      totalAmount: Number(b.totalAmount),
      payments: b.payments.map((p) => ({
        ...p,
        amount: Number(p.amount),
        receipt: p.receipt ? { ...p.receipt, amount: Number(p.receipt.amount) } : null,
      })),
    })),
  });
}

export async function getMyAppeals(req: Request, res: Response) {
  if (!req.user) return res.status(401).json({ message: 'غير مصرح' });

  const appeals = await prisma.appeal.findMany({
    where: { userId: req.user.userId },
    orderBy: { createdAt: 'desc' },
    include: {
      violation: {
        select: {
          referenceNumber: true,
          name: true,
          amount: true,
          status: true,
          plateNumberSnapshot: true,
          createdAt: true,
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

export async function payViolations(req: Request, res: Response) {
  if (!req.user) return res.status(401).json({ message: 'غير مصرح' });

  const { violationIds, channel, idempotencyKey, simulateFailure } = req.body as {
    violationIds?: string[];
    channel?: 'BOK' | 'OCASH';
    idempotencyKey?: string;
    simulateFailure?: boolean;
  };

  if (!Array.isArray(violationIds) || violationIds.length === 0) {
    return res.status(400).json({ message: 'يرجى تحديد مخالفة واحدة على الأقل للسداد' });
  }
  if (!channel || !['BOK', 'OCASH'].includes(channel)) {
    return res.status(400).json({ message: 'يرجى اختيار قناة سداد معتمدة (بنكك أو أوكاش)' });
  }
  if (!idempotencyKey || !idempotencyKey.trim()) {
    return res.status(400).json({ message: 'مفتاح عدم التكرار (idempotencyKey) مطلوب لحماية المعاملة' });
  }

  const cleanKey = idempotencyKey.trim();

  // 1. Check Idempotency replay first!
  const existingBatch = await prisma.paymentBatch.findUnique({
    where: { idempotencyKey: cleanKey },
    include: {
      payments: {
        include: {
          violation: true,
          receipt: true,
        },
      },
    },
  });

  if (existingBatch && existingBatch.status === 'PAID') {
    await logAudit({
      actorId: req.user.userId,
      actorRole: req.user.role,
      actorName: req.user.name,
      action: 'PAYMENT_DUPLICATE_BLOCKED',
      entityType: 'PaymentBatch',
      entityId: existingBatch.batchNumber,
      severity: 'SUSPICIOUS',
      details: {
        idempotencyKey: cleanKey,
        reason: 'منع تكرار التحصيل لنفس المعاملة (Idempotent Replay Protection)',
      },
      ipAddress: req.ip,
    });

    return res.json({
      idempotentReplay: true,
      message: 'تم تنفيذ هذه المعاملة مسبقاً ومنع التحصيل المكرر تلقائياً — نعرض لك إيصالاتك المعتمدة',
      batch: { ...existingBatch, totalAmount: Number(existingBatch.totalAmount) },
      receipts: existingBatch.payments
        .filter((p) => p.receipt)
        .map((p) => ({
          ...p.receipt!,
          amount: Number(p.receipt!.amount),
          violationName: p.violation.name,
          violationReference: p.violation.referenceNumber,
        })),
    });
  }

  // 2. Load violations from DB and verify ownership & unpaid status
  const uniqueIds = [...new Set(violationIds)];
  const violations = await prisma.violation.findMany({
    where: {
      id: { in: uniqueIds },
      citizenId: req.user.userId,
    },
  });

  if (violations.length !== uniqueIds.length) {
    return res.status(404).json({ message: 'بعض المخالفات المحددة غير موجودة أو لا تخص حسابك' });
  }

  const alreadyPaid = violations.find((v) => v.status === 'PAID');
  if (alreadyPaid) {
    await logAudit({
      actorId: req.user.userId,
      actorRole: req.user.role,
      actorName: req.user.name,
      action: 'PAYMENT_DUPLICATE_BLOCKED',
      entityType: 'Violation',
      entityId: alreadyPaid.referenceNumber,
      severity: 'SUSPICIOUS',
      details: {
        reason: 'محاولة سداد مخالفة مدفوعة مسبقاً',
        violationReference: alreadyPaid.referenceNumber,
      },
      ipAddress: req.ip,
    });
    return res.status(409).json({
      message: `المخالفة (${alreadyPaid.referenceNumber}) مسددة مسبقاً ولا يمكن تحصيلها مرتين`,
    });
  }

  const notPayable = violations.find((v) => v.status !== 'UNPAID');
  if (notPayable) {
    return res.status(400).json({
      message: `المخالفة (${notPayable.referenceNumber}) حالتها الحالية لا تسمح بالسداد (${notPayable.status})`,
    });
  }

  const totalAmount = violations.reduce((sum, v) => sum + Number(v.amount), 0);
  const batchNumber = existingBatch?.batchNumber || generateReference('BAT');

  // 3. Simulate network / bank gateway failure if requested (without changing violation status!)
  if (simulateFailure) {
    const failedBatch = await prisma.$transaction(async (tx) => {
      const batch = existingBatch
        ? await tx.paymentBatch.update({
            where: { id: existingBatch.id },
            data: {
              status: 'FAILED',
              channel,
              totalAmount,
              failureReason: 'تعطل مؤقت في قناة التحصيل الإلكترونية (محاكاة)',
            },
          })
        : await tx.paymentBatch.create({
            data: {
              batchNumber,
              idempotencyKey: cleanKey,
              citizenId: req.user!.userId,
              totalAmount,
              channel,
              status: 'FAILED',
              failureReason: 'تعطل مؤقت في قناة التحصيل الإلكترونية (محاكاة)',
            },
          });

      for (const v of violations) {
        const payKey = `${cleanKey}:${v.id}`;
        await tx.payment.upsert({
          where: { idempotencyKey: payKey },
          update: {
            status: 'FAILED',
            channel,
            rejectionReason: 'فشل الاتصال ببوابة التحصيل المؤسسية',
          },
          create: {
            batchId: batch.id,
            violationId: v.id,
            amount: v.amount,
            idempotencyKey: payKey,
            status: 'FAILED',
            channel,
            rejectionReason: 'فشل الاتصال ببوابة التحصيل المؤسسية',
          },
        });
      }
      return batch;
    });

    await logAudit({
      actorId: req.user.userId,
      actorRole: req.user.role,
      actorName: req.user.name,
      action: 'PAYMENT_FAILED',
      entityType: 'PaymentBatch',
      entityId: failedBatch.batchNumber,
      severity: 'WARNING',
      details: {
        channel,
        totalAmount,
        violationRefs: violations.map((v) => v.referenceNumber),
        reason: 'فشل اتصال محاكى — لم يتم خصم المبلغ والمخالفات ما زالت غير مدفوعة',
      },
      ipAddress: req.ip,
    });

    return res.status(503).json({
      canRetry: true,
      message: 'تعذر الاتصال ببوابة الدفع (محاكاة). لم يتم تحصيل أي مبلغ، يمكنك إعادة المحاولة بأمان بنفس المعاملة دون تكرار الخصم.',
      batch: { ...failedBatch, totalAmount: Number(failedBatch.totalAmount) },
    });
  }

  // 4. Execute atomic payment + individual receipt generation for each violation
  const result = await prisma.$transaction(async (tx) => {
    const batch = existingBatch
      ? await tx.paymentBatch.update({
          where: { id: existingBatch.id },
          data: {
            status: 'PAID',
            channel,
            totalAmount,
            failureReason: null,
          },
        })
      : await tx.paymentBatch.create({
          data: {
            batchNumber,
            idempotencyKey: cleanKey,
            citizenId: req.user!.userId,
            totalAmount,
            channel,
            status: 'PAID',
          },
        });

    const receipts = [];
    for (const v of violations) {
      const payKey = `${cleanKey}:${v.id}`;
      const payment = await tx.payment.upsert({
        where: { idempotencyKey: payKey },
        update: {
          status: 'PAID',
          channel,
          rejectionReason: null,
        },
        create: {
          batchId: batch.id,
          violationId: v.id,
          amount: v.amount,
          idempotencyKey: payKey,
          status: 'PAID',
          channel,
        },
      });

      await tx.violation.update({
        where: { id: v.id },
        data: { status: 'PAID' },
      });

      const receiptNumber = generateReference('RCP');
      const amtNum = Number(v.amount);
      const signatureHash = signReceiptPayload({
        receiptNumber,
        ref: v.referenceNumber,
        amount: amtNum,
        channel,
        batchNumber,
      });

      const receipt = await tx.receipt.create({
        data: {
          receiptNumber,
          type: 'PAYMENT_RECEIPT',
          violationId: v.id,
          paymentId: payment.id,
          issuedById: req.user!.userId,
          amount: v.amount,
          signatureHash,
          metadata: {
            violationReference: v.referenceNumber,
            violationName: v.name,
            plateNumber: v.plateNumberSnapshot,
            channel,
            batchNumber,
            citizenName: req.user!.name,
          },
        },
      });

      receipts.push({
        ...receipt,
        amount: amtNum,
        violationName: v.name,
        violationReference: v.referenceNumber,
      });
    }

    return { batch, receipts };
  });

  await logAudit({
    actorId: req.user.userId,
    actorRole: req.user.role,
    actorName: req.user.name,
    action: 'PAYMENT_SUCCESS',
    entityType: 'PaymentBatch',
    entityId: result.batch.batchNumber,
    severity: 'INFO',
    details: {
      channel,
      totalAmount,
      count: violations.length,
      violationRefs: violations.map((v) => v.referenceNumber),
    },
    ipAddress: req.ip,
  });

  return res.status(201).json({
    idempotentReplay: false,
    message: 'تم سداد المخالفات بنجاح وإصدار إيصال رقمي موثق لكل مخالفة',
    batch: { ...result.batch, totalAmount: Number(result.batch.totalAmount) },
    receipts: result.receipts,
  });
}

export async function submitAppeal(req: Request, res: Response) {
  if (!req.user) return res.status(401).json({ message: 'غير مصرح' });

  const { violationReference, reason } = req.body as {
    violationReference?: string;
    reason?: string;
  };

  if (!violationReference || !violationReference.trim()) {
    return res.status(400).json({ message: 'يرجى إدراج رقم المخالفة المرجعي' });
  }
  if (!reason || reason.trim().length < 8) {
    return res.status(400).json({ message: 'يرجى كتابة توضيح واضح للاعتراض (8 أحرف على الأقل)' });
  }

  const cleanRef = violationReference.trim().toUpperCase();
  const violation = await prisma.violation.findUnique({
    where: { referenceNumber: cleanRef },
  });

  if (!violation || violation.citizenId !== req.user.userId) {
    return res.status(404).json({ message: `لم يتم العثور على مخالفة تابعة لك بالرقم (${cleanRef})` });
  }

  if (violation.status === 'PAID') {
    return res.status(400).json({
      message: 'لا يمكن تقديم اعتراض على مخالفة تم سدادها مسبقاً وفق لوائح المنصة',
    });
  }

  if (violation.status === 'UNDER_APPEAL') {
    return res.status(400).json({ message: 'يوجد اعتراض قيد المراجعة بالفعل على هذه المخالفة' });
  }

  if (violation.status === 'WAIVED') {
    return res.status(400).json({ message: 'تم إسقاط هذه المخالفة مسبقاً بقرار إداري' });
  }

  const appealRef = generateReference('APL');

  const result = await prisma.$transaction(async (tx) => {
    const appeal = await tx.appeal.create({
      data: {
        referenceNumber: appealRef,
        userId: req.user!.userId,
        violationId: violation.id,
        reason: reason.trim(),
        status: 'PENDING',
      },
    });

    await tx.violation.update({
      where: { id: violation.id },
      data: { status: 'UNDER_APPEAL' },
    });

    const receipt = await tx.receipt.create({
      data: {
        receiptNumber: appealRef,
        type: 'APPEAL_RECEIPT',
        violationId: violation.id,
        appealId: appeal.id,
        issuedById: req.user!.userId,
        amount: violation.amount,
        signatureHash: signReceiptPayload({
          receiptNumber: appealRef,
          ref: violation.referenceNumber,
          citizenId: req.user!.userId,
        }),
        metadata: {
          violationReference: violation.referenceNumber,
          violationName: violation.name,
          appealReference: appealRef,
          reason: reason.trim(),
          citizenName: req.user!.name,
        },
      },
    });

    return { appeal, receipt };
  });

  await logAudit({
    actorId: req.user.userId,
    actorRole: req.user.role,
    actorName: req.user.name,
    action: 'APPEAL_SUBMITTED',
    entityType: 'Appeal',
    entityId: appealRef,
    severity: 'INFO',
    details: { violationRef: violation.referenceNumber },
    ipAddress: req.ip,
  });

  return res.status(201).json({
    message: 'تم استلام اعتراضك وتجميد سداد المخالفة لحين مراجعة الإدارة الرقابية',
    appeal: result.appeal,
    receipt: { ...result.receipt, amount: Number(result.receipt.amount) },
  });
}
