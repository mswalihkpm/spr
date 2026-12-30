export const dynamic = 'force-dynamic';

import React from 'react';
import MadinPublicShell from '@/components/madin-public/MadinPublicShell';
import StudentQrVerificationCard from '@/components/madin-public/StudentQrVerificationCard';
import { lookupPublicStudentByQrToken } from '@/lib/public-qr-lookup';

export default async function PublicStudentQrDetailPage({
  params,
}: {
  params: { token: string };
}) {
  const rawToken = params?.token || '';
  const initialResult = await lookupPublicStudentByQrToken(rawToken);

  return (
    <MadinPublicShell activeNav="students">
      <StudentQrVerificationCard
        rawToken={rawToken}
        initialResult={initialResult}
      />
    </MadinPublicShell>
  );
}
