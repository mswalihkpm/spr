/**
 * Ordered list of all 56 Prisma models in topological dependency order
 * (parents before children for insert; reversed for delete).
 */
export const BACKUP_MODELS_ORDER = [
  // Tier 0: Root tables
  'user',
  'school',
  'academicClass',
  'academicYear',
  'category',
  'level',
  'academicInstitution',
  'boardSyllabus',
  'libraryIntegration',
  'systemSetting',
  'news',
  'homepageNotification',
  'literaryEvent',
  'creativeHubCategory',
  'storeFundRecord',
  'questionnaire',
  'pointCorrectionReason',
  'studentSavedFilter',
  'studentBriefNoteTemplate',
  'storeProduct',

  // Tier 1: Direct children of Tier 0
  'session',
  'passwordResetToken',
  'passwordResetOtp',
  'student',
  'subcategory',
  'categoryWeight',
  'term',
  'program',
  'publishedMedia',
  'literaryCompetition',
  'importHistory',
  'questionnaireQuestion',
  'storeFundUsage',
  'notificationLog',
  'task',

  // Tier 2: Children of Tier 1
  'exam',
  'subject',
  'competition',
  'studentAccount',
  'studentWallet',
  'studentQrToken',
  'studentReport',
  'accountDeletionRequest',
  'monthlyAttendance',
  'profileCorrectionLog',
  'pushSubscription',
  'notificationPreference',
  'libraryRecord',
  'creativeHubSubmission',
  'taskAssignment',
  'studentTaskRecord',
  'questionnaireResponse',
  'studentPointAdjustment',
  'storeOrder',

  // Tier 3: Leaf transactional / performance tables
  'performanceRecord',
  'earningLedger',
  'walletTransaction',
  'taskRewardLedger',
  'taskPointsLedger',
  'storeOrderItem',
] as const;

export type BackupModelName = (typeof BACKUP_MODELS_ORDER)[number];

/**
 * Optional Json? columns that must be omitted (undefined) when null
 * so Prisma createMany accepts them cleanly.
 */
export const OPTIONAL_JSON_FIELDS: Partial<Record<BackupModelName, string[]>> = {
  task: ['targetAudienceJson', 'rewardConfig'],
  questionnaireQuestion: ['options'],
};

export interface SprFullBackupPayload {
  meta: {
    version: string;
    app: string;
    exportedAt: string;
    exportedBy: {
      id: string;
      name: string;
      email: string;
      role: string;
    };
    totalRecords: number;
    modelCounts: Record<string, number>;
  };
  data: Record<string, any[]>;
}
