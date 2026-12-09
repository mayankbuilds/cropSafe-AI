import type { Request, Response } from 'express';
import { HTTP_STATUS } from '../domain/constants.js';
import { AcknowledgeRequestSchema } from '../domain/schema.js';

export interface CardRecord {
  auditHash: string;
  requiresRiskAck: boolean;
}

/** Record user acknowledgement of a critical Action Card risk gate. */
export function handleAcknowledge(
  req: Request,
  res: Response,
  cardRegistry: Map<string, CardRecord>,
): void {
  const parsed = AcknowledgeRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res
      .status(HTTP_STATUS.BAD_REQUEST)
      .json({ error: 'validation_error', issues: parsed.error.issues });
    return;
  }
  const record = cardRegistry.get(parsed.data.actionCardId);
  if (record && record.auditHash !== parsed.data.auditHash) {
    res.status(HTTP_STATUS.NOT_FOUND).json({ error: 'action_card_not_found' });
    return;
  }
  res.json({
    acknowledged: true,
    actionCardId: parsed.data.actionCardId,
    auditHash: parsed.data.auditHash,
    acknowledgedAt: new Date().toISOString(),
  });
}

function parseDispatchFields(rawBody: unknown) {
  const body = (rawBody ?? {}) as Record<string, unknown>;
  return {
    actionCardId: typeof body.actionCardId === 'string' ? body.actionCardId : '',
    auditHash: typeof body.auditHash === 'string' ? body.auditHash : undefined,
    requiresRiskAck: Boolean(body.requiresRiskAck),
    acknowledgeRisk: body.acknowledgeRisk === true,
  };
}

/** Verify risk-gate acknowledgement before dispatching a verified Action Card. */
export function handleDispatch(
  req: Request,
  res: Response,
  cardRegistry: Map<string, CardRecord>,
): void {
  const fields = parseDispatchFields(req.body);
  if (!fields.actionCardId) {
    res.status(HTTP_STATUS.BAD_REQUEST).json({ error: 'missing_action_card_id' });
    return;
  }
  const record = cardRegistry.get(fields.actionCardId);
  const resolvedHash = record ? record.auditHash : fields.auditHash;
  if (!resolvedHash) {
    res.status(HTTP_STATUS.NOT_FOUND).json({ error: 'action_card_not_found' });
    return;
  }
  const needsAck = record ? record.requiresRiskAck : fields.requiresRiskAck;
  if (needsAck && !fields.acknowledgeRisk) {
    res.status(HTTP_STATUS.UNPROCESSABLE_ENTITY).json({
      error: 'risk_acknowledgement_required',
      message: 'Critical weather or chemical hazard detected. Confirm safety warning first.',
    });
    return;
  }
  res.json({ dispatched: true, actionCardId: fields.actionCardId, auditHash: resolvedHash });
}
