import assert from 'node:assert/strict';
import { beforeEach, describe, it, vi } from 'vitest';
import type { Memento } from 'vscode';
import {
  getReviewUrl,
  RatingPrompt,
  recordToolUse,
  shouldShowRatingPrompt,
  type RatingPromptState,
} from '../src/extension/ratingPrompt';

const DAY_MS = 24 * 60 * 60 * 1000;

const vscode = vi.hoisted(() => ({
  answers: [] as Array<string | undefined>,
  isEnabled: true,
  openedUrls: [] as string[],
  promptCount: 0,
}));

vi.mock('vscode', () => ({
  Uri: { parse: (url: string) => url },
  env: {
    appName: 'Visual Studio Code',
    openExternal: async (url: string) => {
      vscode.openedUrls.push(url);

      return true;
    },
  },
  window: {
    showInformationMessage: async () => {
      vscode.promptCount += 1;

      return vscode.answers.shift();
    },
  },
  workspace: {
    getConfiguration: () => ({
      get: <T>(_key: string, fallback: T) => (vscode.isEnabled ? fallback : false),
    }),
  },
}));

function createMemento(): Memento {
  const values = new Map<string, unknown>();

  return {
    get: <T>(key: string) => values.get(key) as T | undefined,
    keys: () => [...values.keys()],
    update: async (key: string, value: unknown) => {
      values.set(key, value);
    },
  };
}

async function useTimes(prompt: RatingPrompt, count: number, now: number): Promise<void> {
  for (let index = 0; index < count; index += 1) {
    await prompt.recordUse(now);
  }
}

describe('rating prompt rules', () => {
  const state = (overrides: Partial<RatingPromptState>): RatingPromptState => ({
    firstUseAt: 0,
    isDone: false,
    promptCount: 0,
    useCount: 20,
    ...overrides,
  });

  it('counts the first use from now and later uses on top', () => {
    assert.deepEqual(recordToolUse(undefined, 5), {
      firstUseAt: 5,
      isDone: false,
      promptCount: 0,
      useCount: 1,
    });

    assert.equal(recordToolUse(state({ useCount: 7 }), 9).useCount, 8);
  });

  it('asks after 20 uses and 3 days, then once more 50 uses later', () => {
    const now = 3 * DAY_MS;

    assert.equal(shouldShowRatingPrompt(state({}), now), true);
    assert.equal(shouldShowRatingPrompt(state({ useCount: 19 }), now), false);
    assert.equal(shouldShowRatingPrompt(state({}), now - 1), false);
    assert.equal(shouldShowRatingPrompt(state({ promptCount: 1, useCount: 69 }), now), false);
    assert.equal(shouldShowRatingPrompt(state({ promptCount: 1, useCount: 70 }), now), true);
    assert.equal(shouldShowRatingPrompt(state({ promptCount: 2, useCount: 500 }), now), false);
    assert.equal(shouldShowRatingPrompt(state({ isDone: true }), now), false);
  });

  it('sends VS Code users to the Marketplace and other editors to Open VSX', () => {
    assert.match(getReviewUrl('Visual Studio Code'), /marketplace\.visualstudio\.com/);
    assert.match(getReviewUrl('Visual Studio Code - Insiders'), /marketplace\.visualstudio\.com/);

    assert.match(
      getReviewUrl('Cursor'),
      /open-vsx\.org\/extension\/devtoolora\/devtoolora\/reviews/,
    );

    assert.match(getReviewUrl('VSCodium'), /open-vsx\.org/);
  });
});

describe('RatingPrompt', () => {
  const later = 3 * DAY_MS;

  beforeEach(() => {
    vscode.answers = [];
    vscode.isEnabled = true;
    vscode.openedUrls = [];
    vscode.promptCount = 0;
  });

  it('asks again after Later and stops after the second prompt', async () => {
    const prompt = new RatingPrompt(createMemento());

    vscode.answers = ['Later', undefined];
    await prompt.recordUse(0);
    await useTimes(prompt, 19, later);
    assert.equal(vscode.promptCount, 1);

    await useTimes(prompt, 49, later);
    assert.equal(vscode.promptCount, 1);

    await useTimes(prompt, 1, later);
    assert.equal(vscode.promptCount, 2);

    await useTimes(prompt, 200, later);
    assert.equal(vscode.promptCount, 2);
  });

  it('opens the review page on Rate and never asks again', async () => {
    const prompt = new RatingPrompt(createMemento());

    vscode.answers = ['Rate'];
    await prompt.recordUse(0);
    await useTimes(prompt, 200, later);

    assert.equal(vscode.promptCount, 1);
    assert.deepEqual(vscode.openedUrls, [getReviewUrl('Visual Studio Code')]);
  });

  it("stays quiet after Don't ask again and when the setting is off", async () => {
    const dismissed = new RatingPrompt(createMemento());

    vscode.answers = ["Don't ask again"];
    await dismissed.recordUse(0);
    await useTimes(dismissed, 200, later);
    assert.equal(vscode.promptCount, 1);
    assert.deepEqual(vscode.openedUrls, []);

    vscode.isEnabled = false;

    const disabled = new RatingPrompt(createMemento());

    await disabled.recordUse(0);
    await useTimes(disabled, 200, later);
    assert.equal(vscode.promptCount, 1);
  });
});
