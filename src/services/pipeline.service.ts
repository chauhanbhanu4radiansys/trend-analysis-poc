import { GoogleTrendsService } from './collectors/google-trends.service';
import { GoogleNewsService } from './collectors/google-news.service';
import { RedditService } from './collectors/reddit.service';
import { WikipediaService } from './collectors/wikipedia.service';
import { NitterService } from './collectors/nitter.service';
import { BonusSourcesService } from './collectors/bonus-sources.service';
import { NormalizerService } from './normalizer.service';
import { InstagramValidatorService } from './validation/instagram-validator.service';
import { YouTubeValidatorService } from './validation/youtube-validator.service';
import { YouTubeLongFormValidatorService } from './validation/youtube-longform-validator.service';
import { TikTokValidatorService } from './validation/tiktok-validator.service';
import { ScorerService } from './scorer.service';
import { HashtagGeneratorService } from './hashtag-generator.service';
import { OpenAIService } from './openai.service';
import { ExporterService } from './output/exporter.service';
import { TrendCandidate, NormalizedCandidate, ScoredCandidate } from '../dto/trend-candidate.dto';
import { HashtagCandidate } from './hashtag-generator.service';
import { config } from '../config';
import { logger } from '../utils/logger';

export class PipelineService {
    private googleTrendsService: GoogleTrendsService;
    private googleNewsService: GoogleNewsService;
    private redditService: RedditService;
    private wikipediaService: WikipediaService;
    private nitterService: NitterService;
    private bonusSourcesService: BonusSourcesService;
    private normalizerService: NormalizerService;
    private instagramValidator: InstagramValidatorService;
    private youtubeValidator: YouTubeValidatorService;
    private youtubeLongFormValidator: YouTubeLongFormValidatorService;
    private tiktokValidator: TikTokValidatorService;
    private scorerService: ScorerService;
    private hashtagGenerator: HashtagGeneratorService;
    private openaiService: OpenAIService;
    private exporterService: ExporterService;

    constructor() {
        this.googleTrendsService = new GoogleTrendsService();
        this.googleNewsService = new GoogleNewsService();
        this.redditService = new RedditService();
        this.wikipediaService = new WikipediaService();
        this.nitterService = new NitterService();
        this.bonusSourcesService = new BonusSourcesService();
        this.normalizerService = new NormalizerService();
        this.instagramValidator = new InstagramValidatorService();
        this.youtubeValidator = new YouTubeValidatorService();
        this.youtubeLongFormValidator = new YouTubeLongFormValidatorService();
        this.tiktokValidator = new TikTokValidatorService();
        this.scorerService = new ScorerService();
        this.hashtagGenerator = new HashtagGeneratorService();
        this.openaiService = new OpenAIService();
        this.exporterService = new ExporterService();
    }

    async execute(niche?: string): Promise<void> {
        const startTime = Date.now();
        logger.info('🚀 Starting pipeline execution...');

        try {
            const rawCandidates = await this.stage1_CollectTrends();
            const normalizedCandidates = await this.stage2_Normalize(rawCandidates);
            const validatedCandidates = await this.stage3_Validate(normalizedCandidates);
            const scoredCandidates = await this.stage4_Score(validatedCandidates);
            const hashtagCandidates = await this.stage5_GenerateHashtags(scoredCandidates);
            const refinedOutput = await this.stage6_LLMRefinement(hashtagCandidates, niche);
            await this.stage7_Export(refinedOutput, scoredCandidates, hashtagCandidates, {
                totalCandidates: rawCandidates.length,
                normalizedCandidates: normalizedCandidates.length,
                validatedCandidates: validatedCandidates.length,
                scoredCandidates: scoredCandidates.length,
                processingTimeMs: Date.now() - startTime
            });

            logger.info(`✅ Pipeline completed successfully in ${Date.now() - startTime}ms`);
        } catch (error) {
            logger.error('Pipeline execution failed:', error);
            throw error;
        }
    }

