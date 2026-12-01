// Case-insensitive text search. An empty query matches everything.
export default function matches(text, query) {
  return (text ?? "").toLowerCase().includes(query.trim().toLowerCase());
}
