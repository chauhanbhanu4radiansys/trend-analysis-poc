import { TrendCandidate, NormalizedCandidate } from '../dto/trend-candidate.dto';
import { stopwords } from '../config';
import { logger } from '../utils/logger';

export class NormalizerService {
    normalize(candidates: TrendCandidate[]): NormalizedCandidate[] {
        logger.info(`Normalizing ${candidates.length} candidates`);

        const normalizedMap = new Map<string, NormalizedCandidate>();
        const keywordFrequency = new Map<string, number>();

        for (const candidate of candidates) {
            const normalized = this.normalizeKeyword(candidate.keyword);
            const variants = this.generateVariants(normalized);

            for (const variant of variants) {
                const key = variant.toLowerCase();
                keywordFrequency.set(key, (keywordFrequency.get(key) || 0) + 1);

                if (!normalizedMap.has(key)) {
                    normalizedMap.set(key, {
                        ...candidate,
                        normalizedKeyword: variant,
                        frequency: 0,
                        variants: [],
                        firstSeen: candidate.timestamp
                    });
                } else {
                    const existing = normalizedMap.get(key)!;
                    if (candidate.timestamp < existing.firstSeen) {
                        existing.firstSeen = candidate.timestamp;
                    }
                }
            }
        }

        const normalized: NormalizedCandidate[] = [];
        for (const [key, candidate] of normalizedMap.entries()) {
            candidate.frequency = keywordFrequency.get(key) || 1;
            candidate.variants = this.generateVariants(candidate.normalizedKeyword);
            normalized.push(candidate);
        }

        logger.info(`Normalized to ${normalized.length} unique candidates`);
        return normalized;
    }

    private normalizeKeyword(keyword: string): string {
        let normalized = keyword.toLowerCase();

        normalized = normalized.replace(/[^\w\s#]/g, ' ');
        normalized = normalized.replace(/\s+/g, ' ').trim();

        const words = normalized.split(' ');
        const filtered = words.filter(word =>
            word.length > 0 &&
            !stopwords.includes(word) &&
            word.length > 1
        );

        return filtered.join(' ');
    }

    private generateVariants(keyword: string): string[] {
        const variants: string[] = [];
        const words = keyword.split(' ').filter(w => w.length > 0);

        if (words.length === 0) return variants;

        variants.push(keyword);
        variants.push(words.join(''));

        if (words.length > 1) {
            const yearMatch = keyword.match(/\b(20\d{2})\b/);
            if (yearMatch) {
                const withoutYear = words.filter(w => !w.match(/^20\d{2}$/)).join(' ');
                if (withoutYear) {
                    variants.push(withoutYear);
                    variants.push(withoutYear.replace(/\s+/g, ''));
                }
            }

            if (words.length <= 3) {
                variants.push(words.join(''));
            }
        }

        return [...new Set(variants)];
    }
}
