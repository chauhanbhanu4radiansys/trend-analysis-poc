import * as fs from 'fs';
import * as path from 'path';
import { ScoredCandidate } from '../../dto/trend-candidate.dto';
import { LLMOutputDTO } from '../../dto/llm-output.dto';
import { HashtagCandidate } from '../hashtag-generator.service';
import { logger } from '../../utils/logger';

export type Platform = 'instagram' | 'youtube_shorts' | 'youtube_longform' | 'tiktok';

export interface ExportMetadata {
  generated_at: string;
  sources_checked: number;
  keywords_extracted: number;
  keywords_validated: number;
  final_hashtags: number;
  top_trends: string[];
  platform?: string;
}

export interface FinalOutput {
  metadata: ExportMetadata;
  hashtags: Array<{
    hashtag: string;
    cluster: string;
    finalRank: number;
    instagramReady: boolean;
    competitionEstimate: string;
    reason: string;
  }>;
  clusters: Record<string, string[]>;
}

export class ExporterService {
  private outputDir: string;

  constructor() {
    this.outputDir = path.join(process.cwd(), 'output');
    if (!fs.existsSync(this.outputDir)) {
      fs.mkdirSync(this.outputDir, { recursive: true });
    }
  }

  exportCSV(hashtagCandidates: HashtagCandidate[], scoredCandidates: ScoredCandidate[], filename?: string): string {
    return this.exportCSVForPlatform(hashtagCandidates, scoredCandidates, undefined, filename);
  }

