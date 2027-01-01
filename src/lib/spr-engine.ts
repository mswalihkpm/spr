import { prisma } from './prisma';
import { MissingDataRule, CategorySummary, StudentSPRProfile, LeaderboardEntry, ActiveLeaderboardSettings } from '../types';
import { clearLeaderboardSnapshots, scheduleClearLeaderboardSnapshots } from './leaderboard-snapshot';

// High-performance server-side in-memory cache with TTL for ultra-fast loading
const leaderboardCache = new Map<string, { timestamp: number; data: LeaderboardEntry[] }>();
const studentSPRProfileCache = new Map<string, { timestamp: number; data: StudentSPRProfile }>();
const studentRanksCache = new Map<string, { timestamp: number; data: any }>();
const inFlightLeaderboardPromises = new Map<string, Promise<LeaderboardEntry[]>>();
let inFlightActiveStudentsPromise: Promise<any[]> | null = null;
let cachedMissingDataRule: { timestamp: number; value: MissingDataRule } | null = null;
let cachedCategories: { timestamp: number; data: any[] } | null = null;
let cachedSettings: { timestamp: number; data: Record<string, string> } | null = null;
let cachedLevels: { timestamp: number; data: any[] } | null = null;
let cachedCreativeCategories: { timestamp: number; data: any[] } | null = null;
let cachedActiveStudentsSnapshot: { timestamp: number; data: any[] } | null = null;
let cachedSubjectsMap: { timestamp: number; data: Map<string, any> } | null = null;
let cachedExamsMap: { timestamp: number; data: Map<string, any> } | null = null;
let cachedCompetitionsMap: { timestamp: number; data: Map<string, any> } | null = null;
let cachedLiteraryCompsMap: { timestamp: number; data: Map<string, any> } | null = null;

const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes TTL (actively invalidated on any mutation)

const engineInvalidationListeners: Array<() => void> = [];

export function onInvalidateEngine(cb: () => void) {
  engineInvalidationListeners.push(cb);
}

export function invalidateEngineCache() {
  leaderboardCache.clear();
  classLeaderboardCache.clear();
  studentSPRProfileCache.clear();
  studentRanksCache.clear();
  inFlightLeaderboardPromises.clear();
  inFlightActiveStudentsPromise = null;
  cachedActiveStudentsSnapshot = null;
  cachedMissingDataRule = null;
  cachedCategories = null;
  cachedSettings = null;
  cachedLevels = null;
  cachedCreativeCategories = null;
  cachedSubjectsMap = null;
  cachedExamsMap = null;
  cachedCompetitionsMap = null;
  cachedLiteraryCompsMap = null;
  for (const listener of engineInvalidationListeners) {
    try {
      listener();
    } catch (e) {
      // ignore
    }
  }
  scheduleClearLeaderboardSnapshots();
}

import { formatPoints, normalizeScoreToPercentage, formatPercentage } from './format-utils';
export { formatPoints, normalizeScoreToPercentage, formatPercentage };

export async function getCachedSettings(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedSettings && now - cachedSettings.timestamp < CACHE_TTL_MS) {
    return cachedSettings.data;
  }
  const settingsList = await prisma.systemSetting.findMany();
  const map: Record<string, string> = {
    MISSING_DATA_RULE: 'IGNORE_NORMALIZE',
    PRIZE_SCORE_1ST: '100',
    PRIZE_SCORE_2ND: '75',
    PRIZE_SCORE_3RD: '50',
    CREATIVE_BASE_ARTICLE: '50',
    CREATIVE_BASE_RESEARCH: '100',
    CREATIVE_BASE_STORY: '75',
    CREATIVE_BASE_POEM: '50',
    CREATIVE_BASE_RESPONSE: '40',
    CREATIVE_BASE_LETTER: '30',
    CREATIVE_BASE_REVIEW: '50',
    CREATIVE_BASE_OTHERS: '30',
    QUALIFICATION_BASE_DEFAULT: '50',
  };
  settingsList.forEach((s) => {
    map[s.key] = s.value;
  });
  cachedSettings = { timestamp: now, data: map };
  return map;
}

export async function getMissingDataRule(): Promise<MissingDataRule> {
  const settings = await getCachedSettings();
  return (settings.MISSING_DATA_RULE as MissingDataRule) || 'IGNORE_NORMALIZE';
}

export async function getCachedLevels() {
  const now = Date.now();
  if (cachedLevels && now - cachedLevels.timestamp < CACHE_TTL_MS) {
    return cachedLevels.data;
  }
  const levels = await prisma.level.findMany({
    where: { active: true },
    orderBy: { displayOrder: 'asc' },
  });
  cachedLevels = { timestamp: now, data: levels };
  return levels;
}

export async function getCachedCreativeCategories() {
  const now = Date.now();
  if (cachedCreativeCategories && now - cachedCreativeCategories.timestamp < CACHE_TTL_MS) {
    return cachedCreativeCategories.data;
  }
  const creativeCats = await prisma.creativeHubCategory.findMany({
    where: { active: true },
    orderBy: { displayOrder: 'asc' },
  });
  cachedCreativeCategories = { timestamp: now, data: creativeCats };
  return creativeCats;
}

export async function getCachedCategories() {
  const now = Date.now();
  if (cachedCategories && now - cachedCategories.timestamp < CACHE_TTL_MS) {
    return cachedCategories.data;
  }
  const categories = await prisma.category.findMany({
    where: { active: true },
    include: {
      categoryWeights: true,
      subcategories: {
        where: { active: true },
        select: {
          id: true,
          categoryId: true,
          name: true,
          code: true,
          hasLevels: true,
          levelGroup: true,
          allowedLevelIds: true,
          hasMaxScore: true,
          maxScore: true,
          weight: true,
          displayOrder: true,
          active: true,
          createdAt: true,
          updatedAt: true,
        },
        orderBy: { displayOrder: 'asc' },
      },
    },
    orderBy: { displayOrder: 'asc' },
  });
  cachedCategories = { timestamp: now, data: categories };
  return categories;
}

export async function getCachedSubjectsMap(): Promise<Map<string, any>> {
  const now = Date.now();
  if (cachedSubjectsMap && now - cachedSubjectsMap.timestamp < CACHE_TTL_MS) {
    return cachedSubjectsMap.data;
  }
  const subjects = await prisma.subject.findMany({
    select: {
      id: true,
      name: true,
      maxScore: true,
      institution: { select: { id: true, code: true, name: true } },
      board: { select: { id: true, code: true, name: true } },
    },
  });
  const map = new Map(subjects.map((s) => [s.id, s]));
  cachedSubjectsMap = { timestamp: now, data: map };
  return map;
}

export async function getCachedExamsMap(): Promise<Map<string, any>> {
  const now = Date.now();
  if (cachedExamsMap && now - cachedExamsMap.timestamp < CACHE_TTL_MS) {
    return cachedExamsMap.data;
  }
  const exams = await prisma.exam.findMany({
    select: { id: true, name: true, maxScore: true },
  });
  const map = new Map(exams.map((e) => [e.id, e]));
  cachedExamsMap = { timestamp: now, data: map };
  return map;
}

export async function getCachedCompetitionsMap(): Promise<Map<string, any>> {
  const now = Date.now();
  if (cachedCompetitionsMap && now - cachedCompetitionsMap.timestamp < CACHE_TTL_MS) {
    return cachedCompetitionsMap.data;
  }
  const competitions = await prisma.competition.findMany({
    select: {
      id: true,
      name: true,
      program: { select: { id: true, name: true } },
    },
  });
  const map = new Map(competitions.map((c) => [c.id, c]));
  cachedCompetitionsMap = { timestamp: now, data: map };
  return map;
}

export async function getCachedLiteraryCompsMap(): Promise<Map<string, any>> {
  const now = Date.now();
  if (cachedLiteraryCompsMap && now - cachedLiteraryCompsMap.timestamp < CACHE_TTL_MS) {
    return cachedLiteraryCompsMap.data;
  }
  const literaryComps = await prisma.literaryCompetition.findMany({
    select: {
      id: true,
      name: true,
      event: { select: { id: true, name: true } },
      level: { select: { id: true, name: true, code: true, weightMultiplier: true } },
    },
  });
  const map = new Map(literaryComps.map((l) => [l.id, l]));
  cachedLiteraryCompsMap = { timestamp: now, data: map };
  return map;
}

// Helper to resolve level multiplier safely
export function resolveLevelMultiplier(level: any, levelsList: any[]): number {
  if (!level) return 1.0;
  if (typeof level.weightMultiplier === 'number' && level.weightMultiplier > 0) {
    return level.weightMultiplier;
  }
  const levelCode = (level.code || level.name || '').toUpperCase();
  const matched = levelsList.find(
    (l) => l.code?.toUpperCase() === levelCode || l.name?.toUpperCase() === levelCode || l.id === level.id
  );
  if (matched && typeof matched.weightMultiplier === 'number') {
    return matched.weightMultiplier;
  }

// Fallback defaults
  if (levelCode.includes('INTER')) return 5.0;
  if (levelCode.includes('NATION')) return 4.5;
  if (levelCode.includes('STATE') || levelCode.includes('JAMIA')) return 4.0;
  if (levelCode.includes('DAAERA') || levelCode.includes('DAEERA')) return 3.0;
  if (levelCode.includes('DISTRICT')) return 2.5;
  if (levelCode.includes('DIVISION') || levelCode.includes('SUB_DISTRICT') || levelCode.includes('KULLIYA')) return 2.0;
  return 1.0;
}

export const DEFAULT_CATEGORY_WEIGHTS: Record<string, number> = {
  ISLAMIC: 1.0,
  SCHOOL: 1.0,
  QUALIFICATION: 1.0,
  CREATIVE_HUB: 1.0,
  LIBRARY: 1.0,
  LITERARY: 1.0,
  PROGRAMS: 1.0,
};

export function resolveCategoryWeight(cat: any): number {
  if (!cat) return 1.0;
  const activeWeightRecord = cat.categoryWeights?.find((w: any) => w.isActive !== false) || cat.categoryWeights?.[0];
  if (typeof activeWeightRecord?.weight === 'number' && activeWeightRecord.weight > 0) {
    return activeWeightRecord.weight;
  }
  if (typeof cat.defaultWeight === 'number' && cat.defaultWeight > 0) {
    return cat.defaultWeight;
  }
  return 1.0;
}

// Helper to resolve prize multiplier: 1st (2x), 2nd (1.5x), 3rd (1x)
export function resolvePrizeMultiplier(position: string | null | undefined): number {
  const pos = (position || '').trim().toLowerCase();
  if (pos.startsWith('1') || pos.includes('first')) return 2.0;
  if (pos.startsWith('2') || pos.includes('second')) return 1.5;
  if (pos.startsWith('3') || pos.includes('third')) return 1.0;
  return 1.0;
}

// Helper to resolve prize base score
export function resolvePrizeBaseScore(position: string | null | undefined, settings: Record<string, string>): number {
  const pos = (position || '').trim().toLowerCase();
  const prize1st = parseFloat(settings.PRIZE_SCORE_1ST || '100') || 100;
  const prize2nd = parseFloat(settings.PRIZE_SCORE_2ND || '75') || 75;
  const prize3rd = parseFloat(settings.PRIZE_SCORE_3RD || '50') || 50;

  if (pos.startsWith('1') || pos.includes('first')) return prize1st;
  if (pos.startsWith('2') || pos.includes('second')) return prize2nd;
  if (pos.startsWith('3') || pos.includes('third')) return prize3rd;
  return 0;
}

