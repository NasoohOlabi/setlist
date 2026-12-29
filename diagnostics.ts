import { z } from "zod";

type Stage =
  | "local"
  | "queued"
  | "attempt"
  | "lookup"
  | "response"
  | "invalid"
  | "text_fallback"
  | "saved"
  | "retry"
  | "cancel"
  | "failed"
  | "interrupted"
  | "save_failed";

export type Diagnostic = {
  stage: Stage;
  status?: number;
  uploadBytes?: number;
  decodedUploadBytes?: number;
  decodedReplyBytes?: number;
  encoding?: "gzip" | "deflate";
  firstByteMs?: number;
  previewMs?: number;
  photo?: boolean;
  requestId?: string;
  elapsedMs?: number;
  reason?:
    | "network"
    | "timeout"
    | "http"
    | "changed"
    | "storage"
    | "json"
    | "schema"
    | "invalid_reply"
    | "unknown";
  field?: string;
};
export type CoachEvent = Diagnostic & { at: number; messageId: string };

// Never persist exception text, tool arguments, input values or response bodies.
export function validationInfo(error: unknown): Diagnostic {
  if (error instanceof z.ZodError) {
    const path = error.issues[0]?.path ?? [];
    const field = path
      .filter(
        (k) =>
          typeof k === "number" ||
          /^(plan|steps|intervals|target|label|kind|repsPerSet|restSeconds|kg|assisted|details|date|id|focusId|seconds|title|mode|note)$/.test(
            String(k),
          ),
      )
      .join(".");
    return { stage: "invalid", reason: "schema", field: field || "root" };
  }
  return {
    stage: "invalid",
    reason: error instanceof SyntaxError ? "json" : "invalid_reply",
  };
}
