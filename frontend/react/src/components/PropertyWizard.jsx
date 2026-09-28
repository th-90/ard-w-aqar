import { useState } from "react";
import StepBasicInfo from "./wizard/StepBasicInfo";
import LocationStep from "./wizard/LocationStep";
import StepAmenities from "./wizard/StepAmenities";
import StepPhotos from "./wizard/StepPhotos";

function PropertyWizard({ onAddProperty, onCancel }) {
    const [currentStep, setCurrentStep] = useState(1);
    const [listingType, setListingType] = useState(null); // 'sale' | 'rent-personal' | 'rent-business' | null

    // Accumulated data across steps
    const [basicInfo, setBasicInfo] = useState(null);
    const [location, setLocation] = useState(null);
    const [amenities, setAmenities] = useState(null);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");

    // =========================================
    // Determine total steps based on listing type
    // =========================================
    function getTotalSteps() {
        if (listingType === "sale") return 3; // Basic → Location → Photos
        if (listingType === "rent-personal" || listingType === "rent-business") return 4; // Basic → Location → Amenities → Photos
        return 3; // fallback before listing type is known
    }

    function goNext() {
        setCurrentStep((s) => s + 1);
    }

    function goBack() {
        setCurrentStep((s) => s - 1);
    }

    // =========================================
    // Step 1: Basic Info done
    // =========================================
    function handleBasicInfoNext(data) {
        setBasicInfo(data);

        // Derive listing type from the chosen category
        let derivedType = "sale";
        if (data.listing_type === "rent") {
            derivedType = data.rental_type === "business" ? "rent-business" : "rent-personal";
        }
        setListingType(derivedType);

        goNext();
    }

    // =========================================
    // Step 2: Location done
    // =========================================
    function handleLocationNext(data) {
        setLocation(data);
        goNext();
    }

    // =========================================
    // Step 3: Amenities done (rentals only)
    // =========================================
    function handleAmenitiesNext(data) {
        setAmenities(data);
        goNext();
    }

    // =========================================
    // Final submit — receives { photos: [File], primaryIndex: number }
    // =========================================
    async function handleFinalSubmit(photoPayload) {
        setError("");
        setSubmitting(true);

        try {
            // 1. Merge all accumulated data
            const fullPayload = {
                ...basicInfo,
                ...(location ? {
                    address: location.address,
                    latitude: location.latitude,
                    longitude: location.longitude,
                } : {}),
                ...(amenities && listingType !== "sale" ? { amenities } : {}),
            };

            // 2. Create the listing + upload photos (parent handles both)
            await onAddProperty(fullPayload, photoPayload);

            // 3. Reset the wizard back to Step 1
            setCurrentStep(1);
            setListingType(null);
            setBasicInfo(null);
            setLocation(null);
            setAmenities(null);
            setSubmitting(false);

            // 4. Scroll to top
            window.scrollTo({ top: 0, behavior: "smooth" });
        } catch (err) {
            console.error("Wizard submission failed:", err);
            setError(
                err.response?.data?.message ||
                "Failed to create listing. Please try again."
            );
            setSubmitting(false);
        }
    }

    // =========================================
    // Render
    // =========================================
    const totalSteps = getTotalSteps();

    return (
        <div className="property-wizard">
            {/* ========================= Progress Indicator ========================= */}
            <div className="d-flex justify-content-center align-items-center gap-2 mb-4">
                {Array.from({ length: totalSteps }, (_, i) => i + 1).map((step) => {
                    const isActive = step === currentStep;
                    const isCompleted = step < currentStep;

                    return (
                        <div key={step} className="d-flex align-items-center">
                            <div
                                style={{
                                    width: "36px",
                                    height: "36px",
                                    borderRadius: "50%",
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    fontWeight: "600",
                                    fontSize: "14px",
                                    backgroundColor: isActive
                                        ? "#0d6efd"
                                        : isCompleted
                                            ? "#198754"
                                            : "#e9ecef",
                                    color: isActive || isCompleted ? "white" : "#6c757d",
                                    transition: "all 0.2s",
                                }}
                            >
                                {step}
                            </div>
                            {step < totalSteps && (
                                <div
                                    style={{
                                        width: "40px",
                                        height: "2px",
                                        backgroundColor: isCompleted ? "#198754" : "#dee2e6",
                                        margin: "0 8px",
                                        transition: "all 0.2s",
                                    }}
                                />
                            )}
                        </div>
                    );
                })}
            </div>

            {/* ========================= Step Title ========================= */}
            <h3 className="text-center mb-4">
                {currentStep === 1 && "Basic Information"}

                {currentStep === 2 && "Location"}

                {currentStep === 3 && listingType === "sale" && "Upload Photos"}
                {currentStep === 3 &&
                    (listingType === "rent-personal" || listingType === "rent-business") &&
                    "Amenities"}

                {currentStep === 4 && "Upload Photos"}
            </h3>

            {/* ========================= Error ========================= */}
            {error && <div className="alert alert-danger">{error}</div>}

            {/* ========================= Step Renderer ========================= */}

            {/* Step 1: Basic Info */}
            {currentStep === 1 && (
                <StepBasicInfo
                    initialData={basicInfo}
                    onNext={handleBasicInfoNext}
                    onCancel={onCancel}
                    onTypeChange={setListingType}
                />
            )}

            {/* Step 2: Location */}
            {currentStep === 2 && (
                <LocationStep
                    initialData={location}
                    onNext={handleLocationNext}
                    onBack={goBack}
                />
            )}

            {/* Step 3 (rentals only): Amenities */}
            {currentStep === 3 && listingType !== "sale" && (
                <StepAmenities
                    listingType={listingType}
                    initialData={amenities}
                    onNext={handleAmenitiesNext}
                    onBack={goBack}
                />
            )}

            {/* Last Step: Photos */}
            {((currentStep === 3 && listingType === "sale") ||
                (currentStep === 4 && listingType !== "sale")) && (
                    <StepPhotos
                        initialPhotos={[]}
                        onBack={goBack}
                        onSubmit={handleFinalSubmit}
                        submitting={submitting}
                    />
                )}
        </div>
    );
}

export default PropertyWizard;