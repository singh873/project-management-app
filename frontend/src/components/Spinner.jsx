// Loading indicators: an inline spinner, a full-page loading state, and a button that shows a spinner while busy.

export function Spinner({ small = false }) {
  return <span className={small ? "spinner spinner-small" : "spinner"} aria-hidden="true" />;
}

export function PageLoading({ text = "Loading..." }) {
  return (
    <div className="page-loading" role="status">
      <Spinner /> {text}
    </div>
  );
}

export function Button({ loading = false, className = "btn", type = "button", disabled, children, ...rest }) {
  return (
    <button {...rest} type={type} className={className} disabled={loading || disabled} aria-busy={loading || undefined}>
      {loading && <Spinner small />}
      {children}
    </button>
  );
}
