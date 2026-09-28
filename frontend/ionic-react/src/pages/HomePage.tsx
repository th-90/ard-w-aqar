import { useCallback, useEffect, useRef, useState } from "react";
import {
  IonCol,
  IonContent,
  IonGrid,
  IonHeader,
  IonIcon,
  IonPage,
  IonRefresher,
  IonRefresherContent,
  IonRow,
  IonSearchbar,
  IonSpinner,
  IonTitle,
  IonToolbar,
  useIonRouter,
} from "@ionic/react";
import type { RefresherCustomEvent, SearchbarCustomEvent } from "@ionic/react";
import {
  briefcaseOutline,
  checkmarkCircle,
  chevronForward,
  gridOutline,
  homeOutline,
  keyOutline,
} from "ionicons/icons";
import type { Property, PaginatedData } from "../types";
import {
  getBusinessRentals,
  getPersonalRentals,
} from "../services/rentService";
import { getLatestSales, getSales } from "../services/saleService";
import PropertyCard from "../components/PropertyCard";
import EmptyState from "../components/EmptyState";
import Footer from "../components/Footer";

type ListingTypeFilter = "all" | "sale" | "rent_personal" | "rent_business";
type KeyedProperty = Property & { _key: string };
type FetchFn = (
  params: Record<string, unknown>,
) => Promise<PaginatedData<Property>>;
type RailKey = Exclude<ListingTypeFilter, "all">;

const epoch = (value?: string): number =>
  value ? new Date(value).getTime() : 0;

type Chip = {
  value: ListingTypeFilter;
  label: string;
  icon: string;
};

const heroChips: Chip[] = [
  { value: "all", label: "All", icon: gridOutline },
  { value: "sale", label: "Buy", icon: homeOutline },
  { value: "rent_personal", label: "Personal", icon: keyOutline },
  { value: "rent_business", label: "Business", icon: briefcaseOutline },
];

type RailConfig = {
  key: RailKey;
  kicker: string;
  title: string;
  seeAll: string;
  accent: string;
  tint: string;
};

const rails: RailConfig[] = [
  {
    key: "sale",
    kicker: "For sale",
    title: "Fresh on the market",
    seeAll: "sale",
    accent: "#0d6efd",
    tint: "rgba(13, 110, 253, 0.1)",
  },
  {
    key: "rent_personal",
    kicker: "Personal",
    title: "Homes, farms & more",
    seeAll: "rent_personal",
    accent: "#0891b2",
    tint: "rgba(8, 145, 178, 0.1)",
  },
  {
    key: "rent_business",
    kicker: "Business",
    title: "Spaces for business",
    seeAll: "rent_business",
    accent: "#b45309",
    tint: "rgba(180, 83, 9, 0.1)",
  },
];