// Helper to resolve creative hub base score
export function resolveCreativeBaseScore(codeOrName: string, settings: Record<string, string>): number {
  const key = (codeOrName || '').toUpperCase();
  if (key.includes('RESEARCH')) return parseFloat(settings.CREATIVE_BASE_RESEARCH || '100') || 100;
  if (key.includes('STORY')) return parseFloat(settings.CREATIVE_BASE_STORY || '75') || 75;
  if (key.includes('ARTICLE')) return parseFloat(settings.CREATIVE_BASE_ARTICLE || '50') || 50;
  if (key.includes('POEM')) return parseFloat(settings.CREATIVE_BASE_POEM || '50') || 50;
  if (key.includes('REVIEW')) return parseFloat(settings.CREATIVE_BASE_REVIEW || '50') || 50;
  if (key.includes('RESPONSE')) return parseFloat(settings.CREATIVE_BASE_RESPONSE || '40') || 40;
  if (key.includes('LETTER')) return parseFloat(settings.CREATIVE_BASE_LETTER || '30') || 30;
  return parseFloat(settings.CREATIVE_BASE_OTHERS || '30') || 30;
}

export async function calculateStudentSPR(
  studentId: string,
  academicYearId?: string,
  termId?: string
): Promise<StudentSPRProfile | null> {
  const cacheKey = `${studentId}_${academicYearId || ''}_${termId || ''}`;
  const now = Date.now();
  const cached = studentSPRProfileCache.get(cacheKey);
  if (cached && now - cached.timestamp < CACHE_TTL_MS) {
    return cached.data;
  }

  const includeConfig = {
    class: true,
    school: true,
    academicYear: true,
    performanceRecords: {
      where: {
        ...(academicYearId ? { academicYearId } : {}),
        ...(termId ? { termId } : {}),
      },
      include: {
        category: true,
        subcategory: true,
        subject: {
          include: { institution: true, board: true },
        },
        exam: {
          include: { term: true },
        },
        competition: {
          include: { program: true },
        },
        literaryCompetition: {
          include: { event: true },
        },
        level: true,
      },
    },
    creativeWorks: {
      include: {
        category: true,
      },
    },
    libraryRecords: true,
    taskRecords: {
      where: { status: 'APPROVED' },
      include: {
        task: true,
      },
    },
    monthlyAttendances: true,
    pointAdjustments: true,
  };

  let student = await prisma.student.findFirst({
    where: {
      OR: [
        { id: studentId },
        { studentId },
        { sprStudentId: { equals: studentId, mode: 'insensitive' } },
      ],
    },
    include: includeConfig,
  });

  if (!student) return null;

  const [categories, settings, levelsList, creativeCatsList] = await Promise.all([
    getCachedCategories(),
    getCachedSettings(),
    getCachedLevels(),
    getCachedCreativeCategories(),
  ]);

  const parsedCategories = categories.map((cat) => {
    const activeWeightRecord = cat.categoryWeights?.find((w: any) => w.isActive !== false) || cat.categoryWeights?.[0];
    const isCatActive = activeWeightRecord?.isActive ?? cat.active;
    const isIncluded = activeWeightRecord?.isIncludedInSPR ?? cat.includeInSPR;

    return {
      cat,
      isCatActive,
      isIncluded,
    };
  });

  const categorySummaries: CategorySummary[] = [];
  let missingCategoriesCount = 0;

  for (const { cat, isCatActive, isIncluded } of parsedCategories) {
    if (!isCatActive) continue;

    const categoryRecords = student.performanceRecords.filter((r) => r.categoryId === cat.id);
    let earnedPoints = 0;
    let rawInput = '—';
    let formula = '';
    let recordsCount = categoryRecords.length;
    let itemizedRecords: any[] = [];
    let hasData = false;

    // 1. ISLAMIC STUDIES
    if (cat.code === 'ISLAMIC') {
      const nonAttendanceExamRecords = categoryRecords.filter(
        (r: any) => (r.exam?.name || '').trim().toLowerCase() !== 'attendance'
      );
      const studentAttendances = ((student as any).monthlyAttendances || []).filter(
        (a: any) => a.categoryCode === 'ISLAMIC'
      );

      if (nonAttendanceExamRecords.length > 0 || studentAttendances.length > 0) {
        hasData = true;

        // Group non-attendance exam records by unique Assessment Name
        const examGroups = new Map<string, any[]>();
        nonAttendanceExamRecords.forEach((r: any) => {
          const key = (r.exam?.name || r.examId || 'General Assessment').trim().toLowerCase();
          if (!examGroups.has(key)) examGroups.set(key, []);
          examGroups.get(key)!.push(r);
        });

        let sumPoints = 0;
        const examSummaries: string[] = [];

        examGroups.forEach((recs) => {
          const examName = recs[0]?.exam?.name || 'Islamic Studies Assessment';
          const examActualMax = recs[0]?.exam?.maxScore || 100;
          const totObt = recs.reduce((sum: number, r: any) => sum + (r.obtainedScore || 0), 0);
          const totMax = recs.reduce((sum: number, r: any) => sum + (r.maxScore || r.subject?.maxScore || 100), 0);
          const assessmentPct = totMax > 0 ? (totObt / totMax) * 100 : 0;
          const examScaledScore = Number(((assessmentPct / 100) * examActualMax).toFixed(2));
          sumPoints += examScaledScore;
          examSummaries.push(
            `${examName}: ${assessmentPct.toFixed(2)}% (${totObt}/${totMax}) → ${examScaledScore}/${examActualMax}`
          );
        });

        // Add Attendance Points: for each month attendance, points are given out of 20 according to percentage
        if (studentAttendances.length > 0) {
          const totalAttPoints = Number(
            studentAttendances.reduce((acc: number, curr: any) => acc + (Number(curr.points) || 0), 0).toFixed(2)
          );
          sumPoints += totalAttPoints;
          studentAttendances.forEach((a: any) => {
            const mPts = Number((a.points ?? ((a.percentage / 100) * 20)).toFixed(2));
            examSummaries.push(
              `${a.monthName} Attendance: ${a.percentage}% → ${mPts}/20`
            );
          });
        }

        itemizedRecords = nonAttendanceExamRecords.map((r: any) => {
          const mult = typeof r.subcategory?.weight === 'number' && r.subcategory.weight > 0 ? r.subcategory.weight : 1.0;
          const subjectMax = r.maxScore || r.subject?.maxScore || 100;
          const rawPct = subjectMax > 0 ? (r.obtainedScore / subjectMax) * 100 : (r.percentage || 0);
          const recordPct = Number(Math.min(100, Math.max(0, rawPct)).toFixed(2));

          return {
            id: r.id,
            categoryId: r.categoryId,
            categoryCode: 'ISLAMIC',
            categoryName: cat.name,
            name: r.subject?.name || r.exam?.name || 'Islamic Studies Assessment',
            subjectName: r.subject?.name,
            institutionName: r.subject?.institution?.name,
            examName: r.exam?.name,
            termName: r.exam?.term?.name,
            obtainedScore: r.obtainedScore,
            maxScore: r.maxScore,
            percentage: recordPct,
            earnedPoints: r.obtainedScore,
            multiplier: mult,
            remarks: r.remarks,
            date: r.date ? r.date.toISOString() : null,
          };
        });

        recordsCount = itemizedRecords.length + studentAttendances.length;
        earnedPoints = Number(sumPoints.toFixed(2));
        rawInput = `${formatPoints(earnedPoints)} pts`;
        formula = `${examSummaries.join('; ')} = +${formatPoints(earnedPoints)} SPR Points`;
      } else {
        formula = `No Islamic Studies assessments logged (+0 SPR Points)`;
      }
    }

    // 2. SCHOOL STUDIES
    else if (cat.code === 'SCHOOL') {
      const nonAttendanceExamRecords = categoryRecords.filter(
        (r: any) => (r.exam?.name || '').trim().toLowerCase() !== 'attendance'
      );
      const studentAttendances = ((student as any).monthlyAttendances || []).filter(
        (a: any) => a.categoryCode === 'SCHOOL'
      );

      if (nonAttendanceExamRecords.length > 0 || studentAttendances.length > 0) {
        hasData = true;

        // Group non-attendance exam records by unique Assessment Name
        const examGroups = new Map<string, any[]>();
        nonAttendanceExamRecords.forEach((r: any) => {
          const key = (r.exam?.name || r.examId || 'General Assessment').trim().toLowerCase();
          if (!examGroups.has(key)) examGroups.set(key, []);
          examGroups.get(key)!.push(r);
        });

        let sumPoints = 0;
        const examSummaries: string[] = [];

        examGroups.forEach((recs) => {
          const examName = recs[0]?.exam?.name || 'School Examination';
          const examActualMax = recs[0]?.exam?.maxScore || 130;
          const totObt = recs.reduce((sum: number, r: any) => sum + (r.obtainedScore || 0), 0);
          const totMax = recs.reduce((sum: number, r: any) => sum + (r.maxScore || r.subject?.maxScore || 100), 0);
          const assessmentPct = totMax > 0 ? (totObt / totMax) * 100 : 0;
          const examScaledScore = Number(((assessmentPct / 100) * examActualMax).toFixed(2));
          sumPoints += examScaledScore;
          examSummaries.push(
            `${examName}: ${assessmentPct.toFixed(2)}% (${totObt}/${totMax}) → ${examScaledScore}/${examActualMax}`
          );
        });

        // Add Attendance Points: for each month attendance, points are given out of 20 according to percentage
        if (studentAttendances.length > 0) {
          const totalAttPoints = Number(
            studentAttendances.reduce((acc: number, curr: any) => acc + (Number(curr.points) || 0), 0).toFixed(2)
          );
          sumPoints += totalAttPoints;
          studentAttendances.forEach((a: any) => {
            const mPts = Number((a.points ?? ((a.percentage / 100) * 20)).toFixed(2));
            examSummaries.push(
              `${a.monthName} Attendance: ${a.percentage}% → ${mPts}/20`
            );
          });
        }

        itemizedRecords = nonAttendanceExamRecords.map((r: any) => {
          const mult = typeof r.subcategory?.weight === 'number' && r.subcategory.weight > 0 ? r.subcategory.weight : 1.0;
          const subjectMax = r.maxScore || r.subject?.maxScore || 100;
          const rawPct = subjectMax > 0 ? (r.obtainedScore / subjectMax) * 100 : (r.percentage || 0);
          const recordPct = Number(Math.min(100, Math.max(0, rawPct)).toFixed(2));

          return {
            id: r.id,
            categoryId: r.categoryId,
            categoryCode: 'SCHOOL',
            categoryName: cat.name,
            name: r.subject?.name || r.exam?.name || 'School Academic Mark',
            subjectName: r.subject?.name,
            boardName: r.subject?.board?.name,
            examName: r.exam?.name,
            termName: r.exam?.term?.name,
            obtainedScore: r.obtainedScore,
            maxScore: r.maxScore,
            percentage: recordPct,
            earnedPoints: r.obtainedScore,
            multiplier: mult,
            remarks: r.remarks,
            date: r.date ? r.date.toISOString() : null,
          };
        });

        recordsCount = itemizedRecords.length + studentAttendances.length;
        earnedPoints = Number(sumPoints.toFixed(2));
        rawInput = `${formatPoints(earnedPoints)} pts`;
        formula = `${examSummaries.join('; ')} = +${formatPoints(earnedPoints)} SPR Points`;
      } else {
        formula = `No School assessments logged (+0 SPR Points)`;
      }
    }

    // 3. QUALIFICATION
    else if (cat.code === 'QUALIFICATION') {
      if (categoryRecords.length > 0) {
        hasData = true;
        let sumPoints = 0;
        itemizedRecords = categoryRecords.map((r: any) => {
          const subMult = typeof r.subcategory?.weight === 'number' && r.subcategory.weight > 0 ? r.subcategory.weight : 1.0;
          const lvlMult = resolveLevelMultiplier(r.level, levelsList);
          const prizeMult = resolvePrizeMultiplier(r.position);
          const prizeBase = resolvePrizeBaseScore(r.position, settings);
          const baseScore = typeof r.obtainedScore === 'number' && !isNaN(r.obtainedScore)
            ? r.obtainedScore
            : (prizeBase > 0 ? prizeBase : (r.subcategory?.maxScore || 50));
          const totalMultiplier = Number((subMult * lvlMult * prizeMult).toFixed(2));
          const pts = Number((baseScore * totalMultiplier).toFixed(2));
          sumPoints += pts;

          return {
            id: r.id,
            categoryId: r.categoryId,
            categoryCode: 'QUALIFICATION',
            categoryName: cat.name,
            name: r.subcategory?.name || r.subject?.name || 'Qualification Milestone',
            subCategoryName: r.subcategory?.name || 'General Qualification',
            levelName: r.level?.name,
            levelMultiplier: lvlMult,
            prizeMultiplier: prizeMult,
            obtainedScore: r.obtainedScore,
            maxScore: r.maxScore,
            percentage: r.percentage,
            basePoints: baseScore,
            earnedPoints: pts,
            multiplier: totalMultiplier,
            position: r.position,
            grade: r.grade,
            remarks: r.remarks,
            date: r.date ? r.date.toISOString() : null,
          };
        });

        earnedPoints = Number(sumPoints.toFixed(2));
        rawInput = `${formatPoints(earnedPoints)} pts`;
        formula = `${categoryRecords.length} qualification(s) = +${formatPoints(earnedPoints)} SPR Points`;
      } else {
        formula = `No Qualification records logged (+0 SPR Points)`;
      }
    }

    // 4. CREATIVE HUB
    else if (cat.code === 'CREATIVE_HUB') {
      const works = student.creativeWorks || [];
      if (works.length > 0) {
        hasData = true;
        recordsCount = works.length;
        let sumPoints = 0;

        itemizedRecords = works.map((w: any) => {
          const rawScore = typeof w.score === 'number' && !isNaN(w.score)
            ? w.score
            : (typeof w.category?.weight === 'number' && w.category.weight > 0 ? w.category.weight : 20);
          const pts = Number(rawScore.toFixed(2));
          sumPoints += pts;

          return {
            id: w.id,
            title: w.title,
            name: w.title,
            categoryName: cat.name,
            categoryCode: 'CREATIVE_HUB',
            subCategoryName: w.category?.name || 'Creative Work',
            type: 'CREATIVE',
            publicationStatus: w.publicationStatus,
            rating: w.rating,
            percentage: w.percentage,
            obtainedScore: rawScore,
            basePoints: rawScore,
            multiplier: 1.0,
            earnedPoints: pts,
            mediaUrl: w.mediaUrl,
            date: w.date ? w.date.toISOString() : null,
            publishedDate: w.date ? w.date.toISOString() : (w.createdAt ? w.createdAt.toISOString() : null),
            publishedMediaName: w.publishedMedia?.name || w.publishedMediaName || null,
            remarks: w.remarks || w.description,
          };
        });

        earnedPoints = Number(sumPoints.toFixed(2));
        rawInput = `${formatPoints(earnedPoints)} pts`;
        formula = `${works.length} creative work(s) = +${formatPoints(earnedPoints)} SPR Points`;
      } else {
        formula = `No Creative Hub submissions logged (+0 SPR Points)`;
      }
    }
    // 5. LIBRARY & READING (Imthiyaaz Library + Kuthbkhana)
    else if (cat.code === 'LIBRARY') {
      const libRecords = student.libraryRecords || [];
      const kuthbkhanaRecords = categoryRecords || [];
      const totalLibCount = libRecords.length + kuthbkhanaRecords.length;

      if (totalLibCount > 0) {
        hasData = true;
        recordsCount = totalLibCount;
        let sumPoints = 0;
        itemizedRecords = [];

        // Add Imthiyaaz Library Records
        libRecords.forEach((lib: any) => {
          const pts = typeof lib.readingScore === 'number' && !isNaN(lib.readingScore)
            ? lib.readingScore
            : ((lib.booksRead || 0) * 20);
          sumPoints += pts;

          itemizedRecords.push({
            id: lib.id,
            name: lib.readingPeriod || 'Imthiyaaz Library Reading',
            title: lib.readingPeriod || 'Imthiyaaz Library Reading',
            categoryName: cat.name,
            categoryCode: 'LIBRARY',
            subCategoryName: 'Imthiyaaz Library',
            readingPeriod: lib.readingPeriod,
            booksRead: lib.booksRead,
            pagesRead: lib.pagesRead,
            type: 'LIBRARY',
            earnedPoints: pts,
            obtainedScore: pts,
            readingScore: lib.readingScore,
            remarks: lib.remarks,
            date: lib.createdAt ? lib.createdAt.toISOString() : null,
          });
        });

        // Add Kuthbkhana Classical Reading Records
        kuthbkhanaRecords.forEach((r: any) => {
          const mult = typeof r.subcategory?.weight === 'number' && r.subcategory.weight > 0 ? r.subcategory.weight : 1.0;
          const base = typeof r.obtainedScore === 'number' && !isNaN(r.obtainedScore) ? r.obtainedScore : 0;
          const pts = Number((base * mult).toFixed(2));
          sumPoints += pts;

          itemizedRecords.push({
            id: r.id,
            name: r.remarks || r.subcategory?.name || 'Kuthbkhana Classical Text',
            title: r.remarks || r.subcategory?.name || 'Kuthbkhana Classical Text',
            categoryName: cat.name,
            categoryCode: 'LIBRARY',
            subCategoryName: r.subcategory?.name || 'Kuthbkhana',
            type: 'KUTHBKHANA',
            earnedPoints: pts,
            obtainedScore: base,
            multiplier: mult,
            remarks: r.remarks,
            date: r.date ? r.date.toISOString() : null,
          });
        });

        earnedPoints = Number(sumPoints.toFixed(2));
        rawInput = `${formatPoints(earnedPoints)} pts`;
        formula = `Reading Milestones = +${formatPoints(earnedPoints)} SPR Points`;
      } else {
        formula = `No Reading records logged (+0 SPR Points)`;
      }
    }

    // 6. LITERARY PROGRAMMES
    else if (cat.code === 'LITERARY') {
      if (categoryRecords.length > 0) {
        hasData = true;
        let sumPoints = 0;
        itemizedRecords = categoryRecords.map((r: any) => {
          const lvlMult = resolveLevelMultiplier(r.level, levelsList);
          const prizeMult = resolvePrizeMultiplier(r.position);
          const prizeBase = resolvePrizeBaseScore(r.position, settings);
          const baseScore = typeof r.obtainedScore === 'number' && !isNaN(r.obtainedScore)
            ? r.obtainedScore
            : (prizeBase > 0 ? prizeBase : 50);
          const totalMult = Number((prizeMult * lvlMult).toFixed(2));
          const pts = Number((baseScore * totalMult).toFixed(2));
          sumPoints += pts;

          return {
            id: r.id,
            categoryId: r.categoryId,
            categoryCode: 'LITERARY',
            categoryName: cat.name,
            name: r.literaryCompetition?.name || r.competition?.name || 'Literary Event',
            eventName: r.literaryCompetition?.event?.name || 'Literary Festival',
            levelName: r.level?.name || 'Campus',
            levelMultiplier: lvlMult,
            prizeMultiplier: prizeMult,
            position: r.position,
            grade: r.grade,
            prizeBaseScore: prizeBase,
            basePoints: baseScore,
            multiplier: totalMult,
            earnedPoints: pts,
            obtainedScore: r.obtainedScore,
            remarks: r.remarks,
            date: r.date ? r.date.toISOString() : null,
          };
        });

        earnedPoints = Number(sumPoints.toFixed(2));
        rawInput = `${formatPoints(earnedPoints)} pts`;
        formula = `${categoryRecords.length} literary achievement(s) = +${formatPoints(earnedPoints)} SPR Points`;
      } else {
        formula = `No Literary achievements logged (+0 SPR Points)`;
      }
    }

    // 7. PROGRAMMES & COMPETITIONS
    else if (cat.code === 'PROGRAMS') {
      if (categoryRecords.length > 0) {
        hasData = true;
        let sumPoints = 0;
        itemizedRecords = categoryRecords.map((r: any) => {
          const lvlMult = resolveLevelMultiplier(r.level, levelsList);
          const prizeMult = resolvePrizeMultiplier(r.position);
          const prizeBase = resolvePrizeBaseScore(r.position, settings);
          const baseScore = typeof r.obtainedScore === 'number' && !isNaN(r.obtainedScore)
            ? r.obtainedScore
            : (prizeBase > 0 ? prizeBase : 50);
          const totalMult = Number((prizeMult * lvlMult).toFixed(2));
          const pts = Number((baseScore * totalMult).toFixed(2));
          sumPoints += pts;

          return {
            id: r.id,
            categoryId: r.categoryId,
            categoryCode: 'PROGRAMS',
            categoryName: cat.name,
            name: r.competition?.name || r.literaryCompetition?.name || 'Competition Event',
            eventName: r.competition?.program?.name || 'Program',
            levelName: r.level?.name || 'Campus',
            levelMultiplier: lvlMult,
            prizeMultiplier: prizeMult,
            position: r.position,
            grade: r.grade,
            prizeBaseScore: prizeBase,
            basePoints: baseScore,
            multiplier: totalMult,
            earnedPoints: pts,
            obtainedScore: r.obtainedScore,
            remarks: r.remarks,
            date: r.date ? r.date.toISOString() : null,
          };
        });

        earnedPoints = Number(sumPoints.toFixed(2));
        rawInput = `${formatPoints(earnedPoints)} pts`;
        formula = `${categoryRecords.length} competition achievement(s) = +${formatPoints(earnedPoints)} SPR Points`;
      } else {
        formula = `No Competition achievements logged (+0 SPR Points)`;
      }
    }

    // 8. TASKS (Student Tasks & Challenges)
    else if (cat.code === 'TASKS' || cat.code.startsWith('TASK')) {
      const approvedTasks = ((student as any).taskRecords || []).filter((tr: any) => tr.status === 'APPROVED');
      const directRecords = categoryRecords || [];
      const totalCount = approvedTasks.length + directRecords.length;

      if (totalCount > 0) {
        hasData = true;
        let sumPoints = 0;
        itemizedRecords = [];
        const seenTaskIds = new Set<string>();

        // Add approved StudentTaskRecords
        approvedTasks.forEach((tr: any) => {
          const tId = tr.taskId || tr.task?.id;
          if (tId) seenTaskIds.add(tId);
          const pts = Number(tr.awardedPoints) || 0;
          const amount = Number(tr.awardedAmount) || 0;
          sumPoints += pts;

          itemizedRecords.push({
            id: tr.id,
            taskId: tr.task?.taskId || tr.taskId,
            name: tr.task?.title || 'Student Task',
            title: tr.task?.title || 'Student Task',
            taskTitle: tr.task?.title || 'Student Task',
            categoryName: cat.name,
            categoryCode: 'TASKS',
            subCategoryName: 'Student Task',
            type: 'TASK',
            earnedPoints: pts,
            obtainedScore: pts,
            basePoints: pts,
            maxScore: Number(tr.task?.maxPoints) || pts,
            percentage: Number(tr.approvedPercentage) || 100,
            awardedAmount: amount,
            multiplier: 1.0,
            remarks: tr.adminRemarks || (amount > 0 ? `Approved (${tr.approvedPercentage || 100}%) • Cash: ₹${amount.toFixed(2)}` : `Approved (${tr.approvedPercentage || 100}%)`),
            date: tr.approvedAt ? tr.approvedAt.toISOString() : tr.updatedAt ? tr.updatedAt.toISOString() : null,
          });
        });

        // Add direct PerformanceRecords if any (without duplicating)
        directRecords.forEach((r: any) => {
          const isDup = Array.from(seenTaskIds).some((tId) => r.remarks?.includes(tId));
          if (!isDup) {
            const pts = Number(r.obtainedScore) || 0;
            sumPoints += pts;
            itemizedRecords.push({
              id: r.id,
              name: r.remarks || r.subcategory?.name || 'Task Entry',
              title: r.remarks || r.subcategory?.name || 'Task Entry',
              taskTitle: r.remarks || 'Task Entry',
              categoryName: cat.name,
              categoryCode: 'TASKS',
              subCategoryName: r.subcategory?.name || 'Task Record',
              type: 'TASK',
              earnedPoints: pts,
              obtainedScore: pts,
              basePoints: pts,
              maxScore: r.maxScore || pts,
              multiplier: 1.0,
              remarks: r.remarks,
              date: r.date ? r.date.toISOString() : null,
            });
          }
        });

        recordsCount = itemizedRecords.length;
        earnedPoints = Number(sumPoints.toFixed(2));
        rawInput = `${formatPoints(earnedPoints)} pts`;
        formula = `${recordsCount} task(s) approved = +${formatPoints(earnedPoints)} SPR Points`;
      } else {
        formula = `No approved tasks logged (+0 SPR Points)`;
      }
    }

    // 9. FIELD COLLECTION (Field Collection Campaigns & Contribution Drives)
    else if (cat.code === 'FIELD_COLLECTION') {
      if (categoryRecords.length > 0) {
        hasData = true;
        let sumPoints = 0;
        itemizedRecords = categoryRecords.map((r: any) => {
          const mult = typeof r.subcategory?.weight === 'number' && r.subcategory.weight > 0 ? r.subcategory.weight : 1.0;
          const baseScore = typeof r.obtainedScore === 'number' && !isNaN(r.obtainedScore) ? r.obtainedScore : 0;
          const pts = Number((baseScore * mult).toFixed(2));
          sumPoints += pts;

          return {
            id: r.id,
            categoryId: r.categoryId,
            categoryCode: 'FIELD_COLLECTION',
            categoryName: cat.name,
            name: r.remarks || r.subcategory?.name || 'Field Collection',
            subCategoryName: r.subcategory?.name || 'Field Collection Drive',
            title: r.remarks || r.subcategory?.name || 'Field Collection Drive',
            type: 'FIELD_COLLECTION',
            obtainedScore: baseScore,
            basePoints: baseScore,
            earnedPoints: pts,
            maxScore: r.maxScore || baseScore,
            multiplier: mult,
            remarks: r.remarks,
            date: r.date ? r.date.toISOString() : null,
          };
        });

        // User requirement: Sort collection records in dossier by their names
        itemizedRecords.sort((a: any, b: any) =>
          (a.title || a.name || '').localeCompare(b.title || b.name || '')
        );

        recordsCount = itemizedRecords.length;
        earnedPoints = Number(sumPoints.toFixed(2));
        rawInput = `${formatPoints(earnedPoints)} pts`;
        formula = `${recordsCount} collection record(s) = +${formatPoints(earnedPoints)} SPR Points`;
      } else {
        formula = `No Field Collection records logged (+0 SPR Points)`;
      }
    }

    // CUSTOM / OTHER EXTENSION CATEGORIES
    else {
      if (categoryRecords.length > 0) {
        hasData = true;
        let sumPoints = 0;
        itemizedRecords = categoryRecords.map((r: any) => {
          const mult = typeof r.subcategory?.weight === 'number' && r.subcategory.weight > 0 ? r.subcategory.weight : 1.0;
          const baseScore = r.obtainedScore || 0;
          const pts = Number((baseScore * mult).toFixed(2));
          sumPoints += pts;
          return {
            id: r.id,
            categoryId: r.categoryId,
            categoryCode: cat.code,
            categoryName: cat.name,
            name: r.subcategory?.name || r.subject?.name || 'Assessment',
            obtainedScore: r.obtainedScore,
            earnedPoints: pts,
            date: r.date ? r.date.toISOString() : null,
          };
        });
        earnedPoints = Number(sumPoints.toFixed(2));
        rawInput = `${formatPoints(earnedPoints)} pts`;
        formula = `+${formatPoints(earnedPoints)} SPR Points`;
      } else {
        formula = `No records logged (+0 SPR Points)`;
      }
    }

    if (!hasData) {
      missingCategoriesCount++;
    }

    categorySummaries.push({
      categoryId: cat.id,
      categoryCode: cat.code,
      categoryName: cat.name,
      icon: cat.icon,
      priority: cat.displayOrder || 1,
      earnedPoints,
      rawInput,
      formula,
      recordsCount,
      isIncluded,
      records: itemizedRecords,
    });
  }

  // Calculate discretionary administrative point adjustments
  let addedCorrectionPoints = 0;
  let reducedCorrectionPoints = 0;
  for (const adj of (student as any).pointAdjustments || []) {
    const p = Number(adj.points) || 0;
    if (p > 0) addedCorrectionPoints += p;
    else if (p < 0) reducedCorrectionPoints += Math.abs(p);
  }
  const netPointCorrection = Number((addedCorrectionPoints - reducedCorrectionPoints).toFixed(2));

  // OVERALL SPR POINTS = Direct SUM of all valid earned numerical points across included categories + Administrative Point Adjustments
  const baseCategoriesSum = categorySummaries.reduce((sum, cs) => sum + (cs.isIncluded ? cs.earnedPoints : 0), 0);
  const finalSPR = Number((baseCategoriesSum + netPointCorrection).toFixed(2));

  const recentRecords = student.performanceRecords
    .slice(0, 20)
    .map((r) => ({
      id: r.id,
      categoryName: r.category.name,
      categoryCode: r.category.code,
      eventName: r.subject?.name || r.competition?.name || r.literaryCompetition?.name || r.exam?.name || 'Assessment',
      subjectName: r.subject?.name,
      examName: r.exam?.name,
      competitionName: r.competition?.name,
      literaryCompetitionName: r.literaryCompetition?.name,
      institutionName: r.subject?.institution?.name,
      obtainedScore: r.obtainedScore,
      maxScore: r.maxScore,
      percentage: r.percentage,
      date: r.date.toISOString(),
      levelName: r.level?.name,
      remarks: r.remarks,
    }));

  const subjectWiseRecords = student.performanceRecords
    .filter((r) => r.category.code === 'ISLAMIC' || r.category.code === 'SCHOOL' || r.subjectId)
    .map((r) => ({
      id: r.id,
      categoryName: r.category.name,
      categoryCode: r.category.code,
      subjectName: r.subject?.name || 'Academic Subject',
      examName: r.exam?.name || 'Assessment',
      termName: r.exam?.term?.name || 'Annual',
      institutionName: r.subject?.institution?.name,
      obtainedScore: r.obtainedScore,
      maxScore: r.maxScore,
      percentage: r.percentage,
    }));

  const programmeWiseRecords = student.performanceRecords
    .filter((r) => r.category.code === 'PROGRAMS' || r.category.code === 'LITERARY' || r.competitionId || r.literaryCompetitionId)
    .map((r) => {
      const lvlMult = resolveLevelMultiplier(r.level, levelsList);
      const prizeMult = resolvePrizeMultiplier(r.position);
      const baseScore = typeof r.obtainedScore === 'number' && !isNaN(r.obtainedScore)
        ? r.obtainedScore
        : 50;
      const totalMult = Number((prizeMult * lvlMult).toFixed(2));
      const earnedPts = Number((baseScore * totalMult).toFixed(2));
      return {
        id: r.id,
        categoryName: r.category.name,
        categoryCode: r.category.code,
        subCategoryId: r.subcategoryId,
        subCategoryName: r.subcategory?.name || r.literaryCompetition?.event?.name || 'Festival',
        festName: r.literaryCompetition?.event?.name || r.competition?.program?.name || r.subcategory?.name || 'Festival / Program',
        competitionName: r.literaryCompetition?.name || r.competition?.name || 'Competition Event',
        levelName: r.level?.name || 'Campus',
        levelMultiplier: lvlMult,
        position: r.position,
        grade: r.grade,
        prizeMultiplier: prizeMult,
        obtainedScore: r.obtainedScore,
        basePoints: baseScore,
        multiplier: totalMult,
        earnedPoints: earnedPts,
        maxScore: r.maxScore,
        percentage: r.percentage,
        remarks: r.remarks,
        date: r.date ? r.date.toISOString() : null,
      };
    });

  const profileResult: StudentSPRProfile = {
    student: {
      id: student.id,
      studentId: student.studentId,
      sprStudentId: student.sprStudentId,
      fullName: student.fullName,
      division: student.division,
      status: student.status,
      photoUrl: student.photoUrl,
      notes: student.notes,
      class: student.class,
      school: student.school,
      academicYear: student.academicYear,
    },
    overallSPR: finalSPR,
    overallScore: finalSPR,
    totalPoints: finalSPR,
    sprPercentage: finalSPR,
    totalWeightedScore: finalSPR,
    pointCorrections: {
      added: addedCorrectionPoints,
      reduced: reducedCorrectionPoints,
      net: netPointCorrection,
    },
    rawWeightedTotal: finalSPR,
    maxWeightedTotal: finalSPR,
    normalizedScore: `${formatPoints(finalSPR)} Points`,
    rank: 1,
    classRank: 1,
    schoolRank: 1,
    totalStudentsInClass: 0,
    totalStudentsInSchool: 0,
    totalStudentsOverall: 0,
    categoryScores: categorySummaries,
    categoryBreakdown: categorySummaries,
    missingCategoriesCount,
    recentRecords,
    subjectWiseRecords,
    programmeWiseRecords,
    monthlyAttendances: ((student as any).monthlyAttendances || []).map((a: any) => ({
      id: a.id,
      categoryCode: a.categoryCode,
      calendarType: a.calendarType,
      month: a.month,
      monthName: a.monthName,
      year: a.year,
      percentage: a.percentage,
      points: Number((a.points ?? ((a.percentage / 100) * 20)).toFixed(2)),
      createdAt: a.createdAt,
    })),
    allRecords: student.performanceRecords.map((r) => ({
      id: r.id,
      categoryCode: r.category.code,
      categoryName: r.category.name,
      name: r.subject?.name || r.competition?.name || r.literaryCompetition?.name || r.exam?.name || 'Record',
      obtainedScore: r.obtainedScore,
      maxScore: r.maxScore,
      percentage: r.percentage,
      remarks: r.remarks,
    })),
  };

  studentSPRProfileCache.set(cacheKey, { timestamp: now, data: profileResult });
  return profileResult;
}

