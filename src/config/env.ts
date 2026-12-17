import { z } from "zod";
import * as dotenv from "dotenv";
import * as path from "path";

// Load environment-specific .env file, then allow .env.local to override
const NODE_ENV = process.env.NODE_ENV || "development";

dotenv.config({ path: path.resolve(process.cwd(), ".env") });
dotenv.config({
  path: path.resolve(process.cwd(), `.env.${NODE_ENV}`),
  override: true,
});
dotenv.config({
  path: path.resolve(process.cwd(), ".env.local"),
  override: true,
});

// ---------------------------------------------------------------------------
// Schema
// ---------------------------------------------------------------------------
export const envSchema = z.object({
  // Server

  // Multi-Region Overrides
  REGION_US_EAST_1_DB_HOST: z.string().optional(),
  REGION_US_EAST_1_DB_PORT: z.string().optional(),
  REGION_US_EAST_1_POOL_SIZE: z.string().optional(),
  REGION_US_EAST_1_REPLICA_1_HOST: z.string().optional(),
  REGION_US_EAST_1_CACHE_HOST: z.string().optional(),
  REGION_US_EAST_1_BROKER_HOST: z.string().optional(),

  REGION_EU_WEST_1_DB_HOST: z.string().optional(),
  REGION_EU_WEST_1_DB_PORT: z.string().optional(),
  REGION_EU_WEST_1_POOL_SIZE: z.string().optional(),
  REGION_EU_WEST_1_REPLICA_1_HOST: z.string().optional(),
  REGION_EU_WEST_1_CACHE_HOST: z.string().optional(),
  REGION_EU_WEST_1_BROKER_HOST: z.string().optional(),

  REGION_AP_SOUTHEAST_1_DB_HOST: z.string().optional(),
  REGION_AP_SOUTHEAST_1_DB_PORT: z.string().optional(),
  REGION_AP_SOUTHEAST_1_POOL_SIZE: z.string().optional(),
  REGION_AP_SOUTHEAST_1_REPLICA_1_HOST: z.string().optional(),
  REGION_AP_SOUTHEAST_1_CACHE_HOST: z.string().optional(),
  REGION_AP_SOUTHEAST_1_BROKER_HOST: z.string().optional(),
  
  MULTI_REGION_ENABLED: z.string().optional(),
  PRIMARY_REGION: z.string().optional(),
  ACTIVE_REGIONS: z.string().optional(),
  OVERRIDE_REGION: z.string().optional(),
  DB_SSL: z.string().optional(),

  NODE_ENV: z
    .enum(["development", "test", "production", "staging"])
    .default("development"),
  PORT: z.string().regex(/^\d+$/, "PORT must be a number").default("5000"),
  API_VERSION: z.string().default("v1"),
  /** Request timeout in ms before a middleware answers with 408 (issue #1114) */
  REQUEST_TIMEOUT_MS: z
    .string()
    .regex(/^\d+$/, "REQUEST_TIMEOUT_MS must be a non-negative integer")
    .default("30000"),

  // Database
  DATABASE_URL: z.string().url("DATABASE_URL must be a valid URL"),
  DB_HOST: z.string().default("localhost"),
  DB_PORT: z
    .string()
    .regex(/^\d+$/, "DB_PORT must be a number")
    .default("5432"),
  DB_NAME: z.string().default("mentorminds"),
  DB_USER: z.string().default("postgres"),
  DB_PASSWORD: z.string().min(1, "DB_PASSWORD is required"),
  DB_POOL_MAX: z.string().regex(/^\d+$/).default("20"),
  DB_POOL_MIN: z.string().regex(/^\d+$/).default("4"),
  DB_IDLE_TIMEOUT_MS: z.string().regex(/^\d+$/).default("30000"),
  DB_CONNECTION_TIMEOUT_MS: z.string().regex(/^\d+$/).default("2000"),
  DB_STATEMENT_TIMEOUT_MS: z.string().regex(/^\d+$/).default("10000"),
  DB_POOL_EXHAUSTION_THRESHOLD: z.string().regex(/^\d+$/).default("90"),
  DB_CIRCUIT_BREAKER_ENABLED: z.enum(["true", "false"]).default("true"),

  // JWT — supports dual secrets for zero-downtime rotation
  JWT_SECRET: z.string().min(64, "JWT_SECRET must be at least 64 characters"), // Increased from 32
  JWT_EXPIRES_IN: z.string().default("15m"), // Reduced from 7d for better security
  JWT_REFRESH_SECRET: z
    .string()
    .min(64, "JWT_REFRESH_SECRET must be at least 64 characters"), // Increased from 32
  JWT_REFRESH_EXPIRES_IN: z.string().default("7d"), // Reduced from 30d
  /** Previous JWT secret — accepted during rotation window, then removed. */
  JWT_SECRET_PREVIOUS: z.string().optional(),
  PII_ENCRYPTION_KEYS: z.string().min(1, "PII_ENCRYPTION_KEYS is required in production").optional(),
  PII_ENCRYPTION_CURRENT_KEY_VERSION: z.string().default("1"),

  // File Signing — separate secret for file access tokens (prevents conflation with JWT_SECRET)
  FILE_SIGNING_SECRET: z
    .string()
    .min(64, "FILE_SIGNING_SECRET must be at least 64 characters"), // Increased from 32

  // Cache Key Signing (issue #716) — HMACs the userId component of authenticated
  // cache keys so keys can't be guessed/enumerated. Falls back to FILE_SIGNING_SECRET
  // when unset so existing deployments don't need a new required secret.
  CACHE_KEY_HMAC_SECRET: z.string().min(64).optional(), // Increased from 32

  // Stellar
  STELLAR_NETWORK: z.enum(["testnet", "mainnet"]).default("testnet"),
  STELLAR_USDC_TESTNET_ISSUER: z.string().regex(/^G[A-Z2-7]{55}$/).optional(),
  STELLAR_USDC_MAINNET_ISSUER: z
    .string()
    .regex(/^G[A-Z2-7]{55}$/)
    .default("GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN"),
  STELLAR_PYUSD_TESTNET_ISSUER: z.string().regex(/^G[A-Z2-7]{55}$/).optional(),
  STELLAR_PYUSD_MAINNET_ISSUER: z
    .string()
    .regex(/^G[A-Z2-7]{55}$/)
    .default("GCZJM35NKGVK47BB4SPBDV25477PZYIYPVVG453LPYFNXLS3FGHDXOCM"),
  STELLAR_API_TIMEOUT_MS: z
    .string()
    .regex(/^\d+$/, "STELLAR_API_TIMEOUT_MS must be a non-negative integer")
    .default("10000"),
  STELLAR_HORIZON_URL: z
    .string()
    .url("STELLAR_HORIZON_URL must be a valid URL"),
  SOROBAN_RPC_URL: z
    .string()
    .url("SOROBAN_RPC_URL must be a valid URL")
    .default("https://soroban-testnet.stellar.org"),
  PLATFORM_PUBLIC_KEY: z.string().optional(),
  PLATFORM_SECRET_KEY: z.preprocess(
    (value) =>
      typeof value === "string" && value.trim() === ""
        ? undefined
        : typeof value === "string"
          ? value.trim()
          : value,
    z
      .string()
      .regex(
        /^S[A-Z2-7]{55}$/,
        "PLATFORM_SECRET_KEY must be a valid Stellar secret seed",
      )
      .optional(),
  ),
  SOROBAN_VESTING_CONTRACT_ADDRESS: z.string().optional(),
  VESTING_CONTRACT_ADDRESS: z.string().optional(),
  /** Public key of the HSM-provisioned platform Stellar key (issue #982) */
  STELLAR_FUNDING_PUBLIC_KEY: z.string().optional(),
  /** Timeout in ms for Stellar Horizon HTTP requests (issue #1215) */
  STELLAR_REQUEST_TIMEOUT_MS: z
    .string()
    .regex(/^\d+$/, "STELLAR_REQUEST_TIMEOUT_MS must be a non-negative integer")
    .refine((value) => Number(value) > 0, "STELLAR_REQUEST_TIMEOUT_MS must be positive")
    .default("10000"),
  /** Initial XLM balance for newly created Stellar wallets; >= 1 XLM base reserve. */
  STELLAR_STARTING_BALANCE: z
    .string()
    .regex(/^\d+(\.\d{1,7})?$/, "STELLAR_STARTING_BALANCE must be a positive decimal string")
    .refine((value) => Number(value) >= 1, "STELLAR_STARTING_BALANCE must be at least 1 XLM")
    .default("1.5"),

  // CORS
  CORS_ORIGIN: z
    .string()
    .default("http://localhost:3000,http://localhost:5173"),
  /**
   * Preflight cache duration in seconds (sent as Access-Control-Max-Age).
   * Default: 86400 (24 h). Set to 0 to disable caching during development.
   */
  CORS_MAX_AGE: z
    .string()
    .regex(/^\d+$/, "CORS_MAX_AGE must be a non-negative integer")
    .default("86400"),

  // Rate Limiting
  RATE_LIMIT_WINDOW_MS: z
    .string()
    .regex(/^\d+$/, "RATE_LIMIT_WINDOW_MS must be a positive integer")
    .transform(Number)
    .refine(v => v >= 1000, "Must be at least 1000ms")
    .default(900000),
  RATE_LIMIT_MAX_REQUESTS: z
    .string()
    .regex(/^\d+$/, "RATE_LIMIT_MAX_REQUESTS must be a positive integer")
    .transform(Number)
    .refine(v => v >= 1 && v <= 10000, "Must be between 1 and 10000")
    .default(100),

  // Email (SMTP)
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.string().regex(/^\d+$/).default("587"),
  SMTP_SECURE: z.enum(["true", "false"]).default("false"),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  GMAIL_USER: z.string().optional(),
  GMAIL_PASS: z.string().optional(),
  FROM_EMAIL: z.string().email().default("noreply@mentorminds.com"),
  ADMIN_ALERT_EMAIL: z.string().email().optional(),

  // Email provider selection: sendgrid | mailgun | smtp (default: smtp)
  EMAIL_PROVIDER: z.enum(["sendgrid", "mailgun", "smtp"]).default("smtp"),

  // SendGrid
  SENDGRID_API_KEY: z.string().optional(),

  // Mailgun
  MAILGUN_API_KEY: z.string().optional(),
  MAILGUN_DOMAIN: z.string().optional(),
  MAILGUN_HOST: z.string().default("api.mailgun.net"),

  // Webhook secret for validating bounce/complaint callbacks
  EMAIL_WEBHOOK_SECRET: z.string().optional(),

  // Redis
  REDIS_URL: z.string().url("REDIS_URL must be a valid URL").optional(),
  REDIS_CLUSTER_ENABLED: z.enum(["true", "false"]).default("false"),
  REDIS_CLUSTER_NODES: z.string().optional(),
  REDIS_TLS_ENABLED: z.enum(["true", "false"]).default("false"),

  // Microservices
  AUTH_SERVICE_URL: z.string().url().optional(),
  USER_SERVICE_URL: z.string().url().optional(),
  BOOKING_SERVICE_URL: z.string().url().optional(),
  PAYMENT_SERVICE_URL: z.string().url().optional(),
  NOTIFICATION_SERVICE_URL: z.string().url().optional(),
  ANALYTICS_SERVICE_URL: z.string().url().optional(),

  // Firebase (push notifications)
  FIREBASE_PROJECT_ID: z.string().optional(),
  FIREBASE_PRIVATE_KEY: z.string().optional(),
  FIREBASE_CLIENT_EMAIL: z.string().optional(),

  // APNS (Apple Push Notification Service) — configured via FCM APNS bridge
  APNS_KEY_ID: z.string().optional(),
  APNS_TEAM_ID: z.string().optional(),
  APNS_BUNDLE_ID: z.string().optional(),

  // Monitoring / Prometheus
  PROMETHEUS_ENABLED: z.enum(["true", "false"]).default("false"),
  PROMETHEUS_PORT: z
    .string()
    .regex(/^\d+$/, "PROMETHEUS_PORT must be a number")
    .default("9090"),
  PROMETHEUS_ENDPOINT: z.string().default("/metrics"),
  HEALTH_CHECK_INTERVAL: z
    .string()
    .regex(/^\d+$/, "HEALTH_CHECK_INTERVAL must be a number")
    .default("30000"),
  HEALTH_CHECK_TIMEOUT: z
    .string()
    .regex(/^\d+$/, "HEALTH_CHECK_TIMEOUT must be a number")
    .default("5000"),

  // Admin IP Whitelist
  ADMIN_IP_WHITELIST: z.string().default(""),

  // Instance identity (set by orchestrator, e.g. Kubernetes pod name or Docker --name)
  // Falls back to hostname at runtime when absent.
  INSTANCE_ID: z.string().optional(),

  // Logging
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),

  // Security (Enhanced)
  BCRYPT_ROUNDS: z.string().regex(/^\d+$/).default("12"), // Increased from 10
  ENCRYPTION_KEY: z
    .string()
    .min(64, "ENCRYPTION_KEY must be at least 64 characters"), // Increased from 32
  MFA_TOTP_ISSUER: z.string().default("MentorMinds"),

  // WebAuthn / FIDO2
  MFA_WEBAUTHN_RP_NAME: z.string().default("MentorMinds"),
  MFA_WEBAUTHN_RP_ID: z.string().default("localhost"),
  MFA_WEBAUTHN_ORIGINS: z
    .string()
    .default("http://localhost:3000,http://localhost:5173"),

  // SMS MFA (Twilio or AWS SNS)
  SMS_PROVIDER: z.enum(["twilio", "aws_sns", "mock"]).default("mock"),
  TWILIO_ACCOUNT_SID: z.string().optional(),
  TWILIO_AUTH_TOKEN: z.string().optional(),
  TWILIO_FROM_NUMBER: z.string().optional(),
  AWS_SNS_REGION: z.string().optional(),

  // Session Security (Enhanced)
  SESSION_MAX_CONCURRENT: z.string().regex(/^\d+$/).default("0"),
  SESSION_AUTO_REVOKE_HIJACK: z.enum(["true", "false"]).default("true"),
  SESSION_MFA_STEPUP_THRESHOLD: z.string().regex(/^\d+$/).default("0"),
  SESSION_FINGERPRINT_SALT: z.string().default("mentorminds-session-fp-v1"),
  REFRESH_TOKEN_COOKIE: z.string().default("mm_refresh"),
  SESSION_SECURITY_SKIP_PATHS: z.string().default("/health,/metrics,/static"),

  // Geo IP
  GEO_PROVIDER: z.enum(["ipinfo", "ip-api", "maxmind"]).default("ip-api"),
  GEO_IPINFO_TOKEN: z.string().optional(),
  MAXMIND_ACCOUNT_ID: z.string().optional(),
  MAXMIND_LICENSE_KEY: z.string().optional(),

  // Session Security
  SESSION_TIMEOUT_MINUTES: z.string().regex(/^\d+$/).default("30"),
  MAX_LOGIN_ATTEMPTS: z.string().regex(/^\d+$/).default("5"),
  ACCOUNT_LOCKOUT_DURATION_MINUTES: z.string().regex(/^\d+$/).default("15"),
  
  // Password Policy
  PASSWORD_HISTORY_COUNT: z.string().regex(/^\d+$/).default("12"),
  PASSWORD_EXPIRY_DAYS: z.string().regex(/^\d+$/).default("90"),
  
  // API Security
  API_KEY_ROTATION_INTERVAL_DAYS: z.string().regex(/^\d+$/).default("30"),
  WEBHOOK_SIGNATURE_TOLERANCE_SECONDS: z.string().regex(/^\d+$/).default("300"),
  
  // Security Headers
  SECURITY_HEADERS_ENABLED: z.enum(["true", "false"]).default("true"),
  CONTENT_SECURITY_POLICY_STRICT: z.enum(["true", "false"]).default("true"),
  
  // IP Security
  TRUSTED_PROXIES: z.string().default(""), // Comma-separated list of trusted proxy IPs
  MAX_REQUEST_SIZE_MB: z.string().regex(/^\d+$/).default("10"),
  
  // Audit & Compliance
  AUDIT_LOG_RETENTION_DAYS: z.string().regex(/^\d+$/).default("2555"), // 7 years
  AUDIT_HMAC_SECRET: z.string().min(32, "AUDIT_HMAC_SECRET must be at least 32 characters for SOC 2 compliance"),
  PCI_COMPLIANCE_MODE: z.enum(["true", "false"]).default("false"),
  GDPR_COMPLIANCE_MODE: z.enum(["true", "false"]).default("true"),

  // Platform
  PLATFORM_FEE_PERCENTAGE: z.string().regex(/^\d+$/).default("10"),

  // Secrets management
  SECRETS_PROVIDER: z.enum(["env", "aws", "vault"]).default("env"),
  AWS_REGION: z.string().default("us-east-1"),
  AWS_S3_BUCKET: z.string().min(1, "AWS_S3_BUCKET is required"),
  AWS_ACCESS_KEY_ID: z.string().min(1, "AWS_ACCESS_KEY_ID is required"),
  AWS_SECRET_ACCESS_KEY: z.string().min(1, "AWS_SECRET_ACCESS_KEY is required"),
  AWS_SECRET_ID: z.string().optional(),
  AWS_TRANSCRIBE_REGION: z.string().optional(), // defaults to AWS_REGION if not set
  VAULT_ADDR: z.string().url().optional(),
  VAULT_TOKEN: z.string().optional(),
  VAULT_SECRET_PATH: z.string().optional(),

  // Sentry
  SENTRY_DSN: z.string().optional(),
  DAILY_API_KEY: z.string().optional(),
  APP_BASE_URL: z.string().url().default("http://localhost:5000"),
  APP_CLIENT_URL: z.string().url().default("http://localhost:3000"),
  FRONTEND_URL: z.string().url().default("http://localhost:3000"),

  // Stripe
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),

  // Deep Linking
  DEEP_LINK_SCHEME: z.string().default("mentorminds"),
  IOS_BUNDLE_ID: z.string().default("com.mentorminds.app"),
  ANDROID_PACKAGE_NAME: z.string().default("com.mentorminds.app"),
  IOS_APP_STORE_URL: z.string().url().optional(),
  ANDROID_PLAY_STORE_URL: z.string().url().optional(),

  // CDN
  CDN_PROVIDER: z.enum(["cloudfront", "cloudflare", "fastly"]).optional(),
  CDN_BASE_URL: z.string().url().optional(),
  CDN_DOMAINS: z.string().optional(), // Comma-separated list of domains
  CDN_IMAGE_RESIZE: z.enum(["true", "false"]).default("true"),
  CDN_WEBP_CONVERSION: z.enum(["true", "false"]).default("true"),
  CDN_COMPRESSION: z.enum(["true", "false"]).default("true"),
  CDN_CLOUDFRONT_DISTRIBUTION_ID: z.string().optional(),
  CDN_CLOUDFLARE_ZONE_ID: z.string().optional(),
  CDN_CLOUDFLARE_API_TOKEN: z.string().optional(),
  CDN_FASTLY_SERVICE_ID: z.string().optional(),
  CDN_FASTLY_API_KEY: z.string().optional(),

  // Elasticsearch / ELK Stack (issue #740)
  ELASTICSEARCH_URL: z.string().url().default("http://localhost:9200"),
  ELASTICSEARCH_USERNAME: z.string().optional(),
  ELASTICSEARCH_PASSWORD: z.string().optional(),
  ELASTICSEARCH_API_KEY: z.string().optional(),
  ELASTICSEARCH_ENABLED: z.enum(["true", "false"]).default("true"),
  ELASTICSEARCH_INDEX_PREFIX: z.string().default("mentorminds"),
  ELASTICSEARCH_REQUEST_TIMEOUT_MS: z.string().regex(/^\d+$/).default("5000"),
  HSTS_MAX_AGE: z.string().regex(/^\d+$/).default("31536000"),
  /** Max log documents to buffer before flushing to Elasticsearch */
  ELK_BATCH_SIZE: z.string().regex(/^\d+$/).default("100"),
  /** Flush interval in ms for the ELK batch transport */
  ELK_FLUSH_INTERVAL_MS: z.string().regex(/^\d+$/).default("5000"),
  /** Max retry attempts for failed ELK bulk requests */
  ELK_MAX_RETRIES: z.string().regex(/^\d+$/).default("3"),

  // Stellar (additional keys)
  STELLAR_FUNDING_SECRET: z.string().optional(),

  // HSM signing (issue #1589) — validated in .superRefine() below when enabled
  HSM_ENABLED: z.enum(["true", "false"]).default("false"),
  HSM_PROVIDER: z.enum(["aws_cloudhsm", "pkcs11", "softhsm"]).optional(),
  /** Public key of the HSM-provisioned Stellar signing key */
  STELLAR_HSM_PUBLIC_KEY: z.string().optional(),
  // AWS CloudHSM credentials
  HSM_AWS_REGION: z.string().optional(),
  HSM_AWS_ACCESS_KEY_ID: z.string().optional(),
  HSM_AWS_SECRET_ACCESS_KEY: z.string().optional(),
  HSM_CLUSTER_ID: z.string().optional(),
  HSM_KEY_ID: z.string().optional(),
  // PKCS#11 / SoftHSM credentials
  HSM_PKCS11_LIBRARY_PATH: z.string().optional(),
  HSM_PKCS11_TOKEN_LABEL: z.string().optional(),
  HSM_PKCS11_PIN: z.string().optional(),
  HSM_PKCS11_SLOT: z.string().optional(),
  HSM_PKCS11_KEY_LABEL: z.string().optional(),

  // Recording / Video
  RECORDING_PROVIDER: z.string().optional(),
  AWS_IVS_CHANNEL_ARN: z.string().optional(),
  AWS_IVS_REGION: z.string().optional(),
  AGORA_APP_ID: z.string().optional(),
  AGORA_APP_CERTIFICATE: z.string().optional(),
  RECORDING_RETENTION_DAYS: z.string().regex(/^\d+$/).default("30"),
  RECORDING_TRANSCRIPTION_ENABLED: z.enum(["true", "false"]).default("false"),
  TRANSCRIPTION_PROVIDER: z.string().optional(),

  // Data Retention
  RETENTION_NOTIFICATIONS_DAYS: z.string().regex(/^\d+$/).default("90"),
  RETENTION_AUDIT_LOGS_YEARS: z.string().regex(/^\d+$/).default("7"),
  RETENTION_PAYMENTS_YEARS: z.string().regex(/^\d+$/).default("7"),
  RETENTION_SESSIONS_YEARS: z.string().regex(/^\d+$/).default("2"),
  // Audit Log Archival (issue #772) — audit rows older than this move from hot
  // PostgreSQL storage to a compressed, S3 Object Lock (WORM) archive, so they
  // remain queryable for RETENTION_AUDIT_LOGS_YEARS without staying in the DB.
  AUDIT_ARCHIVE_AFTER_DAYS: z.string().regex(/^\d+$/).default("90"),

  // API Documentation Portal (issue #784)
  // Enables the /api/v1/sandbox/* routes and adds a "Sandbox" server option
  // to the Swagger UI so third-party developers can try endpoints against
  // fixture data with no real side effects.
  SANDBOX_MODE: z.enum(["true", "false"]).default("false"),

  // Email CDN assets (issue #752)
  // Physical mailing address shown in email footers for CAN-SPAM / GDPR compliance.
  COMPANY_ADDRESS: z.string().default("MentorMinds, Inc. — mentorminds.com"),
  // Base URL for self-hosted email asset icons (logo, social icons).
  // When CDN_BASE_URL is set, EmailCDNService uses it; otherwise this provides
  // the fallback absolute URL prefix so email clients always get absolute URLs.
  EMAIL_ASSETS_BASE_URL: z.string().url().optional(),

  // Multi-region replication & failover (consumed by config/region.config.ts)
  REPLICATION_ENABLED: z.enum(["true", "false"]).optional(),
  REPLICATION_MAX_LAG_MS: z.string().regex(/^\d+$/).optional(),
  REPLICATION_RETRY_MAX_ATTEMPTS: z.string().regex(/^\d+$/).optional(),
  REPLICATION_RETRY_BACKOFF_MS: z.string().regex(/^\d+$/).optional(),
  REPLICATION_RETRY_MAX_BACKOFF_MS: z.string().regex(/^\d+$/).optional(),
  AUTOMATIC_FAILOVER: z.enum(["true", "false"]).optional(),
  HEALTH_CHECK_INTERVAL_MS: z.string().regex(/^\d+$/).optional(),
  CIRCUIT_BREAKER_ENABLED: z.enum(["true", "false"]).optional(),
  CIRCUIT_BREAKER_FAILURE_THRESHOLD: z.string().regex(/^\d+$/).optional(),
  CIRCUIT_BREAKER_RESET_TIMEOUT_MS: z.string().regex(/^\d+$/).optional(),

  // Stale data cleanup (consumed by jobs/stale-data-cleanup.job.ts)
  PUSH_TOKEN_RETENTION_DAYS: z.string().regex(/^\d+$/).optional(),
  NOTIFICATION_DELIVERY_RETENTION_DAYS: z.string().regex(/^\d+$/).optional(),
  WEBHOOK_DELIVERY_RETENTION_DAYS: z.string().regex(/^\d+$/).optional(),
  CHATBOT_MESSAGE_RETENTION_DAYS: z.string().regex(/^\d+$/).optional(),
  STALE_CLEANUP_DRY_RUN: z.enum(["true", "false"]).optional(),
}).superRefine((data, ctx) => {
  if (
    (data.SOROBAN_VESTING_CONTRACT_ADDRESS || data.VESTING_CONTRACT_ADDRESS) &&
    !data.PLATFORM_SECRET_KEY
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message:
        "PLATFORM_SECRET_KEY is required when a vesting contract is configured",
      path: ["PLATFORM_SECRET_KEY"],
    });
  }

  if (['production', 'staging'].includes(data.NODE_ENV) && !data.PII_ENCRYPTION_KEYS) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'PII_ENCRYPTION_KEYS is required in production',
      path: ['PII_ENCRYPTION_KEYS'],
    });
  }
  if (data.NODE_ENV === 'production' && !data.FILE_SIGNING_SECRET) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'FILE_SIGNING_SECRET is required when NODE_ENV=production',
      path: ['FILE_SIGNING_SECRET'],
    });
  }
  if (data.NODE_ENV === 'production' && !data.CACHE_KEY_HMAC_SECRET) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'CACHE_KEY_HMAC_SECRET is required when NODE_ENV=production',
      path: ['CACHE_KEY_HMAC_SECRET'],
    });
  }

  // HSM signing fail-fast validation (issue #1589)
  if (data.HSM_ENABLED === "true") {
    if (!data.HSM_PROVIDER) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "HSM_PROVIDER is required when HSM_ENABLED=true (one of aws_cloudhsm, pkcs11, softhsm)",
        path: ["HSM_PROVIDER"],
      });
    }

    if (!data.STELLAR_HSM_PUBLIC_KEY) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "STELLAR_HSM_PUBLIC_KEY is required when HSM_ENABLED=true",
        path: ["STELLAR_HSM_PUBLIC_KEY"],
      });
    }

    if (data.HSM_PROVIDER === "aws_cloudhsm") {
      if (!data.HSM_AWS_REGION) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            "HSM_AWS_REGION is required when HSM_PROVIDER=aws_cloudhsm",
          path: ["HSM_AWS_REGION"],
        });
      }
      if (!data.HSM_AWS_ACCESS_KEY_ID) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            "HSM_AWS_ACCESS_KEY_ID is required when HSM_PROVIDER=aws_cloudhsm",
          path: ["HSM_AWS_ACCESS_KEY_ID"],
        });
      }
      if (!data.HSM_AWS_SECRET_ACCESS_KEY) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            "HSM_AWS_SECRET_ACCESS_KEY is required when HSM_PROVIDER=aws_cloudhsm",
          path: ["HSM_AWS_SECRET_ACCESS_KEY"],
        });
      }
      if (!data.HSM_CLUSTER_ID) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            "HSM_CLUSTER_ID is required when HSM_PROVIDER=aws_cloudhsm",
          path: ["HSM_CLUSTER_ID"],
        });
      }
      if (!data.HSM_KEY_ID) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "HSM_KEY_ID is required when HSM_PROVIDER=aws_cloudhsm",
          path: ["HSM_KEY_ID"],
        });
      }
    }

    if (data.HSM_PROVIDER === "pkcs11" || data.HSM_PROVIDER === "softhsm") {
      if (!data.HSM_PKCS11_LIBRARY_PATH) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `HSM_PKCS11_LIBRARY_PATH is required when HSM_PROVIDER=${data.HSM_PROVIDER}`,
          path: ["HSM_PKCS11_LIBRARY_PATH"],
        });
      }
      if (!data.HSM_PKCS11_TOKEN_LABEL) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `HSM_PKCS11_TOKEN_LABEL is required when HSM_PROVIDER=${data.HSM_PROVIDER}`,
          path: ["HSM_PKCS11_TOKEN_LABEL"],
        });
      }
      if (!data.HSM_PKCS11_PIN) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `HSM_PKCS11_PIN is required when HSM_PROVIDER=${data.HSM_PROVIDER}`,
          path: ["HSM_PKCS11_PIN"],
        });
      }
    }
  }
});

