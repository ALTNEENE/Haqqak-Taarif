import type { Request, Response } from 'express';
import { prisma } from '../db/prisma.js';
import { generateReference, signReceiptPayload } from '../utils/crypto.js';
import { logAudit } from '../utils/audit.js';

export async function lookupVehicle(req: Request, res: Response) {
  const plateNumber = decodeURIComponent(String(req.params.plateNumber || '')).trim();
  if (!plateNumber) {
    return res.status(400).json({ message: 'يرجى إدخال رقم اللوحة' });
  }

  const vehicle = await prisma.vehicle.findUnique({
    where: { plateNumber },
    include: {
      sudaPassCitizen: true,
      user: { select: { id: true, name: true, nationalNumber: true, phone: true } },
    },
  });

  if (!vehicle) {
    return res.status(404).json({ message: `لا توجد مركبة مسجلة برقم اللوحة (${plateNumber})` });
  }

  return res.json({
    vehicle: {
      id: vehicle.id,
      plateNumber: vehicle.plateNumber,
      model: vehicle.model,
      color: vehicle.color,
      year: vehicle.year,
      ownerName: vehicle.sudaPassCitizen?.fullName || vehicle.user?.name || 'غير محدد',
      nationalNumber: vehicle.sudaPassCitizen?.nationalNumber || vehicle.user?.nationalNumber || '',
      phone: vehicle.sudaPassCitizen?.phone || vehicle.user?.phone || '',
    },
  });
}

export async function lookupCitizen(req: Request, res: Response) {
  const nationalNumber = String(req.params.nationalNumber || '').trim();
  if (!nationalNumber) {
    return res.status(400).json({ message: 'يرجى إدخال الرقم الوطني للسائق' });
  }

  const citizen = await prisma.sudaPassCitizen.findFirst({
    where: {
      OR: [{ nationalNumber }, { licenseNumber: nationalNumber }],
    },
    include: {
      vehicles: { select: { id: true, plateNumber: true, model: true, color: true } },
    },
  });

  if (!citizen) {
    return res.status(404).json({
      message: `لم يتم العثور على سائق مسجل في SudaPass بالرقم الوطني أو الرخصة (${nationalNumber})`,
    });
  }

  return res.json({ citizen });
}

