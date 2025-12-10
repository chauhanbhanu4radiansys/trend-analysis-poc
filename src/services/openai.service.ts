import OpenAI from 'openai';
import { HashtagCandidate } from './hashtag-generator.service';
import { LLMInputDTO, toLLMInput } from '../dto/llm-input.dto';
import { LLMOutputDTO, NicheHashtags } from '../dto/llm-output.dto';
import { config } from '../config';
import { logger } from '../utils/logger';

export class OpenAIService {
    private client: OpenAI;

    constructor() {
        this.client = new OpenAI({
            apiKey: config.openai.apiKey
        });
    }

    async refineHashtags(
        hashtagCandidates: HashtagCandidate[],
        niche?: string
    ): Promise<LLMOutputDTO> {
        if (!config.openai.apiKey) {
            logger.warn('OpenAI API key not configured, skipping LLM refinement');
            return this.createDefaultOutput(hashtagCandidates, niche);
        }

        logger.info(`Refining ${hashtagCandidates.length} hashtags with LLM`);

        const llmInputs: LLMInputDTO[] = hashtagCandidates.slice(0, 100).map(candidate =>
            toLLMInput(candidate)
        );

        try {
            const prompt = this.buildPrompt(llmInputs, niche);

            const response = await this.client.chat.completions.create({
                model: config.openai.model,
                messages: [
                    {
                        role: 'system',
                        content: `You are a hashtag refinement expert. Your task is to refine, cluster, and rank hashtags based on validated data. 
            
CRITICAL RULES:
- ❌ CANNOT invent new topics or trends
- ❌ CANNOT add hashtags not derived from validated data
- ✅ CAN ONLY refine, cluster, and rank provided candidates
- Remove aesthetically poor hashtags (too long, awkward combinations, spammy patterns)
- Cluster by theme (Finance, Entertainment, Technology, etc.)
- Rank within clusters prioritizing: high score + aesthetic + brand-safe + versatile
- Generate 30-hashtag sets per niche`
                    },
                    {
                        role: 'user',
                        content: prompt
                    }
                ],
                temperature: 0.3,
                response_format: { type: 'json_object' }
            });

            const content = response.choices[0]?.message?.content;
            if (!content) {
                throw new Error('Empty response from OpenAI');
            }

            const parsed = JSON.parse(content) as LLMOutputDTO;
            logger.info(`LLM refinement completed: ${parsed.niches.length} niches`);
            return parsed;
        } catch (error) {
            logger.error('LLM refinement failed:', error);
            return this.createDefaultOutput(hashtagCandidates, niche);
        }
    }

    private buildPrompt(candidates: LLMInputDTO[], niche?: string): string {
        const nicheFilter = niche ? `Focus on the "${niche}" niche. ` : '';

        return `${nicheFilter}Refine and cluster these validated hashtag candidates. Return JSON in this format:
{
  "niches": [
    {
      "niche": "Finance & Economy",
      "hashtags": [
        {"tag": "#budget2025", "score": 0.95, "reason": "Highest engagement, clean format"},
        {"tag": "#indiabudget", "score": 0.89, "reason": "Strong recent activity"}
      ],
      "best_for": "Financial news, investment content, policy analysis"
    }
  ]
}

Candidates to refine:
${JSON.stringify(candidates.slice(0, 50), null, 2)}`;
    }

    private createDefaultOutput(candidates: HashtagCandidate[], niche?: string): LLMOutputDTO {
        const niches: NicheHashtags[] = [];

        if (niche) {
            niches.push({
                niche,
                hashtags: candidates.slice(0, 30).map((c, i) => ({
                    tag: c.hashtag,
                    score: c.score,
                    reason: `Ranked #${i + 1} by validation score`
                })),
                best_for: `Content related to ${niche}`
            });
        } else {
            const grouped = this.groupByTheme(candidates);
            for (const [theme, items] of Object.entries(grouped)) {
                niches.push({
                    niche: theme,
                    hashtags: items.slice(0, 30).map((c, i) => ({
                        tag: c.hashtag,
                        score: c.score,
                        reason: `Ranked #${i + 1} in ${theme}`
                    })),
                    best_for: `Content related to ${theme}`
                });
            }
        }

        return { niches };
    }

    private groupByTheme(candidates: HashtagCandidate[]): Record<string, HashtagCandidate[]> {
        const themes: Record<string, HashtagCandidate[]> = {
            'General': []
        };

        const keywords = ['finance', 'budget', 'money', 'economy', 'tech', 'ai', 'technology',
            'entertainment', 'music', 'movie', 'fashion', 'beauty', 'fitness',
            'food', 'travel', 'sports', 'news', 'politics'];

        for (const candidate of candidates) {
            const keyword = candidate.keyword.toLowerCase();
            let assigned = false;

            for (const theme of keywords) {
                if (keyword.includes(theme)) {
                    const themeName = theme.charAt(0).toUpperCase() + theme.slice(1);
                    if (!themes[themeName]) {
                        themes[themeName] = [];
                    }
                    themes[themeName].push(candidate);
                    assigned = true;
                    break;
                }
            }

            if (!assigned) {
                themes['General'].push(candidate);
            }
        }

        return themes;
    }
}
