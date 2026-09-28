import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { IonIcon } from '@ionic/react'
import {
  chevronBack,
  chevronForward,
  close,
  image as imageIcon,
} from 'ionicons/icons'

export interface PhotoGalleryPhoto {
  id: number
  url: string
  is_primary?: boolean
}

export interface PhotoGalleryProps {
  photos?: PhotoGalleryPhoto[] | null
  fallbackLabel?: string
  fallbackImageUrl?: string
  startIndex?: number
}

interface LightboxProps {
  photos: PhotoGalleryPhoto[]
  currentIndex: number
  onNavigate: (index: number) => void
  onClose: () => void
}

function Lightbox({ photos, currentIndex, onNavigate, onClose }: LightboxProps) {
  const hasMultiple = photos.length > 1

  // Keyboard handling: ESC, Left, Right
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowLeft') onNavigate((currentIndex - 1 + photos.length) % photos.length)
      if (e.key === 'ArrowRight') onNavigate((currentIndex + 1) % photos.length)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [currentIndex, onNavigate, onClose, photos.length])

  // Prevent body scroll while open
  useEffect(() => {
    const originalOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = originalOverflow
    }
  }, [])

  const currentPhoto = photos[currentIndex % photos.length]

  return (
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Photo viewer"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(2, 6, 23, 0.94)',
        zIndex: 10000,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
      }}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        style={lightboxCircleButtonStyle}
      >
        <IonIcon icon={close} size="20" aria-hidden="true" />
      </button>

      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          position: 'relative',
          maxWidth: '92vw',
          maxHeight: '78vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {hasMultiple && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onNavigate((currentIndex - 1 + photos.length) % photos.length)
            }}
            aria-label="Previous"
            style={{ ...lightboxArrowButtonStyle, left: 6 }}
          >
            <IonIcon icon={chevronBack} size="24" aria-hidden="true" />
          </button>
        )}

        <img
          src={currentPhoto.url}
          alt={`Photo ${(currentIndex % photos.length) + 1}`}
          style={{
            maxWidth: '92vw',
            maxHeight: '78vh',
            objectFit: 'contain',
            borderRadius: '8px',
            userSelect: 'none',
          }}
        />

        {hasMultiple && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onNavigate((currentIndex + 1) % photos.length)
            }}
            aria-label="Next"
            style={{ ...lightboxArrowButtonStyle, right: 6 }}
          >
            <IonIcon icon={chevronForward} size="24" aria-hidden="true" />
          </button>
        )}
      </div>

      {hasMultiple && (
        <div
          style={{
            color: '#ffffff',
            marginTop: 16,
            fontSize: 14,
            opacity: 0.85,
          }}
        >
          {(currentIndex % photos.length) + 1} / {photos.length}
        </div>
      )}
    </div>
  )
}

const lightboxCircleButtonStyle: CSSProperties = {
  position: 'absolute',
  top: 20,
  right: 20,
  background: 'rgba(255, 255, 255, 0.15)',
  border: 'none',
  borderRadius: '50%',
  width: 44,
  height: 44,
  minWidth: 44,
  minHeight: 44,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  color: '#ffffff',
  cursor: 'pointer',
  zIndex: 10001,
}

const lightboxArrowButtonStyle: CSSProperties = {
  position: 'absolute',
  top: '50%',
  transform: 'translateY(-50%)',
  background: 'rgba(255, 255, 255, 0.15)',
  border: 'none',
  borderRadius: '50%',
  width: 52,
  height: 52,
  minWidth: 52,
  minHeight: 52,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  color: '#ffffff',
  cursor: 'pointer',
  zIndex: 10001,
}

