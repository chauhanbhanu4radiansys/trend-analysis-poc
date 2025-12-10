import axios from 'axios';
import * as cheerio from 'cheerio';
import { NormalizedCandidate, YouTubeLongFormMetrics } from '../../dto/trend-candidate.dto';
import { config } from '../../config';
import { retry } from '../../utils/retry.util';
import { logger } from '../../utils/logger';
import { Cache } from '../../utils/cache';

export class YouTubeLongFormValidatorService {
  private cache: Cache<YouTubeLongFormMetrics | null>;
  private rateLimitTracker: { count: number; resetAt: number };

  constructor() {
    this.cache = new Cache<YouTubeLongFormMetrics | null>(config.cache.ttlHours);
    this.rateLimitTracker = { count: 0, resetAt: Date.now() + 24 * 3600000 };
  }

  async validate(candidate: NormalizedCandidate): Promise<YouTubeLongFormMetrics | null> {
    const keyword = candidate.normalizedKeyword;
    const cacheKey = `yt-longform:${keyword}`;

    const cached = this.cache.get(cacheKey);
    if (cached !== null) {
      return cached;
    }

    if (!this.checkRateLimit()) {
      logger.warn('YouTube Long Form rate limit reached, skipping validation');
      return null;
    }

    try {
      const longFormData = await retry(
        async () => this.fetchLongFormData(keyword),
        { maxRetries: 2, delayMs: 2000 }
      );

      this.cache.set(cacheKey, longFormData);
      this.rateLimitTracker.count++;
      return longFormData;
    } catch (error) {
      logger.warn(`Failed to validate YouTube Long Form keyword ${keyword}:`, error);
      this.cache.set(cacheKey, null);
      return null;
    }
  }

  private async fetchLongFormData(keyword: string): Promise<YouTubeLongFormMetrics | null> {
    try {
      // Filter for long-form videos (longer than 20 minutes)
      const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(keyword)}&sp=EgIQAQ%3D%3D`;
      const response = await axios.get(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.5'
        },
        timeout: 10000
      });

      const $ = cheerio.load(response.data);
      const scriptTags = $('script').toArray();

      let videoData: any[] = [];
      let totalViews = 0;
      let totalLikes = 0;
      let totalComments = 0;
      let recentUploads = 0;
      let watchTimeSum = 0;

      for (const script of scriptTags) {
        const content = $(script).html() || '';
        if (content.includes('var ytInitialData') || content.includes('ytInitialData')) {
          const match = content.match(/var ytInitialData\s*=\s*({.+?});/s) ||
            content.match(/ytInitialData\s*=\s*({.+?});/s);
          if (match) {
            try {
              const data = JSON.parse(match[1]);
              const contents = data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents?.[0]?.itemSectionRenderer?.contents || [];
              videoData = contents
                .filter((item: any) => item.videoRenderer)
                .map((item: any) => item.videoRenderer)
                .slice(0, 20);

              const now = Date.now();
              const oneDayAgo = now - 24 * 60 * 60 * 1000;

              for (const video of videoData) {
                const viewCountText = video.viewCountText?.simpleText || video.viewCountText?.runs?.[0]?.text || '0';
                const views = this.parseViewCount(viewCountText);
                totalViews += views;

                const likesText = video.likeCount?.simpleText || '0';
                const likes = this.parseViewCount(likesText);
                totalLikes += likes;

                // Estimate watch time (assume 50% average for long-form)
                watchTimeSum += views * 0.5;

                const publishedText = video.publishedTimeText?.simpleText || '';
                if (publishedText.includes('hour') ||
                  (publishedText.includes('day') && parseInt(publishedText.match(/\d+/)?.[0] || '0') <= 7) ||
                  publishedText.includes('minute')) {
                  recentUploads++;
                }
              }
              break;
            } catch (e) {
              logger.debug('Failed to parse YouTube Long Form initial data');
            }
          }
        }
      }

      const totalLongFormResults = videoData.length;
      const averageWatchTime = videoData.length > 0 ? Math.min(watchTimeSum / videoData.length / 1000000, 1) : 0;
      const engagementRate = totalViews > 0 ? Math.min((totalLikes + totalComments) / totalViews, 1) : 0;
      const educationalKeywordMatch = this.detectEducationalKeywords(keyword);
      const uploadFrequency = Math.min(recentUploads / 10, 1);
      const searchVolume = Math.min(totalLongFormResults / 50, 1); // Normalize based on result count
      const subscriberGrowthSignal = 0.5; // Placeholder - would need channel data

      return {
        totalLongFormResults,
        averageWatchTime,
        searchVolume,
        engagementRate,
        educationalKeywordMatch,
        uploadFrequency,
        subscriberGrowthSignal
      };
    } catch (error) {
      logger.warn(`Failed to fetch YouTube Long Form data for ${keyword}:`, error);
      return null;
    }
  }

  private detectEducationalKeywords(keyword: string): number {
    const lower = keyword.toLowerCase();
    const educationalPatterns = [
      'how to', 'tutorial', 'guide', 'explained', 'learn', 'course',
      'lesson', 'tips', 'tricks', 'walkthrough', 'overview', 'introduction'
    ];

    for (const pattern of educationalPatterns) {
      if (lower.includes(pattern)) {
        return 1.0;
      }
    }

    // Partial match
    if (lower.includes('how') || lower.includes('what') || lower.includes('why')) {
      return 0.5;
    }

    return 0;
  }

  private parseViewCount(viewText: string): number {
    const clean = viewText.replace(/[^\d.KMB]/g, '').toUpperCase();
    if (clean.includes('K')) {
      return parseFloat(clean) * 1000;
    } else if (clean.includes('M')) {
      return parseFloat(clean) * 1000000;
    } else if (clean.includes('B')) {
      return parseFloat(clean) * 1000000000;
    }
    return parseFloat(clean) || 0;
  }

  private checkRateLimit(): boolean {
    const now = Date.now();
    if (now > this.rateLimitTracker.resetAt) {
      this.rateLimitTracker = { count: 0, resetAt: now + 24 * 3600000 };
    }
    return this.rateLimitTracker.count < config.youtube.rateLimitPerDay;
  }
}
