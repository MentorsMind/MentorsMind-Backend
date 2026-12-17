/**
 * Workers index — import once in server.ts to activate all background workers.
 */
import { QUEUE_NAMES } from '../config/queue';
import * as Sentry from '@sentry/node';
import type { Worker } from 'bullmq';
import { logger } from '../utils/logger.utils';

import { emailWorker } from './email.worker';
import { paymentWorker } from './payment.worker';
import { escrowReleaseWorker } from './escrow-release.worker';
import { reportWorker } from './report.worker';
import { sessionReminderWorker } from './sessionReminder.worker';
import { sessionNoShowWorker } from './session-no-show.worker';
import { notificationCleanupWorker } from './notificationCleanup.worker';
import { maintenanceWorker } from './maintenance.worker';
import { stellarTxWorker } from '../jobs/stellarTx.worker';
import { escrowCheckWorker } from '../jobs/escrowCheck.worker';
import { notificationsWorker } from '../jobs/notifications.worker';
import { webhookDeliveryWorker } from '../jobs/webhookDelivery.job';
import { transcriptionWorker } from './transcription.worker';
import { domainEventsWorker } from './domain-events.worker';
import { qualityScoreWorker } from './quality-score.worker';
import { recordingCleanupWorker } from './recordingCleanup.worker';
import { analyticsRefreshWorker } from './analyticsRefresh.worker';
import { insightGenerationWorker } from './insight-generation.worker';
import { incidentHandlerWorker } from './incident-handler.worker';
import { onboardingNudgeWorker } from './onboardingNudge.worker';
import { taxReportingWorker } from './tax-reporting.worker';
import { authAttemptWorker } from './auth-attempt.worker';
import { accountDeletionWorker } from './accountDeletion.worker';
import { analyticsPipelineWorker } from './analytics-pipeline.worker';
import { dynamicWorker } from './dynamic-worker';
import { parallelEtlWorker } from './parallel-etl.worker';
import { reputationSyncWorker } from './reputation-sync.worker';
import { scalingOptimizerWorker } from './scaling-optimizer.worker';
import { securityAnalysisWorker } from './security-analysis.worker';
import { vestingSyncWorker } from './vesting-sync.worker';
import {
    startScheduler,
    stopScheduler,
} from './scheduler';
import {
    startRetentionEnforcementWorker,
    stopRetentionEnforcementWorker,
} from './retention-enforcement.worker';
import {
    startOutboxWorker,
    stopOutboxWorker,
} from './outbox.worker';

function registerWorkerLifecycleLogging(worker: Worker): Worker {
    let jobsCompleted = 0;

    worker.on('completed', () => {
        jobsCompleted += 1;
    });

    worker.on('ready', () => {
        logger.info({
            queueName: worker.name,
            concurrency: worker.opts.concurrency,
            workerId: worker.id,
            timestamp: new Date().toISOString(),
        }, 'Worker ready');
    });

    worker.on('closed', () => {
        logger.info({
            queueName: worker.name,
            jobsCompleted,
            timestamp: new Date().toISOString(),
        }, 'Worker closed');
    });

    worker.on('error', (error) => {
        logger.error({
            queueName: worker.name,
            workerId: worker.id,
            err: error,
            timestamp: new Date().toISOString(),
        }, 'Worker error');
    });

    worker.on('failed', (job, err) => {
        const jobContext = {
            queueName: worker.name,
            jobId: job?.id,
            jobName: job?.name,
            attemptsMade: job?.attemptsMade,
        };

        logger.error({
            ...jobContext,
            error: err.message,
        }, 'Job failed after all retries', err);
        Sentry.captureException(err, { extra: jobContext });
    });

    return worker;
}

// Startup assertion: verify all queue names used by workers exist in QUEUE_NAMES
const REQUIRED_QUEUE_NAMES = [
    'EMAIL',
    'ACCOUNT_DELETION',
    'WEBHOOK_DELIVERY',
    'PAYMENT_POLL',
    'ESCROW_RELEASE',
    'REPORT',
    'SESSION_REMINDER',
    'SESSION_NO_SHOW',
    'STELLAR_TX',
    'ESCROW_CHECK',
    'NOTIFICATIONS',
    'NOTIFICATION_CLEANUP',
    'MAINTENANCE',
    'TRANSCRIPTION',
    'DOMAIN_EVENTS',
    'QUALITY_SCORE',
    'RECORDING_CLEANUP',
    'ANALYTICS_REFRESH',
    'INSIGHT_GENERATION',
    'INCIDENT_RESPONSE',
    'ONBOARDING_NUDGE',
    'TAX_REPORTING',
    'REPUTATION_SYNC',
    'VESTING_SYNC',
    'AUTH_ATTEMPT',
    'RETENTION_ENFORCEMENT',
    'ACCOUNT_DELETION',
    'ANALYTICS_PIPELINE',
    'DYNAMIC',
    'PARALLEL_ETL',
    'SCALING_OPTIMIZER',
    'SECURITY_ANALYSIS',
    'VESTING_SYNC',
] as const;

for (const queueKey of REQUIRED_QUEUE_NAMES) {
    if (!(queueKey in QUEUE_NAMES)) {
        const error = `Queue name ${queueKey} is used by a worker but not defined in QUEUE_NAMES`;
        logger.error('[Workers] Startup validation failed', { error });
        throw new Error(error);
    }
}

logger.info('[Workers] Queue name validation passed', {
    validatedQueues: REQUIRED_QUEUE_NAMES.length,
});

export const ALL_WORKERS: Worker[] = [
    emailWorker,
    paymentWorker,
    escrowReleaseWorker,
    reportWorker,
    sessionReminderWorker,
    sessionNoShowWorker,
    notificationCleanupWorker,
    maintenanceWorker,
    stellarTxWorker,
    escrowCheckWorker,
    notificationsWorker,
    webhookDeliveryWorker,
    transcriptionWorker,
    domainEventsWorker,
    qualityScoreWorker,
    recordingCleanupWorker,
    analyticsRefreshWorker,
    insightGenerationWorker,
    incidentHandlerWorker,
    onboardingNudgeWorker,
    taxReportingWorker,
    authAttemptWorker,
];

ALL_WORKERS.forEach(registerWorkerLifecycleLogging);

export {
    emailWorker,
    paymentWorker,
    escrowReleaseWorker,
    reportWorker,
    sessionReminderWorker,
    sessionNoShowWorker,
    notificationCleanupWorker,
    maintenanceWorker,
    startScheduler,
    stopScheduler,
    stellarTxWorker,
    escrowCheckWorker,
    notificationsWorker,
    webhookDeliveryWorker,
    transcriptionWorker,
    domainEventsWorker,
    qualityScoreWorker,
    startRetentionEnforcementWorker,
    stopRetentionEnforcementWorker,
    startOutboxWorker,
    stopOutboxWorker,
    recordingCleanupWorker,
    analyticsRefreshWorker,
    insightGenerationWorker,
    incidentHandlerWorker,
    onboardingNudgeWorker,
    taxReportingWorker,
    authAttemptWorker,
    accountDeletionWorker,
    analyticsPipelineWorker,
    dynamicWorker,
    parallelEtlWorker,
    reputationSyncWorker,
    scalingOptimizerWorker,
    securityAnalysisWorker,
    vestingSyncWorker,
};
