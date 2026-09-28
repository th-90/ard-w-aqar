<?php

namespace App\Services;

use Intervention\Image\Alignment;
use Intervention\Image\Drivers\Gd\Driver;
use Intervention\Image\ImageManager;
use Intervention\Image\Typography\FontFactory;

class ImageProcessingService
{
    /**
     * The Intervention Image manager instance.
     */
    protected ImageManager $manager;

    /**
     * Path to the font file used for text watermarks (fallback).
     */
    protected string $fontPath;

    public function __construct()
    {
        // v4 API: pass the driver to the constructor
        $this->manager = new ImageManager(new Driver);

        // Use system font (fallback watermark)
        $this->fontPath = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';
    }

    /**
     * Process an uploaded image:
     * 1. Strip EXIF metadata (privacy + size)
     * 2. Add a center watermark (logo primary, text fallback)
     * 3. Save at 80% quality (compression)
     */
    public function processUpload(string $sourcePath, string $destinationPath): void
    {
        // v4 API: load existing image from file path
        $image = $this->manager->decodePath($sourcePath);

        // Add watermark
        $this->addWatermark($image);

        // Save at 80% quality (strips EXIF, compresses)
        $image->save($destinationPath, quality: 80);
    }

    /**
     * Process an uploaded image WITHOUT adding a watermark.
     * Used for profile pictures, avatars, and any user-facing image
     * where a watermark would look bad.
     *
     * Still:
     * - Strips EXIF metadata (privacy)
     * - Compresses at 80% quality
     *
     * @param  string  $sourcePath  Absolute path to the uploaded file
     * @param  string  $destinationPath  Absolute path to save the processed file
     * @param  int  $maxWidth  Max width to scale down to (preserves aspect ratio)
     */
    public function processUploadWithoutWatermark(
        string $sourcePath,
        string $destinationPath,
        int $maxWidth = 800
    ): void {
        // v4 API: load existing image from file path
        $image = $this->manager->decodePath($sourcePath);

        // Scale down if wider than maxWidth (preserves aspect ratio)
        if ($image->width() > $maxWidth) {
            $image->scale(width: $maxWidth);
        }

        // Save at 80% quality (strips EXIF, compresses)
        $image->save($destinationPath, quality: 80);
    }

    /**
     * Verify that a file is genuinely a valid image.
     * Throws an exception if the file cannot be decoded as an image.
     *
     * This prevents attackers from uploading:
     * - PHP scripts renamed to .jpg
     * - Malicious files with spoofed MIME types
     * - Corrupted or truncated image data
     *
     * @throws \Throwable
     */
    public function verifyImage(string $path): void
    {
        // Attempt to decode the file. If it's not a real image, this throws.
        $image = $this->manager->decodePath($path);

        // Additional sanity check: ensure dimensions are valid
        if ($image->width() < 1 || $image->height() < 1) {
            throw new \RuntimeException('Image has invalid dimensions.');
        }
    }

    public function extensionForMimeType(?string $mimeType): string
    {
        return match (strtolower($mimeType ?? '')) {
            'image/jpeg', 'image/jpg' => 'jpg',
            'image/png' => 'png',
            'image/webp' => 'webp',
            'image/heic' => 'heic',
            'image/heif' => 'heif',
            default => throw new \InvalidArgumentException('Unsupported image MIME type.'),
        };
    }

    /**
     * Add a watermark to the center of the image.
     * Primary: logo PNG (if exists).
     * Fallback: text "Ard W Aqar" (if logo file is missing or fails).
     */
    protected function addWatermark($image): void
    {
        // Primary: try to use the project logo
        $logoPath = public_path('assets/media/logo.png');

        if (file_exists($logoPath)) {
            try {
                $this->applyLogoWatermark($image, $logoPath);

                return;
            } catch (\Exception $e) {
                \Log::warning('Logo watermark failed, falling back to text', [
                    'error' => $e->getMessage(),
                ]);
            }
        }

        // Fallback: text watermark
        $this->applyTextWatermark($image);
    }

    /**
     * Apply a PNG logo watermark to the center of the image.
     * Logo is scaled to ~33% of image width and rendered at 35% opacity.
     */
    protected function applyLogoWatermark($image, string $logoPath): void
    {
        $width = $image->width();
        $height = $image->height();

        // Load the logo
        $logo = $this->manager->decodePath($logoPath);

        // Resize logo to about 33% of image width (medium size)
        $logoWidth = (int) ($width * 0.33);
        $logo->scale(width: $logoWidth);

        $logoHeight = $logo->height();

        // Compute absolute center position
        $x = (int) (($width - $logoWidth) / 2);
        $y = (int) (($height - $logoHeight) / 2);

        // v4 API: insert with absolute coordinates (TOP_LEFT anchor + offset)
        // transparency is 0-1 (0 = fully transparent, 1 = opaque)
        // 0.35 = 35% opacity
        $image->insert(
            $logo,
            alignment: Alignment::TOP_LEFT,
            x: $x,
            y: $y,
            transparency: 0.35,
        );
    }

    /**
     * Apply a text watermark to the center of the image.
     * Used as fallback if the logo is missing or fails.
     *
     * NOTE: Intervention v4's Font::align() only accepts
     * 'left', 'right', or 'center' for horizontal alignment.
     * Vertical centering is approximated via the y-coordinate.
     */
    protected function applyTextWatermark($image): void
    {
        $width = $image->width();
        $height = $image->height();

        // Font size proportional to image size (5% of width, min 20, max 80)
        $fontSize = max(20, min(80, (int) ($width * 0.05)));

        // Text to display
        $text = 'Ard W Aqar';

        // Center of image (approximate vertical center)
        $centerX = (int) ($width / 2);
        $centerY = (int) ($height / 2);

        // Draw dark shadow first (offset by 2px)
        $image->text(
            $text,
            $centerX + 2,
            $centerY + 2,
            function (FontFactory $font) use ($fontSize) {
                $font->filename($this->fontPath);
                $font->size($fontSize);
                $font->color('#000000');
                $font->align('center');
            }
        );

        // Main text on top
        $image->text(
            $text,
            $centerX,
            $centerY,
            function (FontFactory $font) use ($fontSize) {
                $font->filename($this->fontPath);
                $font->size($fontSize);
                $font->color('#ffffff');
                $font->align('center');
            }
        );
    }
}
