export class WorkspaceSaveConflict extends Error {}

export class UploadHttpError extends Error {
  readonly status: number;
  constructor(status: number) {
    super(`Upload failed (${status})`);
    this.status = status;
  }
}
