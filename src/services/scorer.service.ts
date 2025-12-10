import { NormalizedCandidate, ScoredCandidate } from '../dto/trend-candidate.dto';
import { config } from '../config';
import { logger } from '../utils/logger';

export class ScorerService {
    scoreCandidates(candidates: (NormalizedCandidate & {
        igMetrics?: any;
        ytMetrics?: any;
        ytLongFormMetrics?: any;
        tiktokMetrics?: any;
    })[]): ScoredCandidate[] {
        logger.info(`Scoring ${candidates.length} candidates`);

        const scored: ScoredCandidate[] = [];

        for (const candidate of candidates) {
            // Skip if no metrics at all
            if (!candidate.igMetrics && !candidate.ytMetrics && !candidate.ytLongFormMetrics && !candidate.tiktokMetrics) {
                continue;
            }

            const igScore = candidate.igMetrics ? this.calculateInstagramScore(candidate.igMetrics) : 0;
            const ytScore = candidate.ytMetrics ? this.calculateYouTubeShortsScore(candidate.ytMetrics) : 0;
            const ytLongFormScore = candidate.ytLongFormMetrics ? this.calculateYouTubeLongFormScore(candidate.ytLongFormMetrics) : 0;
            const tiktokScore = candidate.tiktokMetrics ? this.calculateTikTokScore(candidate.tiktokMetrics) : 0;

            // Calculate final score with platform-specific weights
            const finalScore = this.calculateFinalScore({
                igScore,
                ytScore,
                ytLongFormScore,
                tiktokScore
            });

            scored.push({
                ...candidate,
                igScore,
                ytScore,
                ytLongFormScore: ytLongFormScore || undefined,
                tiktokScore: tiktokScore || undefined,
                finalScore
            });
        }

        scored.sort((a, b) => b.finalScore - a.finalScore);

        // More lenient filtering: allow candidates with either platform validation
        // or lower thresholds if validation data is sparse
        const filtered = scored.filter(candidate => {
            // If we have Instagram metrics, check thresholds
            if (candidate.igMetrics) {
                const mediaCount = candidate.igMetrics.mediaCount || 0;
                const recentPosts = candidate.igMetrics.recentPosts7d || 0;

                // Require at least some activity, but be lenient
                const hasMinActivity = mediaCount >= Math.min(config.minIgPostCount, 10) ||
                    recentPosts >= Math.min(config.minRecentPosts7Days, 1);

                // If YouTube metrics exist, that's also acceptable
                if (hasMinActivity || candidate.ytMetrics) {
                    return true;
                }
            }

            // If we only have YouTube metrics, accept them
            if (candidate.ytMetrics && !candidate.igMetrics) {
                return true;
            }

            // If we have both but Instagram is below threshold, still accept if YouTube is good
            if (candidate.igMetrics && candidate.ytMetrics) {
                const ytScore = candidate.ytScore || 0;
                if (ytScore > 0.1) { // Minimum YouTube score threshold
                    return true;
                }
            }

            return false;
        });

        logger.info(`Scored and filtered to ${filtered.length} candidates`);

        // Fallback: if filtering removed everything, return top candidates anyway
        // This ensures we always have output even if validation data is sparse
        if (filtered.length === 0 && scored.length > 0) {
            logger.warn('All candidates filtered out, using top candidates without strict filtering');
            return scored.slice(0, Math.min(100, scored.length));
        }

        return filtered;
    }

    private calculateInstagramScore(metrics: any): number {
        const recentPostRate = Math.min(metrics.recentPosts24h / 24 / 100, 1);
        const engagementRate = Math.min(metrics.avgEngagement / 1000, 1);
        const reelsRatio = metrics.reelsRatio;
        const totalVolumeNormalized = Math.min(Math.log10(metrics.mediaCount + 1) / 10, 1);

        return (
            recentPostRate * config.scoring.instagram.recentPostRate +
            engagementRate * config.scoring.instagram.engagementRate +
            reelsRatio * config.scoring.instagram.reelsRatio +
            totalVolumeNormalized * config.scoring.instagram.totalVolumeNormalized
        );
    }

