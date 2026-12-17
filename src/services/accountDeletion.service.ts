import crypto from "crypto";
import pool from "../config/database";
import { EmailService } from "./email.service";
import { enqueueEmail } from "../queues/email.queue";
import { logger } from "../utils/logger.utils";
import { CacheService } from "./cache.service";
import { PoolClient } from "pg";

const GRACE_PERIOD_DAYS = 30;

/**
 * Your Whitelist: Ensures we only delete from approved tables
 * and prevents SQL injection via dynamic table names.
 */
interface WhitelistEntry {
  tableName: string;
  whereColumn: string;
}

const DELETION_WHITELIST: WhitelistEntry[] = [
  { tableName: "users", whereColumn: "id" },
  { tableName: "profiles", whereColumn: "user_id" },
  { tableName: "sessions", whereColumn: "user_id" },
  { tableName: "refresh_tokens", whereColumn: "user_id" },
  { tableName: "bookings", whereColumn: "mentee_id" },
  { tableName: "bookings", whereColumn: "mentor_id" },
  { tableName: "reviews", whereColumn: "reviewer_id" },
  { tableName: "payments", whereColumn: "user_id" },
  { tableName: "notifications", whereColumn: "user_id" },
  { tableName: "user_preferences", whereColumn: "user_id" },
  { tableName: "escrow_transactions", whereColumn: "buyer_id" },
  { tableName: "escrow_transactions", whereColumn: "seller_id" },
  { tableName: "disputes", whereColumn: "initiator_id" },
  { tableName: "meeting_participants", whereColumn: "user_id" },
  { tableName: "oauth_tokens", whereColumn: "user_id" },
  { tableName: "push_tokens", whereColumn: "user_id" },
  { tableName: "messages", whereColumn: "sender_id" },
  { tableName: "booking_notes", whereColumn: "author_id" },
];

interface DeletionRequestRow {
  id: string;
  email: string;
  full_name: string | null;
  deletion_requested_at: Date | null;
  deletion_scheduled_for: Date | null;
  deletion_completed_at: Date | null;
  deletion_failed_at?: Date | null;
  deletion_error?: string | null;
  deletion_retry_count?: number;
}

interface DeletionResult {
  userId: string;
  success: boolean;
  error?: string;
}

