export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { authenticateApiRequest, AUTH_NO_CACHE_HEADERS } from '@/lib/auth';

export async function GET(req: NextRequest) {
  const { user, errorResponse } = await authenticateApiRequest(req, 'STORE_ADMIN');
  if (errorResponse || !user) return errorResponse;

  const workbook = XLSX.utils.book_new();

  const templateRows = [
    {
      'Product Name': 'Sample Ruled Notebook',
      Description: 'A5 size, 200 ruled pages',
      Price: 45,
      Stock: 50,
      'Image URL': '',
      Visible: 'YES',
    },
  ];

  const productSheet = XLSX.utils.json_to_sheet(templateRows);
  productSheet['!cols'] = [
    { wch: 28 },
    { wch: 36 },
    { wch: 12 },
    { wch: 12 },
    { wch: 46 },
    { wch: 10 },
  ];
  XLSX.utils.book_append_sheet(workbook, productSheet, 'Products');

  const instructionsRows = [
    { Column: 'Product Name', Required: 'YES', Notes: 'Name shown to students in the Campus Store.' },
    { Column: 'Description', Required: 'NO', Notes: 'Optional short product description.' },
    { Column: 'Price', Required: 'YES', Notes: 'Numeric price in INR (e.g. 45 or 99.50). Must be >= 0.' },
    { Column: 'Stock', Required: 'NO', Notes: 'Whole number quantity (e.g. 50). Leave blank for unlimited stock.' },
    { Column: 'Image URL', Required: 'NO', Notes: 'Optional Google Drive share link for a 1:1 square product image.' },
    { Column: 'Visible', Required: 'NO', Notes: 'YES or NO (defaults to YES if left blank).' },
  ];
  const instructionsSheet = XLSX.utils.json_to_sheet(instructionsRows);
  instructionsSheet['!cols'] = [{ wch: 18 }, { wch: 10 }, { wch: 62 }];
  XLSX.utils.book_append_sheet(workbook, instructionsSheet, 'Instructions');

  const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });

  return new NextResponse(Buffer.from(buffer), {
    status: 200,
    headers: {
      ...AUTH_NO_CACHE_HEADERS,
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="SPR_Store_Products_Template.xlsx"',
    },
  });
}
