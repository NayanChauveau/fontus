export type ApplicationErrorCode =
  | "GEOCODING_UNAVAILABLE"
  | "NETWORKS_UNAVAILABLE"
  | "ANALYSES_UNAVAILABLE"
  | "PARAMETERS_UNAVAILABLE"
  | "COMPARISON_UNAVAILABLE"
  | "RATE_LIMITED"
  /** Hub’Eau was not called (process-wide limit, or Hub’Eau failing): retry after a delay. */
  | "HUBEAU_BUSY"
  | "UNEXPECTED";

export class ApplicationError extends Error {
  readonly retryAfterSeconds?: number;

  constructor(
    readonly code: ApplicationErrorCode,
    readonly cause?: unknown,
    options: { retryAfterSeconds?: number } = {},
  ) {
    super(code);
    this.retryAfterSeconds = options.retryAfterSeconds;
    this.name = "ApplicationError";
  }
}

export function isApplicationError(error: unknown): error is ApplicationError {
  return error instanceof ApplicationError;
}