    private async stage1_CollectTrends(): Promise<TrendCandidate[]> {
        logger.info('📥 Stage 1: Data Collection');

        const [
            googleTrends,
            googleNews,
            reddit,
            wikipedia,
            nitter,
            bonusSources
        ] = await Promise.all([
            this.googleTrendsService.fetchTrends(),
            this.googleNewsService.fetchTrends(),
            this.redditService.fetchTrends(),
            this.wikipediaService.fetchTrends(),
            this.nitterService.fetchTrends(),
            this.bonusSourcesService.fetchTrends()
        ]);

        const allCandidates = [
            ...googleTrends,
            ...googleNews,
            ...reddit,
            ...wikipedia,
            ...nitter,
            ...bonusSources
        ];

        logger.info(`✅ Collected ${allCandidates.length} total candidates from ${6} sources`);
        return allCandidates;
    }

    private async stage2_Normalize(candidates: TrendCandidate[]): Promise<NormalizedCandidate[]> {
        logger.info('🔄 Stage 2: Normalization');
        const normalized = this.normalizerService.normalize(candidates);
        // Limit candidates to prevent OOM - process max 1000 candidates
        const maxCandidates = Math.min(normalized.length, 1000);
        const limitedCandidates = normalized.slice(0, maxCandidates);
        if (normalized.length > maxCandidates) {
            logger.warn(`Limiting candidates from ${normalized.length} to ${maxCandidates} to prevent memory issues`);
        }
        logger.info(`✅ Normalized to ${limitedCandidates.length} unique candidates`);
        return limitedCandidates;
    }

    private async stage3_Validate(candidates: NormalizedCandidate[]): Promise<NormalizedCandidate[]> {
        logger.info('✅ Stage 3: Platform Validation');

        const validated: NormalizedCandidate[] = [];
        // Reduced batch size to prevent OOM - validate fewer candidates at once
        const batchSize = 3;

        for (let i = 0; i < candidates.length; i += batchSize) {
            const batch = candidates.slice(i, i + batchSize);

            // Process candidates sequentially within batch to avoid too many concurrent requests
            for (const candidate of batch) {
                try {
                    // Run validators sequentially to reduce memory pressure
                    // Start with most important validators first
                    const igMetrics = await this.instagramValidator.validate(candidate);
                    const ytMetrics = await this.youtubeValidator.validate(candidate);

                    // Only validate long form and TikTok if we have at least one metric already
                    // This reduces unnecessary requests
                    let ytLongFormMetrics = null;
                    let tiktokMetrics = null;

                    if (igMetrics || ytMetrics) {
                        // Run these in parallel since we already have some data
                        // Pass ytMetrics to TikTok validator to avoid duplicate requests
                        [ytLongFormMetrics, tiktokMetrics] = await Promise.all([
                            this.youtubeLongFormValidator.validate(candidate),
                            this.tiktokValidator.validate(candidate, ytMetrics)
                        ]);
                    }

                    // Accept candidate if it has metrics from any platform
                    if (igMetrics || ytMetrics || ytLongFormMetrics || tiktokMetrics) {
                        validated.push({
                            ...candidate,
                            igMetrics,
                            ytMetrics,
                            ytLongFormMetrics,
                            tiktokMetrics
                        } as NormalizedCandidate & {
                            igMetrics?: any;
                            ytMetrics?: any;
                            ytLongFormMetrics?: any;
                            tiktokMetrics?: any;
                        });
                    }
                } catch (error) {
                    logger.warn(`Failed to validate candidate ${candidate.normalizedKeyword}:`, error);
                    // Continue with next candidate even if one fails
                }
            }

            if (i % 15 === 0 || i + batchSize >= candidates.length) {
                logger.info(`Validated ${Math.min(i + batchSize, candidates.length)}/${candidates.length} candidates`);
            }

            // Increased delay between batches to prevent overwhelming the system
            await new Promise(resolve => setTimeout(resolve, 500));
        }

        logger.info(`✅ Validated ${validated.length} candidates`);
        return validated;
    }

    private async stage4_Score(candidates: NormalizedCandidate[]): Promise<ScoredCandidate[]> {
        logger.info('📊 Stage 4: Scoring & Ranking');
        const scored = this.scorerService.scoreCandidates(candidates as any);
        // Limit to prevent memory issues - ensure we don't process too many
        const maxCandidates = Math.min(config.topCandidates, 500);
        const topCandidates = scored.slice(0, maxCandidates);
        logger.info(`✅ Scored and selected top ${topCandidates.length} candidates`);
        return topCandidates;
    }