async function getActiveStudentsSnapshot(): Promise<any[]> {
  const now = Date.now();
  if (cachedActiveStudentsSnapshot && now - cachedActiveStudentsSnapshot.timestamp < CACHE_TTL_MS) {
    return cachedActiveStudentsSnapshot.data;
  }
  if (inFlightActiveStudentsPromise) {
    return inFlightActiveStudentsPromise;
  }

  inFlightActiveStudentsPromise = (async () => {
    try {
      const [categories, levels, subjectsMap, examsMap, competitionsMap, literaryCompsMap, creativeCats] = await Promise.all([
        getCachedCategories(),
        getCachedLevels(),
        getCachedSubjectsMap(),
        getCachedExamsMap(),
        getCachedCompetitionsMap(),
        getCachedLiteraryCompsMap(),
        getCachedCreativeCategories(),
      ]);

      const catMap = new Map(categories.map((c) => [c.id, { id: c.id, code: c.code, name: c.name }]));
      const subMap = new Map(
        categories.flatMap((c) => c.subcategories || []).map((s: any) => [
          s.id,
          { id: s.id, code: s.code, name: s.name, weight: s.weight, maxScore: s.maxScore, categoryId: s.categoryId },
        ])
      );
      const levelMap = new Map(
        levels.map((l) => [l.id, { id: l.id, code: l.code, name: l.name, weightMultiplier: l.weightMultiplier }])
      );
      const creativeCatMap = new Map(creativeCats.map((c) => [c.id, { id: c.id, weight: c.weight }]));

      const rawStudents = await prisma.student.findMany({
        where: { status: 'ACTIVE' },
        select: {
          id: true,
          studentId: true,
          sprStudentId: true,
          fullName: true,
          division: true,
          photoUrl: true,
          classId: true,
          schoolId: true,
          academicYearId: true,
          class: { select: { name: true } },
          school: { select: { name: true } },
          monthlyAttendances: {
            select: {
              categoryCode: true,
              percentage: true,
              points: true,
              createdAt: true,
            },
          },
          performanceRecords: {
            select: {
              categoryId: true,
              subcategoryId: true,
              examId: true,
              subjectId: true,
              competitionId: true,
              literaryCompetitionId: true,
              levelId: true,
              obtainedScore: true,
              maxScore: true,
              position: true,
              remarks: true,
              date: true,
              createdAt: true,
            },
          },
          creativeWorks: {
            select: {
              score: true,
              categoryId: true,
              date: true,
              createdAt: true,
            },
          },
          libraryRecords: {
            select: {
              booksRead: true,
              readingScore: true,
              createdAt: true,
            },
          },
          taskRecords: {
            where: { status: 'APPROVED' },
            select: {
              awardedPoints: true,
              approvedAt: true,
              createdAt: true,
            },
          },
          pointAdjustments: {
            select: {
              points: true,
              createdAt: true,
            },
          },
        },
      });

      const students = rawStudents.map((st) => ({
        ...st,
        performanceRecords: st.performanceRecords.map((r) => ({
          ...r,
          category: catMap.get(r.categoryId),
          subcategory: r.subcategoryId ? subMap.get(r.subcategoryId) : undefined,
          level: r.levelId ? levelMap.get(r.levelId) : undefined,
          subject: r.subjectId ? subjectsMap.get(r.subjectId) : undefined,
          exam: r.examId ? examsMap.get(r.examId) : undefined,
          competition: r.competitionId ? competitionsMap.get(r.competitionId) : undefined,
          literaryCompetition: r.literaryCompetitionId ? literaryCompsMap.get(r.literaryCompetitionId) : undefined,
        })),
        creativeWorks: st.creativeWorks.map((w) => ({
          ...w,
          category: w.categoryId ? creativeCatMap.get(w.categoryId) : undefined,
        })),
      }));

      cachedActiveStudentsSnapshot = { timestamp: Date.now(), data: students };
      return students;
    } finally {
      inFlightActiveStudentsPromise = null;
    }
  })();

  return inFlightActiveStudentsPromise;
}

