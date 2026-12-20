export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';
import { prisma } from '@/lib/prisma';
import {
  authenticateApiRequest,
  getJwtSecret,
  AUTH_NO_CACHE_HEADERS,
} from '@/lib/auth';
import { formatGoogleDriveDirectUrl } from '@/lib/google-drive';

interface OrderQrVerificationPayload {
  purpose: 'STORE_ORDER_QR_VERIFY';
  orderId: string;
  studentId: string;
  adminId: string;
  verifiedAt: string;
}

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
    const [pendingRaw, processedRaw, products, refundTxns] = await Promise.all([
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
        where: { status: { in: ['PURCHASED', 'OUT_OF_STOCK', 'CANCELLED'] } },
        orderBy: { processedAt: 'desc' },
        take: 250,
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
      prisma.walletTransaction.aggregate({
        where: { type: 'STORE_REFUND', status: 'COMPLETED' },
        _sum: { amount: true },
      }),
    ]);

    const pendingOrders = pendingRaw.map(serializeOrder);
    const processedOrders = processedRaw.map(serializeOrder);

    const allOrders = [...pendingRaw, ...processedRaw];
    let pendingTotalAmount = 0;
    let purchasedCount = 0;
    let purchasedTotalAmount = 0;
    let outOfStockCount = 0;
    let outOfStockTotalAmount = 0;
    let cancelledCount = 0;
    let cancelledTotalAmount = 0;
    const refundedTotalAmount = Number(refundTxns._sum.amount || 0);

    const productAgg = new Map<
      string,
      {
        productId: string;
        productName: string;
        pendingUnits: number;
        purchasedUnits: number;
        outOfStockUnits: number;
        cancelledUnits: number;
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
        cancelledUnits: 0,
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
      } else if (ord.status === 'CANCELLED') {
        cancelledCount++;
        cancelledTotalAmount += amt;
      }

      for (const item of ord.items) {
        const key = item.productId || `deleted:${item.productName}`;
        const cur = productAgg.get(key) || {
          productId: key,
          productName: item.productName,
          pendingUnits: 0,
          purchasedUnits: 0,
          outOfStockUnits: 0,
          cancelledUnits: 0,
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
        } else if (ord.status === 'CANCELLED') {
          cur.cancelledUnits += item.quantity;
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
          cancelledCount,
          cancelledTotalAmount: Number(cancelledTotalAmount.toFixed(2)),
          refundedTotalAmount: Number(refundedTotalAmount.toFixed(2)),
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
    const verificationToken = body?.verificationToken ? String(body.verificationToken) : '';

    if (
      !orderId ||
      (action !== 'PURCHASED' && action !== 'OUT_OF_STOCK' && action !== 'CANCELLED')
    ) {
      return NextResponse.json(
        { error: 'Valid orderId and action (PURCHASED, OUT_OF_STOCK, or CANCELLED) are required.' },
        { status: 400, headers: AUTH_NO_CACHE_HEADERS }
      );
    }

    // Strict server-side QR verification ONLY for PURCHASED
    if (action === 'PURCHASED') {
      if (!verificationToken) {
        return NextResponse.json(
          { error: 'Student QR identity verification is required before completing a purchase.' },
          { status: 403, headers: AUTH_NO_CACHE_HEADERS }
        );
      }

      let decoded: OrderQrVerificationPayload;
      try {
        decoded = jwt.verify(verificationToken, getJwtSecret()) as OrderQrVerificationPayload;
        if (decoded.purpose !== 'STORE_ORDER_QR_VERIFY' || decoded.orderId !== orderId) {
          throw new Error('Verification token mismatch');
        }
      } catch {
        return NextResponse.json(
          { error: 'QR verification expired or invalid. Please re-scan the student ID card QR.' },
          { status: 403, headers: AUTH_NO_CACHE_HEADERS }
        );
      }
    }

    const txResult = await prisma.$transaction(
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

        // Check existing debit / refund transactions concurrently for idempotent refunds
        const [existingDebit, existingRefund] = await Promise.all([
          tx.walletTransaction.findFirst({
            where: {
              studentId: order.studentId,
              type: { in: ['STORE_PURCHASE', 'STORE_ORDER_HOLD'] },
              status: 'COMPLETED',
              OR: [
                { reference: { startsWith: `ORD-TXN-${order.orderNumber}-` } },
                { reference: `ORD-HOLD-${order.orderNumber}` },
              ],
            },
          }),
          tx.walletTransaction.findFirst({
            where: {
              studentId: order.studentId,
              type: 'STORE_REFUND',
              status: 'COMPLETED',
              reference: { startsWith: `ORD-REF-${order.orderNumber}-` },
            },
          }),
        ]);

        const refundIfDebited = async (reasonText: string): Promise<{ refunded: boolean; refundedAmount: number }> => {
          if (!existingDebit || existingRefund) {
            return { refunded: false, refundedAmount: 0 };
          }
          const refundAmt = existingDebit.amount;
          const wallet = await tx.studentWallet.findUnique({
            where: { studentId: order.studentId },
          });
          if (!wallet) {
            return { refunded: false, refundedAmount: 0 };
          }

          const nextContributed = Math.max(
            0,
            Math.round((Number(wallet.totalContributedToStore) - Number(refundAmt)) * 100) / 100
          );

          const updatedWallet = await tx.studentWallet.update({
            where: { id: wallet.id },
            data: {
              balance: { increment: refundAmt },
              totalContributedToStore: nextContributed,
            },
          });

          await tx.walletTransaction.create({
            data: {
              reference: `ORD-REF-${order.orderNumber}-${Date.now()}`,
              studentId: order.studentId,
              type: 'STORE_REFUND',
              amount: refundAmt,
              balanceBefore: wallet.balance,
              balanceAfter: updatedWallet.balance,
              description: reasonText,
              status: 'COMPLETED',
            },
          });

          return { refunded: true, refundedAmount: Number(refundAmt) };
        };

        // ---- OUT OF STOCK (No QR required) ----
        if (action === 'OUT_OF_STOCK') {
          if (order.status !== 'PENDING') {
            throw new Error(`Order ${order.orderNumber} has already been processed (${order.status}).`);
          }
          const refundInfo = await refundIfDebited(
            `Refund for Out-of-Stock Store Order ${order.orderNumber}`
          );
          const updated = await tx.storeOrder.update({
            where: { id: orderId },
            data: {
              status: 'OUT_OF_STOCK',
              processedById: user.id,
              processedByEmail: user.email,
              processedAt: new Date(),
              notes:
                notes ||
                (refundInfo.refunded
                  ? `Marked out of stock • Refunded ₹${refundInfo.refundedAmount.toFixed(2)} to wallet`
                  : 'Marked as out of stock (no wallet deduction)'),
            },
          });
          return { order: updated, ...refundInfo };
        }

        // ---- CANCELLED (No QR required; supports PENDING and PURCHASED) ----
        if (action === 'CANCELLED') {
          if (order.status !== 'PENDING' && order.status !== 'PURCHASED') {
            throw new Error(`Order ${order.orderNumber} is already ${order.status}.`);
          }

          const wasPurchased = order.status === 'PURCHASED';

          // Restore stock for each tracked product if the order was already purchased
          if (wasPurchased) {
            for (const item of order.items) {
              if (item.productId && item.product && item.product.stock !== null) {
                await tx.storeProduct.update({
                  where: { id: item.productId },
                  data: { stock: { increment: item.quantity } },
                });
              }
            }
          }

          const refundInfo = await refundIfDebited(
            `Refund for Cancelled Store Order ${order.orderNumber}`
          );

          const updated = await tx.storeOrder.update({
            where: { id: orderId },
            data: {
              status: 'CANCELLED',
              processedById: user.id,
              processedByEmail: user.email,
              processedAt: new Date(),
              notes:
                notes ||
                (refundInfo.refunded
                  ? `Order cancelled • Refunded ₹${refundInfo.refundedAmount.toFixed(2)} to student wallet${wasPurchased ? ' & stock restored' : ''}`
                  : 'Order cancelled (no wallet deduction)'),
            },
          });

          return { order: updated, ...refundInfo };
        }

        // ---- PURCHASED (QR Verified required) ----
        if (order.status !== 'PENDING') {
          throw new Error(`Order ${order.orderNumber} has already been processed (${order.status}).`);
        }

        // Double-check decoded studentId against order.studentId
        const verifiedDecoded = jwt.verify(
          verificationToken,
          getJwtSecret()
        ) as OrderQrVerificationPayload;
        if (verifiedDecoded.studentId !== order.studentId) {
          throw new Error('QR verification does not match the student on this order.');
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

        // Withdraw from student wallet only if not already debited
        if (!existingDebit) {
          const wallet = await tx.studentWallet.findUnique({
            where: { studentId: order.studentId },
          });
          if (!wallet || wallet.balance.lessThan(order.totalAmount)) {
            const avail = wallet ? Number(wallet.balance).toFixed(2) : '0.00';
            throw new Error(
              `Insufficient student wallet balance for ${order.student.fullName}. Available: ₹${avail}, Order Total: ₹${Number(order.totalAmount).toFixed(2)}.`
            );
          }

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
          const description = `Store Order ${order.orderNumber}: ${itemSummary} (QR Verified)`;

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
        }

        const updated = await tx.storeOrder.update({
          where: { id: orderId },
          data: {
            status: 'PURCHASED',
            processedById: user.id,
            processedByEmail: user.email,
            processedAt: new Date(),
            notes: notes || 'QR verified • Purchased & wallet withdrawn',
          },
        });

        return { order: updated, refunded: false, refundedAmount: 0 };
      },
      { maxWait: 10000, timeout: 30000 }
    );

    return NextResponse.json(
      {
        success: true,
        refunded: txResult.refunded,
        refundedAmount: txResult.refundedAmount,
        order: {
          id: txResult.order.id,
          orderNumber: txResult.order.orderNumber,
          status: txResult.order.status,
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