    private async stage5_GenerateHashtags(candidates: ScoredCandidate[]): Promise<HashtagCandidate[]> {
        logger.info('#️⃣ Stage 5: Hashtag Generation');
        const hashtags = this.hashtagGenerator.generateHashtags(candidates);
        logger.info(`✅ Generated ${hashtags.length} hashtag candidates`);
        return hashtags;
    }

    private async stage6_LLMRefinement(hashtagCandidates: HashtagCandidate[], niche?: string): Promise<any> {
        logger.info('🤖 Stage 6: LLM Refinement');
        const refined = await this.openaiService.refineHashtags(hashtagCandidates, niche);
        logger.info(`✅ Refined into ${refined.niches.length} niches`);
        return refined;
    }

    private async stage7_Export(
        llmOutput: { niches: Array<{ niche: string; hashtags: Array<{ tag: string; score: number; reason: string }>; best_for: string }> },
        scoredCandidates: ScoredCandidate[],
        hashtagCandidates: HashtagCandidate[],
        stats: {
            totalCandidates: number;
            normalizedCandidates: number;
            validatedCandidates: number;
            scoredCandidates: number;
            processingTimeMs: number;
        }
    ): Promise<void> {
        logger.info('📤 Stage 7: Export');

        const topTrends = scoredCandidates
            .slice(0, 10)
            .map(c => c.normalizedKeyword);

        // Calculate platform-specific statistics
        const instagramCandidates = scoredCandidates.filter(c => c.igMetrics !== undefined && c.igMetrics !== null);
        const youtubeShortsCandidates = scoredCandidates.filter(c => c.ytMetrics !== undefined && c.ytMetrics !== null);
        const youtubeLongFormCandidates = scoredCandidates.filter(c => c.ytLongFormMetrics !== undefined && c.ytLongFormMetrics !== null);
        const tiktokCandidates = scoredCandidates.filter(c => c.tiktokMetrics !== undefined && c.tiktokMetrics !== null);

        // Export for each platform
        const platforms: Array<{ platform: 'instagram' | 'youtube_shorts' | 'youtube_longform' | 'tiktok'; candidates: ScoredCandidate[] }> = [
            { platform: 'instagram', candidates: instagramCandidates },
            { platform: 'youtube_shorts', candidates: youtubeShortsCandidates },
            { platform: 'youtube_longform', candidates: youtubeLongFormCandidates },
            { platform: 'tiktok', candidates: tiktokCandidates }
        ];

        for (const { platform, candidates } of platforms) {
            const platformTopTrends = candidates
                .slice(0, 10)
                .map(c => c.normalizedKeyword);

            const platformMetadata = {
                generated_at: new Date().toISOString(),
                sources_checked: 6,
                keywords_extracted: stats.totalCandidates,
                keywords_validated: candidates.length,
                final_hashtags: llmOutput.niches.reduce((sum: number, niche: any) => sum + niche.hashtags.length, 0),
                top_trends: platformTopTrends,
                platform: platform
            };

            logger.info(`📤 Exporting ${platform} data (${candidates.length} validated candidates)`);

            // Generate platform-specific hashtags
            const platformHashtagCandidates = this.hashtagGenerator.generateHashtags(candidates, platform);

            this.exporterService.exportJSONForPlatform(llmOutput, platformMetadata, platform, undefined, platformHashtagCandidates, scoredCandidates);
            this.exporterService.exportCSVForPlatform(platformHashtagCandidates, scoredCandidates, platform);
            this.exporterService.exportMetadataReportForPlatform(platformMetadata, platform);
        }

        // Also export combined/all-platform version for backward compatibility
        const allMetadata = {
            generated_at: new Date().toISOString(),
            sources_checked: 6,
            keywords_extracted: stats.totalCandidates,
            keywords_validated: stats.validatedCandidates,
            final_hashtags: llmOutput.niches.reduce((sum: number, niche: any) => sum + niche.hashtags.length, 0),
            top_trends: topTrends
        };

        logger.info('📤 Exporting all-platform combined data');
        this.exporterService.exportJSON(llmOutput, allMetadata);
        this.exporterService.exportCSV(hashtagCandidates, scoredCandidates);
        this.exporterService.exportMetadataReport(allMetadata);

        logger.info('✅ Export completed');
    }
}