  exportCSVForPlatform(
    hashtagCandidates: HashtagCandidate[],
    scoredCandidates: ScoredCandidate[],
    platform?: Platform,
    filename?: string
  ): string {
    const csvPath = filename || this.getOutputPath('csv', platform);

    // Filter by platform if specified
    const filteredData = platform
      ? this.filterByPlatform(hashtagCandidates, scoredCandidates, platform)
      : { hashtagCandidates, scoredCandidates };

    const headers = platform === 'instagram'
      ? [
        'rank',
        'hashtag',
        'ig_score',
        'final_score',
        'post_count',
        'recent_24h',
        'recent_7d',
        'avg_engagement',
        'reels_ratio',
        'niche',
        'source'
      ]
      : platform === 'youtube_shorts'
        ? [
          'rank',
          'hashtag',
          'yt_score',
          'final_score',
          'shorts_results',
          'view_velocity',
          'upload_frequency',
          'music_chart_match',
          'viral_signal',
          'niche',
          'source'
        ]
        : platform === 'youtube_longform'
          ? [
            'rank',
            'hashtag',
            'yt_longform_score',
            'final_score',
            'longform_results',
            'search_volume',
            'watch_time',
            'engagement_rate',
            'educational_match',
            'niche',
            'source'
          ]
          : platform === 'tiktok'
            ? [
              'rank',
              'hashtag',
              'tiktok_score',
              'final_score',
              'music_match',
              'creative_pattern',
              'viral_potential',
              'regional_relevance',
              'niche',
              'source'
            ]
            : [
              'rank',
              'hashtag',
              'ig_score',
              'yt_score',
              'final_score',
              'post_count',
              'recent_24h',
              'niche',
              'source'
            ];

    // Create a map of normalized keywords to scored candidates for lookup
    const candidateMap = new Map<string, ScoredCandidate>();
    for (const candidate of filteredData.scoredCandidates) {
      candidateMap.set(candidate.normalizedKeyword.toLowerCase(), candidate);
    }

    // Deduplicate hashtags and sort by score
    const seenHashtags = new Set<string>();
    const uniqueHashtags: Array<{ hashtag: string; candidate: HashtagCandidate; scored?: ScoredCandidate }> = [];

    for (const hashtagCandidate of filteredData.hashtagCandidates) {
      const hashtagLower = hashtagCandidate.hashtag.toLowerCase();
      if (!seenHashtags.has(hashtagLower)) {
        seenHashtags.add(hashtagLower);
        const scored = candidateMap.get(hashtagCandidate.keyword.toLowerCase());
        uniqueHashtags.push({
          hashtag: hashtagCandidate.hashtag,
          candidate: hashtagCandidate,
          scored
        });
      }
    }

    // Sort by platform-specific score (highest first)
    uniqueHashtags.sort((a, b) => {
      const scoredA = a.scored;
      const scoredB = b.scored;

      let scoreA = 0;
      let scoreB = 0;

      if (platform === 'instagram' && scoredA?.igScore !== undefined) {
        scoreA = scoredA.igScore;
      } else if (platform === 'youtube_shorts' && scoredA?.ytScore !== undefined) {
        scoreA = scoredA.ytScore;
      } else if (platform === 'youtube_longform' && scoredA?.ytLongFormScore !== undefined) {
        scoreA = scoredA.ytLongFormScore;
      } else if (platform === 'tiktok' && scoredA?.tiktokScore !== undefined) {
        scoreA = scoredA.tiktokScore;
      } else {
        scoreA = scoredA?.finalScore || a.candidate.score || 0;
      }

      if (platform === 'instagram' && scoredB?.igScore !== undefined) {
        scoreB = scoredB.igScore;
      } else if (platform === 'youtube_shorts' && scoredB?.ytScore !== undefined) {
        scoreB = scoredB.ytScore;
      } else if (platform === 'youtube_longform' && scoredB?.ytLongFormScore !== undefined) {
        scoreB = scoredB.ytLongFormScore;
      } else if (platform === 'tiktok' && scoredB?.tiktokScore !== undefined) {
        scoreB = scoredB.tiktokScore;
      } else {
        scoreB = scoredB?.finalScore || b.candidate.score || 0;
      }

      return scoreB - scoreA;
    });

    const rows = uniqueHashtags.map((item, index) => {
      const scored = item.scored;

      if (platform === 'instagram') {
        return [
          index + 1,
          item.hashtag,
          scored?.igScore.toFixed(3) || '0.000',
          scored?.finalScore.toFixed(3) || item.candidate.score.toFixed(3),
          scored?.igMetrics?.mediaCount || 0,
          scored?.igMetrics?.recentPosts24h || 0,
          scored?.igMetrics?.recentPosts7d || 0,
          scored?.igMetrics?.avgEngagement.toFixed(2) || '0.00',
          scored?.igMetrics?.reelsRatio.toFixed(3) || '0.000',
          this.inferNiche(item.candidate.keyword),
          scored?.source || 'unknown'
        ].join(',');
      } else if (platform === 'youtube_shorts') {
        return [
          index + 1,
          item.hashtag,
          scored?.ytScore.toFixed(3) || '0.000',
          scored?.finalScore.toFixed(3) || item.candidate.score.toFixed(3),
          scored?.ytMetrics?.totalShortsResults || 0,
          scored?.ytMetrics?.shortsViewVelocity.toFixed(2) || '0.00',
          scored?.ytMetrics?.uploadFrequency.toFixed(2) || '0.00',
          scored?.ytMetrics?.musicChartMatch.toFixed(3) || '0.000',
          scored?.ytMetrics?.viralSignal?.toFixed(3) || '0.000',
          this.inferNiche(item.candidate.keyword),
          scored?.source || 'unknown'
        ].join(',');
      } else if (platform === 'youtube_longform') {
        return [
          index + 1,
          item.hashtag,
          scored?.ytLongFormScore?.toFixed(3) || '0.000',
          scored?.finalScore.toFixed(3) || item.candidate.score.toFixed(3),
          scored?.ytLongFormMetrics?.totalLongFormResults || 0,
          scored?.ytLongFormMetrics?.searchVolume.toFixed(3) || '0.000',
          scored?.ytLongFormMetrics?.averageWatchTime.toFixed(3) || '0.000',
          scored?.ytLongFormMetrics?.engagementRate.toFixed(3) || '0.000',
          scored?.ytLongFormMetrics?.educationalKeywordMatch.toFixed(3) || '0.000',
          this.inferNiche(item.candidate.keyword),
          scored?.source || 'unknown'
        ].join(',');
      } else if (platform === 'tiktok') {
        return [
          index + 1,
          item.hashtag,
          scored?.tiktokScore?.toFixed(3) || '0.000',
          scored?.finalScore.toFixed(3) || item.candidate.score.toFixed(3),
          scored?.tiktokMetrics?.musicChartMatch.toFixed(3) || '0.000',
          scored?.tiktokMetrics?.creativePatternMatch.toFixed(3) || '0.000',
          scored?.tiktokMetrics?.viralPotential.toFixed(3) || '0.000',
          scored?.tiktokMetrics?.regionalRelevance.toFixed(3) || '0.000',
          this.inferNiche(item.candidate.keyword),
          scored?.source || 'unknown'
        ].join(',');
      } else {
        // Default format (all platforms)
        return [
          index + 1,
          item.hashtag,
          scored?.igScore.toFixed(3) || '0.000',
          scored?.ytScore.toFixed(3) || '0.000',
          scored?.finalScore.toFixed(3) || item.candidate.score.toFixed(3),
          scored?.igMetrics?.mediaCount || 0,
          scored?.igMetrics?.recentPosts24h || 0,
          this.inferNiche(item.candidate.keyword),
          scored?.source || 'unknown'
        ].join(',');
      }
    });

    const content = [headers.join(','), ...rows].join('\n');
    fs.writeFileSync(csvPath, content, 'utf8');
    logger.info(`Exported ${platform || 'all-platform'} CSV to ${csvPath} with ${rows.length} unique hashtags`);
    return csvPath;
  }

