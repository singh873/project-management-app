// The backend sends "allowed_actions" with every project and task, worked out by its policy engine.
// The UI only uses it to hide controls; the backend still checks every request.
export default function can(resource, action) {
  return Boolean(resource?.allowed_actions?.includes(action));
}
