import { Router } from 'express';
import { LearnerController } from '../controllers/learner.controller';
import { authenticate } from '../middleware/auth.middleware';
import { validate } from '../middleware/validation.middleware';
import { learnerRouteParamsSchema } from '../validators/schemas/learners.schemas';

const router = Router();

router.use(authenticate as any);

/**
 * @swagger
 * /api/v1/learners/progress:
 *   get:
 *     summary: Get learner's overall progress summary
 *     tags: [Learners]
 */
router.get('/progress', validate(learnerRouteParamsSchema), LearnerController.getProgress);

/**
 * @swagger
 * /api/v1/learner/goals/at-risk:
 *   get:
 *     summary: List active goals with low progress and near deadlines
 *     tags: [Learners]
 */
router.get('/goals/at-risk', validate(learnerRouteParamsSchema), LearnerController.getAtRiskGoals);

/**
 * @swagger
 * /api/v1/learners/timeline/goals:
 *   get:
 *     summary: Get goal completion timeline over 12 months
 *     tags: [Learners]
 */
router.get('/timeline/goals', validate(learnerRouteParamsSchema), LearnerController.getGoalCompletionTimeline);

/**
 * @swagger
 * /api/v1/learners/timeline/sessions:
 *   get:
 *     summary: Get session activity timeline over 12 months
 *     tags: [Learners]
 */
router.get('/timeline/sessions', validate(learnerRouteParamsSchema), LearnerController.getSessionTimeline);

export default router;
