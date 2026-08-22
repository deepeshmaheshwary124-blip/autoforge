import { BaseConnector } from './base';
import { DiscordConnector } from './discord';
import { GmailConnector } from './gmail';
import { LLMConnector } from './llm';
import { WebhookConnector } from './webhook';
import { WhatsAppConnector } from './whatsapp';

export class ConnectorRegistry {
  private static connectors = new Map<string, BaseConnector>();

  static {
    // Register the 5 launch-ready production channels strictly
    this.register(new WebhookConnector());
    this.register(new GmailConnector());
    this.register(new WhatsAppConnector());
    this.register(new DiscordConnector());
    this.register(new LLMConnector());
  }

  public static register(connector: BaseConnector): void {
    this.connectors.set(connector.type, connector);
  }

  public static get(type: string): BaseConnector {
    const connector = this.connectors.get(type);
    if (!connector) {
      throw new Error(
        `Unsupported connector type: "${type}". AutoForge strictly executes the 5 core launch channels: [webhook_trigger, gmail, whatsapp, discord, llm].`
      );
    }
    return connector;
  }

  public static has(type: string): boolean {
    return this.connectors.has(type);
  }

  public static getRegisteredTypes(): string[] {
    return Array.from(this.connectors.keys());
  }
}
