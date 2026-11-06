<?php

declare(strict_types=1);

namespace App\Controllers;

use App\ApiController;
use App\DatabaseConnection;
use App\Services\AiService;
use App\Services\FabricationValidator;
use PDO;
use PDOException;

final class AiController extends ApiController
{
    private ?PDO $db;

    public function __construct()
    {
        try {
            $this->db = DatabaseConnection::create();
        } catch (PDOException) {
            $this->db = null;
        }
    }

    public function parseJobDescription(): void
    {
        if (!$this->authenticated()) {
            return;
        }

        $payload = $this->requestBody();
        $jobDescription = trim((string) ($payload['job_description'] ?? ''));
        if ($jobDescription === '') {
            $this->json(['error' => 'Job description is required'], 400);
            return;
        }

        $this->json(['requirements' => (new AiService())->parseJobDescription($jobDescription)]);
    }

    public function answerScreeningQuestions(): void
    {
        $userId = $this->currentUserId();
        if ($userId === 0) {
            $this->json(['error' => 'Unauthorized'], 401);
            return;
        }
        if ($this->db === null) {
            $this->json(['error' => 'Database unavailable'], 503);
            return;
        }

        $payload = $this->requestBody();
        $questions = $payload['questions'] ?? [];
        if (!is_array($questions) || $questions === []) {
            $this->json(['error' => 'Questions are required'], 400);
            return;
        }

        try {
            $profileStmt = $this->db->prepare(
                'SELECT experience_years, location, professional_summary FROM user_profiles WHERE user_id = ?'
            );
            $profileStmt->execute([$userId]);
            $profile = $profileStmt->fetch(PDO::FETCH_ASSOC) ?: [];

            $skillsStmt = $this->db->prepare('SELECT skill_name, years_experience FROM user_skills WHERE user_id = ?');
            $skillsStmt->execute([$userId]);

            $this->json([
                'result' => (new AiService())->answerScreeningQuestions(
                    (string) ($payload['job_description'] ?? ''),
                    array_values(array_filter($questions, 'is_string')),
                    ['profile' => $profile, 'skills' => $skillsStmt->fetchAll(PDO::FETCH_ASSOC)]
                ),
            ]);
        } catch (PDOException) {
            $this->json(['error' => 'Database error'], 500);
        }
    }

    public function tailorResume(): void
    {
        $userId = $this->currentUserId();
        if ($userId === 0) {
            $this->json(['error' => 'Unauthorized'], 401);
            return;
        }
        if ($this->db === null) {
            $this->json(['error' => 'Database unavailable'], 503);
            return;
        }

        $payload = $this->requestBody();
        $jobDescription = trim((string) ($payload['job_description'] ?? ''));
        if ($jobDescription === '') {
            $this->json(['error' => 'Job description is required'], 400);
            return;
        }

        try {
            $stmt = $this->db->prepare(
                'SELECT storage_path FROM resumes WHERE user_id = ? AND is_master = 1 ORDER BY created_at DESC LIMIT 1'
            );
            $stmt->execute([$userId]);
            $storagePath = $stmt->fetchColumn();
        } catch (PDOException) {
            $this->json(['error' => 'Database error'], 500);
            return;
        }

        $masterResume = $storagePath === false ? null : $this->readMasterResume((string) $storagePath);
        if ($masterResume === null) {
            $this->json(['error' => 'Readable master resume not found'], 422);
            return;
        }

        $tailored = (new AiService())->tailorResume($jobDescription, $masterResume);
        if ($tailored === []) {
            $this->json(['error' => 'AI service unavailable'], 503);
            return;
        }

        $validation = (new FabricationValidator())->validate($tailored, $masterResume);
        if (!$validation['valid']) {
            $this->json([
                'error' => 'Generated resume contains claims not supported by the master resume',
                'validation' => $validation,
            ], 422);
            return;
        }

        $this->json(['tailored_resume' => $tailored, 'validation' => $validation]);
    }

    private function authenticated(): bool
    {
        if ($this->currentUserId() !== 0) {
            return true;
        }

        $this->json(['error' => 'Unauthorized'], 401);
        return false;
    }

    private function readMasterResume(string $storagePath): ?string
    {
        $storageRoot = getenv('RESUME_STORAGE_DIR');
        $storageRoot = $storageRoot === false
            ? dirname(__DIR__, 2) . DIRECTORY_SEPARATOR . 'storage' . DIRECTORY_SEPARATOR . 'resumes'
            : $storageRoot;
        $root = realpath($storageRoot);
        if ($root === false) {
            return null;
        }

        $candidate = realpath($storagePath);
        if ($candidate === false) {
            $candidate = realpath($root . DIRECTORY_SEPARATOR . basename($storagePath));
        }
        if (
            $candidate === false
            || !is_file($candidate)
            || !is_readable($candidate)
            || !str_starts_with($candidate, $root . DIRECTORY_SEPARATOR)
            || filesize($candidate) > 2097152
        ) {
            return null;
        }

        $contents = file_get_contents($candidate);
        if ($contents === false || str_contains($contents, "\0") || preg_match('//u', $contents) !== 1) {
            return null;
        }

        return trim($contents) === '' ? null : $contents;
    }
}