export function PhotoGallery({
  photos,
  fallbackLabel,
  fallbackImageUrl,
  startIndex,
}: PhotoGalleryProps) {
  const list = (photos ?? []).filter((p) => p && p.url)
  const total = list.length

  // Fallback to a single image (primary_photo_url || image_url) like the
  // web PropertyCard when the photos relation is empty.
  const singleImageUrl = total === 0 ? fallbackImageUrl : undefined

  const [currentIndex, setCurrentIndex] = useState(() => {
    if (total === 0) return 0
    if (typeof startIndex === 'number' && startIndex >= 0 && startIndex < total) {
      return startIndex
    }
    const primaryIndex = list.findIndex((photo) => photo.is_primary)
    return primaryIndex >= 0 ? primaryIndex : 0
  })

  const [lightboxOpen, setLightboxOpen] = useState(false)
  const [imgFailed, setImgFailed] = useState(false)
  const failCount = useRef(0)

  const activePhoto = list[currentIndex]

  useEffect(() => {
    failCount.current = 0
    setImgFailed(false)
  }, [currentIndex, activePhoto?.url])

  useEffect(() => {
    if (lightboxOpen) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = ''
    }
    return () => {
      document.body.style.overflow = ''
    }
  }, [lightboxOpen])

  const handleMainError = () => {
    if (total > 1) {
      failCount.current += 1
      if (failCount.current >= total) {
        setImgFailed(true)
        return
      }
      setCurrentIndex((prev) => (prev + 1) % total)
      return
    }
    setImgFailed(true)
  }

  if (total === 0) {
    if (imgFailed || singleImageUrl) {
      if (imgFailed || !singleImageUrl) {
        return (
          <div
            className="photo-gallery__fallback"
            role="img"
            aria-label={fallbackLabel ?? 'No photos'}
          >
            <IonIcon icon={imageIcon} size="48" color="medium" aria-hidden="true" />
            <span>{fallbackLabel ?? 'No photos'}</span>
          </div>
        )
      }

      return (
        <div className="photo-gallery" style={{ position: 'relative' }}>
          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            aria-label={`Open photo of ${fallbackLabel ?? 'property'}`}
            className="photo-gallery__main"
            style={{
              padding: 0,
              border: 'none',
              cursor: 'zoom-in',
              display: 'block',
              background: 'transparent',
            }}
          >
            <img
              src={singleImageUrl}
              alt={fallbackLabel ?? 'Property photo'}
              className="photo-gallery__main-img"
              onError={handleMainError}
            />
          </button>

          {lightboxOpen && (
            <Lightbox
              photos={[{ id: 1, url: singleImageUrl, is_primary: true }]}
              currentIndex={0}
              onNavigate={() => {}}
              onClose={() => setLightboxOpen(false)}
            />
          )}
        </div>
      )
    }
  }

  if (total === 0) {
    return (
      <div
        className="photo-gallery__fallback"
        role="img"
        aria-label={fallbackLabel ?? 'No photos'}
      >
        <IonIcon icon={imageIcon} size="48" color="medium" aria-hidden="true" />
        <span>{fallbackLabel ?? 'No photos'}</span>
      </div>
    )
  }

  const goToPrev = () => setCurrentIndex((prev) => (prev - 1 + total) % total)
  const goToNext = () => setCurrentIndex((prev) => (prev + 1) % total)

  return (
    <div className="photo-gallery" style={{ position: 'relative' }}>
      {imgFailed ? (
        <div
          className="photo-gallery__fallback"
          role="img"
          aria-label={fallbackLabel ?? 'No photos'}
        >
          <IonIcon icon={imageIcon} size="48" color="medium" aria-hidden="true" />
          <span>{fallbackLabel ?? 'No photos'}</span>
        </div>
      ) : (
        <div className="photo-gallery__main" style={{ padding: 0 }}>
          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            aria-label={`Open photo ${currentIndex + 1} of ${total}`}
            style={{
              width: '100%',
              height: '100%',
              padding: 0,
              border: 'none',
              cursor: 'zoom-in',
              display: 'block',
              background: 'transparent',
            }}
          >
            <img
              src={activePhoto.url}
              alt={`Photo ${currentIndex + 1} of ${total}`}
              className="photo-gallery__main-img"
              onError={handleMainError}
            />
          </button>

          {total > 1 && (
            <>
              <button
                type="button"
                onClick={goToPrev}
                className="photo-gallery__nav photo-gallery__nav--prev"
                aria-label="Previous photo"
              >
                <IonIcon icon={chevronBack} size="20" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={goToNext}
                className="photo-gallery__nav photo-gallery__nav--next"
                aria-label="Next photo"
              >
                <IonIcon icon={chevronForward} size="20" aria-hidden="true" />
              </button>

              <span className="photo-gallery__counter">
                {currentIndex + 1} / {total}
              </span>
            </>
          )}
        </div>
      )}

      {total > 1 && (
        <div className="photo-gallery__thumbs" aria-label="Photo thumbnails">
          {list.map((photo, index) => (
            <button
              key={photo.id}
              type="button"
              onClick={() => setCurrentIndex(index)}
              className={
                'photo-gallery__thumb' +
                (index === currentIndex ? ' photo-gallery__thumb--active' : '')
              }
              aria-label={`Go to photo ${index + 1}`}
              aria-current={index === currentIndex}
            >
              <img
                src={photo.url}
                alt={`Thumbnail ${index + 1}`}
                loading="lazy"
                decoding="async"
                className="photo-gallery__thumb-img"
              />
            </button>
          ))}
        </div>
      )}

      {lightboxOpen && (
        <Lightbox
          photos={list}
          currentIndex={currentIndex}
          onNavigate={setCurrentIndex}
          onClose={() => setLightboxOpen(false)}
        />
      )}
    </div>
  )
}

export default PhotoGallery