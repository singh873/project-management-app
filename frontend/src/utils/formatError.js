// FastAPI returns `detail` as a string, or as an array of objects for 422 errors.
export default function formatError(err, fallback) {
  const detail = err.response?.data?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    const messages = detail
      .filter((d) => typeof d?.msg === "string")
      .map((d) => {
        const field = Array.isArray(d.loc) ? d.loc.slice(1).join(".") : "";
        return field ? `${field}: ${d.msg}` : d.msg;
      });
    if (messages.length) return messages.join("; ");
  }
  if (!err.response) return `${fallback}: could not reach the server`;
  return fallback;
}
