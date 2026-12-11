import 'dotenv/config';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL,
  max: 6,
});

const prisma = new PrismaClient({ adapter });

function signReceipt(payload: Record<string, unknown>): string {
  const secret = process.env.JWT_SECRET || 'haqqak_taarif_fallback_secret';
  return crypto
    .createHmac('sha256', secret)
    .update(JSON.stringify(payload))
    .digest('hex')
    .slice(0, 24)
    .toUpperCase();
}

async function main() {
  console.log('🌱 Starting Haqqak Taarif database seed...');

  // Clean existing data in dependency order for idempotent re-seeding
  await prisma.receipt.deleteMany();
  await prisma.appeal.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.paymentBatch.deleteMany();
  await prisma.violation.deleteMany();
  await prisma.violationType.deleteMany();
  await prisma.vehicle.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.officerInvite.deleteMany();
  await prisma.webAuthnCredential.deleteMany();
  await prisma.sudaPassSession.deleteMany();
  await prisma.sudaPassCitizen.deleteMany();
  await prisma.user.deleteMany();

  // 1. Seed Staff (Admin & Officer)
  const adminHash = await bcrypt.hash('Admin@123', 10);
  const officerHash = await bcrypt.hash('Officer@123', 10);

  const admin = await prisma.user.create({
    data: {
      name: 'العميد د. ياسر الفاتح (الإدارة الرقابية)',
      phone: '0912300001',
      nationalNumber: '11000000001',
      badgeNumber: 'ADMIN-001',
      passwordHash: adminHash,
      role: 'ADMIN',
      totpSecret: 'JBSWY3DPEHPK3PXP',
      totpEnabled: true,
      faceAuthEnabled: true,
      faceDescriptor: 'SEEDED_ADMIN_FACE',
      passkeyEnabled: false,
    },
  });

  const officer = await prisma.user.create({
    data: {
      name: 'الملازم أول طارق يوسف محمد',
      phone: '0912300002',
      nationalNumber: '11000000002',
      badgeNumber: 'OFF-101',
      passwordHash: officerHash,
      role: 'OFFICER',
      totpSecret: 'JBSWY3DPEHPK3PXQ',
      totpEnabled: true,
      faceAuthEnabled: true,
      faceDescriptor: 'SEEDED_OFFICER_FACE',
      passkeyEnabled: false,
    },
  });

  // Unused Officer Invite for Demo Activation
  await prisma.officerInvite.create({
    data: {
      code: 'OFF-DEMO-2026',
      name: 'العريف منتصر عوض الكريم',
      phone: '0912345699',
      nationalNumber: '11887766552',
      badgeNumber: 'OFF-102',
      createdById: admin.id,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },
  });

  // 2. Seed SudaPass Citizens + Mirror Users + Vehicles
  const citizensData = [
    {
      nationalNumber: '11998877661',
      fullName: 'أحمد محمد الطيب',
      phone: '0912345601',
      licenseNumber: 'SD-LIC-10021',
      address: 'الخرطوم - العمارات شارع 15',
      vehicles: [
        { plateNumber: 'خ 4521 أ', model: 'تويوتا كورولا', color: 'أبيض', year: 2021 },
        { plateNumber: 'خ 8812 ب', model: 'هيونداي أكسنت', color: 'فضي', year: 2019 },
      ],
    },
    {
      nationalNumber: '11998877662',
      fullName: 'سارة عبدالله الحسن',
      phone: '0912345602',
      licenseNumber: 'SD-LIC-20412',
      address: 'أم درمان - المهندسين',
      vehicles: [{ plateNumber: 'خ 3094 ج', model: 'كيا سيراتو', color: 'أسود', year: 2020 }],
    },
    {
      nationalNumber: '11998877663',
      fullName: 'عثمان إبراهيم نقد الله',
      phone: '0912345603',
      licenseNumber: 'SD-LIC-33901',
      address: 'بحري - كافوري مربع 4',
      vehicles: [{ plateNumber: 'ج 7721 د', model: 'نيسان صني', color: 'رمادي', year: 2018 }],
    },
    {
      nationalNumber: '11998877664',
      fullName: 'فاطمة الزهراء بابكر',
      phone: '0912345604',
      licenseNumber: 'SD-LIC-44210',
      address: 'مدني - حي المزاد',
      vehicles: [],
    },
    {
      nationalNumber: '11998877665',
      fullName: 'خالد صلاح الدين ميرغني',
      phone: '0912345605',
      licenseNumber: 'SD-LIC-55823',
      address: 'بورتسودان - حي المطار',
      vehicles: [{ plateNumber: 'خ 1209 م', model: 'ميتسوبيشي لانسر', color: 'أزرق', year: 2017 }],
    },
  ];

  const citizenUsers: Record<string, { userId: string; vehicleIds: string[] }> = {};

  for (const c of citizensData) {
    const spCitizen = await prisma.sudaPassCitizen.create({
      data: {
        nationalNumber: c.nationalNumber,
        fullName: c.fullName,
        phone: c.phone,
        licenseNumber: c.licenseNumber,
        address: c.address,
      },
    });

    const user = await prisma.user.create({
      data: {
        name: c.fullName,
        phone: c.phone,
        nationalNumber: c.nationalNumber,
        role: 'USER',
      },
    });

    const vIds: string[] = [];
    for (const v of c.vehicles) {
      const vehicle = await prisma.vehicle.create({
        data: {
          plateNumber: v.plateNumber,
          model: v.model,
          color: v.color,
          year: v.year,
          userId: user.id,
          sudaPassCitizenId: spCitizen.id,
        },
      });
      vIds.push(vehicle.id);
    }

    citizenUsers[c.nationalNumber] = { userId: user.id, vehicleIds: vIds };
  }

  // 3. Seed Official Fixed Fee Schedule (ViolationTypes)
  const feeTypes = [
    {
      code: 'VT-SPD-01',
      name: 'تجاوز السرعة القانونية داخل المدن',
      description: 'رصد تجاوز الحد الأقصى للسرعة المحددة على الطرق الحضرية',
      scope: 'VEHICLE' as const,
      fixedAmount: 25000,
    },
    {
      code: 'VT-SIG-02',
      name: 'تجاوز الإشارة الضوئية الحمراء',
      description: 'عبور التقاطع أثناء إضاءة الإشارة الحمراء',
      scope: 'VEHICLE' as const,
      fixedAmount: 45000,
    },
    {
      code: 'VT-PRK-03',
      name: 'الوقوف الممنوع أو إعاقة حركة السير',
      description: 'ركن المركبة في منطقة محظورة أو إغلاق مسار مروري',
      scope: 'VEHICLE' as const,
      fixedAmount: 15000,
    },
    {
      code: 'VT-WRG-04',
      name: 'السير عكس الاتجاه المقرر',
      description: 'القيادة في اتجاه معاكس لمسار الطريق النظامي',
      scope: 'VEHICLE' as const,
      fixedAmount: 40000,
    },
    {
      code: 'VT-PLT-05',
      name: 'عدم وضوح أو طمس لوحات المركبة',
      description: 'سير المركبة بلوحة غير مقروءة أو مطموسة',
      scope: 'VEHICLE' as const,
      fixedAmount: 20000,
    },
    {
      code: 'VT-LIC-06',
      name: 'عدم حمل رخصة القيادة السارية (حضورية)',
      description: 'إيقاف السائق وتبين عدم حيازة أو صلاحية رخصة القيادة',
      scope: 'DRIVER_IN_PERSON' as const,
      fixedAmount: 12000,
    },
    {
      code: 'VT-DOC-07',
      name: 'عدم إرفاق مستندات الترخيص والتأمين (حضورية)',
      description: 'عدم إبراز شهادة الترخيص أو وثيقة التأمين الإلزامي عند الفحص',
      scope: 'DRIVER_IN_PERSON' as const,
      fixedAmount: 18000,
    },
    {
      code: 'VT-BLT-08',
      name: 'عدم ربط حزام الأمان أو استخدام الهاتف (حضورية)',
      description: 'مخالفة سلامة شخصية مباشرة للسائق أثناء القيادة',
      scope: 'DRIVER_IN_PERSON' as const,
      fixedAmount: 8000,
    },
  ];

  const createdTypes: Record<string, { id: string; name: string; fixedAmount: number; scope: 'VEHICLE' | 'DRIVER_IN_PERSON' }> = {};
  for (const ft of feeTypes) {
    const row = await prisma.violationType.create({ data: ft });
    createdTypes[ft.code] = {
      id: row.id,
      name: row.name,
      fixedAmount: Number(row.fixedAmount),
      scope: row.scope,
    };
  }

  // 4. Seed Violations + Violation Tickets + 1 Paid Flow + 1 Appeal Flow
  const ahmed = citizenUsers['11998877661']!;
  const sara = citizenUsers['11998877662']!;

  const v1Type = createdTypes['VT-SPD-01']!;
  const v1 = await prisma.violation.create({
    data: {
      referenceNumber: 'HT-2026-100001',
      violationTypeId: v1Type.id,
      name: v1Type.name,
      amount: v1Type.fixedAmount,
      scope: 'VEHICLE',
      status: 'UNPAID',
      vehicleId: ahmed.vehicleIds[0],
      plateNumberSnapshot: 'خ 4521 أ',
      citizenId: ahmed.userId,
      officerId: officer.id,
      location: 'تقاطع شارع الستين مع المشتل',
      notes: 'تجاوز السرعة المقررة 60 كم/س',
    },
  });
  await prisma.receipt.create({
    data: {
      receiptNumber: 'TKT-2026-100001',
      type: 'VIOLATION_TICKET',
      violationId: v1.id,
      issuedById: officer.id,
      amount: v1Type.fixedAmount,
      signatureHash: signReceipt({ receiptNumber: 'TKT-2026-100001', ref: 'HT-2026-100001', amount: v1Type.fixedAmount }),
      metadata: {
        violationReference: 'HT-2026-100001',
        violationName: v1Type.name,
        plateNumber: 'خ 4521 أ',
        citizenName: 'أحمد محمد الطيب',
        officerName: officer.name,
        badgeNumber: officer.badgeNumber,
        location: v1.location,
      },
    },
  });

  const v2Type = createdTypes['VT-LIC-06']!;
  const v2 = await prisma.violation.create({
    data: {
      referenceNumber: 'HT-2026-100002',
      violationTypeId: v2Type.id,
      name: v2Type.name,
      amount: v2Type.fixedAmount,
      scope: 'DRIVER_IN_PERSON',
      status: 'UNPAID',
      citizenId: ahmed.userId,
      officerId: officer.id,
      location: 'نقطة تفتيش كبري المنشية',
      notes: 'مخالفة حضورية - السائق لم يبرز الرخصة الأصلية',
    },
  });
  await prisma.receipt.create({
    data: {
      receiptNumber: 'TKT-2026-100002',
      type: 'VIOLATION_TICKET',
      violationId: v2.id,
      issuedById: officer.id,
      amount: v2Type.fixedAmount,
      signatureHash: signReceipt({ receiptNumber: 'TKT-2026-100002', ref: 'HT-2026-100002', amount: v2Type.fixedAmount }),
      metadata: {
        violationReference: 'HT-2026-100002',
        violationName: v2Type.name,
        citizenName: 'أحمد محمد الطيب',
        officerName: officer.name,
        badgeNumber: officer.badgeNumber,
        location: v2.location,
      },
    },
  });

  const v3Type = createdTypes['VT-PRK-03']!;
  const v3 = await prisma.violation.create({
    data: {
      referenceNumber: 'HT-2026-100003',
      violationTypeId: v3Type.id,
      name: v3Type.name,
      amount: v3Type.fixedAmount,
      scope: 'VEHICLE',
      status: 'UNPAID',
      vehicleId: ahmed.vehicleIds[1],
      plateNumberSnapshot: 'خ 8812 ب',
      citizenId: ahmed.userId,
      officerId: officer.id,
      location: 'شارع الجمهورية - وسط الخرطوم',
      notes: 'وقوف مزدوج أمام مرفق عام',
    },
  });
  await prisma.receipt.create({
    data: {
      receiptNumber: 'TKT-2026-100003',
      type: 'VIOLATION_TICKET',
      violationId: v3.id,
      issuedById: officer.id,
      amount: v3Type.fixedAmount,
      signatureHash: signReceipt({ receiptNumber: 'TKT-2026-100003', ref: 'HT-2026-100003', amount: v3Type.fixedAmount }),
      metadata: {
        violationReference: 'HT-2026-100003',
        violationName: v3Type.name,
        plateNumber: 'خ 8812 ب',
        citizenName: 'أحمد محمد الطيب',
        officerName: officer.name,
        badgeNumber: officer.badgeNumber,
        location: v3.location,
      },
    },
  });

  // Violation 4: PAID (with PaymentBatch, Payment, and PAYMENT_RECEIPT RCP-2026-100001)
  const v4Type = createdTypes['VT-BLT-08']!;
  const v4 = await prisma.violation.create({
    data: {
      referenceNumber: 'HT-2026-100004',
      violationTypeId: v4Type.id,
      name: v4Type.name,
      amount: v4Type.fixedAmount,
      scope: 'DRIVER_IN_PERSON',
      status: 'PAID',
      citizenId: ahmed.userId,
      officerId: officer.id,
      location: 'شارع النيل',
      notes: 'تم الدفع عبر بنكك',
    },
  });
  await prisma.receipt.create({
    data: {
      receiptNumber: 'TKT-2026-100004',
      type: 'VIOLATION_TICKET',
      violationId: v4.id,
      issuedById: officer.id,
      amount: v4Type.fixedAmount,
      signatureHash: signReceipt({ receiptNumber: 'TKT-2026-100004', ref: 'HT-2026-100004', amount: v4Type.fixedAmount }),
      metadata: {
        violationReference: 'HT-2026-100004',
        violationName: v4Type.name,
        citizenName: 'أحمد محمد الطيب',
        officerName: officer.name,
        badgeNumber: officer.badgeNumber,
        location: v4.location,
      },
    },
  });

  const batch1 = await prisma.paymentBatch.create({
    data: {
      batchNumber: 'BAT-2026-100001',
      idempotencyKey: 'SEED-IDEMP-100001',
      citizenId: ahmed.userId,
      totalAmount: v4Type.fixedAmount,
      channel: 'BOK',
      status: 'PAID',
    },
  });

  const pay1 = await prisma.payment.create({
    data: {
      batchId: batch1.id,
      violationId: v4.id,
      amount: v4Type.fixedAmount,
      idempotencyKey: 'SEED-PAY-IDEMP-100001',
      status: 'PAID',
      channel: 'BOK',
    },
  });

  await prisma.receipt.create({
    data: {
      receiptNumber: 'RCP-2026-100001',
      type: 'PAYMENT_RECEIPT',
      violationId: v4.id,
      paymentId: pay1.id,
      issuedById: ahmed.userId,
      amount: v4Type.fixedAmount,
      signatureHash: signReceipt({ receiptNumber: 'RCP-2026-100001', ref: 'HT-2026-100004', amount: v4Type.fixedAmount, channel: 'BOK' }),
      metadata: {
        violationReference: 'HT-2026-100004',
        violationName: v4Type.name,
        channel: 'BOK',
        batchNumber: 'BAT-2026-100001',
        citizenName: 'أحمد محمد الطيب',
      },
    },
  });

  // Violation 5: UNDER_APPEAL for Sara
  const v5Type = createdTypes['VT-SIG-02']!;
  const v5 = await prisma.violation.create({
    data: {
      referenceNumber: 'HT-2026-100005',
      violationTypeId: v5Type.id,
      name: v5Type.name,
      amount: v5Type.fixedAmount,
      scope: 'VEHICLE',
      status: 'UNDER_APPEAL',
      vehicleId: sara.vehicleIds[0],
      plateNumberSnapshot: 'خ 3094 ج',
      citizenId: sara.userId,
      officerId: officer.id,
      location: 'تقاطع عفراء - أركويت',
      notes: 'تجاوز الإشارة حسب إفادة الدورية',
    },
  });
  await prisma.receipt.create({
    data: {
      receiptNumber: 'TKT-2026-100005',
      type: 'VIOLATION_TICKET',
      violationId: v5.id,
      issuedById: officer.id,
      amount: v5Type.fixedAmount,
      signatureHash: signReceipt({ receiptNumber: 'TKT-2026-100005', ref: 'HT-2026-100005', amount: v5Type.fixedAmount }),
      metadata: {
        violationReference: 'HT-2026-100005',
        violationName: v5Type.name,
        plateNumber: 'خ 3094 ج',
        citizenName: 'سارة عبدالله الحسن',
        officerName: officer.name,
        badgeNumber: officer.badgeNumber,
        location: v5.location,
      },
    },
  });

  const appeal1 = await prisma.appeal.create({
    data: {
      referenceNumber: 'APL-2026-100001',
      userId: sara.userId,
      violationId: v5.id,
      reason: 'الإشارة الضوئية كانت معطلة وتومض باللون الأصفر وقت العبور بتوجيه من شرطي التقاطع',
      status: 'PENDING',
    },
  });
  await prisma.receipt.create({
    data: {
      receiptNumber: 'APL-2026-100001',
      type: 'APPEAL_RECEIPT',
      violationId: v5.id,
      appealId: appeal1.id,
      issuedById: sara.userId,
      amount: v5Type.fixedAmount,
      signatureHash: signReceipt({ receiptNumber: 'APL-2026-100001', ref: 'HT-2026-100005' }),
      metadata: {
        violationReference: 'HT-2026-100005',
        violationName: v5Type.name,
        appealReference: 'APL-2026-100001',
        reason: appeal1.reason,
        citizenName: 'سارة عبدالله الحسن',
      },
    },
  });

  // 5. Seed Initial Audit Logs (including Suspicious Events for Oversight Demo)
  await prisma.auditLog.createMany({
    data: [
      {
        actorId: officer.id,
        actorRole: 'OFFICER',
        actorName: officer.name,
        action: 'VIOLATION_CREATED',
        entityType: 'Violation',
        entityId: v1.referenceNumber,
        severity: 'INFO',
        details: { amount: v1Type.fixedAmount, type: v1Type.name, scope: 'VEHICLE' },
      },
      {
        actorId: ahmed.userId,
        actorRole: 'USER',
        actorName: 'أحمد محمد الطيب',
        action: 'PAYMENT_SUCCESS',
        entityType: 'PaymentBatch',
        entityId: 'BAT-2026-100001',
        severity: 'INFO',
        details: { channel: 'BOK', amount: v4Type.fixedAmount, violationRef: 'HT-2026-100004' },
      },
      {
        actorId: ahmed.userId,
        actorRole: 'USER',
        actorName: 'أحمد محمد الطيب',
        action: 'PAYMENT_DUPLICATE_BLOCKED',
        entityType: 'Violation',
        entityId: 'HT-2026-100004',
        severity: 'SUSPICIOUS',
        details: {
          reason: 'محاولة إعادة إرسال معاملة دفع لمخالفة مسددة مسبقاً — تم المنع التلقائي عبر Idempotency Key',
          idempotencyKey: 'SEED-IDEMP-100001',
        },
      },
      {
        actorId: officer.id,
        actorRole: 'OFFICER',
        actorName: officer.name,
        action: 'VIOLATION_AMOUNT_TAMPER_ATTEMPT',
        entityType: 'ViolationType',
        entityId: 'VT-SPD-01',
        severity: 'SUSPICIOUS',
        details: {
          officialFee: 25000,
          attemptedAmount: 5000,
          message: 'تم رصد محاولة تمرير مبلغ مخالف لجدول الرسوم المعتمد وتم حظرها فوراً',
        },
      },
      {
        actorId: sara.userId,
        actorRole: 'USER',
        actorName: 'سارة عبدالله الحسن',
        action: 'APPEAL_SUBMITTED',
        entityType: 'Appeal',
        entityId: 'APL-2026-100001',
        severity: 'INFO',
        details: { violationRef: 'HT-2026-100005' },
      },
    ],
  });

  console.log('✅ Seed completed successfully!');
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
