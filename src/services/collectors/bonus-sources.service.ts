import axios from 'axios';
import { XMLParser } from 'fast-xml-parser';
import { TrendCandidate } from '../../dto/trend-candidate.dto';
import { config } from '../../config';
import { retry } from '../../utils/retry.util';
import { logger } from '../../utils/logger';

export class BonusSourcesService {
  private parser: XMLParser;

  constructor() {
    this.parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '@_'
    });
  }

  async fetchTrends(): Promise<TrendCandidate[]> {
    const candidates: TrendCandidate[] = [];
    const sources = [
      { name: 'nytimes', url: config.sources.bonusSources.nytimes },
      { name: 'bbc', url: config.sources.bonusSources.bbc },
      { name: 'techcrunch', url: config.sources.bonusSources.techcrunch },
      { name: 'variety', url: config.sources.bonusSources.variety },
      { name: 'hollywoodreporter', url: config.sources.bonusSources.hollywoodreporter },
      { name: 'deadline', url: config.sources.bonusSources.deadline },
      { name: 'verge', url: config.sources.bonusSources.verge },
      { name: 'arstechnica', url: config.sources.bonusSources.arstechnica }
    ].filter(source => source.url && source.url.length > 0); // Filter out empty URLs

    for (const source of sources) {
      try {
        const articles = await retry(
          async () => {
            const response = await axios.get(source.url, {
              timeout: 10000,
              headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
              }
            });
            return this.parseRSS(response.data);
          },
          { maxRetries: 2, delayMs: 1000 }
        );

        for (const article of articles) {
          candidates.push({
            keyword: article.title,
            source: source.name,
            timestamp: new Date(),
            metadata: {
              title: article.title,
              description: article.description,
              url: article.link
            }
          });
        }
      } catch (error) {
        logger.warn(`Failed to fetch ${source.name}:`, error);
      }
    }

    logger.info(`Collected ${candidates.length} candidates from bonus sources`);
    return candidates;
  }

  private parseRSS(xml: string): Array<{ title: string; description: string; link: string }> {
    try {
      const result = this.parser.parse(xml);
      const items = result.rss?.channel?.item || [];

      return items.map((item: any) => ({
        title: item.title || '',
        description: item.description || item['content:encoded'] || '',
        link: item.link || item.guid?.['#text'] || ''
      }));
    } catch (error) {
      logger.error('Failed to parse RSS:', error);
      return [];
    }
  }
}
