import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../shared/http/async-handler.js';
import { validate } from '../../shared/http/validate.js';
import { widgetService } from './widget.service.js';

/**
 * Public widget intake — NO authentication. This is the endpoint behind the
 * embeddable `/w/:keyId` pitch form that founders fill in on an investor's site.
 * Only the public `keyId` is used here; the widget secret is never required.
 */
export const widgetIntakeRouter = Router();

// GET /api/widget-intake/:keyId — metadata to render the intake form.
widgetIntakeRouter.get(
  '/:keyId',
  asyncHandler(async (req, res) => {
    res.json(await widgetService.getPublicWidget(req.params.keyId));
  }),
);

const SubmitLeadDto = z.object({
  founderName: z.string().trim().min(1).max(200),
  email: z.string().trim().email().max(200),
  company: z.string().trim().max(200).optional(),
  pitch: z.string().trim().min(1).max(5000),
});

// POST /api/widget-intake/:keyId — anonymous founder submits a pitch.
widgetIntakeRouter.post(
  '/:keyId',
  validate(SubmitLeadDto),
  asyncHandler(async (req, res) => {
    res.status(201).json(await widgetService.submitLead(req.params.keyId, req.body));
  }),
);
