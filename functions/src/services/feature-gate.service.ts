/**
 * Feature Gate Service - enforces feature flags
 */

import { PlanFeatures } from '../types';
import { PlanService } from './plan.service';
import { ValidationError } from '../utils/errors';
import { Logger } from '../utils/logger';

export class FeatureGateService {
  private planService: PlanService;
  private logger: Logger;

  constructor() {
    this.planService = new PlanService();
    this.logger = new Logger();
  }

  /**
   * Require feature to be enabled
   * 
   * @throws ValidationError if feature is disabled
   */
  async requireFeature(tenantId: string, featureFlagName: string): Promise<void> {
    const features = await this.planService.getEffectiveFeatures(tenantId);
    const enabled = features[featureFlagName];

    if (!enabled) {
      this.logger.warn('Feature gate blocked', {
        tenantId,
        featureFlagName,
      });

      throw new ValidationError(
        `Feature ${featureFlagName} is not enabled for your plan. Please upgrade to enable this feature.`,
        'FEATURE_DISABLED',
        403
      );
    }
  }

  /**
   * Check if feature is enabled
   */
  async isFeatureEnabled(tenantId: string, featureFlagName: string): Promise<boolean> {
    const features = await this.planService.getEffectiveFeatures(tenantId);
    return features[featureFlagName] === true;
  }
}

