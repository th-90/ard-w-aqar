import { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
    FaUserCircle,
    FaUser,
    FaTachometerAlt,
    FaSignOutAlt,
    FaChevronDown,
} from "react-icons/fa";
import { useAuth } from "../contexts/AuthContext";

function UserDropdown({ user, onLogout }) {
    const [open, setOpen] = useState(false);
    const dropdownRef = useRef(null);
    const navigate = useNavigate();

    // =========================================
    // Read user data from auth context (prop wins if provided)
    // =========================================
    const { user: contextUser } = useAuth();
    const currentUser = user || contextUser;

    const displayName = currentUser.first_name || "User";
    const lastName = currentUser.last_name || "User";

    // =========================================
    // Close on outside click
    // =========================================
    useEffect(() => {
        function handleClickOutside(event) {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setOpen(false);
            }
        }

        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    // =========================================
    // Close on Escape key
    // =========================================
    useEffect(() => {
        function handleEsc(event) {
            if (event.key === "Escape") {
                setOpen(false);
            }
        }

        if (open) {
            document.addEventListener("keydown", handleEsc);
            return () => document.removeEventListener("keydown", handleEsc);
        }
    }, [open]);

    // =========================================
    // Handle item click
    // =========================================
    function handleNavigate(path) {
        setOpen(false);
        navigate(path);
    }

    function handleSignOut() {
        setOpen(false);
        if (onLogout) onLogout();
    }

    return (
        <div className="user-dropdown" ref={dropdownRef} style={{ position: "relative" }}>
            {/* ========================= Trigger ========================= */}
            <button
                type="button"
                onClick={() => setOpen(!open)}
                style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    background: "none",
                    border: "none",
                    cursor: "pointer",
                    padding: "4px 8px",
                    borderRadius: "8px",
                    transition: "background-color 0.2s",
                }}
                onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = "rgba(13, 110, 253, 0.08)";
                }}
                onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = "transparent";
                }}
                aria-label="User menu"
                aria-expanded={open}
            >
                {/* Avatar */}
                <div
                    style={{
                        width: "32px",
                        height: "32px",
                        borderRadius: "50%",
                        overflow: "hidden",
                        backgroundColor: "#e9ecef",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                    }}
                >
                    {currentUser.profile_picture_url ? (
                        <img
                            src={currentUser.profile_picture_url}
                            alt={displayName}
                            style={{ width: "100%", height: "100%", objectFit: "cover" }}
                        />
                    ) : (
                        <FaUserCircle size={32} className="text-muted" />
                    )}
                </div>

                {/* Name */}
                <span
                    style={{
                        fontSize: "14px",
                        fontWeight: "500",
                        color: "#212529",
                    }}
                >
                    {displayName} {lastName}
                </span>

                {/* Chevron */}
                <FaChevronDown
                    size={10}
                    style={{
                        color: "#6c757d",
                        transform: open ? "rotate(180deg)" : "rotate(0)",
                        transition: "transform 0.2s",
                    }}
                />
            </button>

            {/* ========================= Dropdown Menu ========================= */}
            {open && (
                <div
                    style={{
                        position: "absolute",
                        top: "calc(100% + 8px)",
                        right: 0,
                        minWidth: "200px",
                        backgroundColor: "white",
                        borderRadius: "10px",
                        boxShadow: "0 4px 16px rgba(0, 0, 0, 0.12)",
                        border: "1px solid #e9ecef",
                        overflow: "hidden",
                        zIndex: 1000,
                    }}
                >
                    {/* Go to Profile — only if user has listings (has a public profile) */}
                    {currentUser.has_listings && (
                        <button
                            type="button"
                            onClick={() => handleNavigate(`/users/${currentUser.id}`)}
                            style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "10px",
                                width: "100%",
                                padding: "12px 16px",
                                background: "none",
                                border: "none",
                                cursor: "pointer",
                                fontSize: "14px",
                                color: "#212529",
                                textAlign: "left",
                                transition: "background-color 0.15s",
                            }}
                            onMouseEnter={(e) => {
                                e.currentTarget.style.backgroundColor = "#f8f9fa";
                            }}
                            onMouseLeave={(e) => {
                                e.currentTarget.style.backgroundColor = "transparent";
                            }}
                        >
                            <FaUser size={14} className="text-secondary" />
                            Go to Profile
                        </button>
                    )}

                    {/* Go to Dashboard */}
                    <button
                        type="button"
                        onClick={() => handleNavigate("/dashboard")}
                        style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "10px",
                            width: "100%",
                            padding: "12px 16px",
                            background: "none",
                            border: "none",
                            cursor: "pointer",
                            fontSize: "14px",
                            color: "#212529",
                            textAlign: "left",
                            transition: "background-color 0.15s",
                        }}
                        onMouseEnter={(e) => {
                            e.currentTarget.style.backgroundColor = "#f8f9fa";
                        }}
                        onMouseLeave={(e) => {
                            e.currentTarget.style.backgroundColor = "transparent";
                        }}
                    >
                        <FaTachometerAlt size={14} className="text-secondary" />
                        Dashboard
                    </button>

                    {/* Divider */}
                    <div style={{ height: "1px", backgroundColor: "#e9ecef", margin: "4px 0" }} />

                    {/* Sign Out */}
                    <button
                        type="button"
                        onClick={handleSignOut}
                        style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "10px",
                            width: "100%",
                            padding: "12px 16px",
                            background: "none",
                            border: "none",
                            cursor: "pointer",
                            fontSize: "14px",
                            color: "#dc3545",
                            textAlign: "left",
                            transition: "background-color 0.15s",
                        }}
                        onMouseEnter={(e) => {
                            e.currentTarget.style.backgroundColor = "rgba(220, 53, 69, 0.08)";
                        }}
                        onMouseLeave={(e) => {
                            e.currentTarget.style.backgroundColor = "transparent";
                        }}
                    >
                        <FaSignOutAlt size={14} />
                        Sign Out
                    </button>
                </div>
            )}
        </div>
    );
}

export default UserDropdown;