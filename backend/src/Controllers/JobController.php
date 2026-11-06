<?php

declare(strict_types=1);

namespace App\Controllers;

use App\ApiController;
use App\DatabaseConnection;
use App\Services\AiService;
use App\Services\JobDiscoveryService;
use App\Services\JdParser;
use App\Services\MatchScorer;
use App\Services\SafetyGuard;
use PDO;
use PDOException;

final class JobController extends ApiController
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

    /**
     * GET /api/jobs - List jobs with filters and pagination
     * Query params: q, location, salary_min, salary_max, source[], min_match, hide_applied, page, per_page
     */
    public function index(): void
    {
        $userId = $this->currentUserId();

        if ($userId === 0) {
            http_response_code(401);
            echo json_encode(['error' => 'Unauthorized']);
            return;
        }

        if ($this->db === null) {
            $this->json(['error' => 'Database unavailable'], 503);
            return;
        }

        try {
            $scoreColumnStmt = $this->db->query("SHOW COLUMNS FROM jobs LIKE 'match_score'");
            $hasMatchScoreColumn = $scoreColumnStmt->fetchColumn() !== false;
            $search = trim((string) ($_GET['q'] ?? ''));
            $location = trim((string) ($_GET['location'] ?? ''));
            $salaryMin = (float) ($_GET['salary_min'] ?? 0);
            $salaryMax = (float) ($_GET['salary_max'] ?? 999);
            $sources = $_GET['source'] ?? [];
            $sources = is_array($sources) ? $sources : explode(',', (string) $sources);
            $sources = array_merge([], ...array_map(static fn ($source): array => explode(',', (string) $source), $sources));
            $sources = array_values(array_unique(array_filter(array_map(
                static fn ($source): string => trim((string) $source),
                $sources
            ))));
            $minMatch = (int) ($_GET['min_match'] ?? 0);
            if ($minMatch > 0 && !$hasMatchScoreColumn) {
                $this->json(['error' => 'Match score filtering is unavailable until the job-filter database migration is applied'], 503);
                return;
            }
            $hideApplied = filter_var($_GET['hide_applied'] ?? false, FILTER_VALIDATE_BOOLEAN);
            $page = max(1, (int) ($_GET['page'] ?? 1));
            $perPage = min(6, max(1, (int) ($_GET['per_page'] ?? 6)));
            $sortBy = (string) ($_GET['sort_by'] ?? 'recent');
            $offset = ($page - 1) * $perPage;

            $conditions = [];
            $params = ['jobs_user_id' => $userId];
            $conditions[] = 'j.user_id = :jobs_user_id';

            if ($search !== '') {
                $conditions[] = 'MATCH(j.role_title, j.company_name) AGAINST(:search IN NATURAL LANGUAGE MODE)';
                $params['search'] = $search;
            }

            if ($location !== '') {
                $conditions[] = 'j.location LIKE :location';
                $params['location'] = "%{$location}%";
            }

            if ($salaryMin > 0) {
                $conditions[] = 'j.salary_max_lpa >= :salary_min';
                $params['salary_min'] = $salaryMin;
            }
            if ($salaryMax < 999) {
                $conditions[] = 'j.salary_min_lpa <= :salary_max';
                $params['salary_max'] = $salaryMax;
            }

            if (!empty($sources)) {
                $placeholders = [];
                foreach ($sources as $i => $source) {
                    $placeholder = ":source_{$i}";
                    $placeholders[] = $placeholder;
                    $params[$placeholder] = $source;
                }
                $conditions[] = 'JSON_CONTAINS(COALESCE(j.sources, JSON_ARRAY(j.source)), JSON_QUOTE(' . implode(')) OR JSON_CONTAINS(COALESCE(j.sources, JSON_ARRAY(j.source)), JSON_QUOTE(', $placeholders) . '))';
            }

            if ($minMatch > 0) {
                $conditions[] = 'j.match_score >= :min_match';
                $params['min_match'] = $minMatch;
            }

            if ($hideApplied) {
                $conditions[] = 'NOT EXISTS (
                    SELECT 1 FROM applications a
                    WHERE a.user_id = :hide_user_id AND a.job_id = j.id
                )';
                $params['hide_user_id'] = $userId;
            }

            $whereSql = implode(' AND ', $conditions);
            $countStmt = $this->db->prepare("SELECT COUNT(*) AS total FROM jobs j WHERE {$whereSql}");
            $countStmt->execute($params);
            $total = (int) $countStmt->fetch()['total'];

            $orderBy = match ($sortBy) {
                'salary' => ' ORDER BY j.salary_max_lpa DESC',
                'recent' => ' ORDER BY COALESCE(j.posted_at, j.created_at) DESC, j.created_at DESC',
                'match' => $hasMatchScoreColumn
                    ? ' ORDER BY j.match_score DESC, COALESCE(j.posted_at, j.created_at) DESC'
                    : ' ORDER BY COALESCE(j.posted_at, j.created_at) DESC, j.created_at DESC',
                default => $hasMatchScoreColumn
                    ? ' ORDER BY j.match_score DESC, COALESCE(j.posted_at, j.created_at) DESC'
                    : ' ORDER BY COALESCE(j.posted_at, j.created_at) DESC, j.created_at DESC',
            };

            $stmt = $this->db->prepare(
                "SELECT j.*" . ($hasMatchScoreColumn ? '' : ', NULL AS match_score') . ",
                    EXISTS(SELECT 1 FROM saved_jobs s WHERE s.user_id = :saved_user_id AND s.job_id = j.id) AS is_saved,
                    EXISTS(SELECT 1 FROM applications a WHERE a.user_id = :applied_user_id AND a.job_id = j.id) AS is_applied,
                    EXISTS(SELECT 1 FROM applications a WHERE a.user_id = :queued_user_id AND a.job_id = j.id AND a.status = 'waiting_approval') AS is_queued
                 FROM jobs j WHERE {$whereSql}{$orderBy} LIMIT :per_page OFFSET :offset"
            );
            foreach ($params as $key => $value) {
                $stmt->bindValue(':' . ltrim((string) $key, ':'), $value, is_int($value) ? PDO::PARAM_INT : PDO::PARAM_STR);
            }
            $stmt->bindValue(':saved_user_id', $userId, PDO::PARAM_INT);
            $stmt->bindValue(':applied_user_id', $userId, PDO::PARAM_INT);
            $stmt->bindValue(':queued_user_id', $userId, PDO::PARAM_INT);
            $stmt->bindValue(':per_page', $perPage, PDO::PARAM_INT);
            $stmt->bindValue(':offset', $offset, PDO::PARAM_INT);
            $stmt->execute();
            $jobs = $stmt->fetchAll();

            $userSkillsStmt = $this->db->prepare('SELECT skill_name FROM user_skills WHERE user_id = ?');
            $userSkillsStmt->execute([$userId]);
            $userSkills = $userSkillsStmt->fetchAll(PDO::FETCH_COLUMN);
            $profileStmt = $this->db->prepare('SELECT experience_years FROM user_profiles WHERE user_id = ?');
            $profileStmt->execute([$userId]);
            $experienceYears = $profileStmt->fetchColumn();
            $userExperienceYears = $experienceYears === false || $experienceYears === null
                ? null
                : (float) $experienceYears;
            $jdParser = new JdParser();
            $matchScorer = new MatchScorer();
            $updateScoreStmt = $hasMatchScoreColumn
                ? $this->db->prepare('UPDATE jobs SET match_score = ? WHERE id = ? AND user_id = ? AND match_score IS NULL')
                : null;

            // Fetch skills for each job
            foreach ($jobs as &$job) {
                $skillStmt = $this->db->prepare(
                    "SELECT skill_name FROM job_skills WHERE job_id = ?"
                );
                $skillStmt->execute([$job['id']]);
                $job['skills'] = $skillStmt->fetchAll(PDO::FETCH_COLUMN);
                if ($job['match_score'] === null) {
                    $requiredSkills = $job['skills'] !== []
                        ? $job['skills']
                        : $jdParser->extractRequiredSkills((string) ($job['description'] ?? ''));
                    $requiredExperienceYears = is_numeric($job['experience_min_years'] ?? null)
                        ? (float) $job['experience_min_years']
                        : null;
                    $scoredSkills = $userSkills !== [] ? $requiredSkills : [];
                    $scoredExperience = $userExperienceYears !== null ? $requiredExperienceYears : null;

                    if ($scoredSkills !== [] || ($scoredExperience !== null && $scoredExperience > 0)) {
                        $job['match_score'] = $matchScorer->score(
                            $userSkills,
                            $scoredSkills,
                            $userExperienceYears,
                            $scoredExperience
                        );
                        $updateScoreStmt?->execute([$job['match_score'], $job['id'], $userId]);
                    }
                }
                $job['is_saved'] = (bool) $job['is_saved'];
                $job['is_applied'] = (bool) $job['is_applied'];
                $job['is_queued'] = (bool) $job['is_queued'];
            }

            $this->json([
                'jobs' => $jobs,
                'count' => count($jobs),
                'total' => $total,
                'page' => $page,
                'per_page' => $perPage,
                'total_pages' => (int) ceil($total / $perPage),
            ]);
        } catch (PDOException $e) {
            error_log('Job feed query failed: ' . $e->getMessage());
            http_response_code(500);
            echo json_encode(['error' => 'Database error']);
        }
    }

    public function discover(): void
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
        $query = trim((string) ($payload['query'] ?? ''));
        if (strlen($query) > 120) {
            $this->json(['error' => 'Search query must be 120 characters or fewer'], 400);
            return;
        }

        $boards = $payload['boards'] ?? [];
        $requestedProviders = $payload['providers'] ?? [];
        if (!is_array($boards) || !is_array($requestedProviders)) {
            $this->json(['error' => 'Invalid discovery request'], 400);
            return;
        }
        $maxJobsPerBoard = filter_var($payload['max_results'] ?? 50, FILTER_VALIDATE_INT);
        if ($maxJobsPerBoard === false || $maxJobsPerBoard < 1 || $maxJobsPerBoard > 50) {
            $this->json(['error' => 'max_results must be between 1 and 50'], 400);
            return;
        }

        try {
            $result = (new JobDiscoveryService())->discover(
                $this->db,
                $userId,
                $query,
                $boards,
                $requestedProviders,
                $maxJobsPerBoard
            );
            $this->json($result);
        } catch (\InvalidArgumentException $error) {
            $this->json(['error' => $error->getMessage()], 400);
        } catch (PDOException) {
            $this->json(['error' => 'Database error'], 500);
        }
    }

    /**
     * POST /api/jobs/{id}/save - Toggle save status
     */
    public function saveJob(int $jobId): void
    {
        $userId = $this->currentUserId();

        if ($userId === 0) {
            http_response_code(401);
            echo json_encode(['error' => 'Unauthorized']);
            return;
        }

        if ($this->db === null) {
            $this->json(['error' => 'Database unavailable'], 503);
            return;
        }

        try {
            // Check if job belongs to user (IDOR protection)
            $stmt = $this->db->prepare("SELECT id FROM jobs WHERE id = ? AND user_id = ?");
            $stmt->execute([$jobId, $userId]);
            if (!$stmt->fetch()) {
                http_response_code(404);
                echo json_encode(['error' => 'Job not found']);
                return;
            }

            // Check if already saved
            $stmt = $this->db->prepare(
                "SELECT id FROM saved_jobs WHERE user_id = ? AND job_id = ?"
            );
            $stmt->execute([$userId, $jobId]);

            if ($stmt->fetch()) {
                // Unsave
                $stmt = $this->db->prepare(
                    "DELETE FROM saved_jobs WHERE user_id = ? AND job_id = ?"
                );
                $stmt->execute([$userId, $jobId]);
                $this->json(['message' => 'Job removed from saved jobs', 'saved' => false]);
            } else {
                // Save
                $stmt = $this->db->prepare(
                    "INSERT INTO saved_jobs (user_id, job_id) VALUES (?, ?)"
                );
                $stmt->execute([$userId, $jobId]);
                $this->json(['message' => 'Job saved successfully', 'saved' => true]);
            }
        } catch (PDOException $e) {
            http_response_code(500);
            echo json_encode(['error' => 'Database error']);
        }
    }

    /**
     * POST /api/jobs/{id}/queue - Add to review queue
     */
    public function queueJob(int $jobId): void
    {
        $userId = $this->currentUserId();

        if ($userId === 0) {
            http_response_code(401);
            echo json_encode(['error' => 'Unauthorized']);
            return;
        }

        if ($this->db === null) {
            $this->json(['error' => 'Database unavailable'], 503);
            return;
        }

        try {
            $result = (new SafetyGuard())->reserveApplication($this->db, $userId, $jobId);

            if ($result['status'] === 'job_not_found') {
                $this->json(['error' => 'Job not found'], 404);
                return;
            }

            if ($result['status'] === 'limit_reached') {
                header('Retry-After: ' . $result['retry_after_seconds']);
                $this->json([
                    'error' => 'Daily application limit reached',
                    'retry_after_seconds' => $result['retry_after_seconds'],
                    'retry_after_hours' => $result['retry_after_hours'],
                    'reset_at' => $result['reset_at'],
                ], 429);
                return;
            }

            if ($result['status'] === 'already_queued') {
                $this->json(['message' => 'Application is already queued', 'queued' => true]);
                return;
            }

            if ($result['status'] === 'already_exists') {
                $this->json(['error' => 'Application already exists'], 409);
                return;
            }

            $this->json(['message' => 'Application added to review queue', 'queued' => true], 201);
        } catch (PDOException) {
            $this->json(['error' => 'Database error'], 500);
        }
    }

    /**
     * GET /api/jobs/{id}/match - Get match score
     */
    public function scoreMatch(int $jobId): void
    {
        $userId = $this->currentUserId();

        if ($userId === 0) {
            http_response_code(401);
            echo json_encode(['error' => 'Unauthorized']);
            return;
        }

        if ($this->db === null) {
            $this->json(['error' => 'Database unavailable'], 503);
            return;
        }

        try {
            // Check if job belongs to user
            $stmt = $this->db->prepare(
                'SELECT id, description, experience_min_years FROM jobs WHERE id = ? AND user_id = ?'
            );
            $stmt->execute([$jobId, $userId]);
            $job = $stmt->fetch();

            if (!$job) {
                http_response_code(404);
                echo json_encode(['error' => 'Job not found']);
                return;
            }

            $jobSkillsStmt = $this->db->prepare('SELECT skill_name FROM job_skills WHERE job_id = ?');
            $jobSkillsStmt->execute([$jobId]);
            $userSkillsStmt = $this->db->prepare('SELECT skill_name FROM user_skills WHERE user_id = ?');
            $userSkillsStmt->execute([$userId]);
            $profileStmt = $this->db->prepare('SELECT experience_years FROM user_profiles WHERE user_id = ?');
            $profileStmt->execute([$userId]);
            $experienceYears = $profileStmt->fetchColumn();
            $parsedRequirements = (new AiService())->parseJobDescription((string) ($job['description'] ?? ''));
            $parsedSkills = $parsedRequirements['skills'] ?? [];
            $requiredSkills = is_array($parsedSkills) && $parsedSkills !== []
                ? $parsedSkills
                : array_column($jobSkillsStmt->fetchAll(PDO::FETCH_ASSOC), 'skill_name');
            $parsedExperience = $parsedRequirements['minimum_experience_years'] ?? null;
            $requiredExperienceYears = is_numeric($parsedExperience)
                ? (float) $parsedExperience
                : ($job['experience_min_years'] === null ? null : (float) $job['experience_min_years']);

            $score = (new MatchScorer())->score(
                array_column($userSkillsStmt->fetchAll(PDO::FETCH_ASSOC), 'skill_name'),
                $requiredSkills,
                $experienceYears === false || $experienceYears === null ? null : (float) $experienceYears,
                $requiredExperienceYears
            );

            $updateStmt = $this->db->prepare('UPDATE jobs SET match_score = ? WHERE id = ? AND user_id = ?');
            $updateStmt->execute([$score, $jobId, $userId]);
            $this->json(['job_id' => $jobId, 'match_score' => $score]);
        } catch (PDOException $e) {
            http_response_code(500);
            echo json_encode(['error' => 'Database error']);
        }
    }

}