    private calculateYouTubeShortsScore(metrics: any): number {
        const autocompleteSuggestions = Math.min(metrics.autocompleteSuggestions / 10, 1);
        const shortsViewVelocity = metrics.shortsViewVelocity || 0;
        const uploadFrequency = metrics.uploadFrequency || 0;
        const musicChartMatch = metrics.musicChartMatch || 0;
        const viralSignal = metrics.viralSignal || 0;
        const commentVelocity = metrics.commentVelocity || 0;

        // Use enhanced scoring weights if available, otherwise fall back to defaults
        const weights = config.scoring.youtube_shorts || {
            autocompleteSuggestions: 0.30,
            shortsViewVelocity: 0.30,
            uploadFrequency: 0.20,
            musicChartMatch: 0.10,
            viralSignal: 0.05,
            commentVelocity: 0.05
        };

        return (
            autocompleteSuggestions * weights.autocompleteSuggestions +
            shortsViewVelocity * weights.shortsViewVelocity +
            uploadFrequency * weights.uploadFrequency +
            musicChartMatch * weights.musicChartMatch +
            viralSignal * (weights.viralSignal || 0) +
            commentVelocity * (weights.commentVelocity || 0)
        );
    }

    private calculateYouTubeLongFormScore(metrics: any): number {
        const searchVolume = metrics.searchVolume || 0;
        const averageWatchTime = metrics.averageWatchTime || 0;
        const engagementRate = metrics.engagementRate || 0;
        const educationalKeywordMatch = metrics.educationalKeywordMatch || 0;
        const uploadFrequency = metrics.uploadFrequency || 0;

        const weights = config.scoring.youtube_longform || {
            searchVolume: 0.30,
            averageWatchTime: 0.25,
            engagementRate: 0.20,
            educationalKeywordMatch: 0.15,
            uploadFrequency: 0.10
        };

        return (
            searchVolume * weights.searchVolume +
            averageWatchTime * weights.averageWatchTime +
            engagementRate * weights.engagementRate +
            educationalKeywordMatch * weights.educationalKeywordMatch +
            uploadFrequency * weights.uploadFrequency
        );
    }

    private calculateTikTokScore(metrics: any): number {
        const shortsViewVelocity = metrics.shortsViewVelocity || 0;
        const uploadFrequency = metrics.uploadFrequency || 0;
        const musicChartMatch = metrics.musicChartMatch || 0;
        const creativePatternMatch = metrics.creativePatternMatch || 0;
        const hashtagFormatScore = metrics.hashtagFormatScore || 0;
        const viralPotential = metrics.viralPotential || 0;

        const weights = config.scoring.tiktok || {
            shortsViewVelocity: 0.25,
            uploadFrequency: 0.20,
            musicChartMatch: 0.25,
            creativePatternMatch: 0.15,
            hashtagFormatScore: 0.10,
            viralPotential: 0.05
        };

        return (
            shortsViewVelocity * weights.shortsViewVelocity +
            uploadFrequency * weights.uploadFrequency +
            musicChartMatch * weights.musicChartMatch +
            creativePatternMatch * weights.creativePatternMatch +
            hashtagFormatScore * weights.hashtagFormatScore +
            viralPotential * weights.viralPotential
        );
    }

    private calculateFinalScore(scores: {
        igScore: number;
        ytScore: number;
        ytLongFormScore: number;
        tiktokScore: number;
    }): number {
        const finalWeights = config.scoring.final || {
            instagram: 0.33,
            youtube_shorts: 0.22,
            youtube_longform: 0.22,
            tiktok: 0.23
        };

        return (
            scores.igScore * finalWeights.instagram +
            scores.ytScore * (finalWeights.youtube_shorts || 0) +
            scores.ytLongFormScore * (finalWeights.youtube_longform || 0) +
            scores.tiktokScore * (finalWeights.tiktok || 0)
        );
    }
}
