export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { authenticateApiRequest, AUTH_NO_CACHE_HEADERS } from '@/lib/auth';
import { formatGoogleDriveDirectUrl } from '@/lib/google-drive';
import { Prisma } from '@prisma/client';

function serializeOrder(order: any) {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    studentId: order.studentId,
    student: order.student
      ? {
          id: order.student.id,
          fullName: order.student.fullName,
          sprStudentId: order.student.sprStudentId,
          division: order.student.division,
          className: order.student.class?.name || '',
          photoUrl: order.student.photoUrl
            ? formatGoogleDriveDirectUrl(order.student.photoUrl, 120) || order.student.photoUrl
            : null,
          walletBalance: Number(order.student.wallet?.balance || 0),
        }
      : null,
    totalAmount: Number(order.totalAmount),
    status: order.status,
    processedByEmail: order.processedByEmail,
    processedAt: order.processedAt ? order.processedAt.toISOString() : null,
    notes: order.notes,
    createdAt: order.createdAt.toISOString(),
    items: (order.items || []).map((item: any) => ({
      id: item.id,
      productId: item.productId,
      productName: item.productName,
      productImageUrl: item.productImageUrl
        ? formatGoogleDriveDirectUrl(item.productImageUrl, 120) || item.productImageUrl
        : null,
      unitPrice: Number(item.unitPrice),
      quantity: item.quantity,
      lineTotal: Number(item.lineTotal),
      currentStock: item.product?.stock ?? null,
    })),
  };
}

