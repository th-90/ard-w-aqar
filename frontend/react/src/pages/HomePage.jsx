import { useState, useEffect } from "react"
import { Link, useLocation } from "react-router-dom"
import PropertyCard from "../components/PropertyCard"
import FilterButtons from "../components/FilterButtons"
import SearchInput from "../components/SearchInput"
import { getLatestSales, getSales } from "../services/saleService"
import { getPersonalRentals, getBusinessRentals } from "../services/rentService"
import { useAuth } from "../contexts/AuthContext"
import "../assets/css/pages/HomePage.css"

function HomePage({ properties: initialProperties = [], isAuthenticated, favouriteIds = [], onToggleFavourite }) {
  const [properties, setProperties] = useState(initialProperties || [])
  const [listingType, setListingType] = useState("all")
  const [search, setSearch] = useState("")
  const [searchSubmit, setSearchSubmit] = useState("")
  const [displayedProperties, setDisplayedProperties] = useState([])

  const location = useLocation()

  const { user: currentUser } = useAuth()
  const roleSlug =
    typeof currentUser.role === "object" && currentUser.role !== null
      ? currentUser.role.slug
      : currentUser.role
  const isHost = isAuthenticated && roleSlug === "host"

  // A full-screen autoplaying background video is exactly what the
  // reduced-motion preference asks us to suppress, and honouring it also
  // spares those visitors the video download entirely.
  const [prefersReducedMotion] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
  )

  useEffect(() => {
    if (location.hash === "#how-it-works") {
      setTimeout(() => {
        const element = document.getElementById("how-it-works")
        if (element) {
          element.scrollIntoView({ behavior: "smooth" })
        }
      }, 100)
    }
  }, [location])

  useEffect(() => {
    if (location.hash === "#listings") {
      setTimeout(() => {
        const element = document.getElementById("listings")
        if (element) {
          element.scrollIntoView({ behavior: "smooth" })
        }
      }, 100)
    }
  }, [location])

  const listingTypeOptions = [
    { value: "all", label: "All" },
    { value: "sale", label: "For Sale" },
    { value: "rent_personal", label: "For Rent Personal" },
    { value: "rent_business", label: "For Rent Business" }
  ]

  useEffect(() => {
    const fetchProperties = async () => {
      try {
        if (listingType === "all") {
          // Fetch sales, personal rentals, and business rentals in parallel
          const [salesResponse, personalResponse, businessResponse] =
            await Promise.all([
              getLatestSales(6),
              getPersonalRentals({ per_page: 12 }),
              getBusinessRentals({ per_page: 12 }),
            ]);

          const salesData = (salesResponse.data || []).map((s) => ({
            ...s,
            _key: `sale-${s.id}`,
          }));
          const personalData = (personalResponse.data || []).map((r) => ({
            ...r,
            _key: `rent_personal-${r.id}`,
          }));
          const businessData = (businessResponse.data || []).map((r) => ({
            ...r,
            _key: `rent_business-${r.id}`,
          }));

          // Combine, sort by created_at descending, take latest 6
          const combined = [...salesData, ...personalData, ...businessData];
          combined.sort(
            (a, b) => new Date(b.created_at) - new Date(a.created_at)
          );

          setProperties(combined.slice(0, 6));
        } else if (listingType === "sale") {
          const response = await getSales({
            listing_type: "sale",
            per_page: 6,
          });
          const sales = (response.data || []).map((s) => ({
            ...s,
            _key: `sale-${s.id}`,
          }));
          setProperties(sales);
        } else if (listingType === "rent_personal") {
          const response = await getPersonalRentals({ per_page: 12 });
          const rentals = (response.data || []).map((r) => ({
            ...r,
            _key: `rent_personal-${r.id}`,
          }));
          rentals.sort(
            (a, b) => new Date(b.created_at) - new Date(a.created_at)
          );
          setProperties(rentals.slice(0, 6));
        } else if (listingType === "rent_business") {
          const response = await getBusinessRentals({ per_page: 12 });
          const rentals = (response.data || []).map((r) => ({
            ...r,
            _key: `rent_business-${r.id}`,
          }));
          rentals.sort(
            (a, b) => new Date(b.created_at) - new Date(a.created_at)
          );
          setProperties(rentals.slice(0, 6));
        }
      } catch (error) {
        setProperties([]);
      }
    };

    fetchProperties();
  }, [listingType]);

  useEffect(() => {
    let filtered = (properties || []).filter(property => {
      if (!property) return false

      const searchTerm = searchSubmit.toLowerCase().trim()
      const matchesSearch = searchTerm === "" ||
        (property.location?.toLowerCase() || "").includes(searchTerm) ||
        (property.name?.toLowerCase() || "").includes(searchTerm)

      return matchesSearch
    })

    setDisplayedProperties(filtered)
  }, [properties, searchSubmit])

  function handleSearchSubmit() {
    setSearchSubmit(search)
  }

  return (
    <>
      <section className="hero-section">
        <video
          className="hero-video"
          autoPlay={!prefersReducedMotion}
          muted
          loop
          playsInline
          preload={prefersReducedMotion ? "none" : "auto"}
          poster="/assets/media/jordan-video-poster.webp"
        >
          <source src="/assets/media/jordan-video.mp4" type="video/mp4" />
        </video>

        <div className="hero-overlay"></div>

        <div className="hero-glow"></div>

        <div className="container hero-content">
          <div className="row justify-content-center">
            <div className="hero-title-wrapper">
              <h1 className="hero-title">
                Find Your Next <em> Address</em>
              </h1>
              <p className="hero-sub">
                Ard w Aqar connects buyers and sellers with verified listings across the region.
              </p>
              <div className="action-buttons">
                <a href="#how-it-works" className="button-primary">
                  Get Started
                </a>

                <a href="#listings" className="button-outline hero-button-outline">
                  Browse Listings
                </a>

                {isHost && (
                  <Link to="/dashboard/add-property" className="button-primary">
                    List a Property
                  </Link>
                )}

              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="how-it-works" className="how-it-works py-5">
        <div className="container">
          <h2 className="section-title text-center mb-5">How Ard W Aqar Works</h2>
          <div className="row g-4">
            <div className="col-xl-3 col-lg-6 col-md-6">
              <div className="platform-card h-100 text-center">
                <span className="step-number">01</span>
                <h3 className="h5">Search Listings</h3>
                <p>Filter by location, budget, size, and property type across our verified database.</p>
              </div>
            </div>
            <div className="col-xl-3 col-lg-6 col-md-6">
              <div className="platform-card h-100 text-center">
                <span className="step-number">02</span>
                <h3 className="h5">Book a Viewing</h3>
                <p>Schedule in-person or virtual tours directly with the property owner.</p>
              </div>
            </div>
            <div className="col-xl-3 col-lg-6 col-md-6">
              <div className="platform-card h-100 text-center">
                <span className="step-number">03</span>
                <h3 className="h5">Make an Offer</h3>
                <p>Submit and negotiate offers through our secure platform with full transparency.</p>
              </div>
            </div>
            <div className="col-xl-3 col-lg-6 col-md-6">
              <div className="platform-card h-100 text-center">
                <span className="step-number">04</span>
                <h3 className="h5">Close the Deal</h3>
                <p>Complete documentation and handover with our legal and finance partners.</p>
              </div>
            </div>
          </div>
          <div className="text-center mt-5">
            <Link to="/listings" className="button-primary">
              Browse For Sale Properties
            </Link>
          </div>
        </div>
      </section>

      <section className="rental-steps py-5">
        <div className="container">
          <h2 className="section-title text-center mb-5">Steps to Renting</h2>
          <div className="row g-4">
            <div className="col-xl-3 col-lg-6 col-md-6">
              <div className="platform-card h-100 text-center">
                <span className="step-number">01</span>
                <h3 className="h5">Hello Rentals</h3>
                <p>Explore our verified rental listings and filter by location, price, and amenities that matter to you.</p>
              </div>
            </div>
            <div className="col-xl-3 col-lg-6 col-md-6">
              <div className="platform-card h-100 text-center">
                <span className="step-number">02</span>
                <h3 className="h5">Book a Viewing</h3>
                <p>Schedule a tour to see the property in person or virtually. Ask questions and get all the details.</p>
              </div>
            </div>
            <div className="col-xl-3 col-lg-6 col-md-6">
              <div className="platform-card h-100 text-center">
                <span className="step-number">03</span>
                <h3 className="h5">Apply & Sign</h3>
                <p>Submit your rental application and sign the lease digitally. Fast, secure, and paperless.</p>
              </div>
            </div>
            <div className="col-xl-3 col-lg-6 col-md-6">
              <div className="platform-card h-100 text-center">
                <span className="step-number">04</span>
                <h3 className="h5">Move In</h3>
                <p>Get your keys and settle into your new home. Our support team is here throughout your tenancy.</p>
              </div>
            </div>
          </div>
          <div className="text-center mt-5 d-flex flex-column flex-sm-row gap-3 justify-content-center">
            <Link to="/rent-personal" className="button-primary">
              Browse Personal Rentals
            </Link>
            <Link to="/rent-business" className="button-primary">
              Browse Business Rentals
            </Link>
          </div>
        </div>
      </section>

      <section className="action-banner py-5 text-center">
        <div className="container">
          <h2 className="section-title text-center mb-5">Your Property, Your Terms</h2>
          <div className="row g-4">
            <div className="col-xl-3 col-lg-6 col-md-6">
              <div className="platform-card h-100">
                <div className="platform-icon">01</div>
                <h3 className="h5">Sign Up as a Host</h3>
                <p>Create a free account and get access to your personal dashboard where you manage all your listings.</p>
              </div>
            </div>
            <div className="col-xl-3 col-lg-6 col-md-6">
              <div className="platform-card h-100">
                <div className="platform-icon">02</div>
                <h3 className="h5">Verification Process Required</h3>
                <p>Complete a quick identity and account verification so buyers and renters know they are dealing with a real, serious seller/host.</p>
              </div>
            </div>
            <div className="col-xl-3 col-lg-6 col-md-6">
              <div className="platform-card h-100">
                <div className="platform-icon">03</div>
                <h3 className="h5">List Your Property</h3>
                <p>Add photos, set your price, and write your description. Your listing goes live immediately on the platform.</p>
              </div>
            </div>
            <div className="col-xl-3 col-lg-6 col-md-6">
              <div className="platform-card h-100">
                <div className="platform-icon">04</div>
                <h3 className="h5">Users Contact You Directly</h3>
                <p>Interested buyers and renters reach out to you through the platform. No middlemen — you control every conversation.</p>
              </div>
            </div>
          </div>

          <div className="text-center mt-4">
            <p className="platform-note mb-0">
              <span className="platform-asterisk">*</span>{" "}
              Optional: Assign an Agent — connect a licensed agent to manage your
              listings and handle buyer and renter inquiries on your behalf.
            </p>
          </div>
        </div>

        <div className="mt-5 pt-4 text-center banner-cta">
          <h2>Ready to List Your Property?</h2>
          <p>Sign up in minutes and reach thousands of verified buyers browsing Ard w Aqar today.</p>
          <div className="d-flex flex-column flex-sm-row gap-3 justify-content-center align-items-center mt-4">
            <Link to="/signup" className="button-primary w-sm-auto">
              Create Your Free Account
            </Link>
          </div>
          <p className="action-signin mt-4">
            Already have an account? <Link to="/login" className="action-signin-link">Sign In</Link>
          </p>
        </div>
      </section >

      <section className="listings py-5" id="listings">
        <div className="container">
          <div className="listings-header">
            <div>
              <h2 className="section-title">Latest Listings</h2>
            </div>
            <div className="filter-buttons">
              <FilterButtons
                currentFilter={listingType}
                onFilterChange={setListingType}
                options={listingTypeOptions}
              />
            </div>
          </div>

          <div className="search-box mb-4">
            <SearchInput
              value={search}
              onSearch={setSearch}
              onSearchSubmit={handleSearchSubmit}
            />
          </div>

          <p id="propertySummary" className="text-center text-muted mb-3">
            {displayedProperties.length === 0 ? 'Showing 0 properties' : `Showing ${displayedProperties.length} propert${displayedProperties.length > 1 ? 'ies' : 'y'}`}
          </p>

          {displayedProperties.length === 0 ? (
            <div className="col-12">
              <div className="alert alert-info text-center py-5">
                <h4>No properties found</h4>
                <p>Try adjusting your filters or search terms</p>
              </div>
            </div>
          ) : (
            <div className="row g-4" id="PropertyCardsHTML">
              {displayedProperties.map(property => (
                <div className="col-xl-4 col-lg-6 col-md-6" key={property._key || property.id}>
                  <PropertyCard property={property} isAuthenticated={isAuthenticated} favouriteIds={favouriteIds} onToggleFavourite={onToggleFavourite} />
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </>
  )
}

export default HomePage