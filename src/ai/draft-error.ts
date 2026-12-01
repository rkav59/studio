const messages = {
  provider_access: 'OpenAI access failed. Ask the administrator to check the server key and model permissions.',
  provider_capacity: 'OpenAI capacity or API credits are unavailable. Check API billing or retry later.',
  provider_request: 'OpenAI rejected the model configuration. Ask the administrator to check the AI setup.',
  provider_unavailable: 'OpenAI could not generate this draft. Please try again later.',
  incomplete: 'The draft was incomplete. Shorten your request and retry.',
  refused: 'OpenAI could not assist with this request. Please revise it.',
  invalid_output: 'OpenAI returned an invalid draft. Please retry.',
} as const;

/** Only fixed, reviewed messages can cross the API boundary. */
export class AiDraftError extends Error {
  constructor(public readonly code: keyof typeof messages, public readonly providerStatus?: number) {
    super(messages[code]);
    this.name = 'AiDraftError';
  }
}