function formatDeletionDate(date: Date | null): string {
  if (!date) return "N/A";
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

async function sendDeletionRequestedEmail(
  row: DeletionRequestRow,
): Promise<void> {
  try {
    await enqueueEmail({
      to: [row.email],
      subject: "Your MentorMinds account deletion is scheduled",
      templateId: "account_deletion_requested",
      templateData: {
        userName: row.full_name || "there",
        gracePeriodDays: GRACE_PERIOD_DAYS,
        scheduledFor: formatDeletionDate(row.deletion_scheduled_for),
        platformUrl: process.env.APP_URL || "https://mentorsmind.com",
        supportUrl:
          process.env.SUPPORT_URL || "https://mentorsmind.com/support",
      },
    });
  } catch (error) {
    logger.warn("Failed to enqueue account deletion request email", {
      userId: row.id,
      error,
    });
  }
}

async function sendDeletionCancelledEmail(
  row: DeletionRequestRow,
): Promise<void> {
  try {
    await enqueueEmail({
      to: [row.email],
      subject: "Your MentorMinds account deletion was cancelled",
      templateId: "account_deletion_cancelled",
      templateData: {
        userName: row.full_name || "there",
        platformUrl: process.env.APP_URL || "https://mentorsmind.com",
        supportUrl:
          process.env.SUPPORT_URL || "https://mentorsmind.com/support",
      },
    });
  } catch (error) {
    logger.warn("Failed to enqueue account deletion cancellation email", {
      userId: row.id,
      error,
    });
  }
}

function isValidDeletionTarget(
  tableName: string,
  whereColumn: string,
): boolean {
  return DELETION_WHITELIST.some(
    (entry) =>
      entry.tableName === tableName && entry.whereColumn === whereColumn,
  );
}

async function deleteFromTableIfPresent(
  client: PoolClient,
  tableName: string,
  whereColumn: string,
  userId: string,
): Promise<void> {
  if (!isValidDeletionTarget(tableName, whereColumn)) {
    throw new Error(`Invalid deletion target: ${tableName}.${whereColumn}`);
  }

  const { rows } = await client.query(
    `SELECT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'public' AND table_name = $1
     ) AS present`,
    [tableName],
  );

  if (rows[0]?.present) {
    await client.query(
      `DELETE FROM "${tableName}" WHERE "${whereColumn}" = $1`,
      [userId],
    );
  }
}

async function anonymizeAuditLogsIfPresent(
  client: PoolClient,
  userId: string,
  pseudonym: string,
): Promise<void> {
  const { rows } = await client.query(
    `SELECT EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'audit_logs'
     ) AS present`,
  );

  if (rows[0]?.present) {
    await client.query(
      `UPDATE audit_logs
          SET user_id = NULL,
              ip_address = NULL,
              user_agent = NULL,
              metadata = jsonb_build_object(
                'anonymizedUserId', $2,
                'anonymizedAt', NOW()
              ),
              hash_algorithm = 'hmac-sha256-redacted'
        WHERE user_id = $1`,
      [userId, pseudonym],
    );
  }
}

export const accountDeletionService = {
  async getDeletionRequestById(
    requestId: string,
  ): Promise<DeletionRequestRow | null> {
    const { rows } = await pool.query<DeletionRequestRow>(
      `SELECT id, email, full_name, deletion_requested_at,
              deletion_scheduled_for, deletion_completed_at
         FROM users
        WHERE id = $1
        LIMIT 1`,
      [requestId],
    );
    return rows[0] ?? null;
  },

  async requestDeletion(userId: string): Promise<DeletionRequestRow> {
    const { rows } = await pool.query<DeletionRequestRow>(
      `UPDATE users
          SET deletion_requested_at = NOW(),
              deletion_scheduled_for = NOW() + INTERVAL '30 days',
              deletion_cancelled_at = NULL,
              token_invalid_before = NOW(),
              updated_at = NOW()
        WHERE id = $1 AND deletion_completed_at IS NULL
        RETURNING id, email, full_name, deletion_requested_at, 
                  deletion_scheduled_for, deletion_completed_at`,
      [userId],
    );

    if (!rows[0]) throw new Error("User not found");

    // token_invalid_before just moved; drop cached "valid" verdicts
    await CacheService.invalidatePattern(`auth:revoked:${userId}:*`);

    await Promise.all([
      pool.query(
        `UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = $1`,
        [userId],
      ),
      pool.query(`UPDATE sessions SET revoked_at = NOW() WHERE user_id = $1`, [
        userId,
      ]),
    ]);
    await CacheService.invalidatePattern(`token:revoked:${userId}:*`);

    await sendDeletionRequestedEmail(rows[0]);
    return rows[0];
  },

  async cancelDeletion(userId: string): Promise<DeletionRequestRow | null> {
    const { rows } = await pool.query<DeletionRequestRow>(
      `UPDATE users
          SET deletion_requested_at = NULL,
              deletion_scheduled_for = NULL,
              deletion_cancelled_at = NOW(),
              updated_at = NOW()
        WHERE id = $1 AND deletion_requested_at IS NOT NULL AND deletion_completed_at IS NULL
        RETURNING id, email, full_name, deletion_requested_at, 
                  deletion_scheduled_for, deletion_completed_at`,
      [userId],
    );
    if (rows[0]) {
      await sendDeletionCancelledEmail(rows[0]);
    }
    return rows[0] ?? null;
  },

  /**
   * Process all due deletions with error isolation.
   * Each user's deletion is wrapped in try-catch to prevent one failure from stopping the batch.
   * @returns Object containing total processed, successful, and failed counts
   */
  async processDueDeletions(): Promise<{
    total: number;
    successful: number;
    failed: number;
    results: DeletionResult[];
  }> {
    const { rows } = await pool.query<DeletionRequestRow>(
      `SELECT id, email, full_name, deletion_requested_at, deletion_scheduled_for, 
              deletion_failed_at, deletion_error, deletion_retry_count
       FROM users
       WHERE deletion_requested_at IS NOT NULL 
         AND deletion_completed_at IS NULL
         AND deletion_scheduled_for <= NOW()`,
    );

    const results: DeletionResult[] = [];
    let successful = 0;
    let failed = 0;

    for (const row of rows) {
      try {
        await this.eraseUser(row);
        results.push({ userId: row.id, success: true });
        successful++;
        logger.info("User deletion completed successfully", { userId: row.id });
      } catch (error) {
        failed++;
        const errorMessage =
          error instanceof Error ? error.message : String(error);
        results.push({ userId: row.id, success: false, error: errorMessage });

        logger.error("User deletion failed", {
          userId: row.id,
          email: row.email,
          retryCount: row.deletion_retry_count || 0,
          error: errorMessage,
        });

        // Mark the deletion as failed in the database
        await this.markDeletionFailed(row.id, errorMessage);
      }
    }

    return { total: rows.length, successful, failed, results };
  },

  /**
   * Erase a user's data from the system.
   * This performs a complete deletion of user data across all tables,
   * followed by anonymization of the user record.
   *
   * Note: The deletion confirmation email is sent to the user's original email
   * (captured before anonymization) after the database transaction commits.
   * If email sending fails, it's logged but doesn't roll back the deletion.
   *
   * @param row - The user deletion request row
   * @throws Error if the database transaction fails
   */
  async eraseUser(row: DeletionRequestRow): Promise<void> {
    const client = await pool.connect();
    const emailToNotify = row.email; // Capture original email before anonymization
    const anonymizedEmail = `deleted+${crypto.createHash("sha256").update(`${row.id}:${row.email}`).digest("hex").slice(0, 24)}@deleted.local`;
    const auditPseudonym = crypto
      .createHash("sha256")
      .update(`audit-log-user:${row.id}`)
      .digest("hex");

    try {
      await client.query("BEGIN");

      // Apply your whitelist-protected cleanup for all mapped tables
      await anonymizeAuditLogsIfPresent(client, row.id, auditPseudonym);
      await deleteFromTableIfPresent(
        client,
        "meeting_participants",
        "user_id",
        row.id,
      );
      await deleteFromTableIfPresent(
        client,
        "disputes",
        "initiator_id",
        row.id,
      );
      await deleteFromTableIfPresent(
        client,
        "escrow_transactions",
        "buyer_id",
        row.id,
      );
      await deleteFromTableIfPresent(
        client,
        "escrow_transactions",
        "seller_id",
        row.id,
      );
      await deleteFromTableIfPresent(client, "reviews", "reviewer_id", row.id);
      await deleteFromTableIfPresent(client, "bookings", "mentee_id", row.id);
      await deleteFromTableIfPresent(client, "bookings", "mentor_id", row.id);
      await deleteFromTableIfPresent(
        client,
        "notifications",
        "user_id",
        row.id,
      );
      await deleteFromTableIfPresent(client, "payments", "user_id", row.id);
      await deleteFromTableIfPresent(
        client,
        "user_preferences",
        "user_id",
        row.id,
      );
      await deleteFromTableIfPresent(client, "profiles", "user_id", row.id);

      // Core infrastructure cleanup
      await deleteFromTableIfPresent(client, "messages", "sender_id", row.id);
      await deleteFromTableIfPresent(
        client,
        "booking_notes",
        "author_id",
        row.id,
      );
      await deleteFromTableIfPresent(client, "push_tokens", "user_id", row.id);
      await deleteFromTableIfPresent(
        client,
        "refresh_tokens",
        "user_id",
        row.id,
      );
      await deleteFromTableIfPresent(client, "sessions", "user_id", row.id);
      await deleteFromTableIfPresent(client, "oauth_tokens", "user_id", row.id);

      // Final Anonymization (PII Scrubbing) - anonymizedEmail is set here
      await client.query(
        `UPDATE users 
            SET full_name = 'Deleted User', email = $2, avatar_url = NULL, bio = NULL, username = NULL,
                phone_number_encrypted = NULL, date_of_birth_encrypted = NULL,
                government_id_number_encrypted = NULL, bank_account_details_encrypted = NULL,
                pii_encryption_version = NULL, deletion_completed_at = NOW(), deleted_at = NOW(), 
                deletion_failed_at = NULL, deletion_error = NULL, updated_at = NOW()
          WHERE id = $1`,
        [row.id, anonymizedEmail],
      );

      // Anonymize Transactions (Keep for audit but decouple from user)
      await client.query(
        `UPDATE transactions SET metadata = COALESCE(metadata, '{}'::jsonb) || 
         jsonb_build_object('anonymizedUserId', $1, 'anonymizedAt', NOW()) WHERE user_id = $1`,
        [row.id],
      );

      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }

    // Notify user post-erasure using original email (emailToNotify)
    // If this fails, the deletion has already succeeded - we just log the email failure
    try {
      const emailService = new EmailService();
      await emailService.sendEmail({
        to: [emailToNotify],
        subject: "Your MentorMinds account has been deleted",
        templateId: "account_deletion_completed",
        templateData: {
          userName: row.full_name || "there",
          platformUrl: process.env.APP_URL || "https://mentorsmind.com",
          supportUrl:
            process.env.SUPPORT_URL || "https://mentorsmind.com/support",
        },
        textContent:
          "Your account deletion request has been completed and your personal data has been erased or anonymized.",
      });
    } catch (error) {
      // Email failure is logged but doesn't fail the deletion
      // The user's data has been successfully erased at this point
      logger.warn("Failed to send deletion confirmation email", {
        userId: row.id,
        error,
      });
    }
  },

  getGracePeriodDays(): number {
    return GRACE_PERIOD_DAYS;
  },

  /**
   * Mark a deletion attempt as failed and increment retry count
   */
  async markDeletionFailed(
    userId: string,
    errorMessage: string,
  ): Promise<void> {
    await pool.query(
      `UPDATE users 
       SET deletion_failed_at = NOW(),
           deletion_error = $2,
           deletion_retry_count = COALESCE(deletion_retry_count, 0) + 1,
           updated_at = NOW()
       WHERE id = $1`,
      [userId, errorMessage.substring(0, 1000)], // Limit error message length
    );
  },

  /**
   * Retry failed deletions (up to a maximum retry count)
   * @param maxRetries - Maximum number of retry attempts (default: 3)
   * @returns Object containing retry results
   */
  async retryFailedDeletions(maxRetries: number = 3): Promise<{
    total: number;
    successful: number;
    failed: number;
    results: DeletionResult[];
  }> {
    const { rows } = await pool.query<DeletionRequestRow>(
      `SELECT id, email, full_name, deletion_requested_at, deletion_scheduled_for,
              deletion_failed_at, deletion_error, deletion_retry_count
       FROM users
       WHERE deletion_failed_at IS NOT NULL 
         AND deletion_completed_at IS NULL
         AND COALESCE(deletion_retry_count, 0) < $1
       ORDER BY deletion_failed_at ASC`,
      [maxRetries],
    );

    const results: DeletionResult[] = [];
    let successful = 0;
    let failed = 0;

    for (const row of rows) {
      try {
        await this.eraseUser(row);
        results.push({ userId: row.id, success: true });
        successful++;
        logger.info("User deletion retry succeeded", {
          userId: row.id,
          retryCount: row.deletion_retry_count || 0,
        });
      } catch (error) {
        failed++;
        const errorMessage =
          error instanceof Error ? error.message : String(error);
        results.push({ userId: row.id, success: false, error: errorMessage });

        logger.error("User deletion retry failed", {
          userId: row.id,
          retryCount: (row.deletion_retry_count || 0) + 1,
          error: errorMessage,
        });

        await this.markDeletionFailed(row.id, errorMessage);
      }
    }

    return { total: rows.length, successful, failed, results };
  },

  /**
   * List all deletion requests including failed ones
   * @param includeCompleted - Whether to include completed deletions
   * @returns Array of deletion request rows
   */
  async listDeletionRequests(
    includeCompleted: boolean = false,
  ): Promise<DeletionRequestRow[]> {
    const whereClause = includeCompleted
      ? ""
      : "WHERE deletion_completed_at IS NULL";

    const { rows } = await pool.query<DeletionRequestRow>(
      `SELECT id, email, full_name, deletion_requested_at, deletion_scheduled_for,
              deletion_completed_at, deletion_failed_at, deletion_error, deletion_retry_count
       FROM users
       ${whereClause}
       ORDER BY 
         CASE 
           WHEN deletion_failed_at IS NOT NULL THEN 1
           WHEN deletion_scheduled_for IS NOT NULL THEN 2
           ELSE 3
         END,
         deletion_requested_at DESC`,
    );

    return rows;
  },
};
