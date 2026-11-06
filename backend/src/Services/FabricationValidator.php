<?php

declare(strict_types=1);

namespace App\Services;

final class FabricationValidator
{
    private const NON_CLAIM_WORDS = [
        'a', 'an', 'and', 'are', 'as', 'at', 'by', 'for', 'from', 'in', 'into', 'is', 'it',
        'of', 'on', 'or', 'the', 'to', 'with', 'work', 'worked', 'working', 'experience',
        'experienced', 'responsible', 'responsibilities', 'including', 'using', 'used',
    ];

    public function validate(array $tailoredResume, string $masterResume): array
    {
        if (trim($masterResume) === '') {
            return [
                'valid' => false,
                'unsupported_tokens' => [],
                'unsupported_skills' => [],
                'reason' => 'Master resume is unavailable',
            ];
        }

        $master = $this->normalize($masterResume);
        $masterTokens = $this->tokens($master);
        $text = implode(' ', $this->flattenStrings($tailoredResume));
        $unsupportedTokens = [];
        foreach ($this->tokens($text) as $token) {
            if (strlen($token) < 2 || in_array($token, self::NON_CLAIM_WORDS, true)) {
                continue;
            }

            if (!in_array($token, $masterTokens, true)) {
                $unsupportedTokens[] = $token;
            }
        }

        $unsupportedSkills = [];
        foreach ($this->findSkills($tailoredResume) as $skill) {
            if (!$this->containsPhrase($master, $skill)) {
                $unsupportedSkills[] = $skill;
            }
        }

        $unsupportedTokens = array_values(array_unique($unsupportedTokens));
        $unsupportedSkills = array_values(array_unique($unsupportedSkills));

        return [
            'valid' => $unsupportedTokens === [] && $unsupportedSkills === [],
            'unsupported_tokens' => $unsupportedTokens,
            'unsupported_skills' => $unsupportedSkills,
        ];
    }

    private function flattenStrings(array $value): array
    {
        $strings = [];
        foreach ($value as $item) {
            if (is_string($item) || is_int($item) || is_float($item)) {
                $strings[] = (string) $item;
            } elseif (is_array($item)) {
                $strings = array_merge($strings, $this->flattenStrings($item));
            }
        }

        return $strings;
    }

    private function findSkills(array $tailoredResume): array
    {
        $skills = [];
        foreach ($tailoredResume as $key => $value) {
            if (strtolower((string) $key) === 'skills') {
                foreach (is_array($value) ? $value : [$value] as $skill) {
                    if (is_string($skill) && trim($skill) !== '') {
                        $skills[] = trim($skill);
                    }
                }
            } elseif (is_array($value)) {
                $skills = array_merge($skills, $this->findSkills($value));
            }
        }

        return $skills;
    }

    private function containsPhrase(string $text, string $phrase): bool
    {
        return preg_match('/(?<![\p{L}\p{N}])' . preg_quote($this->normalize($phrase), '/') . '(?![\p{L}\p{N}])/iu', $text) === 1;
    }

    private function tokens(string $text): array
    {
        preg_match_all('/[\p{L}\p{N}+#.]+/u', $this->normalize($text), $matches);
        return array_values(array_unique($matches[0] ?? []));
    }

    private function normalize(string $text): string
    {
        return function_exists('mb_strtolower') ? mb_strtolower(trim($text), 'UTF-8') : strtolower(trim($text));
    }
}