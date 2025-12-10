import axios from 'axios';
import * as cheerio from 'cheerio';
import { NormalizedCandidate, TikTokMetrics, YouTubeMetrics } from '../../dto/trend-candidate.dto';
import { YouTubeValidatorService } from './youtube-validator.service';
import { logger } from '../../utils/logger';

export class TikTokValidatorService {
  private youtubeValidator: YouTubeValidatorService;

  constructor() {
    this.youtubeValidator = new YouTubeValidatorService();
  }

  async validate(candidate: NormalizedCandidate, ytMetrics?: YouTubeMetrics | null): Promise<TikTokMetrics | null> {
    const keyword = candidate.normalizedKeyword;

    try {
      // Use YouTube Shorts data as proxy
      // If ytMetrics is provided, reuse it to avoid duplicate requests
      let metrics = ytMetrics;
      if (!metrics) {
        metrics = await this.youtubeValidator.validate(candidate);
      }

      if (!metrics) {
        return null;
      }

      // Apply TikTok-specific adjustments
      const musicChartMatch = await this.fetchMusicChartMatch(keyword);
      const creativePatternMatch = this.detectCreativePatterns(keyword);
      const hashtagFormatScore = this.validateTikTokHashtagFormat(keyword);
      const viralPotential = this.calculateViralPotential(metrics);
      const regionalRelevance = this.calculateRegionalRelevance(keyword);

      const tiktokMetrics: TikTokMetrics = {
        shortsViewVelocity: metrics.shortsViewVelocity,
        uploadFrequency: metrics.uploadFrequency,
        musicChartMatch: musicChartMatch,
        creativePatternMatch: creativePatternMatch,
        hashtagFormatScore: hashtagFormatScore,
        viralPotential: viralPotential,
        regionalRelevance: regionalRelevance
      };

      return tiktokMetrics;
    } catch (error) {
      logger.warn(`Failed to validate TikTok keyword ${keyword}:`, error);
      return null;
    }
  }

  private async fetchMusicChartMatch(keyword: string): Promise<number> {
    try {
      // Use YouTube Music Charts as proxy for TikTok music trends
      const url = 'https://charts.youtube.com/charts/TopSongs/in';
      const response = await axios.get(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Accept': 'text/html,application/xhtml+xml'
        },
        timeout: 5000
      });

      const $ = cheerio.load(response.data);
      const chartText = $.text().toLowerCase();
      const keywordLower = keyword.toLowerCase();

      // Check if keyword appears in chart
      if (chartText.includes(keywordLower)) {
        return 1.0;
      }

      // Check for partial matches (TikTok is more music-driven, so higher weight)
      const keywordWords = keywordLower.split(' ');
      let matchCount = 0;
      for (const word of keywordWords) {
        if (word.length > 3 && chartText.includes(word)) {
          matchCount++;
        }
      }

      // Higher weight for TikTok (music is more important)
      return Math.min(matchCount / Math.max(keywordWords.length, 1), 1);
    } catch (error) {
      logger.debug(`Music chart fetch failed for ${keyword} (optional feature)`);
      return 0;
    }
  }

  private detectCreativePatterns(keyword: string): number {
    const lower = keyword.toLowerCase();
    const creativePatterns = [
      'challenge', 'dance', 'trend', 'viral', 'meme', 'comedy',
      'funny', 'prank', 'skit', 'duet', 'transition', 'pov',
      'fyp', 'foryou', 'foryoupage'
    ];

    for (const pattern of creativePatterns) {
      if (lower.includes(pattern)) {
        return 1.0;
      }
    }

    // Check for creative indicators
    if (lower.includes('tok') || lower.includes('vibe') || lower.includes('hack')) {
      return 0.7;
    }

    return 0;
  }

  private validateTikTokHashtagFormat(keyword: string): number {
    // TikTok hashtags are typically short, creative, and meme-friendly
    const normalized = keyword.toLowerCase().replace(/\s+/g, '');

    // Check length (TikTok prefers shorter hashtags)
    if (normalized.length > 20) {
      return 0.3;
    }
    if (normalized.length <= 15) {
      return 1.0;
    }
    if (normalized.length <= 18) {
      return 0.8;
    }

    // Check for TikTok-style patterns
    if (normalized.includes('tok') || normalized.includes('vibe')) {
      return 1.0;
    }

    // Check for creative spellings or abbreviations
    const creativeIndicators = ['vibes', 'trend', 'challenge', 'dance'];
    for (const indicator of creativeIndicators) {
      if (normalized.includes(indicator)) {
        return 0.9;
      }
    }

    return 0.7; // Default score for valid format
  }

  private calculateViralPotential(ytMetrics: YouTubeMetrics): number {
    // Combine multiple signals to estimate viral potential
    let score = 0;

    // View velocity (high views = viral potential)
    score += ytMetrics.shortsViewVelocity * 0.4;

    // Upload frequency (many creators = trending)
    score += ytMetrics.uploadFrequency * 0.3;

    // Viral signal (view-to-like ratio)
    if (ytMetrics.viralSignal) {
      score += ytMetrics.viralSignal * 0.2;
    }

    // Comment velocity (engagement)
    if (ytMetrics.commentVelocity) {
      score += ytMetrics.commentVelocity * 0.1;
    }

    return Math.min(score, 1.0);
  }

  private calculateRegionalRelevance(keyword: string): number {
    const lower = keyword.toLowerCase();

    // India-specific terms
    const indiaTerms = ['india', 'indian', 'desi', 'bharat', 'hindi', 'bollywood'];
    for (const term of indiaTerms) {
      if (lower.includes(term)) {
        return 1.0;
      }
    }

    // Regional indicators
    const regionalIndicators = ['mumbai', 'delhi', 'bangalore', 'pune', 'hyderabad'];
    for (const indicator of regionalIndicators) {
      if (lower.includes(indicator)) {
        return 0.8;
      }
    }

    return 0.5; // Default relevance
  }
}
