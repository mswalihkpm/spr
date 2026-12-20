export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { authenticateApiRequest, AUTH_NO_CACHE_HEADERS } from '@/lib/auth';

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await authenticateApiRequest(req, 'STORE_ADMIN');
  if (errorResponse || !user) return errorResponse;

  try {
    const body = await req.json();
    const rawProducts = Array.isArray(body?.products) ? body.products : [];

    if (rawProducts.length === 0) {
      return NextResponse.json(
        { error: 'No product rows provided in upload.' },
        { status: 400, headers: AUTH_NO_CACHE_HEADERS }
      );
    }

    const validData: Prisma.StoreProductCreateManyInput[] = [];
    const errors: string[] = [];

    rawProducts.forEach((row: any, index: number) => {
      const rowNum = index + 2; // Excel row number (header is row 1)
      const name = String(row?.name ?? '').trim();
      const description =
        row?.description !== undefined && row?.description !== null && String(row.description).trim()
          ? String(row.description).trim()
          : null;
      const rawPrice = Number(row?.price);

      if (!name) {
        errors.push(`Row ${rowNum}: Missing product name.`);
        return;
      }
      if (isNaN(rawPrice) || rawPrice < 0) {
        errors.push(`Row ${rowNum} ("${name}"): Invalid price "${row?.price}".`);
        return;
      }

      let stock: number | null = null;
      if (row?.stock !== undefined && row?.stock !== null && String(row.stock).trim() !== '') {
        const parsedStock = parseInt(String(row.stock).trim(), 10);
        if (isNaN(parsedStock) || parsedStock < 0) {
          errors.push(`Row ${rowNum} ("${name}"): Invalid stock "${row?.stock}".`);
          return;
        }
        stock = parsedStock;
      }

      const imageUrl =
        row?.imageUrl !== undefined && row?.imageUrl !== null && String(row.imageUrl).trim()
          ? String(row.imageUrl).trim()
          : null;

      let isVisible = true;
      if (typeof row?.isVisible === 'boolean') {
        isVisible = row.isVisible;
      } else if (row?.isVisible !== undefined && row?.isVisible !== null && String(row.isVisible).trim() !== '') {
        const visStr = String(row.isVisible).trim().toUpperCase();
        isVisible = !['NO', 'FALSE', '0', 'HIDDEN', 'N'].includes(visStr);
      }

      validData.push({
        name,
        description,
        price: new Prisma.Decimal(rawPrice.toFixed(2)),
        stock,
        imageUrl,
        isVisible,
      });
    });

    if (validData.length === 0) {
      return NextResponse.json(
        {
          error: 'No valid products found to import.',
          skippedCount: errors.length,
          errors,
        },
        { status: 400, headers: AUTH_NO_CACHE_HEADERS }
      );
    }

    const result = await prisma.storeProduct.createMany({
      data: validData,
    });

    return NextResponse.json(
      {
        success: true,
        createdCount: result.count,
        skippedCount: errors.length,
        errors,
      },
      { status: 201, headers: AUTH_NO_CACHE_HEADERS }
    );
  } catch (err: any) {
    console.error('Error bulk adding store products:', err);
    return NextResponse.json(
      { error: err?.message || 'Failed to bulk import products.' },
      { status: 500, headers: AUTH_NO_CACHE_HEADERS }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const { user, errorResponse } = await authenticateApiRequest(req, 'STORE_ADMIN');
  if (errorResponse || !user) return errorResponse;

  try {
    const body = await req.json();
    const ids = Array.isArray(body?.ids)
      ? body.ids.map((id: any) => String(id).trim()).filter(Boolean)
      : [];

    if (ids.length === 0) {
      return NextResponse.json(
        { error: 'Please select at least one product to delete.' },
        { status: 400, headers: AUTH_NO_CACHE_HEADERS }
      );
    }

    const result = await prisma.storeProduct.deleteMany({
      where: { id: { in: ids } },
    });

    return NextResponse.json(
      {
        success: true,
        deletedCount: result.count,
      },
      { headers: AUTH_NO_CACHE_HEADERS }
    );
  } catch (err: any) {
    console.error('Error bulk deleting store products:', err);
    return NextResponse.json(
      { error: err?.message || 'Failed to delete selected products.' },
      { status: 500, headers: AUTH_NO_CACHE_HEADERS }
    );
  }
}
