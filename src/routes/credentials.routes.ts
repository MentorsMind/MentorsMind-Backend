import { Router } from "express";
import { CredentialsController } from "../controllers/credentials.controller";
import { authenticate } from "../middleware/auth.middleware";
import { requireRole as authorize } from "../middleware/rbac.middleware";
import { validate } from "../middleware/validation.middleware";
import { asyncHandler } from "../utils/asyncHandler.utils";
import {
  issueCredentialSchema,
  revokeCredentialSchema,
  revokeCredentialsBatchSchema,
} from "../validators/schemas/consent-credentials.schemas";

const router = Router();

router.get(
  "/:credentialId/status",
  asyncHandler(CredentialsController.getCredentialStatus),
);

router.get(
  "/:credentialId/verify",
  asyncHandler(CredentialsController.verifyCredential),
);

router.use(authenticate);

router.get(
  "/subject/:subjectDid",
  authorize("admin"),
  asyncHandler(CredentialsController.getCredentialsBySubject),
);

router.post(
  "/",
  authorize("admin"),
  validate(issueCredentialSchema),
  asyncHandler(CredentialsController.issueCredential),
);

router.post(
  "/revoke-batch",
  authorize("admin"),
  validate(revokeCredentialsBatchSchema),
  asyncHandler(CredentialsController.revokeCredentials),
);

router.post(
  "/:credentialId/revoke",
  authorize("admin"),
  validate(revokeCredentialSchema),
  asyncHandler(CredentialsController.revokeCredential),
);

export default router;
