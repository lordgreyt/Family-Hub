import test from 'node:test';
import assert from 'node:assert/strict';

import { PC_CATEGORIES, PC_ITEMS, PC_QUIZ } from '../src/data/pcTechnik.ts';

test('pcTechnik: jede Kategorie hat Einträge und jede Zuordnung ist gültig', () => {
  assert.equal(PC_CATEGORIES.length, 3);
  const ids = new Set(PC_CATEGORIES.map(c => c.id));
  for (const item of PC_ITEMS) {
    assert.ok(ids.has(item.category), `Unbekannte Kategorie bei ${item.id}`);
    assert.ok(item.name.length > 0 && item.what.length > 20, `Unvollständig: ${item.id}`);
  }
  assert.equal(new Set(PC_ITEMS.map(i => i.id)).size, PC_ITEMS.length);
  assert.ok(PC_ITEMS.length >= 18);
});

test('pcTechnik: Quizfragen sind gültig', () => {
  assert.ok(PC_QUIZ.length >= 8);
  for (const q of PC_QUIZ) {
    assert.ok(q.question.length > 5);
    assert.ok(q.answers.length >= 3);
    assert.ok(q.correct >= 0 && q.correct < q.answers.length);
    assert.ok(q.explanation.length > 5);
  }
});