// ---------------------------------------------------------------------------
// Keys that must never appear in logs or error output
// ---------------------------------------------------------------------------
const SENSITIVE_KEYS = new Set([
  "DB_PASSWORD",
  "JWT_SECRET",
  "JWT_REFRESH_SECRET",
  "JWT_SECRET_PREVIOUS",
  "FILE_SIGNING_SECRET",
  "CACHE_KEY_HMAC_SECRET",
  "AUDIT_HMAC_SECRET",
  "PII_ENCRYPTION_KEYS",
  "PLATFORM_SECRET_KEY",
  "SMTP_PASS",
  "GMAIL_PASS",
  "SENDGRID_API_KEY",
  "MAILGUN_API_KEY",
  "EMAIL_WEBHOOK_SECRET",
  "FIREBASE_PRIVATE_KEY",
  "VAULT_TOKEN",
  "AWS_SECRET_ID",
  "AWS_SECRET_ACCESS_KEY",
  "ENCRYPTION_KEY",
  "DAILY_API_KEY",
  "ELASTICSEARCH_PASSWORD",
  "ELASTICSEARCH_API_KEY",
  "AGORA_APP_CERTIFICATE",
  "CDN_CLOUDFLARE_API_TOKEN",
  "CDN_FASTLY_API_KEY",
  "STRIPE_SECRET_KEY",
  "STRIPE_WEBHOOK_SECRET",
  "STELLAR_FUNDING_SECRET",
  "TWILIO_AUTH_TOKEN",
  "HSM_AWS_SECRET_ACCESS_KEY",
  "HSM_PKCS11_PIN",
]);

