/**
 * Membership Service - business logic for user-tenant relationships
 * Manages role assignments and access control
 */

import { Membership, AddMemberInput, TenantRole } from '../types';
import { AppwriteMembershipRepository } from '../repositories/membership.repository';
import { UsageService } from './usage.service';
import { TenantContext } from '../types';
import { ConflictError, ForbiddenError, NotFoundError } from '../utils/errors';
import { Logger } from '../utils/logger';

export class MembershipService {
  private membershipRepo: AppwriteMembershipRepository;
  private usageService: UsageService;
  private logger: Logger;

  constructor() {
    this.membershipRepo = new AppwriteMembershipRepository();
    this.usageService = new UsageService();
    this.logger = new Logger();
  }

  /**
   * Add a member to a tenant
   * 
   * Business rules:
   * - Only owners can add members
   * - Cannot add duplicate memberships
   * - Cannot add owner role (only one owner per tenant)
   * 
   * @throws ForbiddenError if user is not owner
   * @throws ConflictError if membership already exists
   */
  async addMember(input: AddMemberInput, context: TenantContext): Promise<Membership> {
    this.logger.info('Adding member to tenant', {
      tenantId: input.tenantId,
      userId: context.userId,
      targetUserId: input.userId,
      role: input.role,
    });

    // Validate context has access to this tenant
    if (context.tenantId !== input.tenantId && !context.isPlatformAdmin) {
      throw new ForbiddenError('Cannot add members to tenant outside your context');
    }

    // Only owners can add members (unless platform admin)
    if (context.role !== 'owner' && !context.isPlatformAdmin) {
      throw new ForbiddenError('Only owners can add members to a tenant');
    }

    // Business rule: Cannot add owner role (only one owner per tenant)
    if (input.role === 'owner') {
      throw new ForbiddenError('Cannot add owner role. Tenant can only have one owner.');
    }

    // Enforce plan limit: maxStaff
    const currentMembers = await this.membershipRepo.getByTenantId(input.tenantId);
    const currentStaffCount = currentMembers.filter((m) => m.role === 'staff').length;
    
    // Import enforcement helper
    const { enforcePlanLimit } = await import('../middleware/enforcement');
    await enforcePlanLimit(input.tenantId, 'maxStaff', currentStaffCount, 1);

    // Check if membership already exists
    const existing = await this.membershipRepo.getByTenantAndUser(
      input.tenantId,
      input.userId
    );
    if (existing) {
      if (existing.status === 'active') {
        throw new ConflictError('User is already a member of this tenant');
      }
      // If inactive, reactivate with new role
      await this.membershipRepo.updateRole(input.tenantId, input.userId, input.role);
      return existing;
    }

    // Create new membership
    const membership = await this.membershipRepo.create({
      tenantId: input.tenantId,
      userId: input.userId,
      role: input.role,
    });

    this.logger.info('Member added successfully', {
      tenantId: input.tenantId,
      userId: input.userId,
      role: input.role,
    });

    return membership;
  }

  /**
   * Get user's role in a tenant
   */
  async getUserRole(tenantId: string, userId: string): Promise<TenantRole | null> {
    const membership = await this.membershipRepo.getByTenantAndUser(tenantId, userId);
    return membership ? membership.role : null;
  }

  /**
   * Get all members for a tenant
   * Only owners can list members
   */
  async getTenantMembers(tenantId: string, context: TenantContext): Promise<Membership[]> {
    // Validate context has access to this tenant
    if (context.tenantId !== tenantId && !context.isPlatformAdmin) {
      throw new ForbiddenError('Cannot access members outside your tenant');
    }

    // Only owners can list members (unless platform admin)
    if (context.role !== 'owner' && !context.isPlatformAdmin) {
      throw new ForbiddenError('Only owners can list tenant members');
    }

    return await this.membershipRepo.getByTenantId(tenantId);
  }

  /**
   * Remove member from tenant (deactivate membership)
   * Only owners can remove members
   */
  async removeMember(tenantId: string, targetUserId: string, context: TenantContext): Promise<void> {
    // Validate context has access to this tenant
    if (context.tenantId !== tenantId && !context.isPlatformAdmin) {
      throw new ForbiddenError('Cannot remove members from tenant outside your context');
    }

    // Only owners can remove members (unless platform admin)
    if (context.role !== 'owner' && !context.isPlatformAdmin) {
      throw new ForbiddenError('Only owners can remove members from a tenant');
    }

    // Cannot remove yourself
    if (context.userId === targetUserId && !context.isPlatformAdmin) {
      throw new ForbiddenError('Cannot remove yourself from tenant');
    }

    const membership = await this.membershipRepo.getByTenantAndUser(tenantId, targetUserId);
    if (!membership) {
      throw new NotFoundError('Membership not found');
    }

    await this.membershipRepo.deactivate(tenantId, targetUserId);

    this.logger.info('Member removed from tenant', {
      tenantId,
      targetUserId,
      removedBy: context.userId,
    });
  }

  /**
   * Update member role
   * Only owners can update roles
   */
  async updateMemberRole(
    tenantId: string,
    targetUserId: string,
    newRole: TenantRole,
    context: TenantContext
  ): Promise<Membership> {
    // Validate context has access to this tenant
    if (context.tenantId !== tenantId && !context.isPlatformAdmin) {
      throw new ForbiddenError('Cannot update members outside your tenant');
    }

    // Only owners can update roles (unless platform admin)
    if (context.role !== 'owner' && !context.isPlatformAdmin) {
      throw new ForbiddenError('Only owners can update member roles');
    }

    // Cannot change owner role
    if (newRole === 'owner') {
      throw new ForbiddenError('Cannot assign owner role. Tenant can only have one owner.');
    }

    return await this.membershipRepo.updateRole(tenantId, targetUserId, newRole);
  }
}

