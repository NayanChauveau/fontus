export type HealthStatus = "ok" | "error";

// Public (GET /api/health): no failure detail, which names tables and quotes Postgres errors.
// The detail goes to the logs (HealthCheckUseCase). monitor.yml reads status, postgres, schema.
export type HealthDto = {
  status: HealthStatus;
  postgres: boolean;
  schema: boolean;
  checkedAt: string;
};