const STYLES = `
/* ===== Discover hero (app-native, distinct from web marketing banner) ===== */
.awa-home-hero {
  position: relative;
  margin: 12px 14px 0;
  padding: 26px 20px 18px;
  border-radius: 26px;
  color: #ffffff;
  overflow: hidden;
  background:
    radial-gradient(120% 90% at 88% -18%, rgba(99, 102, 241, 0.5), transparent 55%),
    radial-gradient(110% 90% at -12% 112%, rgba(13, 110, 253, 0.45), transparent 55%),
    var(--awa-brand-gradient);
  box-shadow: 0 18px 44px rgba(37, 99, 235, 0.32);
}
.awa-home-hero::after {
  content: '';
  position: absolute;
  top: -46px;
  right: -46px;
  width: 150px;
  height: 150px;
  border-radius: 50%;
  border: 22px solid rgba(255, 255, 255, 0.08);
  pointer-events: none;
}
.awa-hero-kicker {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 12px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.16);
  border: 1px solid rgba(255, 255, 255, 0.28);
  color: rgba(255, 255, 255, 0.95);
  font-size: 0.64rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.12em;
  -webkit-backdrop-filter: blur(6px);
  backdrop-filter: blur(6px);
}
.awa-hero-title {
  margin: 14px 0 8px;
  font-size: 1.78rem;
  font-weight: 800;
  line-height: 1.08;
  letter-spacing: -0.015em;
  color: #ffffff;
}
.awa-hero-title em {
  font-style: normal;
  background: linear-gradient(120deg, #bfdbfe 0%, #c7d2fe 60%, #e0e7ff 100%);
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
  color: transparent;
}
.awa-hero-sub {
  margin: 0;
  max-width: 320px;
  color: rgba(255, 255, 255, 0.88);
  font-size: 0.88rem;
  line-height: 1.55;
}
.awa-home-hero ion-searchbar {
  margin: 18px 0 0;
  --min-height: 50px;
  --background: rgba(255, 255, 255, 0.97);
  --color: var(--awa-text-primary);
  --placeholder-color: var(--awa-text-muted);
  --icon-color: var(--awa-brand);
  border: none;
  box-shadow: 0 10px 26px rgba(15, 23, 42, 0.22);
}
.awa-home-hero ion-searchbar:focus-within {
  border: none;
  box-shadow: 0 0 0 4px rgba(255, 255, 255, 0.28), 0 10px 26px rgba(15, 23, 42, 0.22);
}
.awa-hero-chips {
  display: flex;
  flex-wrap: wrap;
  align-items: stretch;
  gap: 6px;
  margin: 14px -16px -18px;
  padding: 14px 16px;
  background: rgba(15, 23, 42, 0.12);
}
.awa-hero-chip {
  flex: 1 1 0;
  min-width: 74px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-height: 34px;
  padding: 6px 5px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.32);
  background: rgba(255, 255, 255, 0.12);
  color: #ffffff;
  font-size: 11.5px;
  font-weight: 600;
  letter-spacing: 0.02em;
  cursor: pointer;
  white-space: nowrap;
  -webkit-tap-highlight-color: transparent;
  transition: background 0.18s ease, color 0.18s ease, transform 0.12s ease;
}
.awa-hero-chip:active {
  transform: scale(0.96);
}
.awa-hero-chip--active {
  background: #ffffff;
  color: var(--awa-brand);
  border-color: transparent;
  box-shadow: 0 6px 18px rgba(15, 23, 42, 0.2);
  font-weight: 700;
}
/* Small screens: "All" alone on its own line, categories below it */
@media (max-width: 381px) {
  .awa-hero-chip:first-child {
    flex: 0 0 100%;
    min-width: 100%;
  }
}

/* ===== Curated snap rails (the app feed identity) ===== */
.awa-rail {
  padding-top: 6px;
}
.awa-rail__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 20px 16px 12px;
}
.awa-rail__meta {
  min-width: 0;
}
.awa-rail__kicker {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px;
  border-radius: 999px;
  font-family: var(--awa-font-mono);
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.1em;
}
.awa-rail__title {
  margin: 6px 0 0;
  font-size: 19px;
  font-weight: 800;
  line-height: 1.2;
  letter-spacing: -0.015em;
  color: var(--awa-text-primary);
}
.awa-rail__see {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  min-height: 34px;
  padding: 6px 10px;
  border: none;
  border-radius: 999px;
  background: var(--awa-tint-primary);
  color: var(--awa-brand);
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: background 0.15s ease, transform 0.12s ease;
}
.awa-rail__see:active {
  transform: scale(0.96);
  background: var(--awa-tint-primary-strong);
}
.awa-rail__track {
  display: flex;
  gap: 12px;
  overflow-x: auto;
  padding: 2px 16px 4px;
  -webkit-overflow-scrolling: touch;
  scroll-snap-type: x proximity;
  scrollbar-width: none;
}
.awa-rail__track::-webkit-scrollbar {
  display: none;
}
.awa-rail__cell {
  flex: 0 0 76vw;
  max-width: 340px;
  min-height: 0;
  scroll-snap-align: start;
}
.awa-rail__empty {
  flex: 0 0 auto;
  align-self: center;
  padding: 14px 18px;
  border-radius: 16px;
  background: var(--awa-surface-muted);
  border: 1px dashed var(--awa-border-light);
  color: var(--awa-text-muted);
  font-size: 13px;
}

@media (max-width: 360px) {
  .awa-rail__cell {
    flex-basis: 82vw;
  }
}
`;

