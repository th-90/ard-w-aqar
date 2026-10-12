import { Link } from "react-router-dom"
import "../assets/css/pages/AboutUsPage.css"

function AboutUsPage() {
    return (
        <>
            <section className="page-hero">
                <div className="page-hero-inner">
                    <div className="page-hero-text">
                        <h1>About <em>Ard</em> <span>W</span> <em>Aqar</em></h1>
                        <p className="hero-sub about-hero-sub">
                            A platform built on transparency, direct ownership, and trust — connecting real people with real property.
                        </p>
                    </div>
                    <img
                        src="./assets/media/logo.webp"
                        className="page-hero-logo"
                        alt="Ard w Aqar Logo"
                        onError={(e) => {
                            e.target.style.display = 'none'
                        }}
                    />
                </div>
            </section>

            <section className="about-mission py-5">
                <div className="container">
                    <div className="row align-items-center g-5">
                        <div className="col-lg-6">
                            <h2 className="mb-4">Real Estate Without the Runaround</h2>
                            <p className="about-mission-text">
                                Ard w Aqar was built on a simple idea: property owners should be able to list their own homes,
                                and buyers should be able to reach them directly — without layers of commission, gatekeeping, or delay.
                            </p>
                            <p className="about-mission-text">
                                We provide the platform. You own the process.
                            </p>
                        </div>
                        <div className="col-lg-6">
                            <img
                                src="/assets/media/about-mission.webp"
                                alt="Ard w Aqar mission"
                                className="about-mission-image"
                                loading="lazy"
                                onError={(e) => {
                                    e.target.style.display = 'none'
                                }}
                            />
                        </div>
                    </div>
                </div>
            </section>

            <section className="about-values py-5 about-values-bg">
                <div className="container">
                    <h2 className="section-title text-center mb-5">Our Values</h2>
                    <div className="row g-4">
                        <div className="col-lg-3 col-md-6">
                            <div className="value-card h-100">
                                <div className="value-icon">01</div>
                                <h3>Transparency</h3>
                                <p>
                                    Every listing shows exactly who the owner is. No hidden fees, no anonymous intermediaries.
                                </p>
                            </div>
                        </div>
                        <div className="col-lg-3 col-md-6">
                            <div className="value-card h-100">
                                <div className="value-icon">02</div>
                                <h3>Direct Access</h3>
                                <p>
                                    Buyers contact sellers directly through the platform. Conversations happen in real time.
                                </p>
                            </div>
                        </div>
                        <div className="col-lg-3 col-md-6">
                            <div className="value-card h-100">
                                <div className="value-icon">03</div>
                                <h3>Owner Control</h3>
                                <p>
                                    Sellers set their own price, manage their own listings, and decide who they talk to.
                                </p>
                            </div>
                        </div>
                        <div className="col-lg-3 col-md-6">
                            <div className="value-card h-100">
                                <div className="value-icon">04</div>
                                <h3>Professional Option</h3>
                                <p>
                                    For those who want expert support, licensed agents are available as an optional add-on.
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            <section className="about-story py-5">
                <div className="container">
                    <div className="story-inner mx-auto">
                        <h2 className="mb-4">Where It Started</h2>
                        <p className="about-story-text">
                            Ard w Aqar started after one too many real estate transactions that felt opaque, slow, and
                            unnecessarily expensive. The question was simple: why can't a property owner just post their listing,
                            set a price, and talk to interested buyers directly?
                        </p>
                        <p className="about-story-text">
                            The answer was that no platform made it easy enough. So we built one.
                        </p>
                        <p className="about-story-text">
                            Since launch, thousands of sellers have listed properties on Ard w Aqar — reaching verified buyers
                            without paying the traditional commission structure. Buyers get direct access to owners, real answers,
                            and faster decisions.
                        </p>
                    </div>
                </div>
            </section>

            <section className="action-banner py-5 text-center about-action-banner">
                <div className="container">
                    <h2 className="mb-3 about-banner-title">
                        Ready to Join Ard w Aqar?
                    </h2>
                    <p className="mx-auto about-banner-text">
                        List your property or start browsing verified listings today.
                    </p>
                    <div className="d-flex flex-column flex-sm-row gap-3 justify-content-center align-items-center mt-4">
                        <Link to="/signup" className="button-primary w-sm-auto">
                            Create Free Account
                        </Link>
                        <Link to="/contact" className="button-outline w-sm-auto">
                            Get in Touch
                        </Link>
                    </div>
                    <p className="action-signin mt-4 about-signin-text">
                        Already have an account? <Link to="/login" className="action-signin-link">Sign In</Link>
                    </p>
                </div>
            </section>
        </>
    )
}

export default AboutUsPage