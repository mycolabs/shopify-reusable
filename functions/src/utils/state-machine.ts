/**
 * Order State Machine
 * Defines valid state transitions and who can initiate them
 */

import { OrderStatus, OrderEventType } from '../types';
import { ValidationError } from './errors';

export type TransitionActor = 'customer' | 'staff' | 'system';

export interface StateTransition {
  from: OrderStatus | null; // null means initial state
  to: OrderStatus;
  actor: TransitionActor;
  eventType: OrderEventType;
}

/**
 * Valid state transitions
 * Format: from -> to (actor)
 */
const VALID_TRANSITIONS: StateTransition[] = [
  // Initial creation
  { from: null, to: 'created', actor: 'system', eventType: 'order_created' },
  
  // Payment flow (customer-initiated)
  { from: 'created', to: 'pending_payment', actor: 'customer', eventType: 'status_changed' },
  { from: 'pending_payment', to: 'paid', actor: 'system', eventType: 'payment_status_changed' },
  { from: 'pending_payment', to: 'cancelled', actor: 'customer', eventType: 'status_changed' },
  
  // Confirmation (system or staff)
  { from: 'paid', to: 'confirmed', actor: 'system', eventType: 'status_changed' },
  
  // Fulfillment (staff-initiated)
  { from: 'confirmed', to: 'fulfilled', actor: 'staff', eventType: 'fulfillment_status_changed' },
  { from: 'confirmed', to: 'partial', actor: 'staff', eventType: 'fulfillment_status_changed' },
  
  // Cancellation (customer or staff)
  { from: 'created', to: 'cancelled', actor: 'customer', eventType: 'status_changed' },
  { from: 'pending_payment', to: 'cancelled', actor: 'customer', eventType: 'status_changed' },
  { from: 'paid', to: 'cancelled', actor: 'staff', eventType: 'status_changed' },
  
  // Refund flow (staff-initiated)
  { from: 'paid', to: 'refund_pending', actor: 'staff', eventType: 'refund_initiated' },
  { from: 'refund_pending', to: 'refunded', actor: 'system', eventType: 'refund_completed' },
];

export class OrderStateMachine {
  /**
   * Validate state transition
   * 
   * @throws ValidationError if transition is invalid
   */
  static validateTransition(
    from: OrderStatus,
    to: OrderStatus,
    actor: TransitionActor
  ): void {
    const transition = VALID_TRANSITIONS.find(
      (t) => t.from === from && t.to === to && t.actor === actor
    );

    if (!transition) {
      throw new ValidationError(
        `Invalid state transition from ${from} to ${to} for actor ${actor}`
      );
    }
  }

  /**
   * Get valid next states for current state and actor
   */
  static getValidNextStates(
    currentState: OrderStatus,
    actor: TransitionActor
  ): OrderStatus[] {
    return VALID_TRANSITIONS
      .filter((t) => t.from === currentState && t.actor === actor)
      .map((t) => t.to);
  }

  /**
   * Get event type for transition
   */
  static getEventType(
    from: OrderStatus,
    to: OrderStatus,
    actor: TransitionActor
  ): OrderEventType {
    const transition = VALID_TRANSITIONS.find(
      (t) => t.from === from && t.to === to && t.actor === actor
    );

    if (!transition) {
      throw new ValidationError(`Invalid transition from ${from} to ${to}`);
    }

    return transition.eventType;
  }

  /**
   * Check if actor can perform transition
   */
  static canTransition(
    from: OrderStatus,
    to: OrderStatus,
    actor: TransitionActor
  ): boolean {
    return VALID_TRANSITIONS.some(
      (t) => t.from === from && t.to === to && t.actor === actor
    );
  }
}

