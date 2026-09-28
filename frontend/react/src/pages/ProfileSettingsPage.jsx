import { useState, useRef } from "react";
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
    PROFILE_IMAGE_ACCEPT,
    validateImageFiles,
} from "../services/imageValidation";

function ProfileSettingsPage() {
    // Load current user from localStorage
    const [currentUser, setCurrentUser] = useState(() =>
        JSON.parse(localStorage.getItem("auth_user") || "{}")
    );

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

    const fileInputRef = useRef(null);

    // =========================================
    // Handlers — form
    // =========================================
    function handleChange(e) {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));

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

            // Update localStorage with new user data
            const updatedUser = response.data;
            localStorage.setItem("auth_user", JSON.stringify(updatedUser));
            setCurrentUser(updatedUser);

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
            setCurrentUser(updatedUser);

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
            localStorage.setItem("auth_user", JSON.stringify(updatedUser));
            setCurrentUser(updatedUser);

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
            localStorage.setItem("auth_user", JSON.stringify(updatedUser));
            setCurrentUser(updatedUser);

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
                    <p className="text-muted mb-3">
                        {isHost
                            ? "You are a host. You can list and manage your own properties from the Host Dashboard."
                            : "Switch to a host account to list and manage your own properties."}
                    </p>

                    <AlertMessage message={roleMessage} type="success" />
                    <AlertMessage message={roleError} type="error" />

                    <button
                        type="button"
                        className={isHost ? "btn btn-outline-secondary" : "btn btn-primary"}
                        onClick={handleToggleRole}
                        disabled={roleLoading}
                    >
                        {roleLoading
                            ? "Updating..."
                            : isHost
                                ? "Switch back to regular user"
                                : "Switch to host account"}
                    </button>

                    {isHost && (
                        <small className="d-block text-muted mt-2">
                            You must remove all your listings before switching back to a
                            regular user account.
                        </small>
                    )}
                </div>
            </div>

            {/* A provider-only account has no password yet, so this is the
          only thing that can offer to create one. */}
            <SetPasswordPrompt user={currentUser} />

            <ConnectedAccounts user={currentUser} onUserChange={setCurrentUser} />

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