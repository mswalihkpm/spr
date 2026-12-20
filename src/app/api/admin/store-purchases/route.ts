export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { authenticateApiRequest, AUTH_NO_CACHE_HEADERS } from '@/lib/auth';
import { logAuditAction } from '@/lib/audit';

function forbidNonSuperAdmin(role: string) {
  if (role !== 'SUPER_ADMIN') {
    return NextResponse.json(
      { error: 'Forbidden: Only Super Admin can manage store purchase totals and records.' },
      { status: 403, headers: AUTH_NO_CACHE_HEADERS }
    );
  }
  return null;
}

export async function GET(req: NextRequest) {
  const { user, errorResponse } = await authenticateApiRequest(req, 'SUPER_ADMIN');
  if (errorResponse || !user) return errorResponse;
  const forbidden = forbidNonSuperAdmin(user.role);
  if (forbidden) return forbidden;

  try {
    const [ordersRaw, fundUsagesRaw, studentsRaw] = await Promise.all([
      prisma.storeOrder.findMany({
        where: { status: 'PURCHASED' },
        orderBy: { processedAt: 'desc' },
        take: 300,
        include: {
          student: {
            select: {
              id: true,
              fullName: true,
              sprStudentId: true,
              class: { select: { name: true } },
            },
          },
          items: {
            select: {
              id: true,
              productName: true,
              quantity: true,
              unitPrice: true,
              lineTotal: true,
            },
          },
        },
      }),
      prisma.storeFundUsage.findMany({
        orderBy: { createdAt: 'desc' },
        take: 300,
        include: {
          student: {
            select: {
              id: true,
              fullName: true,
              sprStudentId: true,
              class: { select: { name: true } },
            },
          },
        },
      }),
      prisma.student.findMany({
        where: { status: 'ACTIVE' },
        orderBy: { fullName: 'asc' },
        select: {
          id: true,
          fullName: true,
          sprStudentId: true,
          class: { select: { name: true } },
        },
      }),
    ]);

    const orders = ordersRaw.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      studentId: o.studentId,
      studentName: o.student?.fullName || 'Unknown',
      sprStudentId: o.student?.sprStudentId || '',
      className: o.student?.class?.name || '',
      totalAmount: Number(o.totalAmount),
      status: o.status,
      notes: o.notes || '',
      processedByEmail: o.processedByEmail || '',
      processedAt: (o.processedAt || o.createdAt).toISOString(),
      itemsSummary: o.items.map((i) => `${i.productName} ×${i.quantity}`).join(', '),
    }));

    const fundUsages = fundUsagesRaw.map((u) => ({
      id: u.id,
      reference: u.reference,
      studentId: u.studentId,
      studentName: u.student?.fullName || 'Unknown',
      sprStudentId: u.student?.sprStudentId || '',
      className: u.student?.class?.name || '',
      amount: Number(u.amount),
      remarks: u.remarks || '',
      actingAdminEmail: u.actingAdminEmail || '',
      createdAt: u.createdAt.toISOString(),
    }));

    const totalPurchasedOrdersAmount = Number(
      orders.reduce((sum, o) => sum + o.totalAmount, 0).toFixed(2)
    );
    const totalFundUsageAmount = Number(
      fundUsages.reduce((sum, u) => sum + u.amount, 0).toFixed(2)
    );

    return NextResponse.json(
      {
        orders,
        fundUsages,
        students: studentsRaw.map((s) => ({
          id: s.id,
          fullName: s.fullName,
          sprStudentId: s.sprStudentId || '',
          className: s.class?.name || '',
        })),
        totals: {
          purchasedOrdersCount: orders.length,
          totalPurchasedOrdersAmount,
          fundUsageCount: fundUsages.length,
          totalFundUsageAmount,
        },
      },
      { headers: AUTH_NO_CACHE_HEADERS }
    );
  } catch (err: any) {
    console.error('Error loading Super Admin store purchase records:', err);
    return NextResponse.json(
      { error: err?.message || 'Failed to load store purchase records.' },
      { status: 500, headers: AUTH_NO_CACHE_HEADERS }
    );
  }
}

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await authenticateApiRequest(req, 'SUPER_ADMIN');
  if (errorResponse || !user) return errorResponse;
  const forbidden = forbidNonSuperAdmin(user.role);
  if (forbidden) return forbidden;

  try {
    const body = await req.json();
    const recordType = String(body?.recordType || 'ORDER').toUpperCase();
    const studentId = String(body?.studentId || '').trim();
    const amountNum = Number(body?.amount);
    const notes = body?.notes ? String(body.notes).trim() : null;
    const adjustWallet = Boolean(body?.adjustWallet);
    const customDate = body?.date ? new Date(body.date) : new Date();

    if (!studentId) {
      return NextResponse.json({ error: 'Student is required.' }, { status: 400 });
    }
    if (isNaN(amountNum) || amountNum < 0) {
      return NextResponse.json({ error: 'Valid non-negative amount is required.' }, { status: 400 });
    }

    const amountDec = new Prisma.Decimal(amountNum.toFixed(2));

    if (recordType === 'FUND_USAGE') {
      const reference = `SA-USG-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;
      const created = await prisma.storeFundUsage.create({
        data: {
          reference,
          studentId,
          amount: amountDec,
          actingAdminId: user.id,
          actingAdminEmail: user.email,
          remarks: notes || 'Added manually by Super Admin',
          createdAt: isNaN(customDate.getTime()) ? new Date() : customDate,
        },
      });
      await logAuditAction({
        userId: user.id,
        userName: user.name,
        action: 'SUPER_ADMIN_STORE_FUND_USAGE_ADDED',
        entity: 'StoreFundUsage',
        entityId: created.id,
      });
      return NextResponse.json({ success: true, record: created }, { status: 201, headers: AUTH_NO_CACHE_HEADERS });
    }

    // recordType === 'ORDER'
    const orderNumber = `SA-ORD-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;
    const created = await prisma.$transaction(async (tx) => {
      const ord = await tx.storeOrder.create({
        data: {
          orderNumber,
          studentId,
          totalAmount: amountDec,
          status: 'PURCHASED',
          processedById: user.id,
          processedByEmail: user.email,
          processedAt: isNaN(customDate.getTime()) ? new Date() : customDate,
          notes: notes || 'Added manually by Super Admin',
          items: {
            create: [
              {
                productName: notes || 'Manual Store Purchase',
                unitPrice: amountDec,
                quantity: 1,
                lineTotal: amountDec,
              },
            ],
          },
        },
      });

      if (adjustWallet && amountNum > 0) {
        const wallet = await tx.studentWallet.findUnique({ where: { studentId } });
        if (wallet) {
          const nextBal = Math.max(0, Number(wallet.balance) - amountNum);
          const updatedWallet = await tx.studentWallet.update({
            where: { id: wallet.id },
            data: {
              balance: new Prisma.Decimal(nextBal.toFixed(2)),
              totalContributedToStore: { increment: amountDec },
            },
          });
          await tx.walletTransaction.create({
            data: {
              reference: `ORD-TXN-${orderNumber}-${Date.now()}`,
              studentId,
              type: 'STORE_PURCHASE',
              amount: amountDec,
              balanceBefore: wallet.balance,
              balanceAfter: updatedWallet.balance,
              description: `Manual Store Purchase ${orderNumber}: ${notes || 'Added by Super Admin'}`,
              status: 'COMPLETED',
            },
          });
        }
      }

      return ord;
    });

    await logAuditAction({
      userId: user.id,
      userName: user.name,
      action: 'SUPER_ADMIN_STORE_PURCHASE_ADDED',
      entity: 'StoreOrder',
      entityId: created.id,
    });

    return NextResponse.json({ success: true, record: created }, { status: 201, headers: AUTH_NO_CACHE_HEADERS });
  } catch (err: any) {
    console.error('Super Admin add store purchase error:', err);
    return NextResponse.json(
      { error: err?.message || 'Failed to add store purchase record.' },
      { status: 500, headers: AUTH_NO_CACHE_HEADERS }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const { user, errorResponse } = await authenticateApiRequest(req, 'SUPER_ADMIN');
  if (errorResponse || !user) return errorResponse;
  const forbidden = forbidNonSuperAdmin(user.role);
  if (forbidden) return forbidden;

  try {
    const body = await req.json();
    const recordType = String(body?.recordType || 'ORDER').toUpperCase();
    const id = String(body?.id || '').trim();
    const amountNum = Number(body?.amount);
    const notes = body?.notes !== undefined ? String(body.notes).trim() : undefined;
    const adjustWallet = Boolean(body?.adjustWallet);
    const customDate = body?.date ? new Date(body.date) : null;

    if (!id || isNaN(amountNum) || amountNum < 0) {
      return NextResponse.json(
        { error: 'Valid record ID and non-negative amount are required.' },
        { status: 400 }
      );
    }

    const amountDec = new Prisma.Decimal(amountNum.toFixed(2));

    if (recordType === 'FUND_USAGE') {
      const updated = await prisma.storeFundUsage.update({
        where: { id },
        data: {
          amount: amountDec,
          ...(notes !== undefined ? { remarks: notes || null } : {}),
          ...(customDate && !isNaN(customDate.getTime()) ? { createdAt: customDate } : {}),
        },
      });
      await logAuditAction({
        userId: user.id,
        userName: user.name,
        action: 'SUPER_ADMIN_STORE_FUND_USAGE_EDITED',
        entity: 'StoreFundUsage',
        entityId: id,
      });
      return NextResponse.json({ success: true, record: updated }, { headers: AUTH_NO_CACHE_HEADERS });
    }

    // recordType === 'ORDER'
    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.storeOrder.findUnique({ where: { id } });
      if (!existing) throw new Error('Store purchase order not found.');

      const prevAmt = Number(existing.totalAmount);
      const delta = Math.round((amountNum - prevAmt) * 100) / 100;

      const ord = await tx.storeOrder.update({
        where: { id },
        data: {
          totalAmount: amountDec,
          ...(notes !== undefined ? { notes: notes || null } : {}),
          ...(customDate && !isNaN(customDate.getTime()) ? { processedAt: customDate } : {}),
        },
      });

      if (adjustWallet && delta !== 0) {
        const wallet = await tx.studentWallet.findUnique({ where: { studentId: existing.studentId } });
        if (wallet) {
          const nextBal = Math.max(0, Number(wallet.balance) - delta);
          const nextContrib = Math.max(0, Number(wallet.totalContributedToStore) + delta);
          const updatedWallet = await tx.studentWallet.update({
            where: { id: wallet.id },
            data: {
              balance: new Prisma.Decimal(nextBal.toFixed(2)),
              totalContributedToStore: new Prisma.Decimal(nextContrib.toFixed(2)),
            },
          });
          await tx.walletTransaction.create({
            data: {
              reference: `SA-ADJ-${existing.orderNumber}-${Date.now()}`,
              studentId: existing.studentId,
              type: delta > 0 ? 'STORE_PURCHASE' : 'STORE_REFUND',
              amount: new Prisma.Decimal(Math.abs(delta).toFixed(2)),
              balanceBefore: wallet.balance,
              balanceAfter: updatedWallet.balance,
              description: `Super Admin edited Store Order ${existing.orderNumber} (₹${prevAmt.toFixed(2)} → ₹${amountNum.toFixed(2)})`,
              status: 'COMPLETED',
            },
          });
        }
      }

      return ord;
    });

    await logAuditAction({
      userId: user.id,
      userName: user.name,
      action: 'SUPER_ADMIN_STORE_PURCHASE_EDITED',
      entity: 'StoreOrder',
      entityId: id,
    });

    return NextResponse.json({ success: true, record: updated }, { headers: AUTH_NO_CACHE_HEADERS });
  } catch (err: any) {
    console.error('Super Admin edit store purchase error:', err);
    return NextResponse.json(
      { error: err?.message || 'Failed to update store purchase record.' },
      { status: 500, headers: AUTH_NO_CACHE_HEADERS }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const { user, errorResponse } = await authenticateApiRequest(req, 'SUPER_ADMIN');
  if (errorResponse || !user) return errorResponse;
  const forbidden = forbidNonSuperAdmin(user.role);
  if (forbidden) return forbidden;

  try {
    const id = req.nextUrl.searchParams.get('id') || '';
    const recordType = (req.nextUrl.searchParams.get('type') || 'ORDER').toUpperCase();
    const refundWallet = req.nextUrl.searchParams.get('refundWallet') === 'true';

    if (!id) {
      return NextResponse.json({ error: 'Record ID is required.' }, { status: 400 });
    }

    if (recordType === 'FUND_USAGE') {
      await prisma.storeFundUsage.delete({ where: { id } });
      await logAuditAction({
        userId: user.id,
        userName: user.name,
        action: 'SUPER_ADMIN_STORE_FUND_USAGE_DELETED',
        entity: 'StoreFundUsage',
        entityId: id,
      });
      return NextResponse.json({ success: true }, { headers: AUTH_NO_CACHE_HEADERS });
    }

    await prisma.$transaction(async (tx) => {
      const existing = await tx.storeOrder.findUnique({ where: { id } });
      if (!existing) throw new Error('Store purchase order not found.');

      if (refundWallet && Number(existing.totalAmount) > 0) {
        const wallet = await tx.studentWallet.findUnique({ where: { studentId: existing.studentId } });
        if (wallet) {
          const nextContrib = Math.max(
            0,
            Number(wallet.totalContributedToStore) - Number(existing.totalAmount)
          );
          const updatedWallet = await tx.studentWallet.update({
            where: { id: wallet.id },
            data: {
              balance: { increment: existing.totalAmount },
              totalContributedToStore: new Prisma.Decimal(nextContrib.toFixed(2)),
            },
          });
          await tx.walletTransaction.create({
            data: {
              reference: `SA-DEL-${existing.orderNumber}-${Date.now()}`,
              studentId: existing.studentId,
              type: 'STORE_REFUND',
              amount: existing.totalAmount,
              balanceBefore: wallet.balance,
              balanceAfter: updatedWallet.balance,
              description: `Refund: Super Admin deleted Store Order ${existing.orderNumber}`,
              status: 'COMPLETED',
            },
          });
        }
      }

      await tx.storeOrder.delete({ where: { id } });
    });

    await logAuditAction({
      userId: user.id,
      userName: user.name,
      action: 'SUPER_ADMIN_STORE_PURCHASE_DELETED',
      entity: 'StoreOrder',
      entityId: id,
    });

    return NextResponse.json({ success: true }, { headers: AUTH_NO_CACHE_HEADERS });
  } catch (err: any) {
    console.error('Super Admin delete store purchase error:', err);
    return NextResponse.json(
      { error: err?.message || 'Failed to delete store purchase record.' },
      { status: 500, headers: AUTH_NO_CACHE_HEADERS }
    );
  }
}
