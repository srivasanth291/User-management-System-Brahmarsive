import "./ui.css";

export default function PaginationBar({
  page,
  totalPages,
  totalItems,
  onPageChange,
  label = "Pagination",
}) {
  if (totalPages <= 1) return null;

  return (
    <nav className="sh-pagination" aria-label={label}>
      <button
        type="button"
        className="sh-page-btn"
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
      >
        ← Previous
      </button>
      <span className="sh-page-info">
        Page {page} of {totalPages} ({totalItems} items)
      </span>
      <button
        type="button"
        className="sh-page-btn"
        disabled={page >= totalPages}
        onClick={() => onPageChange(page + 1)}
      >
        Next →
      </button>
    </nav>
  );
}
