export default function DismissibleAlert({ type, message, onDismiss, children }) {
  return (
    <div className={`admin-alert admin-alert--${type}`} role={type === "error" ? "alert" : "status"}>
      <span className="admin-alert-message">{message}</span>
      {children}
      <button
        aria-label="Dismiss notification"
        className="admin-alert-dismiss"
        onClick={onDismiss}
        type="button"
      >
        ×
      </button>
    </div>
  );
}
