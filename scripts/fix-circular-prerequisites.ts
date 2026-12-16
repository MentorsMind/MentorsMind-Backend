import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { config } from '../src/config/database';
import { logger } from '../src/utils/logger.utils';
import { PrerequisiteValidatorService } from '../src/services/prerequisite-validator.service';

/**
 * One-off migration script to fix circular prerequisites.
 *
 * This script scans all prerequisites and removes any circular references
 * (e.g. A -> B -> A) that would prevent tasks from being completed.
 *
 * Usage:
 *   npx ts-node scripts/fix-circular-prerequisites.ts
 */

async function fixCircularPrerequisites(): Promise<void> {
  const pool = new Pool({ connectionString: config.databaseUrl });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  try {
    logger.info('Starting circular prerequisite remediation...');

    const validator = new PrerequisiteValidatorService(prisma);

    const cycles = await validator.findAllCircularPrerequisites();

    if (cycles.length === 0) {
      logger.info('No circular prerequisites found. Nothing to fix.');
      return;
    }

    logger.warn(`Found ${cycles.length} circular prerequisite chain(s).`);

    let removedCount = 0;

    for (const cycle of cycles) {
      logger.info(
        `Removing circular prerequisite: ${cycle.prerequisiteId} -> ${cycle.taskId}`,
      );

      await prisma.taskPrerequisite.delete({
        where: { id: cycle.id },
      });

      removedCount += 1;
    }

    logger.info(
      `Circular prerequisite remediation complete. Removed ${removedCount} reference(s).`,
    );
  } catch (error) {
    logger.error('Failed to fix circular prerequisites:', error);
    throw error;
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

if (require.main === module) {
  fixCircularPrerequisites()
    .then(() => {
      logger.info('Migration script finished successfully.');
      process.exit(0);
    })
    .catch((error) => {
      logger.error('Migration script failed:', error);
      process.exit(1);
    });
}

export default fixCircularPrerequisites;