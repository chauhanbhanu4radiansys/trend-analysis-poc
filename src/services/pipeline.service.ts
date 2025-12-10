import * as fs from 'fs';
import * as path from 'path';
import { TikTokService } from './collectors/tiktok.service';
import { GoogleTrendsService } from './collectors/google-trends.service';
import { YouTubeService } from './collectors/youtube.service';
import { NormalizerService } from './normalizer.service';
import { ScorerService } from './scorer.service';
import { OpenAIService } from './openai.service';
import { config } from '../config';
import { LlmOutputDto } from '../dto/llm-output.dto';

export interface PipelineResult {
  metadata: {
    timestamp: string;
    totalCandidates: number;
    normalizedCandidates: number;
    scoredCandidates: number;
    finalHashtags: number;
    processingTimeMs: number;
    niche?: string;
  };
  hashtags: Array<{
    hashtag: string;
    cluster: string;
    finalRank: number;
    instagramReady: boolean;
    competitionEstimate: 'low' | 'medium' | 'high';
    reason: string;
  }>;
  clusters: Record<string, string[]>;
}

export class PipelineService {
  private tiktokService: TikTokService;
  private googleTrendsService: GoogleTrendsService;
  private youtubeService: YouTubeService;
  private normalizerService: NormalizerService;
  private scorerService: ScorerService;
  private openaiService: OpenAIService;

  constructor() {
    this.tiktokService = new TikTokService();
    this.googleTrendsService = new GoogleTrendsService();
    this.youtubeService = new YouTubeService();
    this.normalizerService = new NormalizerService();
    this.scorerService = new ScorerService();
    this.openaiService = new OpenAIService();
  }

  async execute(niche?: string): Promise<PipelineResult> {
    const startTime = Date.now();
    console.log('🚀 Starting pipeline execution...');

    try {
      // Stage 1: Collect data from all sources in parallel
      console.log('\n📥 Stage 1: Data Collection');
      const [tiktokCandidates, googleCandidates, youtubeCandidates] = await Promise.all([
        this.tiktokService.fetchTrends(),
        this.googleTrendsService.fetchTrends(),
        this.youtubeService.fetchTrends(),
      ]);

      const rawCandidates = [...tiktokCandidates, ...googleCandidates, ...youtubeCandidates];
      console.log(`✅ Collected ${rawCandidates.length} total candidates`);

      if (rawCandidates.length === 0) {
        throw new Error('No candidates collected from any source');
      }

      // Stage 2: Normalize and deduplicate
      console.log('\n🔄 Stage 2: Normalization');
      const normalizedCandidates = this.normalizerService.normalize(rawCandidates);

      // Stage 3: Score candidates
      console.log('\n📊 Stage 3: Scoring');
      const scoredCandidates = this.scorerService.scoreCandidates(normalizedCandidates);
      const topCandidates = scoredCandidates.slice(0, config.topCandidates);
      console.log(`✅ Selected top ${topCandidates.length} candidates for GPT refinement`);

      // Stage 4: GPT refinement
      console.log('\n🤖 Stage 4: GPT-4o-mini Refinement');
      const refined = await this.openaiService.refineHashtags(topCandidates, niche);

      // Stage 5: Build final result
      console.log('\n💾 Stage 5: Building Output');
      const result = this.buildResult(refined, {
        totalCandidates: rawCandidates.length,
        normalizedCandidates: normalizedCandidates.length,
        scoredCandidates: topCandidates.length,
        processingTimeMs: Date.now() - startTime,
        niche,
      });

      // Save to file
      this.saveToFile(result);

      console.log(`\n✅ Pipeline completed successfully!`);
      console.log(`   Final hashtags: ${result.metadata.finalHashtags}`);
      console.log(`   Processing time: ${result.metadata.processingTimeMs}ms`);
      console.log(`   Output saved to: output/trends-${new Date(result.metadata.timestamp).toISOString().replace(/[:.]/g, '-')}.json`);

      return result;
    } catch (error) {
      console.error('\n❌ Pipeline execution failed:', error instanceof Error ? error.message : String(error));
      throw error;
    }
  }

  private buildResult(
    refined: LlmOutputDto,
    metadata: {
      totalCandidates: number;
      normalizedCandidates: number;
      scoredCandidates: number;
      processingTimeMs: number;
      niche?: string;
    }
  ): PipelineResult {
    return {
      metadata: {
        timestamp: new Date().toISOString(),
        totalCandidates: metadata.totalCandidates,
        normalizedCandidates: metadata.normalizedCandidates,
        scoredCandidates: metadata.scoredCandidates,
        finalHashtags: refined.accepted.length,
        processingTimeMs: metadata.processingTimeMs,
        niche: metadata.niche,
      },
      hashtags: refined.accepted.map(item => ({
        hashtag: item.hashtag,
        cluster: item.cluster,
        finalRank: item.finalRank,
        instagramReady: item.instagramReady,
        competitionEstimate: item.competitionEstimate,
        reason: item.reason,
      })),
      clusters: refined.clusters,
    };
  }

  private saveToFile(result: PipelineResult): void {
    const outputDir = path.join(process.cwd(), 'output');
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    const timestamp = result.metadata.timestamp.replace(/[:.]/g, '-');
    const filename = `trends-${timestamp}.json`;
    const filepath = path.join(outputDir, filename);

    fs.writeFileSync(filepath, JSON.stringify(result, null, 2), 'utf-8');
  }
}

