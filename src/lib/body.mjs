export class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
// Bound actual bytes even without a reliable Content-Length.
export async function readBytes(request, max, timeoutMs) {
  const large = () => new RequestError(413, "Request too large.");
  if (Number(request.headers.get("content-length")) > max) throw large();
  if (!request.body) throw new RequestError(400, "Missing request body.");
  const chunks = [];
  let bytes = 0,
    expired = false;
  const reader = request.body.getReader();
  const timer = setTimeout(() => {
    expired = true;
    reader.cancel().catch(() => {});
  }, timeoutMs);
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (expired) throw new RequestError(408, "Request timed out.");
      if (done) break;
      bytes += value.byteLength;
      if (bytes > max) {
        reader.cancel().catch(() => {});
        throw large();
      }
      chunks.push(value);
    }
    return Buffer.concat(chunks, bytes);
  } finally {
    clearTimeout(timer);
    reader.releaseLock();
  }
}
