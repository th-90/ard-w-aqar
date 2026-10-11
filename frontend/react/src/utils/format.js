// Shared display formatters. These were duplicated verbatim between the
// renter and host bookings pages. Keep the single canonical copy here.

// dateString is "YYYY-MM-DD" — parse the parts by hand to avoid the UTC-vs-local
// off-by-one that `new Date("YYYY-MM-DD")` produces.
export function formatDate(dateString) {
  if (!dateString) return "—";
  const parts = String(dateString).split("-");
  if (parts.length !== 3) return dateString;
  const [y, m, d] = parts.map((n) => parseInt(n, 10));
  if (!y || !m || !d) return dateString;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function formatMoney(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "0 JOD";
  return n.toLocaleString("en-US", { minimumFractionDigits: 2 }) + " JOD";
}

export function getStatusBadgeClass(status) {
  switch (status) {
    case "completed":
      return "bg-success";
    case "confirmed":
      return "bg-primary";
    case "pending":
      return "bg-warning text-dark";
    case "cancelled":
      return "bg-secondary";
    default:
      return "bg-secondary";
  }
}

export function getStatusLabel(status) {
  if (!status) return "Unknown";
  return status.charAt(0).toUpperCase() + status.slice(1);
}
