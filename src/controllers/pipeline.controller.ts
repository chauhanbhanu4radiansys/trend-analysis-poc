import { Request, Response } from 'express';
import { PipelineService } from '../services/pipeline.service';

export class PipelineController {
  private pipelineService: PipelineService;

  constructor() {
    this.pipelineService = new PipelineService();
  }

  async runPipeline(req: Request, res: Response): Promise<void> {
    try {
      const niche = req.body?.niche;
      const result = await this.pipelineService.execute(niche);
      
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      console.error('Pipeline controller error:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }

  async healthCheck(req: Request, res: Response): Promise<void> {
    res.status(200).json({
      status: 'healthy',
      timestamp: new Date().toISOString(),
    });
  }
}