// Additional security validations for production
export function performSecurityValidation(env: Record<string, any>) {
  const errors: string[] = [];
  const warnings: string[] = [];
  
  // Production-specific validations
  if (env.NODE_ENV === 'production') {
    // Ensure strong secrets in production
    const requiredSecrets = ['JWT_SECRET', 'JWT_REFRESH_SECRET', 'ENCRYPTION_KEY', 'FILE_SIGNING_SECRET'];
    for (const secret of requiredSecrets) {
      if (env[secret] && env[secret].length < 64) {
        errors.push(`${secret} must be at least 64 characters in production`);
      }
    }
    
    // Check for default/weak values
    const weakValues = ['password', 'secret', 'key', 'changeme', 'default'];
    for (const [key, value] of Object.entries(env)) {
      if (SENSITIVE_KEYS.has(key) && typeof value === 'string') {
        const lowerValue = value.toLowerCase();
        if (weakValues.some(weak => lowerValue.includes(weak))) {
          errors.push(`${key} appears to contain weak/default values`);
        }
      }
    }
    
    // Ensure HTTPS URLs in production
    const urlFields = ['APP_BASE_URL', 'APP_CLIENT_URL', 'FRONTEND_URL'];
    for (const field of urlFields) {
      if (env[field] && !env[field].startsWith('https://')) {
        warnings.push(`${field} should use HTTPS in production`);
      }
    }
    
    // Check for development/localhost URLs
    const developmentPatterns = [/localhost/, /127\.0\.0\.1/, /0\.0\.0\.0/, /\.local$/];
    for (const field of urlFields) {
      if (env[field] && developmentPatterns.some(pattern => pattern.test(env[field]))) {
        warnings.push(`${field} contains development URL in production environment`);
      }
    }
    
    // Database security
    if (env.DATABASE_URL && !env.DATABASE_URL.includes('ssl=true') && !env.DATABASE_URL.includes('sslmode=require')) {
      warnings.push('DATABASE_URL should enforce SSL in production');
    }
    
    // Redis security
    if (env.REDIS_URL && !env.REDIS_URL.startsWith('rediss://') && env.REDIS_TLS_ENABLED !== 'true') {
      warnings.push('Redis should use TLS in production');
    }
  }
  
  // Log warnings
  if (warnings.length > 0) {
    process.stderr.write(`\nSecurity warnings:\n${warnings.map(w => `  - ${w}`).join('\n')}\n\n`);
  }
  
  // Fail on errors
  if (errors.length > 0) {
    process.stderr.write(`\nSecurity validation errors:\n${errors.map(e => `  - ${e}`).join('\n')}\n\n`);
    throw new Error("Production security validation failed");
  }
}