const HomePage = () => {
  const router = useIonRouter();
  const [listingType, setListingType] = useState<ListingTypeFilter>("all");
  const [search, setSearch] = useState("");
  const [searchSubmit, setSearchSubmit] = useState("");
  const [properties, setProperties] = useState<KeyedProperty[]>([]);
  const [loading, setLoading] = useState(false);
  const requestRef = useRef(0);

  const [railData, setRailData] = useState<Record<RailKey, Property[]>>({
    sale: [],
    rent_personal: [],
    rent_business: [],
  });
  const [railLoading, setRailLoading] = useState<Record<RailKey, boolean>>({
    sale: true,
    rent_personal: true,
    rent_business: true,
  });

  const loadRails = useCallback(async () => {
    const loaders: Array<[RailKey, () => Promise<Property[]>]> = [
      ["sale", () => getLatestSales(5).then((r) => r.data || [])],
      [
        "rent_personal",
        () => getPersonalRentals({ per_page: 5 }).then((r) => r.data || []),
      ],
      [
        "rent_business",
        () => getBusinessRentals({ per_page: 5 }).then((r) => r.data || []),
      ],
    ];
    await Promise.all(
      loaders.map(async ([key, fn]) => {
        setRailLoading((s) => ({ ...s, [key]: true }));
        try {
          const items = await fn();
          setRailData((s) => ({ ...s, [key]: items }));
        } catch (error) {
          console.error(`Failed to load ${key} rail:`, error);
          setRailData((s) => ({ ...s, [key]: [] }));
        } finally {
          setRailLoading((s) => ({ ...s, [key]: false }));
        }
      }),
    );
  }, []);

  useEffect(() => {
    void loadRails();
  }, [loadRails]);

  const fetchResults = useCallback(async (): Promise<KeyedProperty[]> => {
    const term = searchSubmit.trim();
    if (listingType === "all" && term === "") return [];

    const requestId = ++requestRef.current;
    const searchParams = term !== "" ? { search: term, per_page: 24 } : null;

    const stamp =
      (prefix: string) =>
      (item: Property): KeyedProperty => ({
        ...item,
        _key: `${prefix}-${item.id}`,
      });

    if (listingType === "all") {
      const [sales, personal, business] = await Promise.all([
        searchParams ? getSales(searchParams) : getLatestSales(6),
        searchParams
          ? getPersonalRentals(searchParams)
          : getPersonalRentals({ per_page: 12 }),
        searchParams
          ? getBusinessRentals(searchParams)
          : getBusinessRentals({ per_page: 12 }),
      ]);
      if (requestId !== requestRef.current) return [];

      const items = [
        ...(sales.data || []).map(stamp("sale")),
        ...(personal.data || []).map(stamp("rent_personal")),
        ...(business.data || []).map(stamp("rent_business")),
      ];
      return term !== ""
        ? items
        : items
            .sort((a, b) => epoch(b.created_at) - epoch(a.created_at))
            .slice(0, 6);
    }

    const fetchers: Record<Exclude<ListingTypeFilter, "all">, FetchFn> = {
      sale: getSales,
      rent_personal: getPersonalRentals,
      rent_business: getBusinessRentals,
    };
    const prefixes: Record<RailKey, string> = {
      sale: "sale",
      rent_personal: "rent_personal",
      rent_business: "rent_business",
    };

    const response = await fetchers[listingType](
      searchParams ?? { per_page: 12 },
    );
    if (requestId !== requestRef.current) return [];

    const items = (response.data || []).map(stamp(prefixes[listingType]));
    return term !== ""
      ? items
      : items
          .sort((a, b) => epoch(b.created_at) - epoch(a.created_at))
          .slice(0, 6);
  }, [listingType, searchSubmit]);

  useEffect(() => {
    const active = listingType !== "all" || searchSubmit.trim() !== "";
    let cancelled = false;
    if (!active) {
      setProperties([]);
      setLoading(false);
      return () => {
        cancelled = true;
      };
    }
    setLoading(true);
    void fetchResults()
      .then((items) => {
        if (!cancelled) setProperties(items);
      })
      .catch((error) => {
        console.error("Failed to load search results:", error);
        if (!cancelled) setProperties([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchResults, listingType, searchSubmit]);

  const handleRefresh = async (event: RefresherCustomEvent) => {
    try {
      await Promise.all([
        loadRails(),
        fetchResults()
          .then((items) => setProperties(items))
          .catch(() => setProperties([])),
      ]);
    } finally {
      event.target.complete();
    }
  };

  const handleSearchInput = (event: SearchbarCustomEvent) => {
    const value = event.detail.value ?? "";
    setSearch(value);
    setSearchSubmit(value.trim());
  };

  const handleSearchClear = () => {
    setSearch("");
    setSearchSubmit("");
  };

  const handleChip = (value: ListingTypeFilter) => {
    setListingType(value);
    if (value !== "all") {
      setTimeout(() => {
        document
          .getElementById("home-results")
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 120);
    }
  };

  const activeResults = listingType !== "all" || searchSubmit.trim() !== "";

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonTitle className="app-brand-title">
            <span style={{ color: "var(--awa-brand, #2563eb)" }}>Ard </span>
            <span style={{ color: "var(--awa-text-primary, #0f172a)" }}>W</span>
            <span style={{ color: "var(--awa-brand, #2563eb)" }}> Aqar</span>
          </IonTitle>
        </IonToolbar>
      </IonHeader>

      <IonContent>
        <style>{STYLES}</style>

        <IonRefresher slot="fixed" onIonRefresh={handleRefresh}>
          <IonRefresherContent refreshingSpinner="circles" />
        </IonRefresher>

        <div className="awa-home-hero">
          <span className="awa-hero-kicker">
            <IonIcon icon={checkmarkCircle} size="13" aria-hidden="true" />
            Verified marketplace · Jordan
          </span>
          <h1 className="awa-hero-title">
            Find your next <em>Address</em>
          </h1>
          <p className="awa-hero-sub">
            Verified homes, offices and land across Jordan — search the whole
            market from one app.
          </p>

          <IonSearchbar
            value={search}
            onIonInput={handleSearchInput}
            onIonClear={handleSearchClear}
            debounce={250}
            enterkeyhint="search"
            showClearButton="focus"
            placeholder="Search name or location"
          />

          <div className="awa-hero-chips">
            {heroChips.map((chip) => (
              <button
                key={chip.value}
                type="button"
                className={
                  chip.value === listingType
                    ? "awa-hero-chip awa-hero-chip--active"
                    : "awa-hero-chip"
                }
                onClick={() => handleChip(chip.value)}
                aria-label={`Show ${chip.label} listings`}
              >
                <IonIcon icon={chip.icon} size="14" aria-hidden="true" />
                {chip.label}
              </button>
            ))}
          </div>
        </div>

        {activeResults && (
          <section id="home-results" style={{ padding: "4px 16px 0" }}>
            <div style={{ marginTop: 18 }}>
              <span className="awa-kicker">Explore</span>
              <h2 className="section-title" style={{ margin: "2px 0 4px" }}>
                Latest Listings
              </h2>
            </div>

            {loading && properties.length === 0 ? (
              <div
                style={{
                  display: "flex",
                  justifyContent: "center",
                  padding: "36px 0",
                }}
              >
                <IonSpinner name="circles" color="primary" />
              </div>
            ) : properties.length === 0 ? (
              <EmptyState
                title="No properties found"
                message="Try adjusting your filters or search terms."
              />
            ) : (
              <>
                <div className="awa-results">
                  <span>
                    {properties.length === 0
                      ? "Showing 0 properties"
                      : `Showing ${properties.length} propert${properties.length === 1 ? "y" : "ies"}`}
                  </span>
                </div>
                <IonGrid>
                  <IonRow>
                    {properties.map((property) => (
                      <IonCol size="12" key={property._key || property.id}>
                        <PropertyCard property={property} />
                      </IonCol>
                    ))}
                  </IonRow>
                </IonGrid>
              </>
            )}
          </section>
        )}

        {rails.map((rail) => (
          <section className="awa-rail" key={rail.key}>
            <div className="awa-rail__head">
              <div className="awa-rail__meta">
                <span
                  className="awa-rail__kicker"
                  style={{ color: rail.accent, background: rail.tint }}
                >
                  {rail.kicker}
                </span>
                <h2 className="awa-rail__title">{rail.title}</h2>
              </div>
              <button
                type="button"
                className="awa-rail__see"
                onClick={() =>
                  router.push(`/tabs/listings?segment=${rail.seeAll}`)
                }
              >
                See all
                <IonIcon icon={chevronForward} size="12" aria-hidden="true" />
              </button>
            </div>

            <div className="awa-rail__track">
              {railLoading[rail.key] ? (
                [0, 1, 2].map((i) => (
                  <div
                    className="awa-rail__cell"
                    key={`sk-${rail.key}-${i}`}
                    aria-hidden="true"
                  >
                    <div
                      className="aa-skeleton"
                      style={{ height: 150, borderRadius: 18 }}
                    />
                    <div
                      className="aa-skeleton aa-skeleton-title"
                      style={{ marginTop: 10 }}
                    />
                    <div
                      className="aa-skeleton aa-skeleton-line"
                      style={{ width: "68%", marginTop: 8 }}
                    />
                  </div>
                ))
              ) : railData[rail.key].length > 0 ? (
                railData[rail.key].map((property) => (
                  <div
                    className="awa-rail__cell"
                    key={`${rail.key}-${property.id}`}
                  >
                    <PropertyCard property={property} variant="rail" />
                  </div>
                ))
              ) : (
                <div className="awa-rail__empty">
                  No {rail.kicker.toLowerCase()} listings yet.
                </div>
              )}
            </div>
          </section>
        ))}

        <Footer />
      </IonContent>
    </IonPage>
  );
};

export default HomePage;
