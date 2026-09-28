import { Link } from "react-router-dom"

function Footer() {
  return (
    <footer className="py-5" style={{
      background: 'rgba(37, 99, 235, 0.1)',
      borderTop: '1px solid rgba(218, 224, 233, 1)'
    }}>
      <div className="container">
        <div className="row g-4">
          <div className="col-lg-5 col-md-6">
            <div className="footer-brand">
              <div className="nav-logo" style={{
                fontFamily: 'monospace',
                fontSize: '24px',
                color: 'rgba(37, 99, 235, 1)',
                textTransform: 'uppercase'
              }}>
                Ard <span style={{ color: 'rgba(15, 23, 42, 1)' }}>W</span> Aqar
              </div>
              <p style={{
                color: 'rgba(100, 116, 139, 1)',
                fontSize: '14px',
                maxWidth: '280px',
                marginTop: '16px',
                lineHeight: '1.7'
              }}>Precision real estate for buyers and sellers. Verified listings. Direct contact. Transparent process.</p>
            </div>
          </div>
          <div className="col-lg-2 col-md-3 col-6">
            <h4 style={{
              fontFamily: 'monospace',
              fontSize: '20px',
              textTransform: 'uppercase',
              color: 'rgba(37, 99, 235, 1)',
              marginBottom: '20px'
            }}>Properties</h4>
            <ul style={{
              listStyle: 'none',
              paddingLeft: 0,
              display: 'flex',
              flexDirection: 'column',
              gap: '12px'
            }}>
              <li>
                <Link to="/listings" style={{
                  fontSize: '14px',
                  color: 'rgba(100, 116, 139, 1)',
                  transition: 'color 0.2s',
                  textDecoration: 'none'
                }}>
                  For Sale
                </Link>
              </li>
              <li>
                <Link to="/rent-personal" style={{
                  fontSize: '14px',
                  color: 'rgba(100, 116, 139, 1)',
                  transition: 'color 0.2s',
                  textDecoration: 'none'
                }}>
                  For Rent (Personal)
                </Link>
              </li>
              <li>
                <Link to="/rent-business" style={{
                  fontSize: '14px',
                  color: 'rgba(100, 116, 139, 1)',
                  transition: 'color 0.2s',
                  textDecoration: 'none'
                }}>
                  For Rent (Business)
                </Link>
              </li>
            </ul>
          </div>
          <div className="col-lg-2 col-md-3 col-6">
            <h4 style={{
              fontFamily: 'monospace',
              fontSize: '20px',
              textTransform: 'uppercase',
              color: 'rgba(37, 99, 235, 1)',
              marginBottom: '20px'
            }}>Company</h4>
            <ul style={{
              listStyle: 'none',
              paddingLeft: 0,
              display: 'flex',
              flexDirection: 'column',
              gap: '12px'
            }}>
              <li>
                <Link to="/about" style={{
                  fontSize: '14px',
                  color: 'rgba(100, 116, 139, 1)',
                  transition: 'color 0.2s',
                  textDecoration: 'none'
                }}>
                  About Us
                </Link>
              </li>
              <li>
                <Link to="/#how-it-works" style={{
                  fontSize: '14px',
                  color: 'rgba(100, 116, 139, 1)',
                  transition: 'color 0.2s',
                  textDecoration: 'none'
                }}>
                  How It Works
                </Link>
              </li>
              <li>
                <Link to="/#listings" style={{
                  fontSize: '14px',
                  color: 'rgba(100, 116, 139, 1)',
                  transition: 'color 0.2s',
                  textDecoration: 'none'
                }}>
                  Listed Properties
                </Link>
              </li>
            </ul>
          </div>
          <div className="col-lg-3 col-md-6">
            <h4 style={{
              fontFamily: 'monospace',
              fontSize: '20px',
              textTransform: 'uppercase',
              color: 'rgba(37, 99, 235, 1)',
              marginBottom: '20px'
            }}>Support</h4>
            <ul style={{
              listStyle: 'none',
              paddingLeft: 0,
              display: 'flex',
              flexDirection: 'column',
              gap: '12px'
            }}>
              <li>
                <Link to="/contact" style={{
                  fontSize: '14px',
                  color: 'rgba(100, 116, 139, 1)',
                  transition: 'color 0.2s',
                  textDecoration: 'none'
                }}>
                  Contact Us
                </Link>
              </li>
              <li>
                <Link to="/contact#faq-section" style={{
                  fontSize: '14px',
                  color: 'rgba(100, 116, 139, 1)',
                  transition: 'color 0.2s',
                  textDecoration: 'none'
                }}>
                  FAQ
                </Link>
              </li>
              <li>
                <Link to="/privacy" style={{
                  fontSize: '14px',
                  color: 'rgba(100, 116, 139, 1)',
                  transition: 'color 0.2s',
                  textDecoration: 'none'
                }}>
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link to="/terms" style={{
                  fontSize: '14px',
                  color: 'rgba(100, 116, 139, 1)',
                  transition: 'color 0.2s',
                  textDecoration: 'none'
                }}>
                  Terms of Use
                </Link>
              </li>
            </ul>
          </div>
        </div>
        <div className="footer-bottom" style={{
          paddingTop: '32px',
          borderTop: '1px solid rgba(218, 224, 233, 1)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px',
          marginTop: '48px'
        }}>
          <p style={{
            fontSize: '13px',
            color: 'rgba(100, 116, 139, 1)',
            fontFamily: 'monospace',
            margin: 0
          }}>All rights reserved 2026. Tarek Haddadin</p>
        </div>
      </div>
    </footer>
  )
}

export default Footer