  exportJSON(llmOutput: LLMOutputDTO, metadata: ExportMetadata, filename?: string): string {
    return this.exportJSONForPlatform(llmOutput, metadata, undefined, filename);
  }

  exportJSONForPlatform(
    llmOutput: LLMOutputDTO,
    metadata: ExportMetadata,
    platform?: Platform,
    filename?: string,
    hashtagCandidates?: HashtagCandidate[],
    scoredCandidates?: ScoredCandidate[]
  ): string {
    const jsonPath = filename || this.getOutputPath('json', platform);

    // Filter hashtags by platform if specified
    const filteredLLMOutput = platform && hashtagCandidates && scoredCandidates
      ? this.filterLLMOutputByPlatform(llmOutput, platform, hashtagCandidates, scoredCandidates)
      : llmOutput;

    const output: FinalOutput = {
      metadata: {
        ...metadata,
        platform: platform || 'all'
      },
      hashtags: this.buildHashtagList(filteredLLMOutput),
      clusters: this.buildClusters(filteredLLMOutput)
    };

    fs.writeFileSync(jsonPath, JSON.stringify(output, null, 2), 'utf8');
    logger.info(`Exported ${platform || 'all-platform'} JSON to ${jsonPath}`);
    return jsonPath;
  }

  exportMetadataReport(metadata: ExportMetadata, filename?: string): string {
    return this.exportMetadataReportForPlatform(metadata, undefined, filename);
  }

  exportMetadataReportForPlatform(metadata: ExportMetadata, platform?: Platform, filename?: string): string {
    const jsonPath = filename || this.getOutputPath('metadata.json', platform);
    const platformMetadata = {
      ...metadata,
      platform: platform || 'all'
    };
    fs.writeFileSync(jsonPath, JSON.stringify(platformMetadata, null, 2), 'utf8');
    logger.info(`Exported ${platform || 'all-platform'} metadata report to ${jsonPath}`);
    return jsonPath;
  }

  private buildHashtagList(llmOutput: LLMOutputDTO): FinalOutput['hashtags'] {
    const hashtags: FinalOutput['hashtags'] = [];
    let rank = 1;

    for (const niche of llmOutput.niches) {
      for (const item of niche.hashtags) {
        hashtags.push({
          hashtag: item.tag,
          cluster: niche.niche,
          finalRank: rank++,
          instagramReady: true,
          competitionEstimate: this.estimateCompetition(item.score),
          reason: item.reason
        });
      }
    }

    return hashtags;
  }

  private buildClusters(llmOutput: LLMOutputDTO): Record<string, string[]> {
    const clusters: Record<string, string[]> = {};

    for (const niche of llmOutput.niches) {
      clusters[niche.niche.toLowerCase().replace(/\s+/g, '')] = niche.hashtags.map(h => h.tag);
    }

    return clusters;
  }

  private inferNiche(keyword: string): string {
    const lower = keyword.toLowerCase();
    if (lower.includes('budget') || lower.includes('finance') || lower.includes('economy')) {
      return 'Finance';
    }
    if (lower.includes('tech') || lower.includes('ai') || lower.includes('software')) {
      return 'Technology';
    }
    if (lower.includes('movie') || lower.includes('music') || lower.includes('entertainment')) {
      return 'Entertainment';
    }
    if (lower.includes('fashion') || lower.includes('beauty')) {
      return 'Fashion';
    }
    if (lower.includes('fitness') || lower.includes('health')) {
      return 'Fitness';
    }
    if (lower.includes('food') || lower.includes('cooking')) {
      return 'Food';
    }
    if (lower.includes('travel')) {
      return 'Travel';
    }
    return 'General';
  }

  private estimateCompetition(score: number): string {
    if (score >= 0.8) return 'high';
    if (score >= 0.5) return 'medium';
    return 'low';
  }

