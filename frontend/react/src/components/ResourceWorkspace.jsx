import { useState, useEffect, useCallback } from "react";
import PageHeader from "./PageHeader";
import AlertMessage from "./AlertMessage";
import TotalBadge from "./TotalBadge";
import PropertyWizard from "./PropertyWizard";
import EditPropertyForm from "./EditPropertyForm";
import ResourceTable from "./ResourceTable";
import Pagination from "./Pagination";
import { getMySales, createSale, deleteSale, updateSale } from "../services/saleService";
import { getMyAllRentals, getMyPersonalRentals, getMyBusinessRentals, createPersonalRental, deletePersonalRental, updatePersonalRental, createBusinessRental, deleteBusinessRental, updateBusinessRental } from "../services/rentService";
import { getAllMyProperties } from "../services/allmypropertiesService";
import { uploadPhotos, deletePhoto, setPrimaryPhoto } from "../services/propertyPhotoService";

function ResourceWorkspace({
  resourceType,
  title,
  description,
  badge
}) {
  const [properties, setProperties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [success, setSuccess] = useState("");
  const [deleteMessage, setDeleteMessage] = useState("");
  const [editingProperty, setEditingProperty] = useState(null);
  const [propertyToDelete, setPropertyToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchProperties = useCallback(async () => {
    setLoading(true);
    try {
      let response;

      if (resourceType === "all") {
        response = await getAllMyProperties({ page: currentPage, per_page: 10 });
      } else if (resourceType === "sale") {
        response = await getMySales({ page: currentPage, per_page: 10 });
      } else if (resourceType === "rent-personal") {
        response = await getMyPersonalRentals({ page: currentPage, per_page: 10 });
      } else if (resourceType === "rent-business") {
        response = await getMyBusinessRentals({ page: currentPage, per_page: 10 });
      } else {
        response = await getMyAllRentals({ page: currentPage, per_page: 10 });
      }

      const propertiesData = response.data || [];
      setProperties(propertiesData);
      setTotalPages(response.meta?.last_page || 1);
      setTotal(response.meta?.total || propertiesData.length);
    } catch (error) {
      console.error("Failed to fetch properties:", error);
    } finally {
      setLoading(false);
    }
  }, [currentPage, resourceType]);

  useEffect(() => {
    fetchProperties();
  }, [fetchProperties]);

  async function handleAddProperty(newProperty, photoPayload) {
    // Determine the correct service based on the payload
    let effectiveType = resourceType;

    if (newProperty.listing_type === "sale") {
      effectiveType = "sale";
    } else if (newProperty.listing_type === "rent") {
      effectiveType =
        newProperty.rental_type === "business"
          ? "rent-business"
          : "rent-personal";
    }

    let createdListing = null;

    try {
      // =========================================
      // STEP 1: Create the listing
      // =========================================
      if (effectiveType === "sale") {
        createdListing = await createSale(newProperty);
      } else if (effectiveType === "rent-personal") {
        createdListing = await createPersonalRental(newProperty);
      } else if (effectiveType === "rent-business") {
        createdListing = await createBusinessRental(newProperty);
      } else {
        throw new Error("Unknown listing type: " + effectiveType);
      }

      // =========================================
      // STEP 2: Upload photos to the created listing
      // =========================================
      const newId = createdListing.data?.id || createdListing.id;

      if (!newId) {
        throw new Error("Listing created but no ID returned.");
      }

      if (photoPayload && photoPayload.photos && photoPayload.photos.length > 0) {
        await uploadPhotos(
          effectiveType,
          newId,
          photoPayload.photos,
          photoPayload.primaryIndex || 0
        );
      }

      // =========================================
      // STEP 3: Success
      // =========================================
      setSuccess("Property added successfully!");
      setTimeout(function () {
        setSuccess("");
      }, 3000);
      await fetchProperties();
    } catch (error) {
      console.error("Failed to add property:", error);

      // =========================================
      // ROLLBACK: If the listing was created but photos failed, delete it
      // =========================================
      if (createdListing) {
        const rollbackId = createdListing.data?.id || createdListing.id;
        if (rollbackId) {
          try {
            if (effectiveType === "sale") {
              await deleteSale(rollbackId);
            } else if (effectiveType === "rent-personal") {
              await deletePersonalRental(rollbackId);
            } else if (effectiveType === "rent-business") {
              await deleteBusinessRental(rollbackId);
            }
            console.log("Rollback successful for listing:", rollbackId);
          } catch (rollbackError) {
            console.error("Rollback failed:", rollbackError);
          }
        }
      }

      // Re-throw so the wizard knows it failed
      throw error;
    }
  }

  // Step 1: Called when user clicks Delete in the table
  function handleDeleteProperty(property) {
    setPropertyToDelete(property);
  }

  // Step 2: Called when user confirms in the modal
  async function confirmDelete() {
    if (!propertyToDelete) return;

    setDeleting(true);

    try {
      const id = propertyToDelete.id;
      const effectiveType = propertyToDelete._type || resourceType;

      if (effectiveType === "sale") {
        await deleteSale(id);
      } else if (effectiveType === "rent-personal") {
        await deletePersonalRental(id);
      } else if (effectiveType === "rent-business") {
        await deleteBusinessRental(id);
      } else {
        throw new Error("Unknown resource type for delete: " + effectiveType);
      }

      setDeleteMessage("Property deleted successfully!");
      setTimeout(function () {
        setDeleteMessage("");
      }, 3000);

      setPropertyToDelete(null);
      await fetchProperties();
    } catch (error) {
      console.error("Failed to delete property:", error);
      alert("Failed to delete property. Please try again.");
    } finally {
      setDeleting(false);
    }
  }

  // Step 3: Called when user cancels
  function cancelDelete() {
    if (deleting) return;
    setPropertyToDelete(null);
  }

  function handleEditProperty(property) {
    setEditingProperty(property);
  }

  async function handleUpdateProperty(id, updatedProperty, photoPayload) {
    try {
      // =========================================
      // Determine the type of the listing being edited
      // =========================================
      let effectiveType = resourceType;

      if (editingProperty && editingProperty._type) {
        effectiveType = editingProperty._type;
      }

      // =========================================
      // STEP 1: Update basic info
      // =========================================
      if (effectiveType === "sale") {
        await updateSale(id, updatedProperty);
      } else if (effectiveType === "rent-personal") {
        await updatePersonalRental(id, updatedProperty);
      } else if (effectiveType === "rent-business") {
        await updateBusinessRental(id, updatedProperty);
      } else {
        throw new Error("Unknown resource type for update: " + effectiveType);
      }

      // =========================================
      // STEP 2: Handle photo changes (batched)
      // =========================================
      let photoWarnings = [];

      if (photoPayload) {
        const { deletePhotoIds, newPrimaryPhotoId, newPhotos } = photoPayload;

        // 2a. Delete marked photos
        if (deletePhotoIds && deletePhotoIds.length > 0) {
          for (const photoId of deletePhotoIds) {
            try {
              await deletePhoto(photoId);
            } catch (err) {
              console.error("Failed to delete photo", photoId, err);
              photoWarnings.push(`Couldn't delete photo ${photoId}`);
            }
          }
        }

        // 2b. Set new primary (if the chosen one isn't already primary)
        if (newPrimaryPhotoId) {
          try {
            await setPrimaryPhoto(newPrimaryPhotoId);
          } catch (err) {
            console.error("Failed to set primary photo", newPrimaryPhotoId, err);
            photoWarnings.push("Couldn't update display photo");
          }
        }

        // 2c. Upload new photos
        if (newPhotos && newPhotos.length > 0) {
          try {
            await uploadPhotos(effectiveType, id, newPhotos, null);
          } catch (err) {
            console.error("Failed to upload new photos", err);
            photoWarnings.push("Some new photos couldn't upload");
          }
        }
      }

      // =========================================
      // STEP 3: Success
      // =========================================
      setEditingProperty(null);
      if (photoWarnings.length > 0) {
        setSuccess("Property updated with warnings: " + photoWarnings.join(". "));
      } else {
        setSuccess("Property updated successfully!");
      }
      setTimeout(function () {
        setSuccess("");
      }, 4000);
      await fetchProperties();
    } catch (error) {
      console.error("Failed to update property:", error);
      alert(
        error.response?.data?.message ||
        "Failed to update property. Please try again."
      );
    }
  }

  function handleCancelEdit() {
    setEditingProperty(null);
  }

  function handlePageChange(page) {
    setCurrentPage(page);
    const header = document.querySelector("#my-properties-section");
    if (header) {
      header.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  if (loading && properties.length === 0) {
    return (
      <section>
        <div className="text-center py-5">
          <div className="spinner-border text-primary" role="status">
            <span className="visually-hidden">Loading...</span>
          </div>
          <p className="text-secondary mt-3">Loading properties...</p>
        </div>
      </section>
    );
  }

  return (
    <section>
      <PageHeader
        badge={badge || "Property Management"}
        title={title || "Add Property"}
        description={description || "Add a new property listing to the platform."}
      />

      <div className="card border-0 shadow-sm dashboard-card">
        <div className="card-body p-4">
          <h2 className="h4 mb-4">Property Details</h2>

          <AlertMessage message={success} type="success" />

          <PropertyWizard onAddProperty={handleAddProperty} />
        </div>
      </div>

      <div id="my-properties-section" className="card border-0 shadow-sm mt-4 dashboard-card">
        <div className="card-body p-4">
          <div className="d-flex justify-content-between align-items-center mb-4">
            <h2 className="h4 mb-0">My Properties</h2>
            <TotalBadge count={total} />
          </div>

          <AlertMessage message={deleteMessage} type="success" className="mb-3" />

          {properties.length === 0 ? (
            <div className="text-center py-4">
              <h5>No properties added yet</h5>
              <p className="text-muted">Add your first property using the form above.</p>
            </div>
          ) : (
            <>
              <ResourceTable
                resources={properties}
                resourceLabel="Property"
                canUpdate={true}
                canDelete={true}
                deletingResourceId={null}
                onEdit={handleEditProperty}
                onDelete={handleDeleteProperty}
                startIndex={(currentPage - 1) * 10}
              />
              <Pagination
                currentPage={currentPage}
                totalPages={totalPages}
                onPageChange={handlePageChange}
              />
            </>
          )}
        </div>
      </div>

      {editingProperty && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000
        }}>
          <div style={{
            backgroundColor: 'white',
            borderRadius: '12px',
            padding: '24px',
            width: '500px',
            maxWidth: '90%',
            boxShadow: '0 4px 16px rgba(0, 0, 0, 0.2)',
            maxHeight: '90vh',
            overflowY: 'auto'
          }}>
            <h3 style={{ marginBottom: '16px', color: '#212529' }}>Edit Property</h3>
            <EditPropertyForm
              property={editingProperty}
              onUpdate={handleUpdateProperty}
              onCancel={handleCancelEdit}
            />
          </div>
        </div>
      )}

      {/* ========================= Delete Confirmation Modal ========================= */}
      {propertyToDelete && (
        <div
          onClick={cancelDelete}
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: "rgba(0, 0, 0, 0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: "white",
              borderRadius: "12px",
              padding: "24px",
              width: "420px",
              maxWidth: "90%",
              boxShadow: "0 4px 16px rgba(0, 0, 0, 0.2)",
            }}
          >
            <h3 style={{ marginBottom: "16px", color: "#dc3545" }}>
              Delete Property?
            </h3>

            <p style={{ color: "#6c757d", marginBottom: "20px" }}>
              Are you sure you want to delete{" "}
              <strong>{propertyToDelete.name || "this property"}</strong>?
              This action cannot be undone.
            </p>

            <div className="d-flex gap-2 justify-content-end">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={cancelDelete}
                disabled={deleting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={confirmDelete}
                disabled={deleting}
              >
                {deleting ? "Deleting..." : "Yes, Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      <hr className="my-5" />
    </section>
  );
}

export default ResourceWorkspace;