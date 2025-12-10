import axios from 'axios';
import { XMLParser } from 'fast-xml-parser';
import { TrendCandidate } from '../../dto/trend-candidate.dto';
import { config } from '../../config';
import { retry } from '../../utils/retry.util';
import { logger } from '../../utils/logger';

export class RedditService {
  private parser: XMLParser;

  constructor() {
    this.parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '@_'
    });
  }

  async fetchTrends(): Promise<TrendCandidate[]> {
    const candidates: TrendCandidate[] = [];

    try {
      for (const subreddit of config.sources.reddit.subreddits) {
        try {
          const url = `https://www.reddit.com/r/${subreddit}/.rss`;
          const posts = await retry(
            async () => {
              const response = await axios.get(url, {
                timeout: 10000,
                headers: {
                  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
                }
              });
              return this.parseRSS(response.data);
            },
            { maxRetries: 3, delayMs: 1000 }
          );

          for (const post of posts) {
            if (post.score && post.score > 100) {
              candidates.push({
                keyword: post.title,
                source: `reddit-${subreddit}`,
                timestamp: new Date(),
                metadata: {
                  title: post.title,
                  description: post.description,
                  score: post.score,
                  url: post.link
                }
              });
            }
          }
        } catch (error) {
          logger.warn(`Failed to fetch Reddit r/${subreddit}:`, error);
        }
      }
    } catch (error) {
      logger.error('Reddit collection failed:', error);
    }

    logger.info(`Collected ${candidates.length} candidates from Reddit`);
    return candidates;
  }

  private parseRSS(xml: string): Array<{ title: string; description: string; link: string; score: number }> {
    try {
      const result = this.parser.parse(xml);
      const entries = result.feed?.entry || [];

      return entries.map((entry: any) => {
        const scoreText = entry['reddit:score']?.['#text'] || '0';
        return {
          title: entry.title || '',
          description: entry.content?.['#text'] || '',
          link: entry.link?.['@_href'] || '',
          score: parseInt(scoreText, 10)
        };
      });
    } catch (error) {
      logger.error('Failed to parse Reddit RSS:', error);
      return [];
    }
  }
}