  private filterByPlatform(
    hashtagCandidates: HashtagCandidate[],
    scoredCandidates: ScoredCandidate[],
    platform: Platform
  ): { hashtagCandidates: HashtagCandidate[]; scoredCandidates: ScoredCandidate[] } {
    // Create a map of normalized keywords to scored candidates
    const candidateMap = new Map<string, ScoredCandidate>();
    for (const candidate of scoredCandidates) {
      candidateMap.set(candidate.normalizedKeyword.toLowerCase(), candidate);
    }

    // Filter scored candidates by platform validation
    const filteredScoredCandidates = scoredCandidates.filter(candidate => {
      if (platform === 'instagram') {
        return candidate.igMetrics !== undefined && candidate.igMetrics !== null;
      } else if (platform === 'youtube_shorts') {
        return candidate.ytMetrics !== undefined && candidate.ytMetrics !== null;
      } else if (platform === 'youtube_longform') {
        return candidate.ytLongFormMetrics !== undefined && candidate.ytLongFormMetrics !== null;
      } else if (platform === 'tiktok') {
        return candidate.tiktokMetrics !== undefined && candidate.tiktokMetrics !== null;
      }
      return true;
    });

    // Get keywords that have platform validation
    const validKeywords = new Set(
      filteredScoredCandidates.map(c => c.normalizedKeyword.toLowerCase())
    );

    // Filter hashtag candidates to only include those with platform validation
    const filteredHashtagCandidates = hashtagCandidates.filter(candidate => {
      return validKeywords.has(candidate.keyword.toLowerCase());
    });

    return {
      hashtagCandidates: filteredHashtagCandidates,
      scoredCandidates: filteredScoredCandidates
    };
  }

  private filterLLMOutputByPlatform(
    llmOutput: LLMOutputDTO,
    platform: Platform,
    hashtagCandidates: HashtagCandidate[],
    scoredCandidates: ScoredCandidate[]
  ): LLMOutputDTO {
    // Create a map of hashtag -> platform validation status
    const hashtagToKeyword = new Map<string, string>();
    for (const candidate of hashtagCandidates) {
      const normalizedHashtag = candidate.hashtag.toLowerCase().replace('#', '');
      hashtagToKeyword.set(normalizedHashtag, candidate.keyword.toLowerCase());
    }

    // Create a set of keywords that have platform validation
    const validKeywords = new Set<string>();
    for (const scored of scoredCandidates) {
      let isValid = false;
      if (platform === 'instagram') {
        isValid = scored.igMetrics !== undefined && scored.igMetrics !== null;
      } else if (platform === 'youtube_shorts') {
        isValid = scored.ytMetrics !== undefined && scored.ytMetrics !== null;
      } else if (platform === 'youtube_longform') {
        isValid = scored.ytLongFormMetrics !== undefined && scored.ytLongFormMetrics !== null;
      } else if (platform === 'tiktok') {
        isValid = scored.tiktokMetrics !== undefined && scored.tiktokMetrics !== null;
      }

      if (isValid) {
        validKeywords.add(scored.normalizedKeyword.toLowerCase());
      }
    }

    // Filter LLM output hashtags by checking if their source keyword has platform validation
    const filteredNiches = llmOutput.niches.map(niche => {
      const filteredHashtags = niche.hashtags.filter(hashtagRefinement => {
        const hashtagWithoutHash = hashtagRefinement.tag.toLowerCase().replace('#', '');
        const sourceKeyword = hashtagToKeyword.get(hashtagWithoutHash);

        if (sourceKeyword) {
          return validKeywords.has(sourceKeyword);
        }

        // If we can't find the keyword, check if any keyword with similar hashtag is valid
        // This handles cases where LLM refined the hashtag slightly
        for (const [hashtag, keyword] of hashtagToKeyword.entries()) {
          if (hashtag.includes(hashtagWithoutHash) || hashtagWithoutHash.includes(hashtag)) {
            if (validKeywords.has(keyword)) {
              return true;
            }
          }
        }

        // If no match found, exclude it for platform-specific exports
        return false;
      });

      return {
        ...niche,
        hashtags: filteredHashtags
      };
    }).filter(niche => niche.hashtags.length > 0); // Remove empty niches

    return {
      niches: filteredNiches
    };
  }

  private getOutputPath(extension: string, platform?: Platform): string {
    const timestamp = new Date().toISOString().replace(/:/g, '-').replace(/\..+/, '');
    const platformSuffix = platform ? `-${platform}` : '';
    const filename = `trends${platformSuffix}-${timestamp}.${extension}`;
    return path.join(this.outputDir, filename);
  }
}