export async function calculateAllLeaderboards(filters?: {
  academicYearId?: string;
  classId?: string;
  schoolId?: string;
  categoryId?: string;
  subcategoryId?: string;
  stream?: string; // e.g. 'JAMIATHUL_HIND', 'MADIN_ACADEMY'
  fest?: string; // e.g. 'SAHITYOTSAV', 'KALOTSAV', 'M_LIT', 'JAMIA_MAHRAJAN'
  sinceDate?: Date;
  activeDays?: number;
}): Promise<LeaderboardEntry[]> {
  const cacheKey = JSON.stringify({
    ...filters,
    sinceDate: filters?.sinceDate ? filters.sinceDate.toISOString() : undefined,
  });
  const now = Date.now();
  const cached = leaderboardCache.get(cacheKey);
  if (cached && now - cached.timestamp < CACHE_TTL_MS) {
    return cached.data;
  }

  if (inFlightLeaderboardPromises.has(cacheKey)) {
    return inFlightLeaderboardPromises.get(cacheKey)!;
  }

  const computePromise = (async () => {
    try {
      const isPureCategoryFilter =
        filters?.categoryId &&
        !filters?.subcategoryId &&
        !filters?.fest &&
        !filters?.stream &&
        !filters?.academicYearId &&
        !filters?.schoolId &&
        !filters?.sinceDate;

      const masterCached = leaderboardCache.get('{}');
      if (isPureCategoryFilter && masterCached && Date.now() - masterCached.timestamp < CACHE_TTL_MS) {
        const categories = await getCachedCategories();
        const targetCatId = filters!.categoryId!;
        const matchedCat = categories.find(
          (c) =>
            c.id === targetCatId ||
            c.code?.toUpperCase() === targetCatId.toUpperCase() ||
            c.name?.toLowerCase() === targetCatId.toLowerCase()
        );
        const catKey = matchedCat?.id || targetCatId;

        let derivedEntries: LeaderboardEntry[] = masterCached.data
          .map((e) => {
            const catPts = e.categoryPoints ? (e.categoryPoints[catKey] ?? 0) : 0;
            return {
              ...e,
              spr: Number(catPts.toFixed(2)),
              overallScore: Number(catPts.toFixed(2)),
              totalSprPoints: Number(catPts.toFixed(2)),
            };
          })
          .filter((e) => (e.spr || 0) > 0);

        if (filters?.classId) {
          derivedEntries = derivedEntries.filter(
            (e) => (e as any).classId === filters.classId || e.className === filters.classId
          );
        }

        derivedEntries.sort((a, b) => {
          if (b.spr !== a.spr) return b.spr - a.spr;
          if ((b.recordsCount || 0) !== (a.recordsCount || 0)) {
            return (b.recordsCount || 0) - (a.recordsCount || 0);
          }
          return (a.name || '').localeCompare(b.name || '');
        });

        for (let i = 0; i < derivedEntries.length; i++) {
          if (i > 0 && derivedEntries[i].spr === derivedEntries[i - 1].spr) {
            derivedEntries[i].rank = derivedEntries[i - 1].rank;
          } else {
            derivedEntries[i].rank = i + 1;
          }
        }

        const scoreCounts: Record<number, number> = {};
        derivedEntries.forEach((e) => {
          scoreCounts[e.spr] = (scoreCounts[e.spr] || 0) + 1;
        });
        derivedEntries.forEach((e: any) => {
          e.isTied = scoreCounts[e.spr] > 1;
          e.tiedCount = scoreCounts[e.spr];
        });

        leaderboardCache.set(cacheKey, { timestamp: Date.now(), data: derivedEntries });
        return derivedEntries;
      }

      const allActiveStudents = await getActiveStudentsSnapshot();

  const students = allActiveStudents.filter((st) => {
    if (filters?.academicYearId && st.academicYearId !== filters.academicYearId) return false;
    if (filters?.classId && st.classId !== filters.classId) return false;
    if (filters?.schoolId && st.schoolId !== filters.schoolId) return false;
    return true;
  });

  const [categories, settings, levelsList] = await Promise.all([
    getCachedCategories(),
    getCachedSettings(),
    getCachedLevels(),
  ]);

  const parsedCategories = categories.map((cat) => {
    const activeWeightRecord = cat.categoryWeights?.find((w: any) => w.isActive !== false) || cat.categoryWeights?.[0];
    const isCatActive = activeWeightRecord?.isActive ?? cat.active;
    const isIncluded = activeWeightRecord?.isIncludedInSPR ?? cat.includeInSPR;

    return {
      cat,
      isCatActive,
      isIncluded,
    };
  });

  const entries: LeaderboardEntry[] = [];

  for (const student of students) {
    const categoryPoints: Record<string, number> = {};
    let totalPoints = 0;

    // Filter student records if a sinceDate cutoff is specified
    const cutoff = filters?.sinceDate;
    const studentPerfRecords = cutoff
      ? student.performanceRecords.filter((r: any) => {
          const d = r.date ? new Date(r.date) : (r.createdAt ? new Date(r.createdAt) : null);
          return d ? d >= cutoff : false;
        })
      : student.performanceRecords;

    const studentCreativeWorks = cutoff
      ? student.creativeWorks.filter((w: any) => {
          const d = w.date ? new Date(w.date) : (w.createdAt ? new Date(w.createdAt) : null);
          return d ? d >= cutoff : false;
        })
      : student.creativeWorks;

    const studentLibraryRecords = cutoff
      ? student.libraryRecords.filter((lib: any) => {
          const d = lib.createdAt ? new Date(lib.createdAt) : null;
          return d ? d >= cutoff : false;
        })
      : student.libraryRecords;

    const studentAttendances = cutoff
      ? ((student as any).monthlyAttendances || []).filter((a: any) => {
          const d = a.createdAt ? new Date(a.createdAt) : null;
          return d ? d >= cutoff : false;
        })
      : ((student as any).monthlyAttendances || []);

    const studentTaskRecords = cutoff
      ? ((student as any).taskRecords || []).filter((tr: any) => {
          const d = tr.approvedAt ? new Date(tr.approvedAt) : (tr.createdAt ? new Date(tr.createdAt) : null);
          return d ? d >= cutoff : false;
        })
      : ((student as any).taskRecords || []);

    const studentPointAdjustments = cutoff
      ? ((student as any).pointAdjustments || []).filter((adj: any) => {
          const d = adj.createdAt ? new Date(adj.createdAt) : null;
          return d ? d >= cutoff : false;
        })
      : ((student as any).pointAdjustments || []);

    let totalRecords =
      studentPerfRecords.length +
      studentCreativeWorks.length +
      studentLibraryRecords.length +
      studentTaskRecords.length +
      studentAttendances.length;

    // Subcategory-specific calculation if requested
    let subcategoryScore = 0;
    let subcategoryRecordsCount = 0;
    if (filters?.subcategoryId) {
      // Check if subcategory is Imthiyaaz Library
      const isImthiyaazLib =
        filters.subcategoryId === 'cmtx_sub_lib_imthiyaaz' ||
        filters.subcategoryId.toUpperCase() === 'LIBRARY_IMTHIYAAZ' ||
        filters.subcategoryId.toUpperCase() === 'IMTHIYAAZ_LIBRARY';

      if (isImthiyaazLib) {
        const libRecords = studentLibraryRecords || [];
        if (libRecords.length > 0) {
          let libSum = 0;
          libRecords.forEach((lib: any) => {
            const pts = typeof lib.readingScore === 'number' && lib.readingScore > 0
              ? lib.readingScore
              : ((lib.booksRead || 0) * 20);
            libSum += pts;
          });
          subcategoryScore = Number(libSum.toFixed(2));
          subcategoryRecordsCount = libRecords.length;
        }
      } else {
        const targetSubId = filters.subcategoryId;
        const matchedSubDef = categories
          .flatMap((c) => c.subcategories || [])
          .find((s: any) => s.id === targetSubId || s.code === targetSubId);
        const targetSubName = (matchedSubDef?.name || '').toLowerCase();
        const targetSubCode = (matchedSubDef?.code || '').toLowerCase();
        const parentCat = categories.find((c) => c.id === matchedSubDef?.categoryId);
        const isLiterarySub =
          parentCat?.code === 'LITERARY' ||
          targetSubName.includes('sahityotsav') ||
          targetSubName.includes('kalotsav') ||
          targetSubName.includes('m-lit') ||
          targetSubName.includes('mlit') ||
          targetSubName.includes('mahr') ||
          targetSubName.includes('jamia') ||
          targetSubName.includes('shastramela');

        const subRecords = (studentPerfRecords as any[]).filter((r) => {
          if (r.subcategoryId === targetSubId || r.subcategory?.id === targetSubId || r.subcategory?.code === targetSubId) {
            return true;
          }
          const isMadinSub =
            targetSubCode.includes('madin') ||
            targetSubName.includes('madin') ||
            targetSubId === 'cmtx_sub_islamic_madin';
          const isJamiathulSub =
            targetSubCode.includes('jamiathul') ||
            targetSubName.includes('jamiathul') ||
            targetSubId === 'cmtx_sub_islamic_jamiathul';

          if (isMadinSub || isJamiathulSub) {
            const instCode = (r.subject?.institution?.code || '').toLowerCase();
            const instName = (r.subject?.institution?.name || '').toLowerCase();
            if (isMadinSub && r.category?.code === 'ISLAMIC' && (instCode.includes('madin') || instName.includes('madin'))) {
              return true;
            }
            if (isJamiathulSub && r.category?.code === 'ISLAMIC' && (instCode.includes('jamiathul') || instName.includes('jamiathul'))) {
              return true;
            }
          }
          if (targetSubCode === 'kuthbkhana' && (r.subcategoryId === 'cmtx_sub_kuthbkhana' || r.subcategory?.code === 'KUTHBKHANA')) {
            return true;
          }
          // Fallback matching by festival / event name if record doesn't have explicit subcategoryId
          if (isLiterarySub && targetSubName) {
            const ev = (r.literaryCompetition?.event?.name || r.competition?.program?.name || r.remarks || '').toLowerCase();
            const cn = (r.literaryCompetition?.name || r.competition?.name || '').toLowerCase();
            if (targetSubName.includes('sahityotsav') && (ev.includes('sahityotsav') || cn.includes('sahityotsav'))) return true;
            if (targetSubName.includes('kalotsav') && (ev.includes('kalotsav') || cn.includes('kalotsav'))) return true;
            if (targetSubName.includes('m-lit') && (ev.includes('m-lit') || cn.includes('m-lit') || ev.includes('mlit'))) return true;
            if (targetSubName.includes('mahr') && (ev.includes('mahr') || cn.includes('mahr') || ev.includes('jamia'))) return true;
            if (targetSubName.includes('shastramela') && (ev.includes('shastramela') || cn.includes('shastramela'))) return true;
          }
          return false;
        });

        const isMadinTarget =
          targetSubCode.includes('madin') ||
          targetSubName.includes('madin') ||
          targetSubId === 'cmtx_sub_islamic_madin';
        const isJamiathulTarget =
          targetSubCode.includes('jamiathul') ||
          targetSubName.includes('jamiathul') ||
          targetSubId === 'cmtx_sub_islamic_jamiathul';

        if (isMadinTarget || isJamiathulTarget) {
          // Group non-attendance Islamic exam records by Assessment Name (matching ISLAMIC category formula)
          const nonAttSubRecords = subRecords.filter(
            (r) => (r.exam?.name || '').trim().toLowerCase() !== 'attendance'
          );
          const examGroups = new Map<string, any[]>();
          nonAttSubRecords.forEach((r: any) => {
            const key = (r.exam?.name || r.examId || 'General Assessment').trim().toLowerCase();
            if (!examGroups.has(key)) examGroups.set(key, []);
            examGroups.get(key)!.push(r);
          });

          let islamicSubSum = 0;
          examGroups.forEach((recs) => {
            const examActualMax = recs[0]?.exam?.maxScore || 100;
            const totObt = recs.reduce((sum: number, r: any) => sum + (r.obtainedScore || 0), 0);
            const totMax = recs.reduce((sum: number, r: any) => sum + (r.maxScore || r.subject?.maxScore || 100), 0);
            const assessmentPct = totMax > 0 ? (totObt / totMax) * 100 : 0;
            const examScaledScore = Number(((assessmentPct / 100) * examActualMax).toFixed(2));
            islamicSubSum += examScaledScore;
          });

          // Islamic Attendance counts under Ma'din Academy subcategory so Jamiathul + Ma'din = All Islamic Studies
          const islamicAtt = isMadinTarget
            ? studentAttendances.filter((a: any) => a.categoryCode === 'ISLAMIC')
            : [];
          if (islamicAtt.length > 0) {
            const attPts = Number(
              islamicAtt.reduce((acc: number, curr: any) => acc + (Number(curr.points) || 0), 0).toFixed(2)
            );
            islamicSubSum += attPts;
          }

          subcategoryScore = Number(islamicSubSum.toFixed(2));
          subcategoryRecordsCount = nonAttSubRecords.length + islamicAtt.length;
        } else if (subRecords.length > 0) {
          let subSum = 0;
          subRecords.forEach((r) => {
            const lvlMult = resolveLevelMultiplier(r.level, levelsList);
            const prizeMult = resolvePrizeMultiplier(r.position);
            const prizeBase = resolvePrizeBaseScore(r.position, settings);
            const subMult = typeof r.subcategory?.weight === 'number' && r.subcategory.weight > 0 ? r.subcategory.weight : 1.0;
            const catCode = r.category?.code || parentCat?.code || '';

            if (catCode === 'LITERARY' || catCode === 'PROGRAMS' || isLiterarySub || r.literaryCompetitionId || r.competitionId) {
              const base = typeof r.obtainedScore === 'number' && !isNaN(r.obtainedScore)
                ? r.obtainedScore
                : (prizeBase > 0 ? prizeBase : 50);
              subSum += (base * prizeMult * lvlMult);
            } else if (catCode === 'QUALIFICATION') {
              const base = typeof r.obtainedScore === 'number' && !isNaN(r.obtainedScore)
                ? r.obtainedScore
                : (prizeBase > 0 ? prizeBase : (r.subcategory?.maxScore || 50));
              subSum += (base * subMult * lvlMult * prizeMult);
            } else {
              const base = typeof r.obtainedScore === 'number' && !isNaN(r.obtainedScore) ? r.obtainedScore : 0;
              subSum += (base * subMult);
            }
          });
          subcategoryScore = Number(subSum.toFixed(2));
          subcategoryRecordsCount = subRecords.length;
        }
      }
    }

    // Stream-specific Islamic calculation if requested
    let streamIslamicScore = 0;
    let streamIslamicRecordsCount = 0;

    if (filters?.stream) {
      const streamTarget = filters.stream.toUpperCase();
      const isMadinStream = streamTarget.includes('MADIN');
      const isJamiathulStream = streamTarget.includes('JAMIATHUL');

      if (isMadinStream || isJamiathulStream) {
        const streamRecords = (studentPerfRecords as any[]).filter((r) => {
          if (r.category?.code !== 'ISLAMIC') return false;
          if ((r.exam?.name || '').trim().toLowerCase() === 'attendance') return false;
          const subCode = (r.subcategory?.code || '').toUpperCase();
          const subName = (r.subcategory?.name || '').toUpperCase();
          const instCode = (r.subject?.institution?.code || '').toUpperCase();
          const instName = (r.subject?.institution?.name || '').toUpperCase();
          if (isMadinStream) {
            return subCode.includes('MADIN') || subName.includes('MADIN') || instCode.includes('MADIN') || instName.includes('MADIN');
          }
          return subCode.includes('JAMIATHUL') || subName.includes('JAMIATHUL') || instCode.includes('JAMIATHUL') || instName.includes('JAMIATHUL');
        });

        const examGroups = new Map<string, any[]>();
        streamRecords.forEach((r: any) => {
          const key = (r.exam?.name || r.examId || 'General Assessment').trim().toLowerCase();
          if (!examGroups.has(key)) examGroups.set(key, []);
          examGroups.get(key)!.push(r);
        });

        let streamSum = 0;
        examGroups.forEach((recs) => {
          const examActualMax = recs[0]?.exam?.maxScore || 100;
          const totObt = recs.reduce((sum: number, r: any) => sum + (r.obtainedScore || 0), 0);
          const totMax = recs.reduce((sum: number, r: any) => sum + (r.maxScore || r.subject?.maxScore || 100), 0);
          const assessmentPct = totMax > 0 ? (totObt / totMax) * 100 : 0;
          streamSum += Number(((assessmentPct / 100) * examActualMax).toFixed(2));
        });

        const islamicAtt = isMadinStream
          ? studentAttendances.filter((a: any) => a.categoryCode === 'ISLAMIC')
          : [];
        if (islamicAtt.length > 0) {
          streamSum += Number(
            islamicAtt.reduce((acc: number, curr: any) => acc + (Number(curr.points) || 0), 0).toFixed(2)
          );
        }

        streamIslamicScore = Number(streamSum.toFixed(2));
        streamIslamicRecordsCount = streamRecords.length + islamicAtt.length;
      }
    }

    // Fest-specific Literary calculation if requested
    let festScore = 0;
    let festRecordsCount = 0;

    if (filters?.fest) {
      const festTarget = filters.fest.toUpperCase();
      const festRecords = (studentPerfRecords as any[]).filter((r) => {
        const subName = (r.subcategory?.name || '').toUpperCase();
        const subCode = (r.subcategory?.code || '').toUpperCase();
        const eventName = (r.literaryCompetition?.event?.name || r.competition?.program?.name || '').toUpperCase();
        const compName = (r.literaryCompetition?.name || r.competition?.name || '').toUpperCase();
        const remarks = (r.remarks || '').toUpperCase();

        if (festTarget.includes('SAHITYOTSAV') || festTarget.includes('SAHITHYOTSAV')) {
          return subCode.includes('SAHITYOTSAV') || subName.includes('SAHITYOTSAV') || eventName.includes('SAHITYOTSAV') || compName.includes('SAHITYOTSAV') || remarks.includes('SAHITYOTSAV');
        }
        if (festTarget.includes('KALOTSAV')) {
          return subCode.includes('KALOTSAV') || subName.includes('KALOTSAV') || eventName.includes('KALOTSAV') || compName.includes('KALOTSAV') || remarks.includes('KALOTSAV') || compName.includes('KERALA SCHOOL');
        }
        if (festTarget.includes('M_LIT') || festTarget.includes('M-LIT') || festTarget.includes('MLIT')) {
          return subCode.includes('M_LIT') || subName.includes('M-LIT') || eventName.includes('M-LIT') || compName.includes('M-LIT') || remarks.includes('M-LIT') || eventName.includes('MLIT');
        }
        if (festTarget.includes('MAHRAJAN') || festTarget.includes('JAMIA')) {
          return subCode.includes('JAMIA') || subCode.includes('MAHARJAN') || subName.includes('MAHRAJAN') || eventName.includes('MAHRAJAN') || compName.includes('MAHRAJAN') || remarks.includes('MAHRAJAN') || eventName.includes('MAHARJAN');
        }
        return false;
      });

      if (festRecords.length > 0) {
        let fSum = 0;
        festRecords.forEach((r) => {
          const mult = resolveLevelMultiplier(r.level, levelsList);
          const prizeMult = resolvePrizeMultiplier(r.position);
          const prizeBase = resolvePrizeBaseScore(r.position, settings);
          const base = typeof r.obtainedScore === 'number' && !isNaN(r.obtainedScore)
            ? r.obtainedScore
            : (prizeBase > 0 ? prizeBase : 50);
          fSum += (base * prizeMult * mult);
        });
        festScore = Number(fSum.toFixed(2));
        festRecordsCount = festRecords.length;
      }
    }

    for (const { cat, isCatActive, isIncluded } of parsedCategories) {
      if (!isCatActive) continue;

      let catEarned = 0;

      if (cat.code === 'CREATIVE_HUB') {
        studentCreativeWorks.forEach((w: any) => {
          const rawScore = typeof w.score === 'number' && !isNaN(w.score)
            ? w.score
            : (typeof w.category?.weight === 'number' && w.category.weight > 0 ? w.category.weight : 20);
          catEarned += rawScore;
        });
      } else if (cat.code === 'LIBRARY') {
        studentLibraryRecords.forEach((lib: any) => {
          const pts = typeof lib.readingScore === 'number' && !isNaN(lib.readingScore)
            ? lib.readingScore
            : ((lib.booksRead || 0) * 20);
          catEarned += pts;
        });
        const libPerfRecords = studentPerfRecords.filter((r: any) => r.categoryId === cat.id);
        libPerfRecords.forEach((r: any) => {
          const mult = typeof r.subcategory?.weight === 'number' && r.subcategory.weight > 0 ? r.subcategory.weight : 1.0;
          const base = typeof r.obtainedScore === 'number' && !isNaN(r.obtainedScore) ? r.obtainedScore : 0;
          catEarned += (base * mult);
        });
      } else if (cat.code === 'LITERARY' || cat.code === 'PROGRAMS') {
        const records = studentPerfRecords.filter((r: any) => r.categoryId === cat.id);
        records.forEach((r: any) => {
          const lvlMult = resolveLevelMultiplier(r.level, levelsList);
          const prizeMult = resolvePrizeMultiplier(r.position);
          const prizeBase = resolvePrizeBaseScore(r.position, settings);
          const baseScore = typeof r.obtainedScore === 'number' && !isNaN(r.obtainedScore)
            ? r.obtainedScore
            : (prizeBase > 0 ? prizeBase : 50);
          catEarned += (baseScore * prizeMult * lvlMult);
        });
      } else if (cat.code === 'QUALIFICATION') {
        const records = studentPerfRecords.filter((r: any) => r.categoryId === cat.id);
        records.forEach((r: any) => {
          const subMult = typeof r.subcategory?.weight === 'number' && r.subcategory.weight > 0 ? r.subcategory.weight : 1.0;
          const lvlMult = resolveLevelMultiplier(r.level, levelsList);
          const prizeMult = resolvePrizeMultiplier(r.position);
          const prizeBase = resolvePrizeBaseScore(r.position, settings);
          const baseScore = typeof r.obtainedScore === 'number' && !isNaN(r.obtainedScore)
            ? r.obtainedScore
            : (prizeBase > 0 ? prizeBase : (r.subcategory?.maxScore || 50));
          catEarned += (baseScore * subMult * lvlMult * prizeMult);
        });
      } else if (cat.code === 'SCHOOL' || cat.code === 'ISLAMIC') {
        const records = studentPerfRecords.filter((r: any) => {
          if (r.categoryId !== cat.id) return false;
          return (r.exam?.name || '').trim().toLowerCase() !== 'attendance';
        });
        const attendances = studentAttendances.filter(
          (a: any) => a.categoryCode === cat.code
        );

        let catSum = 0;
        if (records.length > 0) {
          const examGroups = new Map<string, any[]>();
          records.forEach((r: any) => {
            const key = (r.exam?.name || r.examId || 'General Assessment').trim().toLowerCase();
            if (!examGroups.has(key)) examGroups.set(key, []);
            examGroups.get(key)!.push(r);
          });
          examGroups.forEach((recs) => {
            const examActualMax = recs[0]?.exam?.maxScore || (cat.code === 'SCHOOL' ? 130 : 100);
            const totObt = recs.reduce((sum: number, r: any) => sum + (r.obtainedScore || 0), 0);
            const totMax = recs.reduce((sum: number, r: any) => sum + (r.maxScore || r.subject?.maxScore || 100), 0);
            const pct = totMax > 0 ? (totObt / totMax) * 100 : 0;
            catSum += ((pct / 100) * examActualMax);
          });
        }

        if (attendances.length > 0) {
          const totalAttPoints = Number(
            attendances.reduce((acc: number, curr: any) => acc + (Number(curr.points) || 0), 0).toFixed(2)
          );
          catSum += totalAttPoints;
        }

        catEarned = Number(catSum.toFixed(2));
      } else if (cat.code === 'TASKS' || cat.code.startsWith('TASK')) {
        studentTaskRecords.forEach((tr: any) => {
          catEarned += Number(tr.awardedPoints) || 0;
        });
        const records = studentPerfRecords.filter((r: any) => r.categoryId === cat.id);
        records.forEach((r: any) => {
          catEarned += (r.obtainedScore || 0);
        });
      } else if (cat.code === 'FIELD_COLLECTION') {
        const records = studentPerfRecords.filter((r: any) => r.categoryId === cat.id);
        records.forEach((r: any) => {
          const mult = typeof r.subcategory?.weight === 'number' && r.subcategory.weight > 0 ? r.subcategory.weight : 1.0;
          const base = r.obtainedScore || 0;
          catEarned += (base * mult);
        });
      } else {
        const records = studentPerfRecords.filter((r: any) => r.categoryId === cat.id);
        records.forEach((r: any) => {
          const mult = typeof r.subcategory?.weight === 'number' && r.subcategory.weight > 0 ? r.subcategory.weight : 1.0;
          const lvlMult = resolveLevelMultiplier(r.level, levelsList);
          const prizeMult = resolvePrizeMultiplier(r.position);
          const base = r.obtainedScore || 0;
          catEarned += (base * mult * lvlMult * prizeMult);
        });
      }

      catEarned = Number(catEarned.toFixed(2));
      categoryPoints[cat.id] = catEarned;

      if (isIncluded) {
        totalPoints += catEarned;
      }
    }

    let finalScore = 0;
    if (filters?.subcategoryId) {
      finalScore = subcategoryScore;
      totalRecords = subcategoryRecordsCount;
    } else if (filters?.fest) {
      finalScore = festScore;
      totalRecords = festRecordsCount;
    } else if (filters?.stream) {
      finalScore = streamIslamicScore;
      totalRecords = streamIslamicRecordsCount;
    } else if (filters?.categoryId) {
      const matchedCategory = categories.find(
        (c) =>
          c.id === filters.categoryId ||
          c.code?.toUpperCase() === filters.categoryId?.toUpperCase() ||
          c.name?.toLowerCase() === filters.categoryId?.toLowerCase()
      );
      finalScore = matchedCategory ? (categoryPoints[matchedCategory.id] || 0) : (categoryPoints[filters.categoryId] || 0);
      if (matchedCategory?.code === 'CREATIVE_HUB') {
        totalRecords = studentCreativeWorks?.length || 0;
      } else if (matchedCategory?.code === 'LIBRARY') {
        const libPerf = studentPerfRecords.filter((r: any) => r.categoryId === matchedCategory.id).length;
        totalRecords = (studentLibraryRecords?.length || 0) + libPerf;
      } else if (matchedCategory) {
        totalRecords = studentPerfRecords.filter((r: any) => r.categoryId === matchedCategory.id).length;
      }
    } else {
      const netAdjustment = studentPointAdjustments.reduce(
        (sum: number, adj: any) => sum + (Number(adj.points) || 0),
        0
      );
      finalScore = Number((totalPoints + netAdjustment).toFixed(2));
    }

    entries.push({
      rank: 0,
      studentId: student.id,
      studentCode: student.studentId,
      studentIdCode: student.studentId,
      sprStudentId: student.sprStudentId,
      name: student.fullName,
      studentName: student.fullName,
      className: student.class?.name || '',
      schoolName: student.school?.name || '',
      classId: student.classId,
      schoolId: student.schoolId,
      spr: finalScore,
      overallScore: finalScore,
      totalSprPoints: finalScore,
      photoUrl: student.photoUrl || null,
      division: student.division,
      categoryPoints,
      categoryPercentages: categoryPoints,
      recordsCount: totalRecords,
      activePeriodDays: filters?.activeDays,
      activeSinceDate: filters?.sinceDate ? filters.sinceDate.toISOString() : undefined,
      activeRecordsCount: totalRecords,
    });
  }

  const isOverall = !filters?.categoryId && !filters?.subcategoryId && !filters?.fest && !filters?.stream && !filters?.sinceDate;
  let rankedEntries = isOverall ? entries : entries.filter((e) => (e.spr || 0) > 0 || (e.recordsCount || 0) > 0);

  rankedEntries.sort((a, b) => {
    if (b.spr !== a.spr) return b.spr - a.spr;
    if ((b.recordsCount || 0) !== (a.recordsCount || 0)) {
      return (b.recordsCount || 0) - (a.recordsCount || 0);
    }
    return (a.name || '').localeCompare(b.name || '');
  });

  for (let i = 0; i < rankedEntries.length; i++) {
    if (i > 0 && rankedEntries[i].spr === rankedEntries[i - 1].spr) {
      rankedEntries[i].rank = rankedEntries[i - 1].rank;
    } else {
      rankedEntries[i].rank = i + 1;
    }
  }

  const scoreCounts: Record<number, number> = {};
  rankedEntries.forEach((e) => {
    scoreCounts[e.spr] = (scoreCounts[e.spr] || 0) + 1;
  });
  rankedEntries.forEach((e: any) => {
    e.isTied = scoreCounts[e.spr] > 1;
    e.tiedCount = scoreCounts[e.spr];
    if (filters?.sinceDate) {
      e.activePeriodDays = filters.activeDays;
      e.activeSinceDate = filters.sinceDate.toISOString();
      e.activeRecordsCount = e.recordsCount;
    }
  });

  leaderboardCache.set(cacheKey, { timestamp: Date.now(), data: rankedEntries });
  return rankedEntries;
    } finally {
      inFlightLeaderboardPromises.delete(cacheKey);
    }
  })();

  inFlightLeaderboardPromises.set(cacheKey, computePromise);
  return computePromise;
}

