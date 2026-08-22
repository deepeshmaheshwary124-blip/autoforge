import axios from 'axios';
import { ConnectorExecutionInput, ConnectorExecutionOutput } from '../engine/types';
import { BaseConnector } from './base';

export class DiscordConnector extends BaseConnector {
  public readonly type = 'discord';
  public readonly name = 'Discord Webhook Dispatcher';

  protected async handleExecution(
    input: ConnectorExecutionInput
  ): Promise<ConnectorExecutionOutput> {
    const creds = input.credentials || {};
    const webhookUrl =
      (input.resolvedInputs.webhookUrl as string) ||
      (creds.webhookUrl as string) ||
      (creds.url as string);

    if (!webhookUrl) {
      throw new Error('Discord connector requires a valid "webhookUrl"');
    }

    const { content, username, avatarUrl, embeds, tts } = input.resolvedInputs;

    if (!content && (!embeds || (Array.isArray(embeds) && embeds.length === 0))) {
      throw new Error('Discord message requires either "content" or at least one entry in "embeds"');
    }

    const payload: Record<string, unknown> = {
      content: content ? String(content) : undefined,
      username: username ? String(username) : undefined,
      avatar_url: avatarUrl ? String(avatarUrl) : undefined,
      embeds: Array.isArray(embeds) ? embeds : undefined,
      tts: Boolean(tts),
    };

    // Discord returns 204 No Content on success by default, or 200 if wait=true
    const targetUrl = webhookUrl.includes('?')
      ? `${webhookUrl}&wait=true`
      : `${webhookUrl}?wait=true`;

    const response = await axios.post(targetUrl, payload, {
      headers: {
        'Content-Type': 'application/json',
      },
      validateStatus: () => true,
      timeout: 25000,
    });

    const isSuccess = response.status >= 200 && response.status < 300;

    return {
      success: isSuccess,
      statusCode: response.status,
      output: response.data || { status: 'delivered', code: response.status },
      error: !isSuccess
        ? `Discord Webhook returned HTTP ${response.status}: ${JSON.stringify(response.data)}`
        : undefined,
      durationMs: 0,
    };
  }
}
