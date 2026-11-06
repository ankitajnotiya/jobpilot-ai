<?php

declare(strict_types=1);

namespace App\Controllers;

use App\AiGateway;
use App\ApiController;

final class AnswerBankController extends ApiController
{
    public function index(): void
    {
        $this->json([
            'answers' => [
                ['id' => 1, 'question' => 'Tell me about a time you solved an important problem.', 'answer' => 'I led the refactor...', 'type' => 'Review'],
                ['id' => 2, 'question' => 'What is your current location?', 'answer' => 'Bengaluru, Karnataka', 'type' => 'Fact'],
            ],
        ]);
    }

    public function store(): void
    {
        $payload = $this->requestBody();
        $question = trim((string) ($payload['question'] ?? ''));
        $answer = trim((string) ($payload['answer'] ?? ''));

        if ($question === '' || $answer === '') {
            $this->json(['error' => 'Question and answer are required'], 400);
            return;
        }

        $ai = new AiGateway();
        $this->json([
            'message' => 'Answer saved to bank',
            'answer' => [
                'id' => 101,
                'question' => $question,
                'answer' => $answer,
                'type' => $payload['type'] ?? 'Review',
            ],
            'suggested_improvement' => $ai->generateAnswer($question),
        ], 201);
    }

    public function update(int $answerId): void
    {
        $payload = $this->requestBody();

        $this->json([
            'message' => 'Answer updated',
            'answer_id' => $answerId,
            'answer' => $payload,
        ]);
    }

    public function delete(int $answerId): void
    {
        $this->json([
            'message' => 'Answer deleted',
            'answer_id' => $answerId,
        ]);
    }
}