export async function getActiveLeaderboardSettings(): Promise<ActiveLeaderboardSettings> {
  const settings = await getCachedSettings();
  const days = parseInt(settings.ACTIVE_LEADERBOARD_DAYS || '30', 10) || 30;
  const mode = (settings.ACTIVE_LEADERBOARD_MODE === 'DATE' ? 'DATE' : 'DAYS') as 'DAYS' | 'DATE';
  const customDate = settings.ACTIVE_LEADERBOARD_CUSTOM_DATE || null;
  const updatedAt = settings.ACTIVE_LEADERBOARD_UPDATED_AT || null;
  const updatedBy = settings.ACTIVE_LEADERBOARD_UPDATED_BY || null;

  let cutoffDate: Date;
  if (mode === 'DATE' && customDate) {
    const d = new Date(customDate);
    cutoffDate = !isNaN(d.getTime()) ? d : new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  } else {
    cutoffDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  }

  return {
    days,
    mode,
    customDate,
    cutoffDate: cutoffDate.toISOString(),
    updatedAt,
    updatedBy,
  };
}

export async function saveActiveLeaderboardSettings(params: {
  days: number;
  mode?: 'DAYS' | 'DATE';
  customDate?: string | null;
  adminName?: string;
}): Promise<ActiveLeaderboardSettings> {
  const daysNum = Math.max(1, Math.min(365, params.days || 30));
  const daysStr = daysNum.toString();
  const modeStr = params.mode === 'DATE' ? 'DATE' : 'DAYS';
  const customDateStr = params.customDate || '';
  const nowIso = new Date().toISOString();
  const adminNameStr = params.adminName || 'Admin';

  await prisma.$transaction([
    prisma.systemSetting.upsert({
      where: { key: 'ACTIVE_LEADERBOARD_DAYS' },
      update: { value: daysStr, description: 'Number of recent days for the Active Leaderboard calculation.' },
      create: { key: 'ACTIVE_LEADERBOARD_DAYS', value: daysStr, description: 'Number of recent days for the Active Leaderboard calculation.' },
    }),
    prisma.systemSetting.upsert({
      where: { key: 'ACTIVE_LEADERBOARD_MODE' },
      update: { value: modeStr, description: 'Active Leaderboard window mode (DAYS or DATE).' },
      create: { key: 'ACTIVE_LEADERBOARD_MODE', value: modeStr, description: 'Active Leaderboard window mode (DAYS or DATE).' },
    }),
    prisma.systemSetting.upsert({
      where: { key: 'ACTIVE_LEADERBOARD_CUSTOM_DATE' },
      update: { value: customDateStr, description: 'Custom start date for Active Leaderboard records cutoff.' },
      create: { key: 'ACTIVE_LEADERBOARD_CUSTOM_DATE', value: customDateStr, description: 'Custom start date for Active Leaderboard records cutoff.' },
    }),
    prisma.systemSetting.upsert({
      where: { key: 'ACTIVE_LEADERBOARD_UPDATED_AT' },
      update: { value: nowIso },
      create: { key: 'ACTIVE_LEADERBOARD_UPDATED_AT', value: nowIso, description: 'Timestamp of last active window change.' },
    }),
    prisma.systemSetting.upsert({
      where: { key: 'ACTIVE_LEADERBOARD_UPDATED_BY' },
      update: { value: adminNameStr },
      create: { key: 'ACTIVE_LEADERBOARD_UPDATED_BY', value: adminNameStr, description: 'Admin user who last customized active window.' },
    }),
  ]);

  invalidateEngineCache();
  await clearLeaderboardSnapshots();
  return getActiveLeaderboardSettings();
}

