import OpenAI from 'openai';
import { ScoredCandidateDto } from '../dto/scored-candidate.dto';
import { LlmInputDto } from '../dto/llm-input.dto';
import { LlmOutputDto, AcceptedHashtag } from '../dto/llm-output.dto';
import { config } from '../config';

export class OpenAIService {
  private client: OpenAI;

  constructor() {
    if (!config.apiKeys.openai) {
      throw new Error('OPENAI_API_KEY is required');
    }
    this.client = new OpenAI({
      apiKey: config.apiKeys.openai,
    });
  }

  async refineHashtags(
    candidates: ScoredCandidateDto[],
    niche?: string
  ): Promise<LlmOutputDto> {
    console.log(`🤖 Refining ${candidates.length} candidates with GPT-4o-mini...`);

    const input: LlmInputDto = {
      task: `You are a hashtag optimization specialist. Your job is ONLY to refine the provided list of hashtags. You CANNOT generate new hashtags.`,
      candidates: candidates.map(c => ({
        hashtag: c.hashtag,
        score: c.score,
        sources: c.sources,
        metadata: {
          originalText: c.metadata.originalText,
          signalCount: c.metadata.signalCount,
        },
      })),
      preferences: {
        niche,
        maxOutput: config.openai.outputLimit,
      },
      maxOutput: config.openai.outputLimit,
    };

    const prompt = this.buildPrompt(input);

    try {
      const response = await this.client.chat.completions.create({
        model: config.openai.model,
        messages: [
          {
            role: 'system',
            content: `You are a hashtag optimization specialist for Instagram. Your job is ONLY to refine the provided list of hashtags. You CANNOT generate new hashtags.`,
          },
          {
            role: 'user',
            content: prompt,
          },
        ],
        temperature: config.openai.temperature,
        max_tokens: config.openai.maxTokens,
        response_format: { type: 'json_object' },
      });

      const content = response.choices[0]?.message?.content;
      if (!content) {
        throw new Error('Empty response from OpenAI');
      }

      const rawOutput = JSON.parse(content);
      const validated = this.validateOutput(rawOutput, candidates);

      console.log(`✅ GPT refinement complete: ${validated.accepted.length} accepted, ${validated.removed.length} removed`);
      return validated;
    } catch (error) {
      console.error('❌ OpenAI API error:', error instanceof Error ? error.message : String(error));
      throw error;
    }
  }

  private buildPrompt(input: LlmInputDto): string {
    return `STRICT RULES:
1. Do NOT invent new hashtags
2. Only remove, cluster, or rerank existing candidates from the provided list
3. Return valid JSON matching the exact schema below

INPUT CANDIDATES:
${JSON.stringify(input.candidates.slice(0, 50), null, 2)}
${input.candidates.length > 50 ? `\n... and ${input.candidates.length - 50} more candidates` : ''}

TASKS:
1. Remove: spam, banned terms, NSFW, low-quality hashtags
2. Cluster: Group similar hashtags by theme (e.g., "fitness", "beauty", "food")
3. Assess: Instagram appropriateness and niche fit${input.preferences?.niche ? ` (niche: ${input.preferences.niche})` : ''}
4. Rank: By aesthetic appeal and engagement potential

REQUIRED OUTPUT SCHEMA (JSON):
{
  "accepted": [
    {
      "hashtag": "#example",
      "cluster": "category_name",
      "finalRank": 1,
      "instagramReady": true,
      "competitionEstimate": "low|medium|high",
      "reason": "brief explanation"
    }
  ],
  "removed": [
    {
      "hashtag": "#spam",
      "reason": "why removed"
    }
  ],
  "clusters": {
    "category_name": ["#hashtag1", "#hashtag2"]
  }
}

Return ONLY valid JSON matching this schema. Do not include any hashtags that were not in the input list.`;
  }

  private validateOutput(
    rawOutput: any,
    inputCandidates: ScoredCandidateDto[]
  ): LlmOutputDto {
    // Create a Set of all input hashtags (lowercase for comparison)
    const inputHashtags = new Set(
      inputCandidates.map(c => c.hashtag.toLowerCase())
    );

    // Validate accepted hashtags
    const accepted: AcceptedHashtag[] = [];
    if (Array.isArray(rawOutput.accepted)) {
      for (const item of rawOutput.accepted) {
        if (item?.hashtag && inputHashtags.has(item.hashtag.toLowerCase())) {
          accepted.push({
            hashtag: item.hashtag,
            cluster: item.cluster || 'uncategorized',
            finalRank: typeof item.finalRank === 'number' ? item.finalRank : accepted.length + 1,
            instagramReady: item.instagramReady !== false,
            competitionEstimate: ['low', 'medium', 'high'].includes(item.competitionEstimate)
              ? item.competitionEstimate
              : 'medium',
            reason: item.reason || 'No reason provided',
          });
        } else if (item?.hashtag) {
          console.warn(`⚠️  GPT invented hashtag: ${item.hashtag} (removed)`);
        }
      }
    }

    // Validate removed hashtags
    const removed: Array<{ hashtag: string; reason: string }> = [];
    if (Array.isArray(rawOutput.removed)) {
      for (const item of rawOutput.removed) {
        if (item?.hashtag && inputHashtags.has(item.hashtag.toLowerCase())) {
          removed.push({
            hashtag: item.hashtag,
            reason: item.reason || 'No reason provided',
          });
        } else if (item?.hashtag) {
          console.warn(`⚠️  GPT invented removed hashtag: ${item.hashtag} (ignored)`);
        }
      }
    }

    // Validate clusters
    const clusters: Record<string, string[]> = {};
    if (rawOutput.clusters && typeof rawOutput.clusters === 'object') {
      for (const [clusterName, hashtags] of Object.entries(rawOutput.clusters)) {
        if (Array.isArray(hashtags)) {
          const validHashtags = hashtags.filter((h: string) => {
            if (typeof h === 'string' && inputHashtags.has(h.toLowerCase())) {
              return true;
            } else if (typeof h === 'string') {
              console.warn(`⚠️  GPT invented cluster hashtag: ${h} (removed)`);
              return false;
            }
            return false;
          });
          if (validHashtags.length > 0) {
            clusters[clusterName] = validHashtags;
          }
        }
      }
    }

    return {
      accepted,
      removed,
      clusters,
    };
  }
}

