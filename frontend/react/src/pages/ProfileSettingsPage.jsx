import { useState, useRef, useEffect } from "react";
import { Link } from "react-router-dom";
import { FaUserCircle, FaUpload, FaTrash } from "react-icons/fa";
import PageHeader from "../components/PageHeader";
import AlertMessage from "../components/AlertMessage";
import ProfilePictureLightbox from "../components/ProfilePictureLightbox";
import ConnectedAccounts, { SetPasswordPrompt } from "../components/ConnectedAccounts";
import {
    updateMyProfile,
    uploadProfilePicture,
    deleteProfilePicture,
} from "../services/userService";
import { toggleRole } from "../services/authService";
import {
    getHostVerification,
    submitHostVerification,
} from "../services/hostVerificationService";
import { useAuth } from "../contexts/AuthContext";
import {
    PROFILE_IMAGE_ACCEPT,
    validateImageFiles,
} from "../services/imageValidation";

function ProfileSettingsPage() {
    // Current user from auth context — updates propagate app-wide instantly.
    const { user: currentUser, setUser } = useAuth();

    const roleSlug =
        typeof currentUser.role === "object" && currentUser.role !== null
            ? currentUser.role.slug
            : currentUser.role;
    const isHost = roleSlug === "host";

    // Form state
    const [formData, setFormData] = useState({
        first_name: currentUser.first_name || "",
        middle_name: currentUser.middle_name || "",
        last_name: currentUser.last_name || "",
        phone_number: currentUser.phone_number || "",
        country: currentUser.country || "",
        show_email_publicly: !!currentUser.show_email_publicly,
        show_phone_publicly: !!currentUser.show_phone_publicly,
    });

    // Status state
    const [loading, setLoading] = useState(false);
    const [uploadingPicture, setUploadingPicture] = useState(false);
    const [success, setSuccess] = useState("");
    const [error, setError] = useState("");
    const [fieldErrors, setFieldErrors] = useState({});
    const [lightboxOpen, setLightboxOpen] = useState(false);

    // Host role toggle state
    const [roleLoading, setRoleLoading] = useState(false);
    const [roleMessage, setRoleMessage] = useState("");
    const [roleError, setRoleError] = useState("");

    // Host verification state
    const [verification, setVerification] = useState(null);
    const [verificationLoading, setVerificationLoading] = useState(true);
    const [verificationLoadError, setVerificationLoadError] = useState(false);
    const [showVerificationForm, setShowVerificationForm] = useState(false);
    const [verificationForm, setVerificationForm] = useState({
        national_id: "",
        address: "",
        statement: "",
    });
    const [verificationSubmitting, setVerificationSubmitting] = useState(false);
    const [verificationError, setVerificationError] = useState("");

    const fileInputRef = useRef(null);

    // Load the user's current host verification status once.
    useEffect(() => {
        let active = true;
        (async () => {
            try {
                const data = await getHostVerification();
                if (active) setVerification(data.data);
            } catch (err) {
                console.error("Failed to load host verification:", err);
                if (active) setVerificationLoadError(true);
            } finally {
                if (active) setVerificationLoading(false);
            }
        })();
        return () => {
            active = false;
        };
    }, []);

    // =========================================
    // Handlers — form
    // =========================================
    function handleChange(e) {
        const { name, value, type, checked } = e.target;
        setFormData((prev) => ({ ...prev, [name]: type === "checkbox" ? checked : value }));

        // Clear field error on change
        if (fieldErrors[name]) {
            setFieldErrors((prev) => ({ ...prev, [name]: undefined }));
        }
    }

    async function handleSubmit(e) {
        e.preventDefault();
        setLoading(true);
        setSuccess("");
        setError("");
        setFieldErrors({});

        try {
            const response = await updateMyProfile(formData);

            // setUser writes localStorage and updates the auth context
            const updatedUser = response.data;
            setUser(updatedUser);

            setSuccess("Profile updated successfully!");

            // Auto-clear success after 3 seconds
            setTimeout(() => setSuccess(""), 3000);
        } catch (err) {
            console.error("Failed to update profile:", err);

            if (err.response?.status === 422) {
                setFieldErrors(err.response.data.errors || {});
                setError(err.response.data.message || "Validation failed.");
            } else {
                setError(
                    err.response?.data?.message || "Failed to update profile."
                );
            }
        } finally {
            setLoading(false);
        }
    }

    function handleCancel() {
        // Reset form to current user data
        setFormData({
            first_name: currentUser.first_name || "",
            middle_name: currentUser.middle_name || "",
            last_name: currentUser.last_name || "",
            phone_number: currentUser.phone_number || "",
            country: currentUser.country || "",
            show_email_publicly: !!currentUser.show_email_publicly,
            show_phone_publicly: !!currentUser.show_phone_publicly,
        });
        setFieldErrors({});
        setError("");
        setSuccess("");
    }

    // =========================================
    // Handlers — host role toggle
    // =========================================
    async function handleToggleRole() {
        setRoleLoading(true);
        setRoleMessage("");
        setRoleError("");

        try {
            const response = await toggleRole();

            const updatedUser = response.data;
            setUser(updatedUser);

            setRoleMessage(response.message || "Account type updated successfully.");
        } catch (err) {
            console.error("Failed to toggle role:", err);
            setRoleError(
                err.response?.data?.message || "Failed to update account type."
            );
        } finally {
            setRoleLoading(false);
        }
    }

    // =========================================
    // Handlers — host verification
    // =========================================
    function handleVerificationChange(e) {
        const { name, value } = e.target;
        setVerificationForm((prev) => ({ ...prev, [name]: value }));
    }

    async function handleVerificationSubmit(e) {
        e.preventDefault();
        setVerificationSubmitting(true);
        setVerificationError("");

        try {
            const response = await submitHostVerification(verificationForm);
            setVerification(response.data);
            setShowVerificationForm(false);
            setVerificationForm({ national_id: "", address: "", statement: "" });
            setRoleMessage(response.message || "Verification submitted.");
        } catch (err) {
            console.error("Failed to submit host verification:", err);
            setVerificationError(
                err.response?.data?.message || "Failed to submit verification."
            );
        } finally {
            setVerificationSubmitting(false);
        }
    }

    // =========================================
    // Handlers — profile picture
    // =========================================
    function handlePictureClick() {
        if (fileInputRef.current) {
            fileInputRef.current.click();
        }
    }

    async function handlePictureSelect(e) {
        const file = e.target.files?.[0];
        if (!file) return;

        // Reset input value so selecting the same file again triggers change
        e.target.value = "";

        const { errors } = await validateImageFiles([file], "profile");
        if (errors.length > 0) {
            setError(errors.join(" "));
            return;
        }

        setUploadingPicture(true);
        setError("");

        try {
            const response = await uploadProfilePicture(file);

            const updatedUser = response.data;
            setUser(updatedUser);

            setSuccess("Profile picture updated!");
            setTimeout(() => setSuccess(""), 3000);
        } catch (err) {
            console.error("Failed to upload picture:", err);
            setError(
                err.response?.data?.message || err.message || "Failed to upload profile picture."
            );
        } finally {
            setUploadingPicture(false);
        }
    }

    async function handleRemovePicture() {
        if (!currentUser.profile_picture_url) return;

        if (!window.confirm("Are you sure you want to remove your profile picture?")) {
            return;
        }

        setUploadingPicture(true);
        setError("");

        try {
            const response = await deleteProfilePicture();

            const updatedUser = response.data;
            setUser(updatedUser);

            setSuccess("Profile picture removed.");
            setTimeout(() => setSuccess(""), 3000);
        } catch (err) {
            console.error("Failed to remove picture:", err);
            setError(
                err.response?.data?.message || "Failed to remove profile picture."
            );
        } finally {
            setUploadingPicture(false);
        }
    }

    // =========================================
    // Render
    // =========================================
    return (
        <section>
            <PageHeader
                badge="Account"
                title="Profile Settings"
                description="Manage your personal information and profile picture."
            />

            {/* Success message */}
            <AlertMessage message={success} type="success" />

            {/* Error message */}
            <AlertMessage message={error} type="error" />

            {/* =========================================
          Profile Picture Card
          ========================================= */}
            <div className="card border-0 shadow-sm dashboard-card mb-4">
                <div className="card-body p-4">
                    <h5 className="mb-3">Profile Picture</h5>

                    <div className="d-flex align-items-center gap-4 flex-wrap">
                        {/* Avatar */}
                        <div
                            onClick={() => {
                                if (currentUser.profile_picture_url) {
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
                                cursor: currentUser.profile_picture_url ? "zoom-in" : "default",
                            }}
                            title={
                                currentUser.profile_picture_url
                                    ? "Click to enlarge"
                                    : undefined
                            }
                        >
                            {currentUser.profile_picture_url ? (
                                <img
                                    src={currentUser.profile_picture_url}
                                    alt={`${currentUser.first_name} ${currentUser.last_name}`}
                                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                                />
                            ) : (
                                <FaUserCircle size={120} className="text-muted" />
                            )}
                        </div>

                        {/* Actions */}
                        <div className="d-flex flex-column gap-2">
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept={PROFILE_IMAGE_ACCEPT}
                                onChange={handlePictureSelect}
                                style={{ display: "none" }}
                            />

                            <button
                                type="button"
                                className="btn btn-primary"
                                onClick={handlePictureClick}
                                disabled={uploadingPicture}
                            >
                                <FaUpload className="me-2" />
                                {uploadingPicture
                                    ? "Uploading..."
                                    : currentUser.profile_picture_url
                                        ? "Change Picture"
                                        : "Upload Picture"}
                            </button>

                            {currentUser.profile_picture_url && (
                                <button
                                    type="button"
                                    className="btn btn-outline-danger"
                                    onClick={handleRemovePicture}
                                    disabled={uploadingPicture}
                                >
                                    <FaTrash className="me-2" />
                                    Remove Picture
                                </button>
                            )}

                            <small className="text-muted">
                                JPG, PNG, or WebP. Max 5MB and 4000 × 4000 pixels. Automatically resized to 800px. Files are also validated on the server.
                            </small>
                        </div>
                    </div>
                </div>
            </div>

            {/* =========================================
          Basic Information Card
          ========================================= */}
            <div className="card border-0 shadow-sm dashboard-card mb-4">
                <div className="card-body p-4">
                    <h5 className="mb-3">Basic Information</h5>

                    <form onSubmit={handleSubmit}>
                        <div className="row">
                            <div className="col-md-4 mb-3">
                                <label htmlFor="first_name" className="form-label">
                                    First Name
                                </label>
                                <input
                                    id="first_name"
                                    type="text"
                                    name="first_name"
                                    className={"form-control" + (fieldErrors.first_name ? " is-invalid" : "")}
                                    value={formData.first_name}
                                    onChange={handleChange}
                                    required
                                />
                                {fieldErrors.first_name && (
                                    <div className="invalid-feedback">{fieldErrors.first_name[0]}</div>
                                )}
                            </div>

                            <div className="col-md-4 mb-3">
                                <label htmlFor="middle_name" className="form-label">
                                    Middle Name
                                </label>
                                <input
                                    id="middle_name"
                                    type="text"
                                    name="middle_name"
                                    className={"form-control" + (fieldErrors.middle_name ? " is-invalid" : "")}
                                    value={formData.middle_name}
                                    onChange={handleChange}
                                />
                                {fieldErrors.middle_name && (
                                    <div className="invalid-feedback">{fieldErrors.middle_name[0]}</div>
                                )}
                            </div>

                            <div className="col-md-4 mb-3">
                                <label htmlFor="last_name" className="form-label">
                                    Last Name
                                </label>
                                <input
                                    id="last_name"
                                    type="text"
                                    name="last_name"
                                    className={"form-control" + (fieldErrors.last_name ? " is-invalid" : "")}
                                    value={formData.last_name}
                                    onChange={handleChange}
                                    required
                                />
                                {fieldErrors.last_name && (
                                    <div className="invalid-feedback">{fieldErrors.last_name[0]}</div>
                                )}
                            </div>
                        </div>

                        <div className="row">
                            <div className="col-md-6 mb-3">
                                <label htmlFor="email" className="form-label">
                                    Email
                                </label>
                                <input
                                    id="email"
                                    type="email"
                                    className="form-control"
                                    value={currentUser.email || ""}
                                    disabled
                                    readOnly
                                />
                                <small className="text-muted">
                                    Email changes are not available yet.
                                </small>
                            </div>

                            <div className="col-md-6 mb-3">
                                <label htmlFor="phone_number" className="form-label">
                                    Phone Number
                                </label>
                                <input
                                    id="phone_number"
                                    type="tel"
                                    name="phone_number"
                                    className={"form-control" + (fieldErrors.phone_number ? " is-invalid" : "")}
                                    value={formData.phone_number}
                                    onChange={handleChange}
                                    placeholder="+962 7X XXX XXXX"
                                    required
                                />
                                {fieldErrors.phone_number && (
                                    <div className="invalid-feedback">{fieldErrors.phone_number[0]}</div>
                                )}
                            </div>
                        </div>

                        <div className="mb-3">
                            <label htmlFor="country" className="form-label">
                                Country
                            </label>
                            <input
                                id="country"
                                type="text"
                                name="country"
                                className={"form-control" + (fieldErrors.country ? " is-invalid" : "")}
                                value={formData.country}
                                onChange={handleChange}
                                required
                            />
                            {fieldErrors.country && (
                                <div className="invalid-feedback">{fieldErrors.country[0]}</div>
                            )}
                        </div>

                        <div className="mb-3">
                            <label className="form-label d-block">Contact visibility</label>
                            <p className="text-muted small mb-2">
                                Choose what other signed-in users can see on your public profile.
                                Both are off by default.
                            </p>
                            <div className="form-check form-switch mb-2">
                                <input
                                    className="form-check-input"
                                    type="checkbox"
                                    role="switch"
                                    id="show_email_publicly"
                                    name="show_email_publicly"
                                    checked={formData.show_email_publicly}
                                    onChange={handleChange}
                                />
                                <label className="form-check-label" htmlFor="show_email_publicly">
                                    Show my email on my public profile
                                </label>
                            </div>
                            <div className="form-check form-switch">
                                <input
                                    className="form-check-input"
                                    type="checkbox"
                                    role="switch"
                                    id="show_phone_publicly"
                                    name="show_phone_publicly"
                                    checked={formData.show_phone_publicly}
                                    onChange={handleChange}
                                />
                                <label className="form-check-label" htmlFor="show_phone_publicly">
                                    Show my phone number on my public profile
                                </label>
                            </div>
                        </div>

                        <div className="d-flex gap-2">
                            <button type="submit" className="btn btn-primary" disabled={loading}>
                                {loading ? "Saving..." : "Save Changes"}
                            </button>
                            <button
                                type="button"
                                className="btn btn-outline-secondary"
                                onClick={handleCancel}
                                disabled={loading}
                            >
                                Cancel
                            </button>
                        </div>
                    </form>
                </div>
            </div>

            {/* =========================================
          Host Account Card
          ========================================= */}
            <div className="card border-0 shadow-sm dashboard-card mb-4">
                <div className="card-body p-4">
                    <h5 className="mb-3">Host Account</h5>

                    <AlertMessage message={roleMessage} type="success" />
                    <AlertMessage message={roleError} type="error" />

                    {isHost ? (
                        <>
                            <p className="text-muted mb-3">
                                You are a host. You can list and manage your own properties
                                from the Host Dashboard.
                            </p>
                            <button
                                type="button"
                                className="btn btn-outline-secondary"
                                onClick={handleToggleRole}
                                disabled={roleLoading}
                            >
                                {roleLoading ? "Updating..." : "Switch back to regular user"}
                            </button>
                            <small className="d-block text-muted mt-2">
                                You must remove all your listings before switching back to a
                                regular user account.
                            </small>
                        </>
                    ) : verificationLoading ? (
                        <p className="text-muted mb-0">Checking verification status...</p>
                    ) : verificationLoadError ? (
                        <p className="text-danger mb-0">
                            Could not load your verification status. Please refresh the page
                            and try again.
                        </p>
                    ) : verification?.status === "pending" ? (
                        <>
                            <p className="text-muted mb-3">
                                Your host verification is pending admin approval. You will be
                                able to switch to a host account once it is approved.
                            </p>
                            <button type="button" className="btn btn-secondary" disabled>
                                Verification pending
                            </button>
                        </>
                    ) : verification?.status === "rejected" ? (
                        <>
                            <p className="text-muted mb-2">Your host verification was rejected.</p>
                            <div className="alert alert-danger py-2">
                                <strong>Reason:</strong> {verification.rejection_reason}
                            </div>
                            {!showVerificationForm && (
                                <button
                                    type="button"
                                    className="btn btn-primary"
                                    onClick={() => setShowVerificationForm(true)}
                                >
                                    Resubmit verification
                                </button>
                            )}
                        </>
                    ) : verification?.status === "approved" ? (
                        <>
                            <p className="text-muted mb-3">
                                Your host verification is approved. Switch to a host account to
                                list and manage your own properties.
                            </p>
                            <button
                                type="button"
                                className="btn btn-primary"
                                onClick={handleToggleRole}
                                disabled={roleLoading}
                            >
                                {roleLoading ? "Updating..." : "Switch to host account"}
                            </button>
                        </>
                    ) : (
                        <>
                            <p className="text-muted mb-3">
                                To list and manage your own properties, verify your identity
                                first. An admin will review your request.
                            </p>
                            {!showVerificationForm && (
                                <button
                                    type="button"
                                    className="btn btn-primary"
                                    onClick={() => setShowVerificationForm(true)}
                                >
                                    Verify to become a host
                                </button>
                            )}
                        </>
                    )}

                    {/* Verification form */}
                    {!isHost && showVerificationForm && (
                        <form onSubmit={handleVerificationSubmit} className="mt-3 border-top pt-3">
                            <AlertMessage message={verificationError} type="error" />

                            <div className="mb-3">
                                <label className="form-label" htmlFor="national_id">
                                    National ID number
                                </label>
                                <input
                                    id="national_id"
                                    name="national_id"
                                    type="text"
                                    className="form-control"
                                    value={verificationForm.national_id}
                                    onChange={handleVerificationChange}
                                    required
                                />
                            </div>

                            <div className="mb-3">
                                <label className="form-label" htmlFor="address">
                                    Residential address
                                </label>
                                <input
                                    id="address"
                                    name="address"
                                    type="text"
                                    className="form-control"
                                    value={verificationForm.address}
                                    onChange={handleVerificationChange}
                                    required
                                />
                            </div>

                            <div className="mb-3">
                                <label className="form-label" htmlFor="statement">
                                    What do you plan to list?
                                </label>
                                <textarea
                                    id="statement"
                                    name="statement"
                                    className="form-control"
                                    rows={3}
                                    value={verificationForm.statement}
                                    onChange={handleVerificationChange}
                                    required
                                />
                            </div>

                            <div className="d-flex gap-2">
                                <button
                                    type="submit"
                                    className="btn btn-primary"
                                    disabled={verificationSubmitting}
                                >
                                    {verificationSubmitting ? "Submitting..." : "Submit verification"}
                                </button>
                                <button
                                    type="button"
                                    className="btn btn-outline-secondary"
                                    onClick={() => {
                                        setShowVerificationForm(false);
                                        setVerificationError("");
                                    }}
                                    disabled={verificationSubmitting}
                                >
                                    Cancel
                                </button>
                            </div>
                        </form>
                    )}
                </div>
            </div>

            {/* A provider-only account has no password yet, so this is the
          only thing that can offer to create one. */}
            <SetPasswordPrompt user={currentUser} />

            <ConnectedAccounts user={currentUser} onUserChange={setUser} />

            {/* =========================================
          Password Section (placeholder)
          ========================================= */}
            <div className="card border-0 shadow-sm dashboard-card">
                <div className="card-body p-4">
                    <h5 className="mb-3">Password</h5>
                    {currentUser.has_password === false ? (
                        <p className="text-muted mb-0">
                            You signed in with a connected account. Use{" "}
                            <Link to="/set-password">Create a password</Link> to add one.
                        </p>
                    ) : (
                        <p className="text-muted mb-0">
                            Password changes are not available yet. Coming soon.
                        </p>
                    )}
                </div>
            </div>

            {/* =========================================
          Profile Picture Lightbox
          ========================================= */}
            {lightboxOpen && currentUser.profile_picture_url && (
                <ProfilePictureLightbox
                    imageUrl={currentUser.profile_picture_url}
                    userName={`${currentUser.first_name || ""} ${currentUser.last_name || ""}`.trim()}
                    onClose={() => setLightboxOpen(false)}
                />
            )}
        </section>
    );
}

export default ProfileSettingsPage;