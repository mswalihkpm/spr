import { prisma } from '@/lib/prisma';
import { formatGoogleDriveDirectUrl } from '@/lib/google-drive';
import { extractQrTokenFromPayload, hashQrToken } from '@/lib/qr-service';

export interface PublicStudentQrData {
  verified: boolean;
  verificationStatus: string;
  institution: string;
  student: {
    fullName: string;
    photoUrl: string | null;
    sprStudentId: string | null;
    className: string | null;
    division: string | null;
    academicYear: string | null;
    schoolName: string | null;
    place: string | null;
    district: string | null;
    location: string | null;
  };
}

export type PublicQrLookupResult =
  | { ok: true; status: 200; data: PublicStudentQrData }
  | {
      ok: false;
      status: 400 | 403 | 404 | 410 | 500;
      verificationStatus?: string;
      error: string;
    };

function findPublicLocationAnswer(
  answers: Record<string, unknown>,
  keywords: string[]
): string | null {
  for (const kw of keywords) {
    const direct = answers[kw];
    if (typeof direct === 'string' && direct.trim()) {
      return direct.trim();
    }
  }
  for (const [k, val] of Object.entries(answers)) {
    if (typeof val === 'string' && val.trim()) {
      const lowerKey = k.toLowerCase();
      if (keywords.some((kw) => lowerKey.includes(kw.toLowerCase()))) {
        return val.trim();
      }
    }
  }
  return null;
}

export function normalizePublicQrToken(rawParam: string): string {
  let decodedParam = rawParam || '';
  try {
    decodedParam = decodeURIComponent(decodedParam);
  } catch {
    decodedParam = rawParam || '';
  }
  return extractQrTokenFromPayload(decodedParam);
}

export function isValidPublicQrToken(token: string): boolean {
  return Boolean(token) && /^[a-zA-Z0-9_-]{12,128}$/.test(token);
}

/**
 * Authoritative read-only lookup for public student QR verification.
 * Strictly returns ONLY approved non-sensitive basic student details.
 */
export async function lookupPublicStudentByQrToken(
  rawParam: string
): Promise<PublicQrLookupResult> {
  try {
    const cleanToken = normalizePublicQrToken(rawParam);
    if (!isValidPublicQrToken(cleanToken)) {
      return {
        ok: false,
        status: 400,
        error: 'Invalid QR verification code.',
      };
    }

    const tokenHash = hashQrToken(cleanToken);

    const tokenRecord = await prisma.studentQrToken.findFirst({
      where: {
        OR: [{ qrToken: cleanToken }, { qrTokenHash: tokenHash }],
      },
      select: {
        status: true,
        student: {
          select: {
            fullName: true,
            photoUrl: true,
            sprStudentId: true,
            division: true,
            place: true,
            district: true,
            status: true,
            class: { select: { name: true } },
            academicYear: { select: { name: true } },
            school: { select: { name: true } },
            questionnaireResponses: {
              where: {
                questionnaire: {
                  OR: [
                    { code: 'PERSONAL_FAMILY' },
                    { title: { contains: 'Personal', mode: 'insensitive' } },
                    { title: { contains: 'Family', mode: 'insensitive' } },
                  ],
                },
              },
              select: { answers: true },
              take: 1,
            },
          },
        },
      },
    });

    if (!tokenRecord || !tokenRecord.student) {
      return {
        ok: false,
        status: 404,
        error: 'No student record found for this QR code.',
      };
    }

    if (tokenRecord.status === 'REVOKED') {
      return {
        ok: false,
        status: 410,
        verificationStatus: 'REVOKED',
        error: 'This ID card QR code has been revoked by the institution.',
      };
    }

    if (tokenRecord.status !== 'ACTIVE') {
      return {
        ok: false,
        status: 403,
        verificationStatus: tokenRecord.status,
        error: `This ID card QR code is currently ${tokenRecord.status.toLowerCase()}.`,
      };
    }

    const st = tokenRecord.student;
    const pfAnswers =
      st.questionnaireResponses?.[0]?.answers &&
      typeof st.questionnaireResponses[0].answers === 'object'
        ? (st.questionnaireResponses[0].answers as Record<string, unknown>)
        : {};

    // Strictly resolve ONLY non-sensitive location fields (place & district)
    const place =
      st.place || findPublicLocationAnswer(pfAnswers, ['place', 'locality']) || null;
    const district =
      st.district || findPublicLocationAnswer(pfAnswers, ['district']) || null;
    const location = [place, district].filter(Boolean).join(', ') || null;
    const resolvedPhotoUrl =
      formatGoogleDriveDirectUrl(st.photoUrl, 500) || st.photoUrl || null;
    const isVerified = st.status === 'ACTIVE';

    return {
      ok: true,
      status: 200,
      data: {
        verified: isVerified,
        verificationStatus: st.status,
        institution: "Ma'din School of Excellence",
        student: {
          fullName: st.fullName,
          photoUrl: resolvedPhotoUrl,
          sprStudentId: st.sprStudentId || null,
          className: st.class?.name || null,
          division: st.division || null,
          academicYear: st.academicYear?.name || null,
          schoolName: st.school?.name || "Ma'din School of Excellence",
          place,
          district,
          location,
        },
      },
    };
  } catch (err) {
    console.error('Error in public QR verification lookup:', err);
    return {
      ok: false,
      status: 500,
      error: 'Unable to verify this QR code right now.',
    };
  }
}
