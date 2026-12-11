import { AIClientError } from '@redhat-cloud-services/ai-client-common';
import { LightspeedClient } from '@redhat-cloud-services/lightspeed-client';
import { LIGHTSPEED_API_BASE, resolveLightspeedClientBaseUrl } from '~/lightspeed/lightspeedConfig';

export class KonfluxLightspeedClient extends LightspeedClient {
  async renameConversation(id: string, title: string): Promise<void> {
    const response = await fetch(
      `${LIGHTSPEED_API_BASE}/v1/conversations/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ['topic_summary']: title }),
      },
    );
    if (!response.ok) {
      throw new AIClientError(
        response.status,
        response.statusText,
        'Failed to rename conversation',
      );
    }
  }
}

let lightspeedClient: KonfluxLightspeedClient | undefined;

export const getLightspeedClient = (): KonfluxLightspeedClient => {
  if (!lightspeedClient) {
    // Auth is not configured on LightspeedClient. Requests target same-origin
    // `/api/plugins/lightspeed`, so the browser forwards session cookies and the proxy
    // (dev) or cluster ingress (deployed) forwards credentials to Lightspeed.
    lightspeedClient = new KonfluxLightspeedClient({
      baseUrl: resolveLightspeedClientBaseUrl(),
    });
  }

  return lightspeedClient;
};
