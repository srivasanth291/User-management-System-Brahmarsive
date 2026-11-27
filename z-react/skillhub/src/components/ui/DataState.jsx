import "./ui.css";

export function LoadingState({ label = "Loading...", variant = "cards" }) {
  return (
    <div className="sh-loading-state" role="status" aria-live="polite" aria-label={label}>
      {variant === "cards" ? (
        <div className="sh-skeleton-grid" aria-hidden="true">
          {[1, 2, 3].map((item) => (
            <div key={item} className="sh-skeleton-card">
              <div className="sh-skeleton-line sh-skeleton-thumb" />
              <div className="sh-skeleton-line sh-skeleton-title" />
              <div className="sh-skeleton-line sh-skeleton-sub" />
            </div>
          ))}
        </div>
      ) : (
        <div className="sh-spinner-row">
          <span className="sh-spinner" aria-hidden="true" />
          <span>{label}</span>
        </div>
      )}
    </div>
  );
}

export function ErrorState({ message = "Something went wrong.", onRetry }) {
  return (
    <div className="sh-error-state" role="alert">
      <p>{message}</p>
      {onRetry && (
        <button type="button" className="sh-btn-primary" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, description, action }) {
  return (
    <div className="sh-empty-state">
      {title && <h3>{title}</h3>}
      {description && <p>{description}</p>}
      {action}
    </div>
  );
}
