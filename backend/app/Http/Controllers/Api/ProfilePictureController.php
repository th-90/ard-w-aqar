<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Services\ImageProcessingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class ProfilePictureController extends Controller
{
    /**
     * Max upload size per profile picture (in KB).
     */
    private const MAX_SIZE_KB = 5120; // 5MB

    /**
     * Upload or replace the authenticated user's profile picture.
     *
     * POST /profile-picture
     * Body: {
     *   picture: file
     * }
     */
    public function upload(Request $request): JsonResponse
    {
        // =========================================
        // Validate the upload
        // =========================================
        $request->validate([
            'picture' => [
                'required',
                'file',
                'mimes:jpg,jpeg,png,webp',
                'max:'.self::MAX_SIZE_KB,
                'dimensions:max_width=4000,max_height=4000',
            ],
        ]);

        $user = $request->user();
        $file = $request->file('picture');
        $imageProcessor = new ImageProcessingService;

        try {
            $extension = $imageProcessor->extensionForMimeType($file->getMimeType());
        } catch (\InvalidArgumentException) {
            return response()->json([
                'message' => 'The uploaded file is not a supported image.',
            ], 422);
        }

        $filename = 'user-'.$user->id.'-'.time().'-'.Str::random(8).'.'.$extension;

        // =========================================
        // Store raw upload temporarily
        // =========================================
        $rawPath = $file->storeAs('profile-pictures/raw', $filename, 'public');
        $rawAbsolute = storage_path("app/public/{$rawPath}");
        $processedAbsolute = storage_path("app/public/profile-pictures/{$filename}");

        // =========================================
        // SECURITY: Verify the file is genuinely an image
        // =========================================
        try {
            $imageProcessor->verifyImage($rawAbsolute);
        } catch (\Throwable $e) {
            \Log::warning('Rejected non-image profile picture upload', [
                'user_id' => $user->id,
                'original_name' => substr(strip_tags($file->getClientOriginalName()), 0, 100),
                'error' => $e->getMessage(),
            ]);

            // Cleanup
            @unlink($rawAbsolute);

            return response()->json([
                'message' => 'The uploaded file is not a valid image.',
            ], 422);
        }

        // =========================================
        // Process: resize, strip EXIF, compress (NO watermark)
        // =========================================
        try {
            $imageProcessor->processUploadWithoutWatermark(
                $rawAbsolute,
                $processedAbsolute,
                maxWidth: 800
            );
        } catch (\Exception $e) {
            \Log::error('Profile picture processing failed', [
                'user_id' => $user->id,
                'error' => $e->getMessage(),
            ]);

            @unlink($rawAbsolute);

            return response()->json([
                'message' => 'Failed to process the uploaded image.',
            ], 500);
        }

        // =========================================
        // Delete the previous profile picture (if any)
        // =========================================
        if ($user->profile_picture && Storage::disk('public')->exists($user->profile_picture)) {
            Storage::disk('public')->delete($user->profile_picture);
        }

        // =========================================
        // Delete raw file, save new path to DB
        // =========================================
        @unlink($rawAbsolute);

        // Also remove the raw folder if empty
        $rawDir = dirname($rawAbsolute);
        if (is_dir($rawDir) && count(scandir($rawDir)) === 2) {
            @rmdir($rawDir);
        }

        $newPath = "profile-pictures/{$filename}";

        $user->profile_picture = $newPath;
        $user->save();
        $user->refresh();

        return response()->json([
            'message' => 'Profile picture updated successfully.',
            'data' => (new UserResource($user))->withContact(),
        ]);
    }

    /**
     * Delete the authenticated user's profile picture.
     *
     * DELETE /profile-picture
     */
    public function destroy(Request $request): JsonResponse
    {
        $user = $request->user();

        if ($user->profile_picture && Storage::disk('public')->exists($user->profile_picture)) {
            Storage::disk('public')->delete($user->profile_picture);
        }

        $user->profile_picture = null;
        $user->save();
        $user->refresh();

        return response()->json([
            'message' => 'Profile picture removed.',
            'data' => (new UserResource($user))->withContact(),
        ]);
    }
}
