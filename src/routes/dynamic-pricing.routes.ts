import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware';
import { validate } from '../middleware/validation.middleware';
import { DynamicPricingController } from '../controllers/dynamic-pricing.controller';
import {
  applyRecommendationSchema,
  createExperimentSchema,
  evaluateExperimentSchema,
  updateExperimentStatusSchema,
} from '../validators/schemas/dynamic-pricing.schemas';

const router = Router();

router.use(authenticate);

router.get('/market-demand', DynamicPricingController.getMarketDemand);
router.get('/benchmarks', DynamicPricingController.getBenchmarks);
router.get('/recommendation', DynamicPricingController.getRecommendation);
router.post('/recommendation/apply', validate(applyRecommendationSchema), DynamicPricingController.applyRecommendation);
router.get('/experiments', DynamicPricingController.getExperiments);
router.post('/experiments', validate(createExperimentSchema), DynamicPricingController.createExperiment);
router.get('/experiments/:id', DynamicPricingController.getExperimentById);
router.post('/experiments/:id/evaluate', validate(evaluateExperimentSchema), DynamicPricingController.evaluateExperiment);
router.patch('/experiments/:id/status', validate(updateExperimentStatusSchema), DynamicPricingController.updateExperimentStatus);
router.get('/dashboard', DynamicPricingController.getDashboard);

export default router;
