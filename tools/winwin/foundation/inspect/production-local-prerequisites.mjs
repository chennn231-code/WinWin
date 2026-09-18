// PRODUCTION-LOCAL READ-ONLY VERIFICATION ONLY. No reservation writer, repair,
// Docker invocation, Supabase invocation, or filesystem mutation.
import { foundationPrerequisiteService } from '../lib/resource-image-prerequisites.mjs';

const INSUFFICIENT_EVIDENCE_CODES = new Set([
  'CONFIG_RESERVATION_CARDINALITY',
  'CONFIG_RESERVATION_INDEX',
  'CONFIG_RESERVATION_BINDING',
  'CONFIG_DIRECTORY_SAFETY',
  'CONFIG_FILE_SAFETY',
]);

function blocked(error) {
  if (!INSUFFICIENT_EVIDENCE_CODES.has(error?.code)) throw error;
  return {
    result: 'BLOCKED',
    reason: 'INSUFFICIENT_EVIDENCE',
    evidence_code: error.code,
    mutation: 'NONE',
  };
}

let report;
try {
  const service = foundationPrerequisiteService();
  const profile = service.profile();
  const readiness = service.materializationReadiness();
  report = {
    result: readiness.result,
    reason: readiness.reason,
    profile_result: profile.result,
    image_approval_set: readiness.image_approval_set,
    mutation: 'NONE',
  };
} catch (error) {
  report = blocked(error);
}

process.stdout.write(`${JSON.stringify(report)}\n`);
