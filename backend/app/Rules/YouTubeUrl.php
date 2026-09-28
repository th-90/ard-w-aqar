<?php

namespace App\Rules;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

/**
 * Restrict video_url to real YouTube links only (audit, Rule 13):
 * youtube.com/watch?v=..., youtube.com/embed/..., youtube.com/shorts/...
 * and youtu.be/... short links. Nothing else (Vimeo, raw files, etc.).
 */
class YouTubeUrl implements ValidationRule
{
    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        $url = trim((string) $value);

        $scheme = parse_url($url, PHP_URL_SCHEME);
        if (!in_array(strtolower((string) $scheme), ['http', 'https'], true)) {
            $fail('The :attribute must be a valid YouTube link.');
            return;
        }

        $host = strtolower((string) preg_replace('/^www\./', '', (string) parse_url($url, PHP_URL_HOST)));

        if (!in_array($host, ['youtube.com', 'm.youtube.com', 'youtu.be'], true)) {
            $fail('The :attribute must be a valid YouTube link.');
            return;
        }

        $path = (string) parse_url($url, PHP_URL_PATH);
        $idPattern = '[A-Za-z0-9_-]+';

        if ($host === 'youtu.be') {
            if (preg_match('#^/' . $idPattern . '/?$#', $path) !== 1) {
                $fail('The :attribute must be a valid YouTube link.');
            }
            return;
        }

        $query = (string) parse_url($url, PHP_URL_QUERY);
        $validWatch = preg_match('#^/watch$#', $path) === 1
            && preg_match('#(?:^|&)v=' . $idPattern . '(?:&|$)#', $query) === 1;
        $validPath = preg_match('#^/(embed|shorts|live|vi)/' . $idPattern . '/?$#', $path) === 1;

        if (!$validWatch && !$validPath) {
            $fail('The :attribute must be a valid YouTube link.');
        }
    }
}