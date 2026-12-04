import * as vscode from 'vscode';

export interface RatingPromptState {
  firstUseAt: number;
  isDone: boolean;
  promptCount: number;
  useCount: number;
}

const STATE_KEY = 'devToolora.ratingPrompt';
const SETTING_SECTION = 'devToolora';
const SETTING_KEY = 'showRatingPrompt';
const DAY_MS = 24 * 60 * 60 * 1000;
const FIRST_PROMPT_USES = 20;
const LATER_PROMPT_USES = 50;
const MAX_PROMPTS = 2;
const MIN_DAYS_SINCE_FIRST_USE = 3;
const MARKETPLACE_REVIEW_URL =
  'https://marketplace.visualstudio.com/items?itemName=devtoolora.devtoolora&ssr=false#review-details';
const OPEN_VSX_REVIEW_URL = 'https://open-vsx.org/extension/devtoolora/devtoolora/reviews';
const PROMPT_MESSAGE = 'Enjoying Dev Toolora? A rating helps other developers find it.';
const RATE_ACTION = 'Rate';
const LATER_ACTION = 'Later';
const NEVER_ACTION = "Don't ask again";

export function recordToolUse(
  state: RatingPromptState | undefined,
  now: number,
): RatingPromptState {
  return state
    ? { ...state, useCount: state.useCount + 1 }
    : { firstUseAt: now, isDone: false, promptCount: 0, useCount: 1 };
}

export function shouldShowRatingPrompt(state: RatingPromptState, now: number): boolean {
  const requiredUses = FIRST_PROMPT_USES + LATER_PROMPT_USES * state.promptCount;

  return (
    !state.isDone &&
    state.promptCount < MAX_PROMPTS &&
    state.useCount >= requiredUses &&
    now - state.firstUseAt >= MIN_DAYS_SINCE_FIRST_USE * DAY_MS
  );
}

// Other editors, such as Cursor and Antigravity, install extensions from Open VSX.
export function getReviewUrl(appName: string): string {
  return appName.startsWith('Visual Studio Code') ? MARKETPLACE_REVIEW_URL : OPEN_VSX_REVIEW_URL;
}

export async function openReviewPage(): Promise<void> {
  await vscode.env.openExternal(vscode.Uri.parse(getReviewUrl(vscode.env.appName)));
}

// Counts tool uses in globalState only; nothing leaves the machine.
export class RatingPrompt {
  private isPrompting = false;

  constructor(private readonly globalState: vscode.Memento) {}

  async recordUse(now = Date.now()): Promise<void> {
    const state = recordToolUse(this.globalState.get<RatingPromptState>(STATE_KEY), now);

    await this.globalState.update(STATE_KEY, state);

    if (this.isPrompting || !isPromptEnabled() || !shouldShowRatingPrompt(state, now)) {
      return;
    }

    this.isPrompting = true;

    try {
      await this.prompt(state);
    } finally {
      this.isPrompting = false;
    }
  }

  private async prompt(state: RatingPromptState): Promise<void> {
    const shownState = { ...state, promptCount: state.promptCount + 1 };

    await this.globalState.update(STATE_KEY, shownState);

    const answer = await vscode.window.showInformationMessage(
      PROMPT_MESSAGE,
      RATE_ACTION,
      LATER_ACTION,
      NEVER_ACTION,
    );

    if (answer === RATE_ACTION) await openReviewPage();

    if (answer === RATE_ACTION || answer === NEVER_ACTION) {
      const latest = this.globalState.get<RatingPromptState>(STATE_KEY) ?? shownState;

      await this.globalState.update(STATE_KEY, { ...latest, isDone: true });
    }
  }
}

function isPromptEnabled(): boolean {
  return vscode.workspace.getConfiguration(SETTING_SECTION).get<boolean>(SETTING_KEY, true);
}