function validateEnv() {
  let result = envSchema.safeParse(process.env);

  if (
    !result.success &&
    result.error.issues.some((issue) => issue.path[0] === "ADMIN_ALERT_EMAIL")
  ) {
    process.stderr.write(
      "Warning: ADMIN_ALERT_EMAIL is invalid; backup alert emails are disabled.\n",
    );
    const envWithoutInvalidAdminEmail = { ...process.env };
    delete envWithoutInvalidAdminEmail.ADMIN_ALERT_EMAIL;
    result = envSchema.safeParse(envWithoutInvalidAdminEmail);
  }

  if (!result.success) {
    const formatted = result.error.issues
      .map((issue) => {
        const key = issue.path.join(".");
        // Never reveal the value of a sensitive key in error output
        const hint = SENSITIVE_KEYS.has(key) ? "(value hidden)" : "";
        return `  - ${key}: ${issue.message} ${hint}`.trimEnd();
      })
      .join("\n");

    // Use process.stderr directly — logger may not be initialised yet
    process.stderr.write(
      `\nInvalid environment configuration:\n${formatted}\n\nCheck your .env file against .env.example\n\n`,
    );
    throw new Error("Environment validation failed");
  }

  // Perform additional security validation
  performSecurityValidation(result.data);

  return result.data;
}

export const env = validateEnv();
export type Env = typeof env;
export { SENSITIVE_KEYS };