export async function GET(req: NextRequest) {
  const { user, errorResponse } = await authenticateApiRequest(req, 'STORE_ADMIN');
  if (errorResponse || !user) return errorResponse;

  try {
    const [pendingRaw, processedRaw, products] = await Promise.all([
      prisma.storeOrder.findMany({
        where: { status: 'PENDING' },
        orderBy: { createdAt: 'asc' }, // First orders first (FIFO)
        include: {
          student: {
            select: {
              id: true,
              fullName: true,
              sprStudentId: true,
              division: true,
              photoUrl: true,
              class: { select: { name: true } },
              wallet: { select: { balance: true } },
            },
          },
          items: {
            include: {
              product: { select: { stock: true } },
            },
          },
        },
      }),
      prisma.storeOrder.findMany({
        where: { status: { in: ['PURCHASED', 'OUT_OF_STOCK'] } },
        orderBy: { processedAt: 'desc' },
        take: 200,
        include: {
          student: {
            select: {
              id: true,
              fullName: true,
              sprStudentId: true,
              division: true,
              photoUrl: true,
              class: { select: { name: true } },
              wallet: { select: { balance: true } },
            },
          },
          items: {
            include: {
              product: { select: { stock: true } },
            },
          },
        },
      }),
      prisma.storeProduct.findMany({
        orderBy: { name: 'asc' },
      }),
    ]);

    const pendingOrders = pendingRaw.map(serializeOrder);
    const processedOrders = processedRaw.map(serializeOrder);

    // Detailed calculations across all orders
    const allOrders = [...pendingRaw, ...processedRaw];
    let pendingTotalAmount = 0;
    let purchasedCount = 0;
    let purchasedTotalAmount = 0;
    let outOfStockCount = 0;
    let outOfStockTotalAmount = 0;

    const productAgg = new Map<
      string,
      {
        productId: string;
        productName: string;
        pendingUnits: number;
        purchasedUnits: number;
        outOfStockUnits: number;
        purchasedRevenue: number;
        pendingValue: number;
      }
    >();

    for (const p of products) {
      productAgg.set(p.id, {
        productId: p.id,
        productName: p.name,
        pendingUnits: 0,
        purchasedUnits: 0,
        outOfStockUnits: 0,
        purchasedRevenue: 0,
        pendingValue: 0,
      });
    }

    for (const ord of allOrders) {
      const amt = Number(ord.totalAmount);
      if (ord.status === 'PENDING') pendingTotalAmount += amt;
      else if (ord.status === 'PURCHASED') {
        purchasedCount++;
        purchasedTotalAmount += amt;
      } else if (ord.status === 'OUT_OF_STOCK') {
        outOfStockCount++;
        outOfStockTotalAmount += amt;
      }

      for (const item of ord.items) {
        const key = item.productId || `deleted:${item.productName}`;
        const cur = productAgg.get(key) || {
          productId: key,
          productName: item.productName,
          pendingUnits: 0,
          purchasedUnits: 0,
          outOfStockUnits: 0,
          purchasedRevenue: 0,
          pendingValue: 0,
        };
        const lineAmt = Number(item.lineTotal);
        if (ord.status === 'PENDING') {
          cur.pendingUnits += item.quantity;
          cur.pendingValue += lineAmt;
        } else if (ord.status === 'PURCHASED') {
          cur.purchasedUnits += item.quantity;
          cur.purchasedRevenue += lineAmt;
        } else if (ord.status === 'OUT_OF_STOCK') {
          cur.outOfStockUnits += item.quantity;
        }
        productAgg.set(key, cur);
      }
    }

    const stockById = new Map(products.map((p) => [p.id, p.stock]));
    const productBreakdown = Array.from(productAgg.values()).map((row) => ({
      ...row,
      purchasedRevenue: Number(row.purchasedRevenue.toFixed(2)),
      pendingValue: Number(row.pendingValue.toFixed(2)),
      remainingStock: stockById.has(row.productId) ? stockById.get(row.productId) ?? null : null,
    }));

    return NextResponse.json(
      {
        pendingOrders,
        processedOrders,
        summary: {
          pendingCount: pendingOrders.length,
          pendingTotalAmount: Number(pendingTotalAmount.toFixed(2)),
          purchasedCount,
          purchasedTotalAmount: Number(purchasedTotalAmount.toFixed(2)),
          outOfStockCount,
          outOfStockTotalAmount: Number(outOfStockTotalAmount.toFixed(2)),
          totalOrdersCount: allOrders.length,
          productBreakdown,
        },
      },
      { headers: AUTH_NO_CACHE_HEADERS }
    );
  } catch (err: any) {
    console.error('Error loading store orders:', err);
    return NextResponse.json(
      { error: err.message || 'Failed to load store orders.' },
      { status: 500, headers: AUTH_NO_CACHE_HEADERS }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const { user, errorResponse } = await authenticateApiRequest(req, 'STORE_ADMIN');
  if (errorResponse || !user) return errorResponse;

  try {
    const body = await req.json();
    const orderId = String(body?.orderId || '').trim();
    const action = String(body?.action || '').toUpperCase();
    const notes = body?.notes ? String(body.notes).trim() : null;

    if (!orderId || (action !== 'PURCHASED' && action !== 'OUT_OF_STOCK')) {
      return NextResponse.json(
        { error: 'Valid orderId and action (PURCHASED or OUT_OF_STOCK) are required.' },
        { status: 400 }
      );
    }

    const updatedOrder = await prisma.$transaction(
      async (tx) => {
        const order = await tx.storeOrder.findUnique({
          where: { id: orderId },
          include: {
            student: { select: { id: true, fullName: true, sprStudentId: true } },
            items: { include: { product: true } },
          },
        });

        if (!order) {
          throw new Error('Order not found.');
        }
        if (order.status !== 'PENDING') {
          throw new Error(`Order ${order.orderNumber} has already been processed (${order.status}).`);
        }

        if (action === 'OUT_OF_STOCK') {
          return tx.storeOrder.update({
            where: { id: orderId },
            data: {
              status: 'OUT_OF_STOCK',
              processedById: user.id,
              processedByEmail: user.email,
              processedAt: new Date(),
              notes: notes || 'Marked as out of stock by store admin',
            },
          });
        }

        // action === 'PURCHASED'
        const wallet = await tx.studentWallet.findUnique({
          where: { studentId: order.studentId },
        });
        if (!wallet || wallet.balance.lessThan(order.totalAmount)) {
          const avail = wallet ? Number(wallet.balance).toFixed(2) : '0.00';
          throw new Error(
            `Insufficient student wallet balance for ${order.student.fullName}. Available: ₹${avail}, Order Total: ₹${Number(order.totalAmount).toFixed(2)}.`
          );
        }

        // Reduce stock for each tracked product
        for (const item of order.items) {
          if (item.productId && item.product && item.product.stock !== null) {
            if (item.product.stock < item.quantity) {
              throw new Error(
                `Insufficient stock for "${item.productName}". Available: ${item.product.stock}, Requested: ${item.quantity}.`
              );
            }
            await tx.storeProduct.update({
              where: { id: item.productId },
              data: { stock: { decrement: item.quantity } },
            });
          }
        }

        // Deduct from student wallet & log transaction
        const updatedWallet = await tx.studentWallet.update({
          where: { id: wallet.id },
          data: {
            balance: { decrement: order.totalAmount },
            totalContributedToStore: { increment: order.totalAmount },
          },
        });

        const itemSummary = order.items
          .map((i) => `${i.productName} ×${i.quantity}`)
          .join(', ');
        const reference = `ORD-TXN-${order.orderNumber}-${Date.now()}`;
        const description = `Store Order ${order.orderNumber}: ${itemSummary}`;

        await tx.walletTransaction.create({
          data: {
            reference,
            studentId: order.studentId,
            type: 'STORE_PURCHASE',
            amount: order.totalAmount,
            balanceBefore: wallet.balance,
            balanceAfter: updatedWallet.balance,
            description,
            status: 'COMPLETED',
          },
        });

        await tx.storeFundUsage
          .create({
            data: {
              reference,
              studentId: order.studentId,
              amount: order.totalAmount,
              actingAdminId: user.id,
              actingAdminEmail: user.email,
              remarks: description,
            },
          })
          .catch(() => {});

        return tx.storeOrder.update({
          where: { id: orderId },
          data: {
            status: 'PURCHASED',
            processedById: user.id,
            processedByEmail: user.email,
            processedAt: new Date(),
            notes: notes || 'Purchased and wallet deducted',
          },
        });
      },
      { maxWait: 10000, timeout: 30000 }
    );

    return NextResponse.json(
      {
        success: true,
        order: {
          id: updatedOrder.id,
          orderNumber: updatedOrder.orderNumber,
          status: updatedOrder.status,
        },
      },
      { headers: AUTH_NO_CACHE_HEADERS }
    );
  } catch (err: any) {
    console.error('Error processing store order:', err);
    return NextResponse.json(
      { error: err.message || 'Failed to process order.' },
      { status: 400, headers: AUTH_NO_CACHE_HEADERS }
    );
  }
}
