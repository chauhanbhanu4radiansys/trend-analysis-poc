import axios from 'axios';
import * as cheerio from 'cheerio';
import { NormalizedCandidate, YouTubeMetrics } from '../../dto/trend-candidate.dto';
import { config } from '../../config';
import { retry } from '../../utils/retry.util';
import { logger } from '../../utils/logger';
import { Cache } from '../../utils/cache';

export class YouTubeValidatorService {
  private cache: Cache<YouTubeMetrics | null>;
  private rateLimitTracker: { count: number; resetAt: number };

  constructor() {
    this.cache = new Cache<YouTubeMetrics | null>(config.cache.ttlHours);
    this.rateLimitTracker = { count: 0, resetAt: Date.now() + 24 * 3600000 };
  }

  async validate(candidate: NormalizedCandidate): Promise<YouTubeMetrics | null> {
    const keyword = candidate.normalizedKeyword;
    const cacheKey = `yt:${keyword}`;

    const cached = this.cache.get(cacheKey);
    if (cached !== null) {
      return cached;
    }

    if (!this.checkRateLimit()) {
      logger.warn('YouTube rate limit reached, skipping validation');
      return null;
    }

    try {
      const [autocomplete, shortsData, musicChartMatch] = await Promise.all([
        this.fetchAutocompleteSuggestions(keyword),
        this.fetchShortsDataFromHTML(keyword),
        this.fetchMusicChartMatch(keyword)
      ]);

      const metrics: YouTubeMetrics = {
        autocompleteSuggestions: autocomplete,
        shortsViewVelocity: shortsData.viewVelocity,
        uploadFrequency: shortsData.uploadFrequency,
        musicChartMatch: musicChartMatch,
        totalShortsResults: shortsData.totalResults,
        viralSignal: shortsData.viralSignal,
        commentVelocity: shortsData.commentVelocity,
        creatorDiversity: shortsData.creatorDiversity
      };

      this.cache.set(cacheKey, metrics);
      this.rateLimitTracker.count++;
      return metrics;
    } catch (error) {
      logger.warn(`Failed to validate YouTube keyword ${keyword}:`, error);
      this.cache.set(cacheKey, null);
      return null;
    }
  }

  private async fetchAutocompleteSuggestions(keyword: string): Promise<number> {
    try {
      const url = `https://suggestqueries.google.com/complete/search`;
      const response = await axios.get(url, {
        params: {
          client: 'youtube',
          ds: 'yt',
          q: keyword
        },
        timeout: 5000,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
      });

      const suggestions = response.data?.[1] || [];
      return suggestions.length;
    } catch (error) {
      logger.warn(`Failed to fetch autocomplete for ${keyword}:`, error);
      return 0;
    }
  }

  private async fetchShortsDataFromHTML(keyword: string): Promise<{
    viewVelocity: number;
    uploadFrequency: number;
    totalResults: number;
    viralSignal: number;
    commentVelocity: number;
    creatorDiversity: number;
  }> {
    try {
      const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(keyword)}&sp=EgIYAw%3D%3D`;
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
      let recentUploads = 0;
      const creators = new Set<string>();
      let commentCount = 0;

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

                // Track creator diversity
                const channelId = video.channelId || video.ownerText?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId;
                if (channelId) {
                  creators.add(channelId);
                }

                // Estimate comment count (if available)
                const commentText = video.commentCount?.simpleText || '0';
                commentCount += this.parseViewCount(commentText);

                const publishedText = video.publishedTimeText?.simpleText || '';
                if (publishedText.includes('hour') ||
                  (publishedText.includes('day') && parseInt(publishedText.match(/\d+/)?.[0] || '0') <= 1) ||
                  publishedText.includes('minute')) {
                  recentUploads++;
                }
              }
              break;
            } catch (e) {
              logger.debug('Failed to parse YouTube initial data');
            }
          }
        }
      }

      const viewVelocity = videoData.length > 0 ? Math.min((totalViews / videoData.length) / 10000, 1) : 0;
      const uploadFrequency = Math.min(recentUploads / 10, 1);

      // Calculate viral signal (view-to-like ratio)
      const viralSignal = totalViews > 0 && totalLikes > 0
        ? Math.min((totalLikes / totalViews) * 100, 1)
        : 0;

      // Calculate comment velocity (comments per video)
      const commentVelocity = videoData.length > 0
        ? Math.min(commentCount / videoData.length / 1000, 1)
        : 0;

      // Creator diversity (normalized)
      const creatorDiversity = Math.min(creators.size / 10, 1);

      return {
        viewVelocity,
        uploadFrequency,
        totalResults: videoData.length,
        viralSignal,
        commentVelocity,
        creatorDiversity
      };
    } catch (error) {
      logger.warn(`Failed to fetch YouTube HTML for ${keyword}:`, error);
      return {
        viewVelocity: 0,
        uploadFrequency: 0,
        totalResults: 0,
        viralSignal: 0,
        commentVelocity: 0,
        creatorDiversity: 0
      };
    }
  }

  private async fetchMusicChartMatch(keyword: string): Promise<number> {
    try {
      // Try to fetch YouTube Music Charts (India region)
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

      // Check if keyword appears in chart (simple text matching)
      if (chartText.includes(keywordLower)) {
        return 1.0;
      }

      // Check for partial matches
      const keywordWords = keywordLower.split(' ');
      let matchCount = 0;
      for (const word of keywordWords) {
        if (word.length > 3 && chartText.includes(word)) {
          matchCount++;
        }
      }

      return Math.min(matchCount / keywordWords.length, 1);
    } catch (error) {
      // Music chart is optional, return 0 if unavailable
      logger.debug(`Music chart fetch failed for ${keyword} (optional feature)`);
      return 0;
    }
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
