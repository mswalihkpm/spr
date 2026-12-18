export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { authenticateStudentRequest, AUTH_NO_CACHE_HEADERS } from '@/lib/auth';
import { Prisma } from '@prisma/client';

export async function POST(req: NextRequest) {
  const { student, errorResponse } = await authenticateStudentRequest(req);
  if (errorResponse || !student) return errorResponse;

  try {
    const body = await req.json();
    const rawItems = Array.isArray(body?.items) ? body.items : [];

    if (rawItems.length === 0) {
      return NextResponse.json({ error: 'Please select at least one product to order.' }, { status: 400 });
    }

    // Consolidate duplicate productIds
    const qtyByProduct = new Map<string, number>();
    for (const row of rawItems) {
      const pid = String(row?.productId || '').trim();
      const qty = parseInt(String(row?.quantity ?? 1), 10);
      if (!pid || isNaN(qty) || qty <= 0) {
        return NextResponse.json({ error: 'Invalid product or quantity.' }, { status: 400 });
      }
      qtyByProduct.set(pid, (qtyByProduct.get(pid) || 0) + qty);
    }

    const productIds = Array.from(qtyByProduct.keys());

    const createdOrder = await prisma.$transaction(async (tx) => {
      const [wallet, products] = await Promise.all([
        tx.studentWallet.findUnique({ where: { studentId: student.studentId } }),
        tx.storeProduct.findMany({
          where: { id: { in: productIds }, isVisible: true },
        }),
      ]);

      if (products.length !== productIds.length) {
        throw new Error('One or more selected products are no longer available.');
      }

      const walletBalance = Number(wallet?.balance || 0);
      let totalAmount = 0;

      const orderItemsData: Array<{
        productId: string;
        productName: string;
        productImageUrl: string | null;
        unitPrice: Prisma.Decimal;
        quantity: number;
        lineTotal: Prisma.Decimal;
      }> = [];

      for (const product of products) {
        const qty = qtyByProduct.get(product.id) || 1;
        if (product.stock !== null) {
          if (product.stock <= 0) {
            throw new Error(`"${product.name}" is currently out of stock.`);
          }
          if (qty > product.stock) {
            throw new Error(`Only ${product.stock} unit(s) of "${product.name}" are currently in stock.`);
          }
        }

        const unitPriceNum = Number(product.price);
        const lineTotalNum = Math.round((unitPriceNum * qty + Number.EPSILON) * 100) / 100;
        totalAmount += lineTotalNum;

        orderItemsData.push({
          productId: product.id,
          productName: product.name,
          productImageUrl: product.imageUrl,
          unitPrice: new Prisma.Decimal(unitPriceNum.toFixed(2)),
          quantity: qty,
          lineTotal: new Prisma.Decimal(lineTotalNum.toFixed(2)),
        });
      }

      totalAmount = Math.round((totalAmount + Number.EPSILON) * 100) / 100;

      if (walletBalance < totalAmount) {
        throw new Error(
          `Insufficient wallet balance. Your balance: ₹${walletBalance.toFixed(2)}, Order total: ₹${totalAmount.toFixed(2)}.`
        );
      }

      const orderNumber = `ORD-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;

      return tx.storeOrder.create({
        data: {
          orderNumber,
          studentId: student.studentId,
          totalAmount: new Prisma.Decimal(totalAmount.toFixed(2)),
          status: 'PENDING',
          items: {
            create: orderItemsData,
          },
        },
        include: { items: true },
      });
    });

    return NextResponse.json(
      {
        success: true,
        order: {
          id: createdOrder.id,
          orderNumber: createdOrder.orderNumber,
          totalAmount: Number(createdOrder.totalAmount),
          status: createdOrder.status,
        },
      },
      { status: 201, headers: AUTH_NO_CACHE_HEADERS }
    );
  } catch (err: any) {
    console.error('Error placing student store order:', err);
    return NextResponse.json(
      { error: err.message || 'Failed to place order.' },
      { status: 400, headers: AUTH_NO_CACHE_HEADERS }
    );
  }
}
