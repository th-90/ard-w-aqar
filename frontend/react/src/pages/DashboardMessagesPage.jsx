import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { FaUserCircle, FaMapMarkerAlt } from "react-icons/fa";
import PageHeader from "../components/PageHeader";
import EmptyState from "../components/EmptyState";
import Pagination from "../components/Pagination";
import { getConversations, getHostConversations } from "../services/chatService";

const PER_PAGE = 20;

// "My Inquiries" = threads the user opened; "Received" = threads on their
// listings. Both are server-scoped by the token — the client sends no id.
const TABS = [
  { value: "inquiries", label: "My Inquiries" },
  { value: "received", label: "Received" },
];

function formatWhen(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function counterpartName(counterpart) {
  if (!counterpart) return "Unknown";
  const name = [counterpart.first_name, counterpart.last_name]
    .filter(Boolean)
    .join(" ")
    .trim();
  return name || "Unknown";
}

/**
 * DashboardMessagesPage
 *
 * The chat inbox. Two tabs: threads the user started and threads received on
 * their listings. Clicking a row opens the thread.
 *
 * SECURITY: the counterpart block is server-whitelisted (no email/phone) and
 * message bodies render as plain text (React escapes by default).
 */
function DashboardMessagesPage() {
  const navigate = useNavigate();

  const [tab, setTab] = useState("inquiries");
  const [conversations, setConversations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const fetchConversations = useCallback(async (page, which) => {
    setLoading(true);
    setError("");
    try {
      const fetchFn = which === "received" ? getHostConversations : getConversations;
      const response = await fetchFn({ page, per_page: PER_PAGE });
      setConversations(Array.isArray(response?.data) ? response.data : []);
      setTotalPages(response?.meta?.last_page || 1);
      setTotal(response?.meta?.total || 0);
    } catch (err) {
      console.error("Failed to load conversations:", err);
      setError(
        err.response?.data?.message ||
          "Could not load your messages. Please try again."
      );
      setConversations([]);
      setTotalPages(1);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchConversations(currentPage, tab);
  }, [currentPage, tab, fetchConversations]);

  useEffect(() => {
    setCurrentPage(1);
  }, [tab]);

  function handlePageChange(page) {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <section className="messages-page">
      <PageHeader
        badge="Messages"
        title="Messages"
        description="Conversations with renters and hosts."
        total={total}
      />

      <div className="d-flex gap-2 flex-wrap mb-4">
        {TABS.map((t) => (
          <button
            key={t.value}
            type="button"
            className={
              "btn btn-sm " +
              (tab === t.value ? "btn-primary" : "btn-outline-secondary")
            }
            onClick={() => setTab(t.value)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="text-center py-5">
          <div className="spinner-border text-primary" role="status">
            <span className="visually-hidden">Loading...</span>
          </div>
          <p className="text-secondary mt-3 mb-0">Loading messages...</p>
        </div>
      ) : error ? (
        <div className="alert alert-danger">{error}</div>
      ) : conversations.length === 0 ? (
        <EmptyState
          title="No conversations yet"
          message={
            tab === "received"
              ? "When someone messages you about a listing, it will appear here."
              : "Start a conversation from a confirmed booking."
          }
        />
      ) : (
        <>
          <ul className="list-unstyled mb-0">
            {conversations.map((conversation) => {
              const listing = conversation.listing || {};
              const counterpart = conversation.counterpart || null;
              const last = conversation.last_message || null;
              const unread = Number(conversation.unread_count) || 0;

              return (
                <li key={conversation.id} className="card border-0 shadow-sm mb-3">
                  <button
                    type="button"
                    className="card-body p-3 p-md-4 text-start w-100 border-0 bg-transparent"
                    onClick={() => navigate(`/dashboard/messages/${conversation.id}`)}
                  >
                    <div className="d-flex gap-3">
                      <div
                        style={{
                          width: "56px",
                          height: "56px",
                          borderRadius: "50%",
                          overflow: "hidden",
                          backgroundColor: "#f0f4f8",
                          flexShrink: 0,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        {counterpart?.profile_picture_url ? (
                          <img
                            src={counterpart.profile_picture_url}
                            alt={counterpartName(counterpart)}
                            style={{ width: "100%", height: "100%", objectFit: "cover" }}
                            loading="lazy"
                          />
                        ) : (
                          <FaUserCircle size={40} className="text-muted" />
                        )}
                      </div>

                      <div className="flex-grow-1" style={{ minWidth: 0 }}>
                        <div className="d-flex justify-content-between align-items-start gap-2">
                          <strong className="text-truncate">
                            {counterpartName(counterpart)}
                          </strong>
                          <span
                            className="text-secondary flex-shrink-0"
                            style={{ fontSize: "12px" }}
                          >
                            {formatWhen(conversation.last_message_at)}
                          </span>
                        </div>

                        {listing.name && (
                          <div
                            className="text-secondary d-flex align-items-center gap-2 text-truncate"
                            style={{ fontSize: "13px" }}
                          >
                            <FaMapMarkerAlt className="flex-shrink-0" />
                            <span className="text-truncate">{listing.name}</span>
                          </div>
                        )}

                        <div className="d-flex justify-content-between align-items-center gap-2 mt-1">
                          <span
                            className="text-secondary text-truncate"
                            style={{ fontSize: "13px" }}
                          >
                            {last?.body || "No messages yet"}
                          </span>
                          <span className="d-flex align-items-center gap-2 flex-shrink-0">
                            {conversation.is_read_only && (
                              <span className="badge text-bg-secondary">Read-only</span>
                            )}
                            {unread > 0 && (
                              <span className="badge text-bg-danger">{unread}</span>
                            )}
                          </span>
                        </div>
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>

          {totalPages > 1 && (
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={handlePageChange}
            />
          )}
        </>
      )}
    </section>
  );
}

export default DashboardMessagesPage;
