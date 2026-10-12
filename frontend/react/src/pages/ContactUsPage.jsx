import { useState, useEffect } from "react"
import { useLocation } from "react-router-dom"
import "../assets/css/pages/ContactUsPage.css"

function ContactUsPage() {
    const [formData, setFormData] = useState({
        firstName: "",
        lastName: "",
        email: "",
        subject: "",
        message: ""
    })

    const location = useLocation()

    useEffect(() => {
        if (location.hash === "#faq-section") {
            setTimeout(() => {
                const element = document.getElementById("faq-section")
                if (element) {
                    element.scrollIntoView({ behavior: "smooth" })
                }
            }, 100)
        }
    }, [location])

    function handleChange(e) {
        const { name, value } = e.target
        setFormData(prev => ({ ...prev, [name]: value }))
    }

    function handleSubmit(e) {
        e.preventDefault()
        console.log("Contact form submitted:", formData)
        alert("Thank you for contacting us! We will get back to you within 24 hours.")
        setFormData({ firstName: "", lastName: "", email: "", subject: "", message: "" })
    }

    return (
        <>
            <div className="page-hero">
                <section id="page-hero">
                    <div className="page-hero-inner">
                        <div className="page-hero-text">
                            <h1>Contact <em>Ard</em> <span>W</span> <em>Aqar</em></h1>
                            <p className="hero-sub contact-hero-sub">Questions about a listing, your account, or the platform? We're here to help.</p>
                        </div>
                        <img src="./assets/media/logo.webp" className="page-hero-logo" alt="Ard w Aqar Logo" />
                    </div>
                </section>
            </div>

            <section className="contact-section">
                <div className="container">
                    <div className="contact-grid">
                        <div className="contact-form-wrap">
                            <h2>We'll Get Back to You</h2>
                            <form className="contact-form" onSubmit={handleSubmit}>
                                <div className="row">
                                    <div className="col-md-6 mb-3">
                                        <label htmlFor="first-name" className="form-label">First Name</label>
                                        <input
                                            type="text"
                                            className="form-control"
                                            id="first-name"
                                            name="firstName"
                                            placeholder="John"
                                            value={formData.firstName}
                                            onChange={handleChange}
                                            required
                                        />
                                    </div>
                                    <div className="col-md-6 mb-3">
                                        <label htmlFor="last-name" className="form-label">Last Name</label>
                                        <input
                                            type="text"
                                            className="form-control"
                                            id="last-name"
                                            name="lastName"
                                            placeholder="Smith"
                                            value={formData.lastName}
                                            onChange={handleChange}
                                            required
                                        />
                                    </div>
                                </div>
                                <div className="mb-3">
                                    <label htmlFor="email" className="form-label">Email Address</label>
                                    <input
                                        type="email"
                                        className="form-control"
                                        id="email"
                                        name="email"
                                        placeholder="hello@awa.com"
                                        value={formData.email}
                                        onChange={handleChange}
                                        required
                                    />
                                </div>
                                <div className="mb-3">
                                    <label htmlFor="subject" className="form-label">Subject</label>
                                    <input
                                        type="text"
                                        className="form-control"
                                        id="subject"
                                        name="subject"
                                        placeholder="Subject"
                                        value={formData.subject}
                                        onChange={handleChange}
                                        required
                                    />
                                </div>
                                <div className="mb-3">
                                    <label htmlFor="message" className="form-label">Message</label>
                                    <textarea
                                        className="form-control"
                                        id="message"
                                        name="message"
                                        rows="5"
                                        placeholder="Tell us how we can help..."
                                        value={formData.message}
                                        onChange={handleChange}
                                        required
                                    ></textarea>
                                </div>
                                <button type="submit" className="btn btn-primary contact-submit">Send Message</button>
                            </form>
                        </div>
                        <div className="contact-info">
                            <h2>Other Ways to Reach Us</h2>
                            <div className="contact-info-card">
                                <div className="contact-info-label">Email</div>
                                <a href="mailto:hello@awa.com">hello@awa.com</a>
                            </div>
                            <div className="contact-info-card">
                                <div className="contact-info-label">Phone</div>
                                <a href="tel:+962000000000">+962-00-000-0000</a>
                            </div>
                            <div className="contact-info-card">
                                <div className="contact-info-label">Office Hours</div>
                                <p>Sunday – Thursday<br />9:00 AM – 6:00 PM</p>
                            </div>
                            <div className="contact-info-card">
                                <div className="contact-info-label">Office Address</div>
                                <p>Amman, Jordan</p>
                            </div>
                            <div className="contact-info-card">
                                <div className="contact-info-label">Response Time</div>
                                <p>We typically respond within <strong>24-48 hours</strong> on business days.</p>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            <section className="faq-section py-5" id="faq-section">
                <div className="container">
                    <h2 className="section-title text-center mb-5">FAQ</h2>
                    <div className="row g-4">
                        <div className="col-md-6">
                            <div className="faq-item h-100">
                                <h3>Is it free to list a property?</h3>
                                <p>Yes — creating an account and listing your property on Ard w Aqar is completely free.</p>
                            </div>
                        </div>
                        <div className="col-md-6">
                            <div className="faq-item h-100">
                                <h3>How do buyers contact me?</h3>
                                <p>Buyers send messages through the platform directly to your account. You control all responses.</p>
                            </div>
                        </div>
                        <div className="col-md-6">
                            <div className="faq-item h-100">
                                <h3>Do I need an agent?</h3>
                                <p>No. Agents are entirely optional. You can manage your listing fully on your own.</p>
                            </div>
                        </div>
                        <div className="col-md-6">
                            <div className="faq-item h-100">
                                <h3>How do I report a listing issue?</h3>
                                <p>Use the contact form above and select "Technical Issue" — our team will follow up within 24 hours.</p>
                            </div>
                        </div>
                    </div>
                </div>
            </section>
        </>
    )
}

export default ContactUsPage