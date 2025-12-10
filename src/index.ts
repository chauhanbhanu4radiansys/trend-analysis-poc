import express, { Express } from 'express';
import { PipelineController } from './controllers/pipeline.controller';
import { PipelineService } from './services/pipeline.service';
import { config } from './config';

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
  console.log('🔧 Running in CLI mode...\n');
  
  try {
    const pipelineService = new PipelineService();
    await pipelineService.execute(niche);
    process.exit(0);
  } catch (error) {
    console.error('CLI execution failed:', error);
    process.exit(1);
  }
}

function startApiServer(): void {
  const app: Express = express();
  app.use(express.json());

  const pipelineController = new PipelineController();

  // Health check endpoint
  app.get('/api/health', (req, res) => {
    pipelineController.healthCheck(req, res);
  });

  // Pipeline execution endpoint
  app.post('/api/pipeline/run', (req, res) => {
    pipelineController.runPipeline(req, res);
  });

  app.listen(config.port, () => {
    console.log(`🚀 Server running on http://localhost:${config.port}`);
    console.log(`📡 Endpoints:`);
    console.log(`   GET  /api/health`);
    console.log(`   POST /api/pipeline/run`);
    console.log(`\n💡 To run pipeline immediately, use: npm run dev -- --run-now`);
  });
}

// Main entry point
const { runNow, niche } = parseCliArgs();

if (runNow) {
  runCliMode(niche);
} else {
  startApiServer();
}

