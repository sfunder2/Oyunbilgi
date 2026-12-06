'use strict';
// Puanlama kuralları tek yerde dursun ki kolayca ayarlanabilsin.
const BASE_POINTS = 100; // doğru cevap
const MAX_SPEED_BONUS = 50; // anında cevap verene tam bonus, süre bitimine doğru sıfıra iner

/**
 * Bir cevabın puanı. Yanlış ya da cevapsız: 0.
 * @param {boolean} correct
 * @param {number} elapsedMs soru açıldıktan sonra geçen süre
 * @param {number} limitMs soru süresi
 */
function answerPoints(correct, elapsedMs, limitMs) {
  if (!correct) return 0;
  const remaining = Math.max(0, Math.min(1, 1 - elapsedMs / limitMs));
  return BASE_POINTS + Math.round(MAX_SPEED_BONUS * remaining);
}

/**
 * Takım puanı = üyelerin puan ortalaması. Böylece kalabalık takım avantajlı olmaz.
 * @param {number[]} memberPoints
 */
function teamScore(memberPoints) {
  if (!memberPoints.length) return 0;
  const sum = memberPoints.reduce((a, b) => a + b, 0);
  return Math.round((sum / memberPoints.length) * 10) / 10;
}

module.exports = { answerPoints, teamScore, BASE_POINTS, MAX_SPEED_BONUS };