export async function calculateActiveLeaderboard(filters?: {
  days?: number;
  customDate?: string;
  classId?: string;
  schoolId?: string;
  academicYearId?: string;
  categoryId?: string;
  subcategoryId?: string;
}) {
  const activeSettings = await getActiveLeaderboardSettings();
  let cutoffDate = new Date(activeSettings.cutoffDate);
  let days = activeSettings.days;

  if (filters?.days && filters.days > 0) {
    days = filters.days;
    cutoffDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  } else if (filters?.customDate) {
    const d = new Date(filters.customDate);
    if (!isNaN(d.getTime())) {
      cutoffDate = d;
      days = Math.max(1, Math.round((Date.now() - cutoffDate.getTime()) / (24 * 60 * 60 * 1000)));
    }
  }

  const entries = await calculateAllLeaderboards({
    classId: filters?.classId,
    schoolId: filters?.schoolId,
    academicYearId: filters?.academicYearId,
    categoryId: filters?.categoryId,
    subcategoryId: filters?.subcategoryId,
    sinceDate: cutoffDate,
    activeDays: days,
  });

  return {
    leaderboard: entries,
    totalStudents: entries.length,
    activeSettings: {
      ...activeSettings,
      days,
      cutoffDate: cutoffDate.toISOString(),
    },
  };
}

