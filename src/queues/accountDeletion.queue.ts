import { Queue } from "bullmq";
import { redisConnection, defaultJobOptions, QUEUE_NAMES } from "./queue.config";

export const ACCOUNT_DELETION_QUEUE = QUEUE_NAMES.ACCOUNT_DELETION;

export interface AccountDeletionJobData {
  jobType: "account-deletion";
}

export const accountDeletionQueue = new Queue<AccountDeletionJobData>(
  ACCOUNT_DELETION_QUEUE,
  { connection: redisConnection, defaultJobOptions },
);
