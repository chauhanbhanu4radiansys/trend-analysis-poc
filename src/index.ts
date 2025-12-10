import express from 'express';
import { PipelineService } from './services/pipeline.service';
import { config } from './config';
import { logger } from './utils/logger';

function parseCliArgs(): { runNow: boolean; niche?: string } {
    const args = process.argv.slice(2);
    const runNow = args.includes('--run-now');
    let niche: string | undefined;

    const nicheArg = args.find(arg => arg.startsWith('--niche='));
    if (nicheArg) {
        niche = nicheArg.split('=')[1];
    }

    return { runNow, niche };
}

async function runCliMode(niche?: string): Promise<void> {
    logger.info('🔧 Running in CLI mode...\n');
    try {
        const pipelineService = new PipelineService();
        await pipelineService.execute(niche);
        process.exit(0);
    } catch (error) {
        logger.error('CLI execution failed:', error);
        process.exit(1);
    }
}

function startApiServer(): void {
    const app = express();
    app.use(express.json());

    app.get('/api/health', (req, res) => {
        res.json({ status: 'ok', timestamp: new Date().toISOString() });
    });

    app.post('/api/pipeline/run', async (req, res) => {
        try {
            const niche = req.body.niche;
            const pipelineService = new PipelineService();
            await pipelineService.execute(niche);
            res.json({ status: 'success', message: 'Pipeline executed successfully' });
        } catch (error) {
            logger.error('Pipeline execution failed:', error);
            res.status(500).json({
                status: 'error',
                message: error instanceof Error ? error.message : 'Unknown error'
            });
        }
    });

    app.listen(config.port, () => {
        logger.info(`🚀 Server running on http://localhost:${config.port}`);
        logger.info(`📡 Endpoints:`);
        logger.info(`   GET  /api/health`);
        logger.info(`   POST /api/pipeline/run`);
        logger.info(`\n💡 To run pipeline immediately, use: npm run dev -- --run-now`);
    });
}

const { runNow, niche } = parseCliArgs();

if (runNow) {
    runCliMode(niche);
} else {
    startApiServer();
}