// Lightweight fast rank calculation for single student profile
export async function calculateFastStudentRanks(
  studentId: string,
  academicYearId?: string,
  classId?: string,
  schoolId?: string
): Promise<{
  overallRank: number;
  classRank: number;
  schoolRank: number;
  totalStudentsOverall: number;
  totalStudentsInClass: number;
  totalStudentsInSchool: number;
}> {
  const cacheKey = `${studentId}_${academicYearId || ''}_${classId || ''}_${schoolId || ''}`;
  const now = Date.now();
  const cached = studentRanksCache.get(cacheKey);
  if (cached && now - cached.timestamp < CACHE_TTL_MS) {
    return cached.data;
  }

  // Reuse master cached leaderboard if fresh to avoid duplicate heavy snapshot queries
  let leaderboard: LeaderboardEntry[];
  const masterKey = JSON.stringify({ academicYearId: academicYearId || undefined });
  const cachedLeaderboard = leaderboardCache.get(masterKey) || leaderboardCache.get('{}');
  if (cachedLeaderboard && now - cachedLeaderboard.timestamp < CACHE_TTL_MS) {
    leaderboard = cachedLeaderboard.data;
  } else {
    leaderboard = await calculateAllLeaderboards({ academicYearId });
  }

  const studentEntry = leaderboard.find((e) => e.studentId === studentId);
  const overallRank = studentEntry?.rank || 1;

  const classEntries = classId
    ? leaderboard.filter((e) => e.className === studentEntry?.className)
    : leaderboard;

  const schoolEntries = schoolId
    ? leaderboard.filter((e) => e.schoolName === studentEntry?.schoolName)
    : leaderboard;

  const computeTiedRank = (list: LeaderboardEntry[], targetId: string) => {
    const sorted = [...list].sort((a, b) => {
      if (b.spr !== a.spr) return b.spr - a.spr;
      if ((b.recordsCount || 0) !== (a.recordsCount || 0)) {
        return (b.recordsCount || 0) - (a.recordsCount || 0);
      }
      return (a.name || '').localeCompare(b.name || '');
    });
    let currentRank = 1;
    for (let i = 0; i < sorted.length; i++) {
      if (i > 0 && (sorted[i].spr || 0) < (sorted[i - 1].spr || 0)) {
        currentRank = i + 1;
      }
      if (sorted[i].studentId === targetId) {
        return currentRank;
      }
    }
    return 1;
  };

  const rankResult = {
    overallRank,
    classRank: computeTiedRank(classEntries, studentId),
    schoolRank: computeTiedRank(schoolEntries, studentId),
    totalStudentsOverall: leaderboard.length,
    totalStudentsInClass: classEntries.length,
    totalStudentsInSchool: schoolEntries.length,
  };

  studentRanksCache.set(cacheKey, { timestamp: now, data: rankResult });
  return rankResult;
}

