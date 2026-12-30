import React from 'react';
import MadinPublicShell from '@/components/madin-public/MadinPublicShell';
import StudentQrScannerPortal from '@/components/madin-public/StudentQrScannerPortal';

export default function PublicStudentsQrPage() {
  return (
    <MadinPublicShell activeNav="students">
      <StudentQrScannerPortal />
    </MadinPublicShell>
  );
}
