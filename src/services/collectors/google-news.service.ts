import axios from 'axios';
import { XMLParser } from 'fast-xml-parser';
import { TrendCandidate } from '../../dto/trend-candidate.dto';
import { config } from '../../config';
import { retry } from '../../utils/retry.util';
import { logger } from '../../utils/logger';

export class GoogleNewsService {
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
      for (const category of config.sources.googleNews.categories) {
        try {
          const url = this.buildNewsUrl(category);
          const articles = await retry(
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

          for (const article of articles) {
            candidates.push({
              keyword: article.title,
              source: `google-news-${category.toLowerCase().replace(/\s+/g, '-')}`,
              timestamp: new Date(),
              metadata: {
                title: article.title,
                description: article.description,
                url: article.link
              }
            });
          }
        } catch (error) {
          logger.warn(`Failed to fetch Google News for ${category}:`, error);
        }
      }
    } catch (error) {
      logger.error('Google News collection failed:', error);
    }

    logger.info(`Collected ${candidates.length} candidates from Google News`);
    return candidates;
  }

  private buildNewsUrl(category: string): string {
    const categoryMap: Record<string, string> = {
      'Top Stories': '',
      'World': 'world',
      'India': 'nation',
      'Entertainment': 'entertainment',
      'Technology': 'technology',
      'Business': 'business'
    };

    const categoryParam = categoryMap[category] || '';
    if (categoryParam) {
      return `${config.sources.googleNews.rssEndpoint}/headlines/section/${categoryParam}`;
    }
    return config.sources.googleNews.rssEndpoint;
  }

  private parseRSS(xml: string): Array<{ title: string; description: string; link: string }> {
    try {
      const result = this.parser.parse(xml);
      let items = result.rss?.channel?.item || result.feed?.entry || [];

      if (!Array.isArray(items)) {
        items = items ? [items] : [];
      }

      return items.map((item: any) => ({
        title: item.title || item.title?.['#text'] || '',
        description: item.description || item.description?.['#text'] || item['content:encoded'] || item.summary || '',
        link: item.link || item.link?.['@_href'] || item.id || ''
      }));
    } catch (error) {
      logger.error('Failed to parse Google News RSS:', error);
      return [];
    }
  }
}
