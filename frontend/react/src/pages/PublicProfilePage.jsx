import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { FaUserCircle, FaMapMarkerAlt, FaCalendarAlt, FaEnvelope, FaPhone, FaCopy, FaCheck } from "react-icons/fa";
import PageHeader from "../components/PageHeader";
import PropertyCard from "../components/PropertyCard";
import EmptyState from "../components/EmptyState";
import Pagination from "../components/Pagination";
import ProfilePictureLightbox from "../components/ProfilePictureLightbox";
import { getUserProfile, getUserListings } from "../services/userService";
import RatingDisplay from "../components/RatingDisplay";
import ReviewsListModal from "../components/ReviewsListModal";
import { useAuth } from "../contexts/AuthContext";

function PublicProfilePage({ isAuthenticated, favouriteIds, onToggleFavourite }) {
    const { id } = useParams();
    const { user: currentUser } = useAuth();

    const [profile, setProfile] = useState(null);
    const [listings, setListings] = useState([]);
    const [loadingProfile, setLoadingProfile] = useState(true);
    const [loadingListings, setLoadingListings] = useState(true);
    const [error, setError] = useState(null);
    const [lightboxOpen, setLightboxOpen] = useState(false);

    // Filter state
    const [filter, setFilter] = useState("all");
    const [currentPage, setCurrentPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [total, setTotal] = useState(0);

    // Copy-to-clipboard state
    const [copiedField, setCopiedField] = useState(null);

    // Reviews modal open/closed
    const [reviewsOpen, setReviewsOpen] = useState(false);

    // =========================================
    // Load profile (once)
    // =========================================
    useEffect(() => {
        async function loadProfile() {
            setLoadingProfile(true);
            setError(null);
            try {
                const data = await getUserProfile(id);
                setProfile(data);
            } catch (err) {
                console.error("Failed to load profile:", err);
                if (err.response?.status === 404) {
                    setError("not_found");
                } else if (err.response?.status === 401) {
                    setError("unauthenticated");
                } else {
                    setError("error");
                }
            } finally {
                setLoadingProfile(false);
            }
        }
        loadProfile();
    }, [id]);

    // =========================================
    // Load listings (when filter or page changes)
    // =========================================
    useEffect(() => {
        async function loadListings() {
            setLoadingListings(true);
            try {
                const response = await getUserListings(id, {
                    page: currentPage,
                    per_page: 12,
                    type: filter,
                });
                setListings(response.data || []);
                setTotalPages(response.meta?.last_page || 1);
                setTotal(response.meta?.total || 0);
            } catch (err) {
                console.error("Failed to load listings:", err);
            } finally {
                setLoadingListings(false);
            }
        }
        loadListings();
    }, [id, filter, currentPage]);

    // Reset page when filter changes
    useEffect(() => {
        setCurrentPage(1);
    }, [filter]);

    // =========================================
    // Copy to clipboard
    // =========================================
    async function handleCopy(field, value) {
        if (!value) return;
        try {
            await navigator.clipboard.writeText(value);
            setCopiedField(field);
            setTimeout(() => setCopiedField(null), 2000);
        } catch (err) {
            console.error("Failed to copy:", err);
        }
    }

    // =========================================
    // Format member since
    // =========================================
    function formatMemberSince(dateString) {
        if (!dateString) return "N/A";
        return new Date(dateString).toLocaleDateString("en-US", {
            year: "numeric",
            month: "long",
        });
    }

    // =========================================
    // Loading state
    // =========================================
    if (loadingProfile) {
        return (
            <div className="text-center py-5">
                <div className="spinner-border text-primary" role="status">
                    <span className="visually-hidden">Loading...</span>
                </div>
                <p className="text-secondary mt-3">Loading profile...</p>
            </div>
        );
    }

    // =========================================
    // Error states
    // =========================================
    if (error === "not_found") {
        const isOwnProfile = currentUser?.id && String(currentUser.id) === String(id);
        return (
            <div className="container py-5">
                <div className="text-center py-5">
                    <FaUserCircle size={80} className="text-muted mb-3" />
                    <h2>Profile Not Available</h2>
                    <p className="text-secondary">
                        {isOwnProfile
                            ? "Add properties or get a rating from a host to activate your profile page."
                            : "This user doesn't have a public profile yet."}
                    </p>
                    <Link to="/" className="btn btn-primary mt-3">
                        Back to Home
                    </Link>
                </div>
            </div>
        );
    }

    if (error === "unauthenticated") {
        return (
            <div className="container py-5">
                <div className="text-center py-5">
                    <FaUserCircle size={80} className="text-muted mb-3" />
                    <h2>Login Required</h2>
                    <p className="text-secondary">
                        Please log in to view this user's profile.
                    </p>
                    <Link to={`/login?redirect=/users/${id}`} className="btn btn-primary mt-3">
                        Log In
                    </Link>
                </div>
            </div>
        );
    }

    if (error === "error") {
        return (
            <div className="container py-5">
                <div className="alert alert-danger">
                    Something went wrong. Please try again later.
                </div>
            </div>
        );
    }

    if (!profile) return null;

    const user = profile.user;
    const stats = profile.stats;
    const contact = profile.contact_info;

    const filterOptions = [
        { value: "all", label: "All" },
        { value: "sale", label: "For Sale" },
        { value: "rent_personal", label: "For Rent Personal" },
        { value: "rent_business", label: "For Rent Business" },
    ];

    return (
        <div className="container py-5">
            {/* ========================= Profile Header ========================= */}
            <div
                className="card border-0 shadow-sm mb-5"
                style={{ borderRadius: "16px" }}
            >
                <div className="card-body p-4 p-md-5">
                    <div className="d-flex flex-column flex-md-row align-items-center align-items-md-start gap-4">
                        {/* Avatar */}
                        <div
                            onClick={() => {
                                if (user.profile_picture_url) {
                                    setLightboxOpen(true);
                                }
                            }}
                            style={{
                                width: "120px",
                                height: "120px",
                                borderRadius: "50%",
                                overflow: "hidden",
                                flexShrink: 0,
                                backgroundColor: "#f0f4f8",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                cursor: user.profile_picture_url ? "zoom-in" : "default",
                            }}
                            title={
                                user.profile_picture_url ? "Click to enlarge" : undefined
                            }
                        >
                            {user.profile_picture_url ? (
                                <img
                                    src={user.profile_picture_url}
                                    alt={`${user.first_name} ${user.last_name}`}
                                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                                />
                            ) : (
                                <FaUserCircle size={120} className="text-muted" />
                            )}
                        </div>

                        {/* Info */}
                        <div className="flex-grow-1 text-center text-md-start">
                            <h1 className="mb-2">
                                {user.first_name} {user.last_name}
                            </h1>

                            <div className="d-flex flex-column flex-md-row gap-3 text-secondary mb-3 justify-content-center justify-content-md-start">
                                <RatingDisplay
                                    avgRating={profile.stats.avg_host_rating}
                                    totalRatings={profile.stats.total_host_ratings}
                                    variant="full"
                                    size="sm"
                                    label="Host rating"
                                    onClick={() => setReviewsOpen(true)}
                                />
                                <span className="d-flex align-items-center gap-2">
                                    <FaMapMarkerAlt /> {user.country || "Location not specified"}
                                </span>
                                <span className="d-flex align-items-center gap-2">
                                    <FaCalendarAlt /> Member since {formatMemberSince(user.created_at)}
                                </span>
                            </div>

                            {/* Stats badges */}
                            <div className="d-flex gap-2 flex-wrap justify-content-center justify-content-md-start">
                                <span className="badge text-bg-primary">
                                    {stats.total_listings} {stats.total_listings === 1 ? "Listing" : "Listings"}
                                </span>
                                {stats.sales > 0 && (
                                    <span className="badge text-bg-secondary">{stats.sales} Sale</span>
                                )}
                                {stats.rent_personal > 0 && (
                                    <span className="badge text-bg-info">{stats.rent_personal} Rent Personal</span>
                                )}
                                {stats.rent_business > 0 && (
                                    <span className="badge text-bg-warning text-dark">
                                        {stats.rent_business} Rent Business
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* ========================= Contact Info =========================
                        The API returns contact_info only to the user themselves and
                        admins/support (UserProfileController@canViewContact); for
                        everyone else it is null, so render nothing rather than crash. */}
                    {contact && (
                        <>
                            <hr className="my-4" />

                            <div className="row g-3">
                                {/* Email */}
                                {contact.email && (
                                    <div className="col-md-6">
                                        <div className="d-flex align-items-center justify-content-between p-3 border rounded">
                                            <div className="d-flex align-items-center gap-3">
                                                <FaEnvelope className="text-primary" size={20} />
                                                <div>
                                                    <div className="small text-secondary">Email</div>
                                                    <a
                                                        href={`mailto:${contact.email}`}
                                                        className="text-decoration-none fw-semibold"
                                                    >
                                                        {contact.email}
                                                    </a>
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                className="btn btn-sm btn-outline-secondary"
                                                onClick={() => handleCopy("email", contact.email)}
                                                title="Copy email"
                                            >
                                                {copiedField === "email" ? <FaCheck color="green" /> : <FaCopy />}
                                            </button>
                                        </div>
                                    </div>
                                )}

                                {/* Phone */}
                                {contact.phone_number && (
                                    <div className="col-md-6">
                                        <div className="d-flex align-items-center justify-content-between p-3 border rounded">
                                            <div className="d-flex align-items-center gap-3">
                                                <FaPhone className="text-primary" size={20} />
                                                <div>
                                                    <div className="small text-secondary">Phone</div>
                                                    <a
                                                        href={`tel:${contact.phone_number}`}
                                                        className="text-decoration-none fw-semibold"
                                                    >
                                                        {contact.phone_number}
                                                    </a>
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                className="btn btn-sm btn-outline-secondary"
                                                onClick={() => handleCopy("phone", contact.phone_number)}
                                                title="Copy phone"
                                            >
                                                {copiedField === "phone" ? <FaCheck color="green" /> : <FaCopy />}
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </>
                    )}
                </div>
            </div>

            {/* ========================= Listings Section ========================= */}
            <PageHeader
                badge="Listings"
                title={`Listings by ${user.first_name}`}
                description="Browse all properties listed by this user."
                total={total}
            />

            {/* Filter buttons */}
            <div className="d-flex gap-2 flex-wrap mb-4">
                {filterOptions.map((option) => (
                    <button
                        key={option.value}
                        type="button"
                        className={
                            "btn btn-sm " +
                            (filter === option.value ? "btn-primary" : "btn-outline-secondary")
                        }
                        onClick={() => setFilter(option.value)}
                    >
                        {option.label}
                    </button>
                ))}
            </div>

            {/* Listings grid */}
            {loadingListings ? (
                <div className="text-center py-5">
                    <div className="spinner-border text-primary" role="status">
                        <span className="visually-hidden">Loading...</span>
                    </div>
                    <p className="text-secondary mt-3">Loading listings...</p>
                </div>
            ) : listings.length === 0 ? (
                <EmptyState
                    title="No listings found"
                    message="This user hasn't listed any properties matching the current filter."
                />
            ) : (
                <>
                    <div className="row g-4">
                        {listings.map((property) => (
                            <div
                                className="col-xl-4 col-lg-6 col-md-6"
                                key={`${property._type}-${property.id}`}
                            >
                                <PropertyCard
                                    property={property}
                                    isAuthenticated={isAuthenticated}
                                    favouriteIds={favouriteIds}
                                    onToggleFavourite={onToggleFavourite}
                                />
                            </div>
                        ))}
                    </div>

                    <Pagination
                        currentPage={currentPage}
                        totalPages={totalPages}
                        onPageChange={setCurrentPage}
                    />
                </>
            )}

            {/* ========================= Lightbox ========================= */}
            {lightboxOpen && user.profile_picture_url && (
                <ProfilePictureLightbox
                    imageUrl={user.profile_picture_url}
                    userName={`${user.first_name || ""} ${user.last_name || ""}`.trim()}
                    onClose={() => setLightboxOpen(false)}
                />
            )}

            {/* ========================= Reviews Modal ========================= */}
            {reviewsOpen && (
                <ReviewsListModal
                    open={reviewsOpen}
                    onClose={() => setReviewsOpen(false)}
                    targetType="host"
                    targetId={user.id}
                    title="Host Reviews"
                />
            )}
        </div>
    );
}

export default PublicProfilePage;