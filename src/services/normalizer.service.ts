import { TrendCandidateDto } from '../dto/trend-candidate.dto';

export class NormalizerService {
  normalize(candidates: TrendCandidateDto[]): TrendCandidateDto[] {
    console.log(`🔄 Normalizing ${candidates.length} candidates...`);

    const normalizedMap = new Map<string, TrendCandidateDto>();

    for (const candidate of candidates) {
      const key = candidate.normalized.toLowerCase();
      const existing = normalizedMap.get(key);

      if (!existing) {
        normalizedMap.set(key, { ...candidate });
      } else {
        // Merge signals - take maximum values
        const merged: TrendCandidateDto = {
          ...existing,
          rawSignals: {
            tiktokViews: Math.max(
              existing.rawSignals.tiktokViews || 0,
              candidate.rawSignals.tiktokViews || 0
            ),
            tiktokGrowthRate: Math.max(
              existing.rawSignals.tiktokGrowthRate || 0,
              candidate.rawSignals.tiktokGrowthRate || 0
            ),
            googleBreakoutScore: Math.max(
              existing.rawSignals.googleBreakoutScore || 0,
              candidate.rawSignals.googleBreakoutScore || 0
            ),
            youtubeFrequency: Math.max(
              existing.rawSignals.youtubeFrequency || 0,
              candidate.rawSignals.youtubeFrequency || 0
            ),
          },
          timestamp: existing.timestamp < candidate.timestamp 
            ? existing.timestamp 
            : candidate.timestamp,
        };
        normalizedMap.set(key, merged);
      }
    }

    const normalized = Array.from(normalizedMap.values());
    console.log(`✅ Normalized to ${normalized.length} unique candidates`);
    return normalized;
  }
}

