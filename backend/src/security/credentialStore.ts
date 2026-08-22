import { Credential, CredentialProvider, Prisma } from '@prisma/client';
import axios from 'axios';
import { prisma } from '../config/prisma';
import { decryptJsonObject, encryptData, EncryptedPayload } from './crypto';

export interface DecryptedCredentialData {
  id: string;
  name: string;
  provider: CredentialProvider;
  data: Record<string, unknown>;
  expiresAt?: Date | null;
  metadata?: Record<string, unknown> | null;
}

const PRE_FLIGHT_REFRESH_THRESHOLD_MS = 5 * 60 * 1000; // 5 minutes in milliseconds

export class CredentialStore {
  /**
   * Retrieves and decrypts a credential, automatically triggering a pre-flight
   * token refresh if the credential is an expiring OAuth token within 5 minutes of expiry.
   */
  public static async getDecryptedCredential(
    workspaceId: string,
    credentialId: string
  ): Promise<DecryptedCredentialData> {
    const credential = await prisma.credential.findFirst({
      where: {
        id: credentialId,
        workspaceId,
      },
    });

    if (!credential) {
      throw new Error(`Credential "${credentialId}" not found in workspace "${workspaceId}"`);
    }

    let activeCredential = credential;

    // PROACTIVE EXPIRATION WATCHDOG:
    // If expiresAt is set and will expire within 5 minutes, trigger pre-flight token refresh
    if (activeCredential.expiresAt) {
      const timeToExpiry = activeCredential.expiresAt.getTime() - Date.now();
      if (timeToExpiry < PRE_FLIGHT_REFRESH_THRESHOLD_MS && activeCredential.refreshTokenCiphertext) {
        try {
          activeCredential = await this.refreshToken(activeCredential);
        } catch (refreshErr) {
          console.error(
            `[Watchdog] Token refresh failed for credential "${credentialId}":`,
            (refreshErr as Error).message
          );
          // If refresh fails and token is already expired, throw error
          if (timeToExpiry <= 0) {
            throw new Error(
              `Credential token expired and automatic refresh failed: ${(refreshErr as Error).message}`
            );
          }
        }
      }
    }

    // Decrypt main ciphertext
    const decryptedData = decryptJsonObject<Record<string, unknown>>({
      ciphertext: activeCredential.ciphertext,
      iv: activeCredential.iv,
      authTag: activeCredential.authTag,
    });

    return {
      id: activeCredential.id,
      name: activeCredential.name,
      provider: activeCredential.provider,
      data: decryptedData,
      expiresAt: activeCredential.expiresAt,
      metadata: (activeCredential.metadata as Record<string, unknown>) || null,
    };
  }

  /**
   * Encrypts and saves or updates a credential.
   */
  public static async saveCredential(params: {
    workspaceId: string;
    name: string;
    provider: CredentialProvider;
    data: Record<string, unknown>;
    refreshToken?: string;
    expiresInSeconds?: number;
    metadata?: Record<string, unknown>;
  }): Promise<Credential> {
    const { workspaceId, name, provider, data, refreshToken, expiresInSeconds, metadata } = params;

    const encryptedMain = encryptData(data);

    let refreshTokenPayload: EncryptedPayload | undefined;
    if (refreshToken) {
      refreshTokenPayload = encryptData(refreshToken);
    }

    const expiresAt = expiresInSeconds
      ? new Date(Date.now() + expiresInSeconds * 1000)
      : undefined;

    return prisma.credential.upsert({
      where: {
        workspaceId_name: {
          workspaceId,
          name,
        },
      },
      update: {
        provider,
        ciphertext: encryptedMain.ciphertext,
        iv: encryptedMain.iv,
        authTag: encryptedMain.authTag,
        expiresAt,
        refreshTokenCiphertext: refreshTokenPayload?.ciphertext,
        refreshTokenIv: refreshTokenPayload?.iv,
        refreshTokenAuthTag: refreshTokenPayload?.authTag,
        metadata: (metadata as unknown as Prisma.InputJsonValue) || undefined,
      },
      create: {
        workspaceId,
        name,
        provider,
        ciphertext: encryptedMain.ciphertext,
        iv: encryptedMain.iv,
        authTag: encryptedMain.authTag,
        expiresAt,
        refreshTokenCiphertext: refreshTokenPayload?.ciphertext,
        refreshTokenIv: refreshTokenPayload?.iv,
        refreshTokenAuthTag: refreshTokenPayload?.authTag,
        metadata: (metadata as unknown as Prisma.InputJsonValue) || undefined,
      },
    });
  }

  /**
   * Internal OAuth token refresh handler.
   */
  private static async refreshToken(credential: Credential): Promise<Credential> {
    if (!credential.refreshTokenCiphertext || !credential.refreshTokenIv || !credential.refreshTokenAuthTag) {
      throw new Error('No refresh token available for credential refresh');
    }

    const refreshToken = decryptJsonObject<string | { refreshToken: string }>({
      ciphertext: credential.refreshTokenCiphertext,
      iv: credential.refreshTokenIv,
      authTag: credential.refreshTokenAuthTag,
    });

    const tokenString = typeof refreshToken === 'string' ? refreshToken : refreshToken.refreshToken;

    if (credential.provider === CredentialProvider.GMAIL) {
      // Refresh Google OAuth2 token
      const existingData = decryptJsonObject<Record<string, unknown>>({
        ciphertext: credential.ciphertext,
        iv: credential.iv,
        authTag: credential.authTag,
      });

      const clientId = (existingData.clientId as string) || (credential.metadata as Record<string, unknown>)?.clientId;
      const clientSecret = (existingData.clientSecret as string) || (credential.metadata as Record<string, unknown>)?.clientSecret;

      if (!clientId || !clientSecret) {
        throw new Error('Missing Google OAuth client credentials for token refresh');
      }

      const response = await axios.post(
        'https://oauth2.googleapis.com/token',
        new URLSearchParams({
          client_id: clientId as string,
          client_secret: clientSecret as string,
          refresh_token: tokenString,
          grant_type: 'refresh_token',
        }).toString(),
        {
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          timeout: 10000,
        }
      );

      if (response.status !== 200 || !response.data?.access_token) {
        throw new Error(`Google token refresh returned HTTP ${response.status}: ${JSON.stringify(response.data)}`);
      }

      const newAccessToken = response.data.access_token;
      const expiresIn = response.data.expires_in || 3600; // default 1 hour
      const newExpiresAt = new Date(Date.now() + expiresIn * 1000);

      const updatedPayload = {
        ...existingData,
        accessToken: newAccessToken,
      };

      const encryptedNew = encryptData(updatedPayload);

      return prisma.credential.update({
        where: { id: credential.id },
        data: {
          ciphertext: encryptedNew.ciphertext,
          iv: encryptedNew.iv,
          authTag: encryptedNew.authTag,
          expiresAt: newExpiresAt,
        },
      });
    }

    throw new Error(`Token refresh not implemented for provider: ${credential.provider}`);
  }
}
