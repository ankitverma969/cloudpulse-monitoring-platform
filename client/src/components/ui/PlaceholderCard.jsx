import './PlaceholderCard.css';

export function PlaceholderCard({ title, description, plannedTask, children }) {
  return (
    <section className="card placeholder-card" aria-label={title}>
      <div className="placeholder-card-header">
        <div>
          <h2 className="placeholder-card-title">{title}</h2>
          {description && <p className="placeholder-card-description">{description}</p>}
        </div>
        {plannedTask && <span className="pill pill-info">{plannedTask}</span>}
      </div>
      {children ? (
        <div className="placeholder-card-body">{children}</div>
      ) : (
        <div className="placeholder-card-skeleton" aria-hidden="true">
          <div className="skeleton-bar skeleton-bar-lg" />
          <div className="skeleton-bar skeleton-bar-md" />
        </div>
      )}
    </section>
  );
}
