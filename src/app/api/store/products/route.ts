export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { authenticateApiRequest, AUTH_NO_CACHE_HEADERS } from '@/lib/auth';
import { formatGoogleDriveDirectUrl } from '@/lib/google-drive';
import { Prisma } from '@prisma/client';

export async function GET(req: NextRequest) {
  const { user, errorResponse } = await authenticateApiRequest(req, 'STORE_ADMIN');
  if (errorResponse || !user) return errorResponse;

  try {
    const [products, orderItems] = await Promise.all([
      prisma.storeProduct.findMany({
        orderBy: { createdAt: 'desc' },
      }),
      prisma.storeOrderItem.findMany({
        where: { productId: { not: null } },
        select: {
          productId: true,
          quantity: true,
          lineTotal: true,
          order: { select: { status: true } },
        },
      }),
    ]);

    const statsByProduct = new Map<
      string,
      { pendingQty: number; purchasedQty: number; revenue: number }
    >();

    for (const item of orderItems) {
      if (!item.productId) continue;
      const cur = statsByProduct.get(item.productId) || {
        pendingQty: 0,
        purchasedQty: 0,
        revenue: 0,
      };
      if (item.order.status === 'PENDING') {
        cur.pendingQty += item.quantity;
      } else if (item.order.status === 'PURCHASED') {
        cur.purchasedQty += item.quantity;
        cur.revenue += Number(item.lineTotal);
      }
      statsByProduct.set(item.productId, cur);
    }

    const enriched = products.map((p) => {
      const st = statsByProduct.get(p.id) || {
        pendingQty: 0,
        purchasedQty: 0,
        revenue: 0,
      };
      return {
        id: p.id,
        name: p.name,
        description: p.description,
        price: Number(p.price),
        stock: p.stock,
        imageUrl: p.imageUrl,
        displayImageUrl: p.imageUrl ? formatGoogleDriveDirectUrl(p.imageUrl, 500) || p.imageUrl : null,
        isVisible: p.isVisible,
        pendingQty: st.pendingQty,
        purchasedQty: st.purchasedQty,
        revenue: Number(st.revenue.toFixed(2)),
        createdAt: p.createdAt.toISOString(),
        updatedAt: p.updatedAt.toISOString(),
      };
    });

    return NextResponse.json({ products: enriched }, { headers: AUTH_NO_CACHE_HEADERS });
  } catch (err: any) {
    console.error('Error fetching store products:', err);
    return NextResponse.json(
      { error: err.message || 'Failed to load store products.' },
      { status: 500, headers: AUTH_NO_CACHE_HEADERS }
    );
  }
}

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await authenticateApiRequest(req, 'STORE_ADMIN');
  if (errorResponse || !user) return errorResponse;

  try {
    const body = await req.json();
    const name = String(body?.name || '').trim();
    const description = body?.description ? String(body.description).trim() : null;
    const rawPrice = Number(body?.price);
    const hasStock = body?.stock !== undefined && body?.stock !== null && body?.stock !== '';
    const stockVal = hasStock ? parseInt(String(body.stock), 10) : null;
    const imageUrl = body?.imageUrl ? String(body.imageUrl).trim() : null;
    const isVisible = body?.isVisible !== false;

    if (!name) {
      return NextResponse.json({ error: 'Product name is required.' }, { status: 400 });
    }
    if (isNaN(rawPrice) || rawPrice < 0) {
      return NextResponse.json({ error: 'Valid product price is required.' }, { status: 400 });
    }
    if (hasStock && (isNaN(stockVal!) || stockVal! < 0)) {
      return NextResponse.json({ error: 'Stock must be 0 or greater.' }, { status: 400 });
    }

    const created = await prisma.storeProduct.create({
      data: {
        name,
        description,
        price: new Prisma.Decimal(rawPrice.toFixed(2)),
        stock: stockVal,
        imageUrl,
        isVisible,
      },
    });

    return NextResponse.json(
      {
        success: true,
        product: {
          ...created,
          price: Number(created.price),
          displayImageUrl: created.imageUrl
            ? formatGoogleDriveDirectUrl(created.imageUrl, 500) || created.imageUrl
            : null,
        },
      },
      { status: 201, headers: AUTH_NO_CACHE_HEADERS }
    );
  } catch (err: any) {
    console.error('Error creating store product:', err);
    return NextResponse.json(
      { error: err.message || 'Failed to create store product.' },
      { status: 500, headers: AUTH_NO_CACHE_HEADERS }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const { user, errorResponse } = await authenticateApiRequest(req, 'STORE_ADMIN');
  if (errorResponse || !user) return errorResponse;

  try {
    const body = await req.json();
    const id = String(body?.id || '').trim();
    if (!id) {
      return NextResponse.json({ error: 'Product ID is required.' }, { status: 400 });
    }

    const updateData: any = {};
    if (body.name !== undefined) {
      const n = String(body.name).trim();
      if (!n) return NextResponse.json({ error: 'Product name cannot be empty.' }, { status: 400 });
      updateData.name = n;
    }
    if (body.description !== undefined) {
      updateData.description = body.description ? String(body.description).trim() : null;
    }
    if (body.price !== undefined) {
      const p = Number(body.price);
      if (isNaN(p) || p < 0) return NextResponse.json({ error: 'Invalid price.' }, { status: 400 });
      updateData.price = new Prisma.Decimal(p.toFixed(2));
    }
    if (body.stock !== undefined) {
      if (body.stock === null || body.stock === '') {
        updateData.stock = null;
      } else {
        const s = parseInt(String(body.stock), 10);
        if (isNaN(s) || s < 0) return NextResponse.json({ error: 'Invalid stock.' }, { status: 400 });
        updateData.stock = s;
      }
    }
    if (body.imageUrl !== undefined) {
      updateData.imageUrl = body.imageUrl ? String(body.imageUrl).trim() : null;
    }
    if (body.isVisible !== undefined) {
      updateData.isVisible = Boolean(body.isVisible);
    }

    const updated = await prisma.storeProduct.update({
      where: { id },
      data: updateData,
    });

    return NextResponse.json(
      {
        success: true,
        product: {
          ...updated,
          price: Number(updated.price),
          displayImageUrl: updated.imageUrl
            ? formatGoogleDriveDirectUrl(updated.imageUrl, 500) || updated.imageUrl
            : null,
        },
      },
      { headers: AUTH_NO_CACHE_HEADERS }
    );
  } catch (err: any) {
    console.error('Error updating store product:', err);
    return NextResponse.json(
      { error: err.message || 'Failed to update store product.' },
      { status: 500, headers: AUTH_NO_CACHE_HEADERS }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const { user, errorResponse } = await authenticateApiRequest(req, 'STORE_ADMIN');
  if (errorResponse || !user) return errorResponse;

  try {
    const id = req.nextUrl.searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Product ID is required.' }, { status: 400 });
    }

    await prisma.storeProduct.delete({ where: { id } });
    return NextResponse.json({ success: true }, { headers: AUTH_NO_CACHE_HEADERS });
  } catch (err: any) {
    console.error('Error deleting store product:', err);
    return NextResponse.json(
      { error: err.message || 'Failed to delete store product.' },
      { status: 500, headers: AUTH_NO_CACHE_HEADERS }
    );
  }
}
