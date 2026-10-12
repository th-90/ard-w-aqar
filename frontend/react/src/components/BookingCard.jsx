import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  FaUserCircle,
  FaMapMarkerAlt,
  FaCalendarAlt,
  FaStar,
  FaCommentDots,
} from "react-icons/fa";
import {
  formatDate,
  formatMoney,
  getStatusBadgeClass,
  getStatusLabel,
} from "../utils/format";
import { startConversation } from "../services/chatService";

/**
 * BookingCard
 *
 * One booking entry, shared by the renter and host bookings pages.
 *
 * variant="renter" — the card is clickable (opens listing details), shows a
 *   single money row (total paid), and offers a rating CTA on completed stays.
 * variant="host" — not clickable, shows the renter block and both the total
 *   paid and the host payout, and links to the renter's public profile.
 *
 * Server-side scoping differs by endpoint (see bookingService) — this component
 * only renders what it is given.
 */
function BookingCard({ booking, variant, onOpen, onRate }) {
  const listing = booking.listing || {};
  const renter = booking.renter || null;
  const isRenterView = variant === "renter";

  const navigate = useNavigate();
  const [startingChat, setStartingChat] = useState(false);
  const [chatError, setChatError] = useState("");

  function open() {
    onOpen(listing, booking);
  }

  // Start (or reopen) the thread with the host. Bookings are always
  // short-term personal rentals, so the listing type is fixed. The server
  // re-checks the confirmed-booking gate — this button is only a shortcut.
  async function handleMessageHost(event) {
    event.stopPropagation();
    if (startingChat || !listing.id) return;

    setStartingChat(true);
    setChatError("");
    try {
      const response = await startConversation("rent_personal", listing.id);
      navigate(`/dashboard/messages/${response.data.id}`);
    } catch (err) {
      setChatError(
        err.response?.data?.message || "Could not start the conversation."
      );
    } finally {
      setStartingChat(false);
    }
  }

  const clickableProps = isRenterView
    ? {
        role: "button",
        tabIndex: 0,
        onClick: open,
        onKeyDown: (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            open();
          }
        },
        style: {
          borderRadius: "12px",
          cursor: "pointer",
          transition: "transform 0.12s ease, box-shadow 0.12s ease",
        },
        onMouseDown: (e) => {
          e.currentTarget.style.transform = "scale(0.99)";
        },
        onMouseUp: (e) => {
          e.currentTarget.style.transform = "scale(1)";
        },
      }
    : { style: { borderRadius: "12px" } };

  return (
    <li className="card border-0 shadow-sm mb-3" {...clickableProps}>
      <div className="card-body p-3 p-md-4">
        <div className="d-flex flex-column flex-md-row gap-3">
          {/* Listing thumbnail */}
          <div
            style={{
              width: "120px",
              height: "120px",
              borderRadius: "10px",
              overflow: "hidden",
              backgroundColor: "#f0f4f8",
              flexShrink: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {listing.primary_photo_url ? (
              <img
                src={listing.primary_photo_url}
                alt={listing.name || "Listing"}
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
                loading="lazy"
              />
            ) : (
              <FaUserCircle size={48} className="text-muted" />
            )}
          </div>

          {/* Info */}
          <div className="flex-grow-1">
            <div className="d-flex justify-content-between align-items-start gap-2 flex-wrap">
              <div>
                <h5 className="mb-1">{listing.name || "Listing"}</h5>
                {listing.location && (
                  <div
                    className="text-secondary d-flex align-items-center gap-2"
                    style={{ fontSize: "13px" }}
                  >
                    <FaMapMarkerAlt />
                    {listing.location}
                  </div>
                )}
              </div>
              <span className={"badge " + getStatusBadgeClass(booking.status)}>
                {getStatusLabel(booking.status)}
              </span>
            </div>

            {/* Renter block (host view only) */}
            {!isRenterView && renter && (
              <div
                className="d-flex align-items-center gap-2 mt-3 pb-2"
                style={{ borderBottom: "1px solid #f1f3f5" }}
              >
                <div
                  style={{
                    width: "32px",
                    height: "32px",
                    borderRadius: "50%",
                    overflow: "hidden",
                    backgroundColor: "#f0f4f8",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  {renter.profile_picture_url ? (
                    <img
                      src={renter.profile_picture_url}
                      alt={`${renter.first_name} ${renter.last_name}`}
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                      loading="lazy"
                    />
                  ) : (
                    <FaUserCircle size={32} className="text-muted" />
                  )}
                </div>
                <div style={{ fontSize: "13px" }}>
                  <span style={{ color: "#6c757d" }}>Booked by </span>
                  <strong style={{ color: "#212529" }}>
                    {renter.first_name} {renter.last_name}
                  </strong>
                </div>
              </div>
            )}

            {/* Dates + nights (renter view folds the total into this row) */}
            <div
              className="d-flex flex-column flex-md-row gap-2 gap-md-4 mt-2"
              style={{ fontSize: "13px", color: "#495057" }}
            >
              <span className="d-flex align-items-center gap-2">
                <FaCalendarAlt />
                {formatDate(booking.check_in)} → {formatDate(booking.check_out)}
              </span>
              <span>
                <strong>{booking.nights}</strong>{" "}
                {booking.nights === 1 ? "night" : "nights"}
              </span>
              {isRenterView && (
                <span>
                  Total: <strong>{formatMoney(booking.total_paid)}</strong>
                </span>
              )}
            </div>

            {/* Money row (host view: total paid + host payout) */}
            {!isRenterView && (
              <div
                className="d-flex flex-column flex-md-row gap-2 gap-md-4 mt-2"
                style={{ fontSize: "13px", color: "#495057" }}
              >
                <span>
                  Total: <strong>{formatMoney(booking.total_paid)}</strong>
                </span>
                <span>
                  Your payout:{" "}
                  <strong style={{ color: "#198754" }}>
                    {formatMoney(booking.host_payout)}
                  </strong>
                </span>
              </div>
            )}

            {/* Reference */}
            {booking.payment_reference && (
              <div
                className="mt-2"
                style={{
                  fontSize: "12px",
                  color: "#6c757d",
                  fontFamily: "monospace",
                }}
              >
                Ref: {booking.payment_reference}
              </div>
            )}

            {/* Actions */}
            <div className="mt-3 d-flex gap-2 flex-wrap">
              {isRenterView && booking.status === "completed" && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRate(booking);
                  }}
                >
                  <FaStar className="me-1" />
                  Rate this stay
                </button>
              )}
              {isRenterView &&
                (booking.status === "confirmed" || booking.status === "completed") &&
                listing.id && (
                  <button
                    type="button"
                    className="btn btn-outline-primary btn-sm"
                    onClick={handleMessageHost}
                    disabled={startingChat}
                  >
                    <FaCommentDots className="me-1" />
                    {startingChat ? "Opening..." : "Message host"}
                  </button>
                )}
              {listing.id && (
                <button
                  type="button"
                  className="btn btn-outline-secondary btn-sm"
                  onClick={(e) => {
                    if (isRenterView) e.stopPropagation();
                    onOpen(listing, isRenterView ? booking : null);
                  }}
                >
                  View listing
                </button>
              )}
              {!isRenterView && renter && Number.isInteger(Number(renter.id)) && (
                <a
                  href={`/users/${Number(renter.id)}`}
                  className="btn btn-outline-primary btn-sm"
                  onClick={(e) => e.stopPropagation()}
                >
                  View profile
                </a>
              )}
            </div>

            {chatError && (
              <div
                className="alert alert-danger mt-2 mb-0 py-2"
                style={{ fontSize: "13px" }}
              >
                {chatError}
              </div>
            )}
          </div>
        </div>
      </div>
    </li>
  );
}

export default BookingCard;
