<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\PropertyPhoto;
use App\Models\RentBusiness;
use App\Models\RentPersonal;
use App\Models\Sale;
use App\Services\ImageProcessingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class PropertyPhotoController extends Controller
{
    /**
     * Map of type strings to model classes.
     */
    private const TYPE_MAP = [
        'sale' => Sale::class,
        'rent-personal' => RentPersonal::class,
        'rent-business' => RentBusiness::class,
    ];

    /**
     * Max photos per listing.
     */
    private const MAX_PHOTOS = 15;

    /**
     * Upload one or more photos for a listing.
     *
     * POST /photos/upload
     * Body: {
     *   type: "sale" | "rent-personal" | "rent-business",
     *   id: 123,
     *   photos: [file, file, ...],
     *   primary_index: 0   // optional — index in photos array to mark as primary
     * }
     */
    public function upload(Request $request): JsonResponse
    {
        $request->validate([
            'type' => 'required|string|in:sale,rent-personal,rent-business',
            'id' => 'required|integer',
            'photos' => 'required|array|min:1|max:'.self::MAX_PHOTOS,
            'photos.*' => [
                'file',
                'mimes:jpg,jpeg,png,webp,heic,heif',
                'max:5120',
                'dimensions:max_width=4000,max_height=4000',
            ],
            'primary_index' => 'nullable|integer|min:0',
        ]);

        $type = $request->input('type');
        $id = $request->input('id');
        $modelClass = self::TYPE_MAP[$type];

        $listing = $modelClass::find($id);

        if (! $listing) {
            return response()->json(['message' => 'Listing not found.'], 404);
        }

        // Ownership check
        if ($listing->user_id !== $request->user()->id) {
            return response()->json(['message' => 'Unauthorized.'], 403);
        }

        // Check current photo count
        $currentCount = $listing->photos()->count();
        $incoming = count($request->file('photos'));

        if ($currentCount + $incoming > self::MAX_PHOTOS) {
            return response()->json([
                'message' => 'You can only have up to '.self::MAX_PHOTOS.' photos. You currently have '.$currentCount.'.',
            ], 422);
        }

        // Store files
        $uploadedPhotos = [];
        $primaryIndex = $request->input('primary_index', null);
        $hasAnyPrimary = $listing->photos()->where('is_primary', true)->exists();

        $imageProcessor = new ImageProcessingService;

        foreach ($request->file('photos') as $index => $file) {
            try {
                $extension = $imageProcessor->extensionForMimeType($file->getMimeType());
            } catch (\InvalidArgumentException) {
                return response()->json([
                    'message' => 'One or more uploaded files are not supported images.',
                ], 422);
            }

            $filename = time().'-'.Str::random(8).'.'.$extension;

            // Store the raw uploaded file temporarily
            $rawPath = $file->storeAs("photos/{$type}/{$id}/raw", $filename, 'public');

            // Full absolute paths for processing
            $rawAbsolute = storage_path("app/public/{$rawPath}");
            $processedAbsolute = storage_path("app/public/photos/{$type}/{$id}/{$filename}");

            // =========================================
            // SECURITY: Verify the file is genuinely an image
            // =========================================
            try {
                // Attempt to decode the file as an image.
                // If it's not a real image (e.g., a renamed PHP script), this throws.
                $imageProcessor->verifyImage($rawAbsolute);
            } catch (\Throwable $e) {
                \Log::warning('Rejected non-image upload attempt', [
                    'file' => $filename,
                    'original_name' => substr(strip_tags($file->getClientOriginalName()), 0, 100),
                    'user_id' => $request->user()->id,
                    'error' => $e->getMessage(),
                ]);

                // Clean up the raw file
                @unlink($rawAbsolute);
                $rawDir = dirname($rawAbsolute);
                if (is_dir($rawDir) && count(scandir($rawDir)) === 2) {
                    @rmdir($rawDir);
                }

                return response()->json([
                    'message' => 'One or more uploaded files are not valid images.',
                ], 422);
            }

            // Process: strip EXIF, add watermark, compress
            $processingSucceeded = false;
            try {
                $imageProcessor->processUpload($rawAbsolute, $processedAbsolute);
                $processingSucceeded = true;
            } catch (\Exception $e) {
                \Log::warning('Image processing failed, falling back to raw upload', [
                    'file' => $filename,
                    'error' => $e->getMessage(),
                ]);
            }

            // Determine where the final file actually lives and clean up the
            // other copy. On success: processed file kept, raw deleted.
            // On failure: raw file kept, no processed file to delete.
            if ($processingSucceeded) {
                if ($rawAbsolute !== $processedAbsolute && file_exists($rawAbsolute)) {
                    @unlink($rawAbsolute);
                    $rawDir = dirname($rawAbsolute);
                    if (is_dir($rawDir) && count(scandir($rawDir)) === 2) {
                        @rmdir($rawDir);
                    }
                }
                $path = "photos/{$type}/{$id}/{$filename}";
            } else {
                // Fallback: the raw file IS the final file. Store its actual path.
                $path = $rawPath;
            }

            // Determine is_primary
            $isPrimary = false;

            // Only set primary when:
            // (a) user explicitly requested this index
            // (b) OR user gave no preference AND there's no primary yet AND this is the first in the batch
            if ($primaryIndex !== null && $index === (int) $primaryIndex) {
                $isPrimary = true;
            } elseif ($primaryIndex === null && ! $hasAnyPrimary && $index === 0) {
                $isPrimary = true;
            }

            // If this one is primary, unset others first
            if ($isPrimary) {
                $listing->photos()->update(['is_primary' => false]);
            }

            $photo = PropertyPhoto::create([
                'photoable_type' => $modelClass,
                'photoable_id' => $id,
                'path' => $path,
                'original_name' => substr(strip_tags($file->getClientOriginalName()), 0, 255),
                'is_primary' => $isPrimary,
                'order' => $currentCount + $index,
            ]);

            $uploadedPhotos[] = [
                'id' => $photo->id,
                'url' => $photo->url,
                'is_primary' => $photo->is_primary,
                'order' => $photo->order,
            ];
        }

        return response()->json([
            'message' => 'Photos uploaded successfully.',
            'data' => $uploadedPhotos,
        ], 201);
    }

    /**
     * Set a photo as the primary photo for its listing.
     *
     * POST /photos/{photo}/primary
     */
    public function setPrimary(Request $request, PropertyPhoto $photo): JsonResponse
    {
        // Ownership check via parent listing
        $listing = $photo->photoable;

        if (! $listing || $listing->user_id !== $request->user()->id) {
            return response()->json(['message' => 'Unauthorized.'], 403);
        }

        // Unset all other primaries for this listing
        $listing->photos()->update(['is_primary' => false]);

        // Set this one
        $photo->is_primary = true;
        $photo->save();

        return response()->json([
            'message' => 'Primary photo updated.',
            'data' => [
                'id' => $photo->id,
                'url' => $photo->url,
                'is_primary' => true,
            ],
        ]);
    }

    /**
     * Delete a photo.
     *
     * DELETE /photos/{photo}
     */
    public function destroy(Request $request, PropertyPhoto $photo): JsonResponse
    {
        // Ownership check via parent listing
        $listing = $photo->photoable;

        if (! $listing || $listing->user_id !== $request->user()->id) {
            return response()->json(['message' => 'Unauthorized.'], 403);
        }

        $wasPrimary = $photo->is_primary;

        // Delete file from storage
        if (Storage::disk('public')->exists($photo->path)) {
            Storage::disk('public')->delete($photo->path);
        }

        // Delete record
        $photo->delete();

        // If the deleted photo was primary, promote the next one
        if ($wasPrimary) {
            $nextPhoto = $listing->photos()->orderBy('order')->first();
            if ($nextPhoto) {
                $nextPhoto->is_primary = true;
                $nextPhoto->save();
            }
        }

        return response()->json([
            'message' => 'Photo deleted successfully.',
        ]);
    }
}
