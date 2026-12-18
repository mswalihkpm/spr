export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { authenticateStudentRequest, AUTH_NO_CACHE_HEADERS } from '@/lib/auth';
import { formatGoogleDriveDirectUrl } from '@/lib/google-drive';

export async function GET(req: NextRequest) {
  const { student, errorResponse } = await authenticateStudentRequest(req);
  if (errorResponse || !student) return errorResponse;

  try {
    const [wallet, products, pendingItems, myOrdersRaw] = await Promise.all([
      prisma.studentWallet.findUnique({
        where: { studentId: student.studentId },
        select: { balance: true, totalEarnings: true },
      }),
      prisma.storeProduct.findMany({
        where: { isVisible: true },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.storeOrderItem.findMany({
        where: {
          productId: { not: null },
          order: { status: 'PENDING' },
        },
        select: {
          productId: true,
          quantity: true,
        },
      }),
      prisma.storeOrder.findMany({
        where: { studentId: student.studentId },
        orderBy: { createdAt: 'desc' },
        include: {
          items: true,
        },
      }),
    ]);

    const pendingQtyMap = new Map<string, number>();
    for (const item of pendingItems) {
      if (!item.productId) continue;
      pendingQtyMap.set(item.productId, (pendingQtyMap.get(item.productId) || 0) + item.quantity);
    }

    const walletBalance = Number(wallet?.balance || 0);

    const enrichedProducts = products.map((p) => {
      const pendingQty = pendingQtyMap.get(p.id) || 0;
      const stock = p.stock; // null means unlimited
      let remainingAfterPending: number | null = null;
      let buyProbabilityPct = 100;

      if (stock !== null) {
        remainingAfterPending = Math.max(0, stock - pendingQty);
        if (stock <= 0) {
          buyProbabilityPct = 0;
        } else if (pendingQty === 0 || pendingQty < stock) {
          buyProbabilityPct = 100;
        } else {
          buyProbabilityPct = Math.max(5, Math.min(99, Math.round((stock / (pendingQty + 1)) * 100)));
        }
      }

      return {
        id: p.id,
        name: p.name,
        description: p.description,
        price: Number(p.price),
        stock,
        pendingQty,
        remainingAfterPending,
        buyProbabilityPct,
        imageUrl: p.imageUrl
          ? formatGoogleDriveDirectUrl(p.imageUrl, 500) || p.imageUrl
          : null,
        canAffordOne: walletBalance >= Number(p.price),
      };
    });

    const myOrders = myOrdersRaw.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      totalAmount: Number(o.totalAmount),
      status: o.status,
      notes: o.notes,
      createdAt: o.createdAt.toISOString(),
      processedAt: o.processedAt ? o.processedAt.toISOString() : null,
      items: o.items.map((i) => ({
        id: i.id,
        productId: i.productId,
        productName: i.productName,
        productImageUrl: i.productImageUrl
          ? formatGoogleDriveDirectUrl(i.productImageUrl, 120) || i.productImageUrl
          : null,
        unitPrice: Number(i.unitPrice),
        quantity: i.quantity,
        lineTotal: Number(i.lineTotal),
      })),
    }));

    return NextResponse.json(
      {
        walletBalance,
        products: enrichedProducts,
        myOrders,
      },
      { headers: AUTH_NO_CACHE_HEADERS }
    );
  } catch (err: any) {
    console.error('Error loading student store:', err);
    return NextResponse.json(
      { error: err.message || 'Failed to load student store.' },
      { status: 500, headers: AUTH_NO_CACHE_HEADERS }
    );
  }
}
