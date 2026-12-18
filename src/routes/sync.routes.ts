import { Router } from 'express';
import { SyncController } from '../controllers/sync.controller';
import { authenticate } from '../middleware/auth.middleware';
import { syncCursorMiddleware } from '../middleware/sync-cursor.middleware';
import { validate } from '../middleware/validation.middleware';
import { syncBatchSchema } from '../validators/schemas/progress-sync-transcription.schemas';

const router = Router();

router.use(authenticate);
router.use(syncCursorMiddleware);

router.post('/', validate(syncBatchSchema), SyncController.sync);
router.get('/state', SyncController.getState);
router.get('/conflicts', SyncController.getConflicts);

export default router;
