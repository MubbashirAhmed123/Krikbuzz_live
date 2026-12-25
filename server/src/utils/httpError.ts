// Throw this from any route to send an error response, e.g.
//   throw new HttpError(404, 'Match not found');
// The error handler in app.ts turns it into: { "error": "Match not found" }
export class HttpError extends Error {
  status: number;
  extra?: Record<string, unknown>;

  constructor(status: number, message: string, extra?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}
