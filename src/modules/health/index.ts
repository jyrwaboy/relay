/**
 * @file Public surface of the health module.
 */

export type { HealthCheckOptions, HealthReport, HealthStatus } from "@/src/modules/health/types";
export { checkHealth } from "@/src/modules/health/service";
export { healthRouter } from "@/src/modules/health/routes";
