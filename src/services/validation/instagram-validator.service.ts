import axios from 'axios';
import * as cheerio from 'cheerio';
import { NormalizedCandidate, InstagramMetrics } from '../../dto/trend-candidate.dto';
import { config } from '../../config';
import { retry } from '../../utils/retry.util';
import { logger } from '../../utils/logger';
import { Cache } from '../../utils/cache';

export class InstagramValidatorService {
  private cache: Cache<InstagramMetrics | null>;
  private rateLimitTracker: { count: number; resetAt: number };

  constructor() {
    this.cache = new Cache<InstagramMetrics | null>(config.cache.ttlHours);
    this.rateLimitTracker = { count: 0, resetAt: Date.now() + 3600000 };
  }

  async validate(candidate: NormalizedCandidate): Promise<InstagramMetrics | null> {
    const hashtag = this.keywordToHashtag(candidate.normalizedKeyword);
    const cacheKey = `ig:${hashtag}`;

    const cached = this.cache.get(cacheKey);
    if (cached !== null) {
      return cached;
    }

    if (!this.checkRateLimit()) {
      logger.warn('Instagram rate limit reached, skipping validation');
      return null;
    }

    try {
      const metrics = await retry(
        async () => this.fetchHashtagMetrics(hashtag),
        { maxRetries: 2, delayMs: 2000 }
      );

      this.cache.set(cacheKey, metrics);
      this.rateLimitTracker.count++;
      return metrics;
    } catch (error) {
      logger.warn(`Failed to validate Instagram hashtag ${hashtag}:`, error);
      this.cache.set(cacheKey, null);
      return null;
    }
  }

  private async fetchHashtagMetrics(hashtag: string): Promise<InstagramMetrics | null> {
    try {
      const tagName = hashtag.replace('#', '');
      const url = `https://www.instagram.com/explore/tags/${tagName}/`;

      const html = await axios.get(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.5',
          'Accept-Encoding': 'gzip, deflate, br',
          'Connection': 'keep-alive',
          'Upgrade-Insecure-Requests': '1'
        },
        timeout: 10000
      });

      const $ = cheerio.load(html.data);

      let mediaCount = 0;
      let recentPosts24h = 0;
      let recentPosts7d = 0;
      let totalEngagement = 0;
      let videoCount = 0;
      let totalPosts = 0;

      const scriptTags = $('script').toArray();
      for (const script of scriptTags) {
        const content = $(script).html() || '';
        if (content.includes('edge_hashtag_to_media') || content.includes('hashtag')) {
          try {
            const jsonMatch = content.match(/window\._sharedData\s*=\s*({.+?});/);
            if (jsonMatch) {
              const data = JSON.parse(jsonMatch[1]);
              const hashtagData = data?.entry_data?.TagPage?.[0]?.graphql?.hashtag;

              if (hashtagData) {
                mediaCount = hashtagData.edge_hashtag_to_media?.count || 0;
                const mediaEdges = hashtagData.edge_hashtag_to_media?.edges || [];
                totalPosts = mediaEdges.length;

                const now = Date.now();
                const oneDayAgo = now - 24 * 60 * 60 * 1000;
                const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;

                for (const edge of mediaEdges.slice(0, 20)) {
                  const node = edge.node;
                  const timestamp = node.taken_at_timestamp ? node.taken_at_timestamp * 1000 : 0;

                  if (timestamp > oneDayAgo) {
                    recentPosts24h++;
                  }
                  if (timestamp > sevenDaysAgo) {
                    recentPosts7d++;
                  }

                  const likes = node.edge_liked_by?.count || 0;
                  const comments = node.edge_media_to_comment?.count || 0;
                  totalEngagement += likes + comments;

                  if (node.is_video) {
                    videoCount++;
                  }
                }
              }
              break;
            }
          } catch (e) {
            logger.debug(`Failed to parse Instagram JSON for ${hashtag}`);
          }
        }
      }

      if (mediaCount === 0 && totalPosts === 0) {
        return null;
      }

      const avgEngagement = totalPosts > 0 ? totalEngagement / totalPosts : 0;
      const reelsRatio = totalPosts > 0 ? videoCount / totalPosts : 0;
      const recentPostRate = recentPosts24h / 24;
      const growthIndicator = recentPosts7d > 0 ? recentPosts24h / (recentPosts7d / 7) : 0;

      return {
        hashtagId: tagName,
        mediaCount: mediaCount || totalPosts,
        recentPosts24h,
        recentPosts7d,
        avgEngagement,
        reelsRatio,
        growthIndicator: Math.min(growthIndicator, 2)
      };
    } catch (error) {
      logger.error(`Error fetching Instagram metrics for ${hashtag}:`, error);
      return null;
    }
  }

  private keywordToHashtag(keyword: string): string {
    return '#' + keyword.replace(/\s+/g, '').replace(/[^\w]/g, '');
  }

  private checkRateLimit(): boolean {
    const now = Date.now();
    if (now > this.rateLimitTracker.resetAt) {
      this.rateLimitTracker = { count: 0, resetAt: now + 3600000 };
    }
    return this.rateLimitTracker.count < config.instagram.rateLimitPerHour;
  }
}
