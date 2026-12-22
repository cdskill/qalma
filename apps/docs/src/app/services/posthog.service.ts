import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import type { PostHog, PostHogConfig } from 'posthog-js';

@Injectable({ providedIn: 'root' })
export class PosthogService {
  private readonly platformId = inject(PLATFORM_ID);
  private client?: PostHog;

  // Keep the SDK itself out of the initial bundle, not just its initialization.
  readonly posthog = {
    capture: (...args: Parameters<PostHog['capture']>) =>
      this.client?.capture(...args),
  };

  async init(apiKey: string, options: Partial<PostHogConfig>): Promise<void> {
    if (!isPlatformBrowser(this.platformId) || this.client) return;
    try {
      const { default: posthog } = await import('posthog-js');
      posthog.init(apiKey, options);
      this.client = posthog;
    } catch {
      // Analytics may be blocked. The editor must still be usable.
    }
  }
}