export async function createViolation(req: Request, res: Response) {
  if (!req.user) return res.status(401).json({ message: 'غير مصرح' });

  const { violationTypeId, scope, plateNumber, nationalNumber, location, notes, amount } = req.body as {
    violationTypeId?: string;
    scope?: 'VEHICLE' | 'DRIVER_IN_PERSON';
    plateNumber?: string;
    nationalNumber?: string;
    location?: string;
    notes?: string;
    amount?: number;
  };

  if (!violationTypeId) {
    return res.status(400).json({ message: 'يرجى اختيار نوع المخالفة من جدول الرسوم المعتمد' });
  }

  const vType = await prisma.violationType.findUnique({ where: { id: violationTypeId } });
  if (!vType || !vType.isActive) {
    return res.status(404).json({ message: 'نوع المخالفة غير موجود أو موقوف في جدول الرسوم' });
  }

  const officialAmount = Number(vType.fixedAmount);

  // Anti-Tampering Guard: reject & audit any mismatching client-sent amount
  if (amount !== undefined && amount !== null && Number(amount) !== officialAmount) {
    await logAudit({
      actorId: req.user.userId,
      actorRole: req.user.role,
      actorName: req.user.name,
      action: 'VIOLATION_AMOUNT_TAMPER_ATTEMPT',
      entityType: 'ViolationType',
      entityId: vType.code,
      severity: 'SUSPICIOUS',
      details: {
        officialFee: officialAmount,
        attemptedAmount: Number(amount),
        violationType: vType.name,
        message: 'رصد محاولة تعديل مبلغ المخالفة خارج جدول الرسوم المعتمد',
      },
      ipAddress: req.ip,
    });
    return res.status(400).json({
      message: 'تم رصد محاولة تعديل مبلغ المخالفة خارج جدول الرسوم المعتمد وتم تسجيل الحدث رقابياً',
    });
  }

  const effectiveScope = scope || vType.scope;
  let targetCitizenId: string;
  let targetCitizenName: string;
  let targetVehicleId: string | null = null;
  let plateSnapshot: string | null = null;

  if (effectiveScope === 'VEHICLE') {
    if (!plateNumber || !plateNumber.trim()) {
      return res.status(400).json({ message: 'يرجى إدخال رقم لوحة المركبة للمخالفات المرتبطة بالمركبة' });
    }
    const cleanPlate = plateNumber.trim();
    const vehicle = await prisma.vehicle.findUnique({
      where: { plateNumber: cleanPlate },
      include: { sudaPassCitizen: true, user: true },
    });
    if (!vehicle || !vehicle.sudaPassCitizen) {
      return res.status(404).json({ message: `لم يتم العثور على مركبة برقم اللوحة (${cleanPlate})` });
    }

    const sp = vehicle.sudaPassCitizen;
    const citizenUser = await prisma.user.upsert({
      where: { nationalNumber: sp.nationalNumber },
      update: { name: sp.fullName, phone: sp.phone },
      create: {
        name: sp.fullName,
        phone: sp.phone,
        nationalNumber: sp.nationalNumber,
        role: 'USER',
      },
    });

    if (!vehicle.userId) {
      await prisma.vehicle.update({ where: { id: vehicle.id }, data: { userId: citizenUser.id } });
    }

    targetCitizenId = citizenUser.id;
    targetCitizenName = citizenUser.name;
    targetVehicleId = vehicle.id;
    plateSnapshot = vehicle.plateNumber;
  } else {
    if (!nationalNumber || !nationalNumber.trim()) {
      return res.status(400).json({ message: 'يرجى إدخال الرقم الوطني أو رقم الرخصة للمخالفات الحضورية للسائق' });
    }
    const cleanKey = nationalNumber.trim();
    const sp = await prisma.sudaPassCitizen.findFirst({
      where: { OR: [{ nationalNumber: cleanKey }, { licenseNumber: cleanKey }] },
    });
    if (!sp) {
      return res.status(404).json({
        message: `السائق (${cleanKey}) غير مسجل في منصة SudaPass للهوية الرقمية`,
      });
    }

    const citizenUser = await prisma.user.upsert({
      where: { nationalNumber: sp.nationalNumber },
      update: { name: sp.fullName, phone: sp.phone },
      create: {
        name: sp.fullName,
        phone: sp.phone,
        nationalNumber: sp.nationalNumber,
        role: 'USER',
      },
    });

    targetCitizenId = citizenUser.id;
    targetCitizenName = citizenUser.name;
  }

  const refNumber = generateReference('HT');
  const ticketNumber = generateReference('TKT');

  const result = await prisma.$transaction(async (tx) => {
    const violation = await tx.violation.create({
      data: {
        referenceNumber: refNumber,
        violationTypeId: vType.id,
        name: vType.name,
        amount: vType.fixedAmount,
        scope: effectiveScope,
        status: 'UNPAID',
        vehicleId: targetVehicleId,
        plateNumberSnapshot: plateSnapshot,
        citizenId: targetCitizenId,
        officerId: req.user!.userId,
        location: location?.trim() || 'نقطة تفتيش مرورية',
        notes: notes?.trim() || null,
      },
      include: {
        citizen: { select: { name: true, nationalNumber: true } },
        vehicle: { select: { plateNumber: true, model: true, color: true } },
        officer: { select: { name: true, badgeNumber: true } },
      },
    });

    const ticketReceipt = await tx.receipt.create({
      data: {
        receiptNumber: ticketNumber,
        type: 'VIOLATION_TICKET',
        violationId: violation.id,
        issuedById: req.user!.userId,
        amount: vType.fixedAmount,
        signatureHash: signReceiptPayload({
          receiptNumber: ticketNumber,
          ref: refNumber,
          amount: officialAmount,
        }),
        metadata: {
          violationReference: refNumber,
          violationName: vType.name,
          scope: effectiveScope,
          plateNumber: plateSnapshot,
          citizenName: targetCitizenName,
          officerName: req.user!.name,
          badgeNumber: req.user!.badgeNumber,
          location: violation.location,
        },
      },
    });

    return { violation, ticketReceipt };
  });

  await logAudit({
    actorId: req.user.userId,
    actorRole: 'OFFICER',
    actorName: req.user.name,
    action: 'VIOLATION_CREATED',
    entityType: 'Violation',
    entityId: refNumber,
    severity: 'INFO',
    details: {
      type: vType.name,
      amount: officialAmount,
      scope: effectiveScope,
      plateNumber: plateSnapshot,
      citizenName: targetCitizenName,
    },
    ipAddress: req.ip,
  });

  // Anomaly check: high frequency issuance by same officer within 10 minutes
  const tenMinsAgo = new Date(Date.now() - 10 * 60 * 1000);
  const recentCount = await prisma.violation.count({
    where: {
      officerId: req.user.userId,
      createdAt: { gte: tenMinsAgo },
    },
  });

  if (recentCount > 5) {
    await logAudit({
      actorId: req.user.userId,
      actorRole: 'OFFICER',
      actorName: req.user.name,
      action: 'OFFICER_HIGH_FREQUENCY_ISSUANCE',
      entityType: 'User',
      entityId: req.user.badgeNumber || req.user.userId,
      severity: 'SUSPICIOUS',
      details: {
        recentCount,
        windowMinutes: 10,
        message: 'رصد وتيرة تسجيل مخالفات مرتفعة بشكل غير اعتيادي خلال 10 دقائق',
      },
      ipAddress: req.ip,
    });
  }

  return res.status(201).json({
    message: 'تم تسجيل المخالفة وإصدار القسيمة الرقمية بنجاح',
    violation: {
      ...result.violation,
      amount: Number(result.violation.amount),
    },
    ticketReceipt: {
      ...result.ticketReceipt,
      amount: Number(result.ticketReceipt.amount),
    },
  });
}

export async function getOfficerViolations(req: Request, res: Response) {
  if (!req.user) return res.status(401).json({ message: 'غير مصرح' });

  const violations = await prisma.violation.findMany({
    where: { officerId: req.user.userId },
    orderBy: { createdAt: 'desc' },
    include: {
      citizen: { select: { name: true, nationalNumber: true } },
      vehicle: { select: { plateNumber: true, model: true, color: true } },
      receipts: { orderBy: { issuedAt: 'desc' } },
    },
  });

  return res.json({
    violations: violations.map((v) => ({
      ...v,
      amount: Number(v.amount),
      receipts: v.receipts.map((r) => ({ ...r, amount: Number(r.amount) })),
    })),
  });
}