export interface ClassRankingEntry {
  rank: number;
  classId: string;
  className: string;
  numericGrade: number;
  averagePercentage: number;
  displayPercentage: string;
  spr: number;
  overallScore: number;
  totalStudents: number;
  includedStudentsCount: number;
  isTied: boolean;
  tiedCount?: number;
  isClassRanking: true;
}

const classLeaderboardCache = new Map<string, { timestamp: number; data: ClassRankingEntry[] }>();

/**
 * Calculates the authoritative Class Ranking Leaderboard.
 * Ranks the five competitor classes (Class 8, Class 9, Class 10, Class +1, Class +2)
 * using the arithmetic mean of every evaluated student's Final SPR Percentage.
 * Strictly formats all scores as percentages out of 100 with two decimal places.
 */
export async function calculateClassRankingLeaderboard(filters?: {
  academicYearId?: string;
}): Promise<ClassRankingEntry[]> {
  const cacheKey = JSON.stringify(filters || {});
  const now = Date.now();
  const cached = classLeaderboardCache.get(cacheKey);
  if (cached && now - cached.timestamp < CACHE_TTL_MS) {
    return cached.data;
  }

  const [classes, categories, students] = await Promise.all([
    prisma.academicClass.findMany({
      where: { active: true },
      orderBy: { numericGrade: 'asc' },
    }),
    getCachedCategories(),
    prisma.student.findMany({
      where: {
        status: 'ACTIVE',
        ...(filters?.academicYearId ? { academicYearId: filters.academicYearId } : {}),
      },
      include: {
        class: true,
        performanceRecords: {
          include: {
            exam: true,
            subcategory: true,
            subject: true,
          },
        },
        libraryRecords: true,
        creativeWorks: true,
        monthlyAttendances: true,
      },
    }),
  ]);

  const targetClassNames = ['Class 8', 'Class 9', 'Class 10', 'Class +1', 'Class +2'];
  const relevantClasses = classes.filter((c) =>
    targetClassNames.some(
      (tc) => c.name.toLowerCase().includes(tc.toLowerCase().replace('class ', '')) || c.name.toLowerCase() === tc.toLowerCase()
    )
  );
  const classesToRank = relevantClasses.length >= 5 ? relevantClasses : classes;

  const active7Categories = categories.filter((c) => c.includeInSPR !== false).slice(0, 7);

  // Calculate each student's authoritative Final SPR Percentage
  const studentPercentages = new Map<string, number>();

  for (const s of students) {
    let weightedSum = 0;
    let weightSum = 0;

    for (const cat of active7Categories) {
      const weight = cat.defaultWeight || 1.0;
      let catPct = 0;
      let hasData = false;

      if (cat.code === 'ISLAMIC' || cat.code === 'SCHOOL') {
        const nonAttRecs = s.performanceRecords.filter(
          (r: any) => r.categoryId === cat.id && (r.exam?.name || '').trim().toLowerCase() !== 'attendance'
        );
        const atts = s.monthlyAttendances.filter((a: any) => a.categoryCode === cat.code);

        let examPct = 0;
        let hasExam = false;
        if (nonAttRecs.length > 0) {
          const totObt = nonAttRecs.reduce((sum: number, r: any) => sum + (r.obtainedScore || 0), 0);
          const totMax = nonAttRecs.reduce((sum: number, r: any) => sum + (r.maxScore || r.subject?.maxScore || 100), 0);
          examPct = totMax > 0 ? (totObt / totMax) * 100 : 0;
          hasExam = true;
        }

        let attPct = 0;
        let hasAtt = false;
        if (atts.length > 0) {
          const sumAttPct = atts.reduce((sum: number, a: any) => sum + (a.percentage || 0), 0);
          attPct = sumAttPct / atts.length;
          hasAtt = true;
        }

        if (hasExam && hasAtt) {
          catPct = (examPct * 0.8) + (attPct * 0.2); // 80% exams, 20% attendance
          hasData = true;
        } else if (hasExam) {
          catPct = examPct;
          hasData = true;
        } else if (hasAtt) {
          catPct = attPct;
          hasData = true;
        }
      } else if (cat.code === 'LIBRARY') {
        if (s.libraryRecords.length > 0) {
          const pts = s.libraryRecords.reduce((sum: number, l: any) => sum + (l.readingScore || (l.booksRead || 0) * 20), 0);
          catPct = Math.min(100, (pts / 100) * 100);
          hasData = true;
        }
      } else if (cat.code === 'CREATIVE_HUB') {
        if (s.creativeWorks.length > 0) {
          const pts = s.creativeWorks.reduce((sum: number, w: any) => sum + (w.score || 20), 0);
          catPct = Math.min(100, (pts / 100) * 100);
          hasData = true;
        }
      } else {
        const recs = s.performanceRecords.filter((r: any) => r.categoryId === cat.id);
        if (recs.length > 0) {
          const pts = recs.reduce((sum: number, r: any) => sum + (r.obtainedScore || 0), 0);
          catPct = Math.min(100, pts);
          hasData = true;
        }
      }

      if (hasData) {
        weightedSum += catPct * weight;
        weightSum += weight;
      }
    }

    if (weightSum > 0) {
      const finalPct = Math.min(100, Math.max(0, Number((weightedSum / weightSum).toFixed(2))));
      studentPercentages.set(s.id, finalPct);
    } else {
      studentPercentages.set(s.id, 0.0);
    }
  }

  // Calculate Class Champion Leaderboard according to strict arithmetic mean:
  // Class Average SPR = Total Final SPR Percentages of All Eligible Students ÷ Total Number of Eligible Students
  const rawEntries: ClassRankingEntry[] = classesToRank.map((cls) => {
    const classStudents = students.filter(
      (s) => s.classId === cls.id || s.class?.name?.trim().toLowerCase() === cls.name.trim().toLowerCase()
    );

    const totalEligibleCount = classStudents.length;

    // Sum all eligible students' Final SPR Percentages (including 0.0% for students with pending records)
    const sumPct = classStudents.reduce((sum, s) => {
      const pct = studentPercentages.get(s.id) ?? 0.0;
      return sum + pct;
    }, 0);

    const avgPct = totalEligibleCount > 0
      ? Math.round(((sumPct / totalEligibleCount) + Number.EPSILON) * 100) / 100
      : 0.00;

    return {
      rank: 0,
      classId: cls.id,
      className: cls.name,
      numericGrade: cls.numericGrade,
      averagePercentage: avgPct,
      displayPercentage: `${avgPct.toFixed(2)}%`,
      spr: avgPct,
      overallScore: avgPct,
      totalStudents: totalEligibleCount,
      includedStudentsCount: totalEligibleCount,
      isTied: false,
      isClassRanking: true,
    };
  });

  // Filter out any entries with 0 students and de-duplicate by normalized class name
  const classByNameMap = new Map<string, ClassRankingEntry>();
  for (const entry of rawEntries) {
    if (entry.totalStudents <= 0) continue;
    const normName = entry.className.trim().toLowerCase();
    const existing = classByNameMap.get(normName);
    if (!existing || entry.totalStudents > existing.totalStudents || entry.averagePercentage > existing.averagePercentage) {
      classByNameMap.set(normName, entry);
    }
  }

  const entries = Array.from(classByNameMap.values());

  // Sort descending by averagePercentage; tie-breaker: numeric grade descending (+2 > +1 > 10 > 9 > 8)
  entries.sort((a, b) => {
    if (b.averagePercentage !== a.averagePercentage) {
      return b.averagePercentage - a.averagePercentage;
    }
    if (b.numericGrade !== a.numericGrade) {
      return b.numericGrade - a.numericGrade;
    }
    return a.className.localeCompare(b.className);
  });

  // Assign standard competition ranks
  for (let i = 0; i < entries.length; i++) {
    if (i > 0 && entries[i].averagePercentage === entries[i - 1].averagePercentage) {
      entries[i].rank = entries[i - 1].rank;
    } else {
      entries[i].rank = i + 1;
    }
  }

  const scoreCounts: Record<number, number> = {};
  entries.forEach((e) => {
    scoreCounts[e.averagePercentage] = (scoreCounts[e.averagePercentage] || 0) + 1;
  });
  entries.forEach((e) => {
    e.isTied = scoreCounts[e.averagePercentage] > 1;
    e.tiedCount = scoreCounts[e.averagePercentage];
  });

  classLeaderboardCache.set(cacheKey, { timestamp: Date.now(), data: entries });
  return entries;
}

