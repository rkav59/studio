'use server';
export async function askMimo(input: { request: string }, token: string): Promise<{ draft: string }> {
  throw new Error('Use the authenticated OpenAI drafting endpoint in SHEiQpro.');
}
