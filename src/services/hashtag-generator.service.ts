import { ScoredCandidate } from '../dto/trend-candidate.dto';
import { config } from '../config';
import { logger } from '../utils/logger';

export interface HashtagCandidate {
  hashtag: string;
  keyword: string;
  score: number;
  variants: string[];
  sourceKeywords: string[];
}

export type Platform = 'instagram' | 'youtube_shorts' | 'youtube_longform' | 'tiktok';

export class HashtagGeneratorService {
  generateHashtags(candidates: ScoredCandidate[], platform?: Platform): HashtagCandidate[] {
    logger.info(`Generating hashtags from ${candidates.length} candidates for platform: ${platform || 'all'}`);

    const hashtagCandidates: HashtagCandidate[] = [];
    const seenHashtags = new Set<string>();

    for (const candidate of candidates) {
      let hashtags: string[] = [];

      // Route to platform-specific generator
      switch (platform) {
        case 'youtube_longform':
          hashtags = this.generateLongFormHashtags(candidate.normalizedKeyword);
          break;
        case 'youtube_shorts':
          hashtags = this.generateShortsHashtags(candidate.normalizedKeyword);
          break;
        case 'tiktok':
          hashtags = this.generateTikTokHashtags(candidate.normalizedKeyword);
          break;
        case 'instagram':
        default:
          hashtags = this.generateVariants(candidate.normalizedKeyword);
          break;
      }

      for (const hashtag of hashtags) {
        // Clean up hashtag (remove double underscores, trim)
        const cleaned = hashtag.replace(/_+/g, '_').replace(/^#_+|_+#|^_|_$/g, '#').replace(/^#_|_#/g, '#');
        const normalizedHashtag = cleaned.toLowerCase();

        if (this.isValidHashtag(cleaned, platform) && !seenHashtags.has(normalizedHashtag)) {
          seenHashtags.add(normalizedHashtag);
          hashtagCandidates.push({
            hashtag: cleaned,
            keyword: candidate.normalizedKeyword,
            score: candidate.finalScore,
            variants: candidate.variants,
            sourceKeywords: [candidate.keyword, ...candidate.variants]
          });
        }
      }
    }

    logger.info(`Generated ${hashtagCandidates.length} unique hashtag candidates`);
    return hashtagCandidates;
  }

  private generateLongFormHashtags(keyword: string): string[] {
    const hashtags: string[] = [];
    const base = keyword.replace(/\s+/g, '');
    const currentYear = new Date().getFullYear();

    // Base form
    hashtags.push(`#${base}`);

    // Educational variants
    if (!keyword.toLowerCase().includes('tutorial')) {
      hashtags.push(`#${base}tutorial`);
    }
    if (!keyword.toLowerCase().includes('guide')) {
      hashtags.push(`#${base}guide`);
    }
    if (!keyword.toLowerCase().includes('explained')) {
      hashtags.push(`#${base}explained`);
    }

    // Year inclusion (if not present)
    if (!keyword.match(/\d{4}/)) {
      hashtags.push(`#${base}${currentYear}`);
    }

    // Niche-specific variants
    const nicheSuffixes = ['finance', 'technology', 'education'];
    for (const suffix of nicheSuffixes) {
      if (!keyword.toLowerCase().includes(suffix)) {
        hashtags.push(`#${base}${suffix}`);
      }
    }

    return hashtags;
  }

  private generateShortsHashtags(keyword: string): string[] {
    const hashtags: string[] = [];
    const base = keyword.replace(/\s+/g, '').substring(0, 15); // Max 15 chars

    // Base form (shortened)
    hashtags.push(`#${base}`);

    // Trend indicators
    hashtags.push(`#${base}trending`);
    hashtags.push(`#${base}shorts`);
    hashtags.push(`#${base}viral`);

    // Remove year for shorter variants
    const withoutYear = keyword.replace(/\d{4}/g, '').trim();
    if (withoutYear !== keyword) {
      const shortBase = withoutYear.replace(/\s+/g, '').substring(0, 12);
      hashtags.push(`#${shortBase}`);
      hashtags.push(`#${shortBase}trend`);
    }

    return hashtags;
  }

  private generateTikTokHashtags(keyword: string): string[] {
    const hashtags: string[] = [];
    const base = keyword.replace(/\s+/g, '').substring(0, 12); // Max 12 chars

    // Base form
    hashtags.push(`#${base}`);

    // Creative variants
    hashtags.push(`#${base}vibes`);
    hashtags.push(`#${base}trend`);
    hashtags.push(`#${base}tok`);

    // Challenge format (if applicable)
    if (this.isChallengeKeyword(keyword)) {
      hashtags.push(`#${base}challenge`);
      hashtags.push(`#${base}dance`);
    }

    // Regional variants (India-specific)
    if (keyword.toLowerCase().includes('india')) {
      const desiBase = base.replace(/india/gi, '');
      if (desiBase.length > 0) {
        hashtags.push(`#desi${desiBase}`);
      }
    }

    // Music-related (if keyword suggests music)
    if (this.hasMusicMatch(keyword)) {
      hashtags.push(`#${base}music`);
    }

    return hashtags;
  }

  private isChallengeKeyword(keyword: string): boolean {
    const lower = keyword.toLowerCase();
    return lower.includes('challenge') || lower.includes('dance') || lower.includes('trend');
  }

  private hasMusicMatch(keyword: string): boolean {
    const lower = keyword.toLowerCase();
    return lower.includes('music') || lower.includes('song') || lower.includes('audio');
  }

  private generateVariants(keyword: string, depth: number = 0): string[] {
    const variants: string[] = [];
    const words = keyword.split(' ').filter(w => w.length > 0);

    if (words.length === 0) return variants;
    if (depth > 2) return variants; // Prevent infinite recursion

    const totalLength = words.join('').length;

    // Filter out overly long keywords (more than 3 words or total length > 20 chars)
    if (words.length > 3 || totalLength > 20) {
      // Extract key phrases: take first 2-3 meaningful words
      const meaningfulWords = words
        .filter(w => w.length > 2) // Remove very short words
        .slice(0, 3); // Max 3 words

      if (meaningfulWords.length === 0) return variants;

      const shortened = meaningfulWords.join(' ');
      // Only recurse if we actually shortened it
      if (shortened !== keyword && shortened.length < keyword.length) {
        return this.generateVariants(shortened, depth + 1);
      }
      // If we can't shorten further, just return empty to skip this keyword
      return variants;
    }

    // Generate variants only for reasonable-length keywords (max 3 words, max 20 chars)
    if (words.length <= 3 && totalLength <= 20) {
      const base = words.join('');
      if (base.length <= 20) {
        variants.push(`#${base}`);
      }

      if (words.length > 1) {
        const camelCase = words[0] + words.slice(1).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join('');
        if (camelCase.length <= 20) {
          variants.push(`#${camelCase}`);
        }

        // For 2-word phrases, also create single-word variants if meaningful
        if (words.length === 2) {
          const firstWord = words[0];
          const secondWord = words[1];
          if (firstWord.length >= 4 && firstWord.length <= 20) variants.push(`#${firstWord}`);
          if (secondWord.length >= 4 && secondWord.length <= 20) variants.push(`#${secondWord}`);
        }

        // Remove year if present
        const yearMatch = keyword.match(/\b(20\d{2})\b/);
        if (yearMatch) {
          const withoutYear = words.filter(w => !w.match(/^20\d{2}$/));
          if (withoutYear.length > 0 && withoutYear.join('').length <= 20) {
            variants.push(`#${withoutYear.join('')}`);
          }
        }
      } else {
        // Single word - just add it if it's reasonable length
        if (words[0].length >= 3 && words[0].length <= 20) {
          variants.push(`#${words[0]}`);
        }
      }
    }

    return variants;
  }

  private isValidHashtag(hashtag: string, platform?: Platform): boolean {
    if (!hashtag.startsWith('#')) return false;

    const tagPart = hashtag.slice(1);
    if (tagPart.length === 0) return false;

    // Platform-specific length limits
    let maxLength = 18; // Default Instagram limit
    if (platform === 'youtube_longform') {
      maxLength = 30; // Longer hashtags for long-form content
    } else if (platform === 'youtube_shorts') {
      maxLength = 20; // Short hashtags for Shorts
    } else if (platform === 'tiktok') {
      maxLength = 18; // Very short for TikTok
    }

    if (tagPart.length > maxLength) return false;
    if (tagPart.length < 3) return false; // Too short

    // Remove double underscores and check format
    const cleaned = tagPart.replace(/_+/g, '_').replace(/^_|_$/g, '');
    if (cleaned.length === 0) return false;

    if (!/^[a-zA-Z0-9_]+$/.test(cleaned)) return false;

    // Count words (by camelCase or underscores)
    const wordCount = (cleaned.match(/[A-Z][a-z]+/g) || []).length +
      (cleaned.match(/[a-z]+/g) || []).filter((w, i, arr) => {
        // Count words separated by underscores or camelCase
        return true;
      }).length;

    // Estimate word count: count capital letters + underscore-separated words
    const estimatedWords = cleaned.split('_').length + (cleaned.match(/[A-Z]/g) || []).length;
    if (estimatedWords > 4) return false; // More than 4 words is too long

    if (this.hasRepetitivePattern(cleaned)) return false;
    if (this.isBannedTerm(cleaned)) return false;

    // Reject hashtags that are clearly sentences (contain common sentence words)
    const sentenceWords = ['the', 'and', 'or', 'but', 'for', 'with', 'that', 'this', 'from', 'into', 'welcome', 'to'];
    const lowerTag = cleaned.toLowerCase();
    if (sentenceWords.some(word => lowerTag.includes(word) && lowerTag.length > 12)) {
      return false;
    }

    // Reject if it has too many underscores (looks like a sentence)
    const underscoreCount = (cleaned.match(/_/g) || []).length;
    if (underscoreCount > 2) return false; // More than 2 underscores suggests a sentence

    return true;
  }

  private hasRepetitivePattern(tag: string): boolean {
    return /(.)\1{3,}/.test(tag);
  }

  private isBannedTerm(tag: string): boolean {
    const banned = ['spam', 'fake', 'bot', 'test'];
    return banned.some(term => tag.toLowerCase().includes(term));
  }
}
