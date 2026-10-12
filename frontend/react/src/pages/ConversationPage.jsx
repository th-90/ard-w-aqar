import { useState, useEffect, useRef, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  FaArrowLeft,
  FaUserCircle,
  FaMapMarkerAlt,
  FaEllipsisV,
  FaFlag,
  FaBan,
} from "react-icons/fa";
import {
  getConversation,
  getMessages,
  sendMessage,
  markConversationRead,
} from "../services/chatService";
import ReportModal from "../components/ReportModal";
import BlockConfirmModal from "../components/BlockConfirmModal";

const POLL_MS = 10000;
const PAGE_LIMIT = 50;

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
 * ConversationPage
 *
 * A single chat thread. Loads the header + the latest page of messages, then
 * polls for new ones with an id cursor (`after=newest_id`). Sending appends
 * the returned message optimistically. Opening the thread marks it read.
 *
 * SECURITY: message bodies render as plain text (React escapes by default).
 * The server enforces membership on every call — a non-participant gets 404.
 */
function ConversationPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [conversation, setConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");

  const [menuOpen, setMenuOpen] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [showBlock, setShowBlock] = useState(false);
  const [notice, setNotice] = useState("");

  const newestIdRef = useRef(null);
  const bottomRef = useRef(null);

  // Initial load: header + latest messages, then mark read.
  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError("");
      try {
        const [convResponse, msgResponse] = await Promise.all([
          getConversation(id),
          getMessages(id, { limit: PAGE_LIMIT }),
        ]);
        if (cancelled) return;

        setConversation(convResponse.data);
        setMessages(Array.isArray(msgResponse.data) ? msgResponse.data : []);
        newestIdRef.current = msgResponse.meta?.newest_id ?? null;

        markConversationRead(id).catch(() => {
          // Non-fatal: the badge will catch up on the next poll.
        });
      } catch (err) {
        if (cancelled) return;
        setError(
          err.response?.data?.message || "Could not load this conversation."
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [id]);

  // Poll for new messages while the thread is open.
  useEffect(() => {
    if (loading || error) return;

    const timer = setInterval(async () => {
      try {
        const params = newestIdRef.current
          ? { after: newestIdRef.current }
          : { limit: PAGE_LIMIT };
        const response = await getMessages(id, params);
        const incoming = Array.isArray(response.data) ? response.data : [];

        if (incoming.length > 0) {
          setMessages((prev) => {
            const seen = new Set(prev.map((m) => m.id));
            const fresh = incoming.filter((m) => !seen.has(m.id));
            return fresh.length ? [...prev, ...fresh] : prev;
          });
          newestIdRef.current = response.meta?.newest_id ?? newestIdRef.current;
          markConversationRead(id).catch(() => {});
        }
      } catch {
        // Ignore transient poll failures; the next tick retries.
      }
    }, POLL_MS);

    return () => clearInterval(timer);
  }, [id, loading, error]);

  // Keep the newest message in view.
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const handleSend = useCallback(
    async (event) => {
      event.preventDefault();
      const text = body.trim();
      if (!text || sending) return;

      setSending(true);
      setSendError("");
      try {
        const response = await sendMessage(id, text);
        const message = response.data;
        setMessages((prev) =>
          prev.some((m) => m.id === message.id) ? prev : [...prev, message]
        );
        newestIdRef.current = message.id;
        setBody("");
      } catch (err) {
        setSendError(
          err.response?.data?.message || "Could not send your message."
        );
      } finally {
        setSending(false);
      }
    },
    [body, id, sending]
  );

  const counterpart = conversation?.counterpart || null;
  const listing = conversation?.listing || null;
  const readOnly = Boolean(conversation?.is_read_only);

  return (
    <section className="conversation-page">
      <button
        type="button"
        className="btn btn-link px-0 mb-3"
        onClick={() => navigate("/dashboard/messages")}
      >
        <FaArrowLeft className="me-2" />
        Back to messages
      </button>

      {notice && (
        <div className="alert alert-success py-2" style={{ fontSize: "14px" }}>
          {notice}
        </div>
      )}

      {loading ? (
        <div className="text-center py-5">
          <div className="spinner-border text-primary" role="status">
            <span className="visually-hidden">Loading...</span>
          </div>
          <p className="text-secondary mt-3 mb-0">Loading conversation...</p>
        </div>
      ) : error ? (
        <div className="alert alert-danger">{error}</div>
      ) : (
        <div className="card border-0 shadow-sm">
          {/* Header */}
          <div className="card-header bg-white d-flex align-items-center gap-3 py-3">
            <div
              style={{
                width: "44px",
                height: "44px",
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
                <FaUserCircle size={32} className="text-muted" />
              )}
            </div>
            <div style={{ minWidth: 0 }}>
              <strong className="d-block text-truncate">
                {counterpartName(counterpart)}
              </strong>
              {listing?.name && (
                <span
                  className="text-secondary d-flex align-items-center gap-2 text-truncate"
                  style={{ fontSize: "13px" }}
                >
                  <FaMapMarkerAlt className="flex-shrink-0" />
                  <span className="text-truncate">{listing.name}</span>
                </span>
              )}
            </div>

            {counterpart && (
              <div className="ms-auto position-relative">
                <button
                  type="button"
                  className="btn btn-link text-secondary p-1"
                  aria-label="Conversation actions"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  onClick={() => setMenuOpen((open) => !open)}
                >
                  <FaEllipsisV />
                </button>
                {menuOpen && (
                  <div
                    role="menu"
                    className="bg-white border rounded shadow-sm position-absolute end-0 mt-1"
                    style={{ zIndex: 20, minWidth: "160px" }}
                  >
                    <button
                      type="button"
                      role="menuitem"
                      className="btn btn-link text-decoration-none text-dark d-flex align-items-center gap-2 w-100 text-start px-3 py-2"
                      onClick={() => {
                        setMenuOpen(false);
                        setShowReport(true);
                      }}
                    >
                      <FaFlag className="text-danger" /> Report
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="btn btn-link text-decoration-none text-dark d-flex align-items-center gap-2 w-100 text-start px-3 py-2"
                      onClick={() => {
                        setMenuOpen(false);
                        setShowBlock(true);
                      }}
                    >
                      <FaBan className="text-danger" /> Block
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Messages */}
          <div
            className="card-body"
            style={{ maxHeight: "60vh", overflowY: "auto", backgroundColor: "#f8f9fa" }}
          >
            {messages.length === 0 ? (
              <p className="text-secondary text-center my-4 mb-0">
                No messages yet. Say hello.
              </p>
            ) : (
              messages.map((message) => (
                <div
                  key={message.id}
                  className={
                    "d-flex mb-3 " +
                    (message.is_mine ? "justify-content-end" : "justify-content-start")
                  }
                >
                  <div
                    className={
                      "px-3 py-2 rounded-3 " +
                      (message.is_mine ? "bg-primary text-white" : "bg-white border")
                    }
                    style={{ maxWidth: "75%", whiteSpace: "pre-wrap", wordBreak: "break-word" }}
                  >
                    <div>{message.body}</div>
                    <div
                      className={message.is_mine ? "text-white-50" : "text-secondary"}
                      style={{ fontSize: "11px", marginTop: "4px" }}
                    >
                      {formatWhen(message.created_at)}
                    </div>
                  </div>
                </div>
              ))
            )}
            <div ref={bottomRef} />
          </div>

          {/* Composer */}
          <div className="card-footer bg-white">
            {readOnly ? (
              <div className="alert alert-secondary mb-0 py-2" style={{ fontSize: "14px" }}>
                This conversation is read-only. You can no longer send messages.
              </div>
            ) : (
              <form onSubmit={handleSend} className="d-flex gap-2 align-items-start">
                <label htmlFor="chat-message-input" className="visually-hidden">
                  Message
                </label>
                <textarea
                  id="chat-message-input"
                  className="form-control"
                  rows={2}
                  maxLength={2000}
                  placeholder="Type a message..."
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSend(e);
                    }
                  }}
                  disabled={sending}
                />
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={sending || body.trim().length === 0}
                >
                  {sending ? "Sending..." : "Send"}
                </button>
              </form>
            )}
            {sendError && (
              <div className="alert alert-danger mt-2 mb-0 py-2" style={{ fontSize: "14px" }}>
                {sendError}
              </div>
            )}
          </div>
        </div>
      )}

      {showReport && counterpart && (
        <ReportModal
          reportableType="conversation"
          reportableId={conversation.id}
          onClose={() => setShowReport(false)}
          onSubmitted={() => {
            setShowReport(false);
            setNotice("Thanks — your report has been sent to our moderation team.");
          }}
        />
      )}

      {showBlock && counterpart && (
        <BlockConfirmModal
          userId={counterpart.id}
          name={counterpartName(counterpart)}
          onClose={() => setShowBlock(false)}
          onBlocked={() => {
            setShowBlock(false);
            navigate("/dashboard/messages");
          }}
        />
      )}
    </section>
  );
}

export default ConversationPage;
