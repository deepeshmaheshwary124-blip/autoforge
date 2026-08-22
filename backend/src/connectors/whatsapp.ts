import axios from 'axios';
import { ConnectorExecutionInput, ConnectorExecutionOutput } from '../engine/types';
import { BaseConnector } from './base';

export class WhatsAppConnector extends BaseConnector {
  public readonly type = 'whatsapp';
  public readonly name = 'WhatsApp Business Cloud API (Meta)';

  protected async handleExecution(
    input: ConnectorExecutionInput
  ): Promise<ConnectorExecutionOutput> {
    const creds = input.credentials || {};
    const apiToken =
      (creds.apiToken as string) ||
      (creds.accessToken as string) ||
      process.env.WHATSAPP_API_TOKEN;
    const phoneNumberId =
      (creds.phoneNumberId as string) ||
      (input.resolvedInputs.phoneNumberId as string) ||
      process.env.WHATSAPP_PHONE_NUMBER_ID;

    if (!apiToken) {
      throw new Error('WhatsApp connector requires a valid Meta Cloud API token');
    }
    if (!phoneNumberId) {
      throw new Error('WhatsApp connector requires a valid "phoneNumberId"');
    }

    const { recipientPhone, messageType, text, templateName, templateLanguage, templateComponents } =
      input.resolvedInputs;

    if (!recipientPhone) {
      throw new Error('WhatsApp connector requires "recipientPhone" (E.164 format)');
    }

    let payload: Record<string, unknown>;

    if (messageType === 'template' || templateName) {
      payload = {
        messaging_product: 'whatsapp',
        to: String(recipientPhone).replace(/[^0-9]/g, ''),
        type: 'template',
        template: {
          name: String(templateName),
          language: {
            code: String(templateLanguage || 'en_US'),
          },
          components: templateComponents || [],
        },
      };
    } else {
      if (!text) {
        throw new Error('WhatsApp text message requires "text" content');
      }
      payload = {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: String(recipientPhone).replace(/[^0-9]/g, ''),
        type: 'text',
        text: {
          preview_url: false,
          body: String(text),
        },
      };
    }

    const url = `https://graph.facebook.com/v20.0/${phoneNumberId}/messages`;

    const response = await axios.post(url, payload, {
      headers: {
        Authorization: `Bearer ${apiToken}`,
        'Content-Type': 'application/json',
      },
      validateStatus: () => true,
      timeout: 25000,
    });

    const isSuccess = response.status >= 200 && response.status < 300;

    return {
      success: isSuccess,
      statusCode: response.status,
      output: response.data || {},
      error: !isSuccess
        ? `Meta WhatsApp API returned HTTP ${response.status}: ${JSON.stringify(response.data)}`
        : undefined,
      durationMs: 0,
    };
  }
}
