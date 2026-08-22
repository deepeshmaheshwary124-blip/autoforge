import { google } from 'googleapis';
import { ConnectorExecutionInput, ConnectorExecutionOutput } from '../engine/types';
import { BaseConnector } from './base';

export class GmailConnector extends BaseConnector {
  public readonly type = 'gmail';
  public readonly name = 'Gmail API Connector';

  protected async handleExecution(
    input: ConnectorExecutionInput
  ): Promise<ConnectorExecutionOutput> {
    const creds = input.credentials;
    if (!creds || !creds.accessToken) {
      throw new Error('Gmail connector requires an authenticated OAuth credential with accessToken');
    }

    const { to, subject, body, cc, bcc } = input.resolvedInputs;

    if (!to || !subject || !body) {
      throw new Error('Gmail connector requires "to", "subject", and "body" fields');
    }

    // Configure OAuth2 client with valid refreshed access token
    const oauth2Client = new google.auth.OAuth2(
      (creds.clientId as string) || undefined,
      (creds.clientSecret as string) || undefined
    );
    oauth2Client.setCredentials({
      access_token: creds.accessToken as string,
    });

    const gmail = google.gmail({ version: 'v1', auth: oauth2Client });

    // Build standard RFC 2822 email payload
    const utf8Subject = `=?utf-8?B?${Buffer.from(String(subject)).toString('base64')}?=`;
    const messageParts = [
      `To: ${String(to)}`,
      cc ? `Cc: ${String(cc)}` : '',
      bcc ? `Bcc: ${String(bcc)}` : '',
      `Subject: ${utf8Subject}`,
      'MIME-Version: 1.0',
      'Content-Type: text/html; charset=utf-8',
      'Content-Transfer-Encoding: 7bit',
      '',
      String(body),
    ].filter((line) => line !== '');

    const message = messageParts.join('\r\n');
    const encodedMessage = Buffer.from(message)
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');

    const response = await gmail.users.messages.send({
      userId: 'me',
      requestBody: {
        raw: encodedMessage,
      },
    });

    const statusCode = response.status || 200;
    const isSuccess = statusCode >= 200 && statusCode < 300;

    return {
      success: isSuccess,
      statusCode,
      output: {
        id: response.data.id,
        threadId: response.data.threadId,
        labelIds: response.data.labelIds,
      },
      error: !isSuccess ? `Gmail API returned HTTP ${statusCode}` : undefined,
      durationMs: 0,
    };
  }
}
