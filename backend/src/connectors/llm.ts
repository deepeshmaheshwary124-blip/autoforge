import axios from 'axios';
import { ConnectorExecutionInput, ConnectorExecutionOutput } from '../engine/types';
import { BaseConnector } from './base';

export class LLMConnector extends BaseConnector {
  public readonly type = 'llm';
  public readonly name = 'LLM Intelligence Node (OpenAI / Anthropic)';

  protected async handleExecution(
    input: ConnectorExecutionInput
  ): Promise<ConnectorExecutionOutput> {
    const creds = input.credentials || {};
    const {
      provider = 'openai',
      model,
      prompt,
      systemPrompt,
      temperature = 0.7,
      maxTokens = 1000,
      jsonMode = false,
    } = input.resolvedInputs;

    if (!prompt) {
      throw new Error('LLM connector requires a "prompt" parameter');
    }

    if (provider === 'anthropic') {
      const apiKey =
        (creds.apiKey as string) || (creds.token as string) || process.env.ANTHROPIC_API_KEY;
      if (!apiKey) {
        throw new Error('Anthropic LLM requires a valid "apiKey"');
      }

      const response = await axios.post(
        'https://api.anthropic.com/v1/messages',
        {
          model: model || 'claude-3-5-sonnet-20240620',
          max_tokens: maxTokens,
          temperature,
          system: systemPrompt ? String(systemPrompt) : undefined,
          messages: [{ role: 'user', content: String(prompt) }],
        },
        {
          headers: {
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01',
            'content-type': 'application/json',
          },
          validateStatus: () => true,
          timeout: 28000,
        }
      );

      const isSuccess = response.status >= 200 && response.status < 300;
      let textContent = '';
      if (response.data?.content && Array.isArray(response.data.content)) {
        textContent = response.data.content
          .map((block: { text?: string }) => block.text || '')
          .join('');
      }

      let parsedJson: unknown = null;
      if (jsonMode && textContent) {
        try {
          parsedJson = JSON.parse(textContent);
        } catch {
          // Keep textContent if JSON parsing fails
        }
      }

      return {
        success: isSuccess,
        statusCode: response.status,
        output: {
          text: textContent,
          json: parsedJson,
          usage: response.data?.usage,
          raw: response.data,
        },
        error: !isSuccess
          ? `Anthropic API returned HTTP ${response.status}: ${JSON.stringify(response.data)}`
          : undefined,
        durationMs: 0,
      };
    }

    // Default: OpenAI Compatible API
    const apiKey =
      (creds.apiKey as string) || (creds.token as string) || process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error('OpenAI LLM requires a valid "apiKey"');
    }

    const messages: Array<{ role: string; content: string }> = [];
    if (systemPrompt) {
      messages.push({ role: 'system', content: String(systemPrompt) });
    }
    messages.push({ role: 'user', content: String(prompt) });

    const requestBody: Record<string, unknown> = {
      model: model || 'gpt-4o-mini',
      messages,
      temperature,
      max_tokens: maxTokens,
    };

    if (jsonMode) {
      requestBody.response_format = { type: 'json_object' };
    }

    const response = await axios.post(
      'https://api.openai.com/v1/chat/completions',
      requestBody,
      {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        validateStatus: () => true,
        timeout: 28000,
      }
    );

    const isSuccess = response.status >= 200 && response.status < 300;
    const choice = response.data?.choices?.[0];
    const textContent = choice?.message?.content || '';

    let parsedJson: unknown = null;
    if (jsonMode && textContent) {
      try {
        parsedJson = JSON.parse(textContent);
      } catch {
        // Fallback
      }
    }

    return {
      success: isSuccess,
      statusCode: response.status,
      output: {
        text: textContent,
        json: parsedJson,
        usage: response.data?.usage,
        finishReason: choice?.finish_reason,
        raw: response.data,
      },
      error: !isSuccess
        ? `OpenAI API returned HTTP ${response.status}: ${JSON.stringify(response.data)}`
        : undefined,
      durationMs: 0,
    };
  }
}
