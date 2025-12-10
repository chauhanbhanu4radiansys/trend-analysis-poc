import { TrendCandidateDto } from '../dto/trend-candidate.dto';
import { ScoredCandidateDto, ScoreComponents } from '../dto/scored-candidate.dto';
import { config } from '../config';

export class ScorerService {
  scoreCandidates(candidates: TrendCandidateDto[]): ScoredCandidateDto[] {
    console.log(`📊 Scoring ${candidates.length} candidates...`);

    if (candidates.length === 0) {
      return [];
    }

    // Extract all values for normalization
    const tiktokViews: number[] = [];
    const tiktokGrowth: number[] = [];
    const googleBreakout: number[] = [];
    const youtubeFrequency: number[] = [];
    const timestamps: Date[] = [];

    for (const candidate of candidates) {
      if (candidate.rawSignals.tiktokViews) {
        tiktokViews.push(candidate.rawSignals.tiktokViews);
      }
      if (candidate.rawSignals.tiktokGrowthRate) {
        tiktokGrowth.push(candidate.rawSignals.tiktokGrowthRate);
      }
      if (candidate.rawSignals.googleBreakoutScore) {
        googleBreakout.push(candidate.rawSignals.googleBreakoutScore);
      }
      if (candidate.rawSignals.youtubeFrequency) {
        youtubeFrequency.push(candidate.rawSignals.youtubeFrequency);
      }
      timestamps.push(candidate.timestamp);
    }

    // Calculate min/max for normalization
    const minMax = {
      tiktokViews: { min: Math.min(...tiktokViews, 0), max: Math.max(...tiktokViews, 1) },
      tiktokGrowth: { min: Math.min(...tiktokGrowth, 0), max: Math.max(...tiktokGrowth, 1) },
      googleBreakout: { min: Math.min(...googleBreakout, 0), max: Math.max(...googleBreakout, 1) },
      youtubeFrequency: { min: Math.min(...youtubeFrequency, 0), max: Math.max(...youtubeFrequency, 1) },
    };

    const now = Date.now();
    const oneWeekMs = 7 * 24 * 60 * 60 * 1000;

    const scored: ScoredCandidateDto[] = candidates.map(candidate => {
      // Normalize each component to 0-1 range
      const components: ScoreComponents = {
        tiktokViews: this.normalizeValue(
          candidate.rawSignals.tiktokViews || 0,
          minMax.tiktokViews.min,
          minMax.tiktokViews.max
        ),
        tiktokGrowth: this.normalizeValue(
          candidate.rawSignals.tiktokGrowthRate || 0,
          minMax.tiktokGrowth.min,
          minMax.tiktokGrowth.max
        ),
        googleBreakout: this.normalizeValue(
          candidate.rawSignals.googleBreakoutScore || 0,
          minMax.googleBreakout.min,
          minMax.googleBreakout.max
        ),
        youtubeFrequency: this.normalizeValue(
          candidate.rawSignals.youtubeFrequency || 0,
          minMax.youtubeFrequency.min,
          minMax.youtubeFrequency.max
        ),
        recencyBoost: this.calculateRecencyBoost(candidate.timestamp, now, oneWeekMs),
      };

      // Calculate weighted score
      const score =
        components.tiktokViews * config.scoringWeights.tiktokViews +
        components.tiktokGrowth * config.scoringWeights.tiktokGrowth +
        components.googleBreakout * config.scoringWeights.googleBreakout +
        components.youtubeFrequency * config.scoringWeights.youtubeFrequency +
        components.recencyBoost * config.scoringWeights.recency;

      // Collect sources
      const sources = [candidate.source];

      return {
        hashtag: candidate.hashtagForm,
        score: Math.min(1, Math.max(0, score)), // Clamp to 0-1
        components,
        sources,
        metadata: {
          originalText: candidate.text,
          normalizedText: candidate.normalized,
          firstSeen: candidate.timestamp,
          signalCount: this.countSignals(candidate.rawSignals),
        },
      };
    });

    // Sort by score (highest first)
    scored.sort((a, b) => b.score - a.score);

    console.log(`✅ Scored ${scored.length} candidates`);
    return scored;
  }

  private normalizeValue(value: number, min: number, max: number): number {
    if (max === min) return 0;
    return (value - min) / (max - min);
  }

  private calculateRecencyBoost(timestamp: Date, now: number, oneWeekMs: number): number {
    const ageMs = now - timestamp.getTime();
    if (ageMs < 0) return 1; // Future dates get max boost
    if (ageMs > oneWeekMs) return 0; // Older than a week gets no boost
    
    // Linear decay over one week
    return 1 - (ageMs / oneWeekMs);
  }

  private countSignals(signals: TrendCandidateDto['rawSignals']): number {
    let count = 0;
    if (signals.tiktokViews) count++;
    if (signals.tiktokGrowthRate) count++;
    if (signals.googleBreakoutScore) count++;
    if (signals.youtubeFrequency) count++;
    return count;
  }
}

