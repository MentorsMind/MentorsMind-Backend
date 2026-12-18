/**
 * Mentors Controller
 */

import { Response } from 'express';
import { createHash } from 'crypto';
import { AuthenticatedRequest } from '../middleware/auth.middleware';
import { MentorsService } from '../services/mentors.service';
import { ResponseUtil } from '../utils/response.utils';
import { routeParam } from '../utils/route-params.utils';
import {
  ListMentorsQuery,
  GetMentorSessionsQuery,
  GetMentorEarningsQuery,
} from '../validators/schemas/mentors.schemas';

export const MentorsController = {
  /** POST /mentors */
  async createProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
    const existing = await MentorsService.findById(req.user!.id);
    if (existing) {
      ResponseUtil.conflict(res, 'Mentor profile already exists');
      return;
    }
    const mentor = await MentorsService.createProfile(req.user!.id, req.body);
    if (!mentor) {
      ResponseUtil.notFound(res, 'User not found');
      return;
    }
    ResponseUtil.created(res, mentor, 'Mentor profile created successfully');
  },

  /** GET /mentors/:id */
  async getProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
    const mentor = await MentorsService.findById(routeParam(req.params.id));
    if (!mentor) {
      ResponseUtil.notFound(res, 'Mentor not found');
      return;
    }
    const etag = `"${createHash('sha1').update(JSON.stringify(mentor)).digest('hex')}"`;
    res.setHeader('ETag', etag);
    res.setHeader('Last-Modified', new Date(mentor.updated_at).toUTCString());

    const ifNoneMatch = req.headers['if-none-match'];
    if (ifNoneMatch === etag) {
      res.status(304).end();
      return;
    }

    const ifModifiedSince = req.headers['if-modified-since'];
    if (ifModifiedSince) {
      const modifiedSince = Date.parse(ifModifiedSince);
      const updatedAtSeconds = Math.floor(new Date(mentor.updated_at).getTime() / 1000);
      const modifiedSinceSeconds = Math.floor(modifiedSince / 1000);
      if (!Number.isNaN(modifiedSince) && updatedAtSeconds <= modifiedSinceSeconds) {
        res.status(304).end();
        return;
      }
    }

    ResponseUtil.success(res, mentor, 'Mentor profile retrieved successfully');
  },

  /** PUT /mentors/:id */
  async updateProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
    const updated = await MentorsService.update(routeParam(req.params.id), req.body);
    if (!updated) {
      ResponseUtil.notFound(res, 'Mentor not found');
      return;
    }
    ResponseUtil.success(res, updated, 'Mentor profile updated successfully');
  },

  /** GET /mentors */
  async listMentors(req: AuthenticatedRequest, res: Response): Promise<void> {
    const query = req.query as unknown as ListMentorsQuery;
    const result = await MentorsService.list(query);
    ResponseUtil.success(
      res,
      {
        data: result.mentors,
        next_cursor: result.next_cursor,
        has_more: result.has_more,
        total: result.total,
      },
      'Mentors retrieved successfully',
    );
  },

  /** POST /mentors/:id/availability */
  async setAvailability(req: AuthenticatedRequest, res: Response): Promise<void> {
    const updated = await MentorsService.setAvailability(routeParam(req.params.id), req.body);
    if (!updated) {
      ResponseUtil.notFound(res, 'Mentor not found');
      return;
    }
    ResponseUtil.success(
      res,
      { availability_schedule: updated.availability_schedule, is_available: updated.is_available },
      'Availability updated successfully',
    );
  },

  /** GET /mentors/:id/availability */
  async getAvailability(req: AuthenticatedRequest, res: Response): Promise<void> {
    const availability = await MentorsService.getAvailability(routeParam(req.params.id));
    if (!availability) {
      ResponseUtil.notFound(res, 'Mentor not found');
      return;
    }
    ResponseUtil.success(res, availability, 'Availability retrieved successfully');
  },

  /** PUT /mentors/:id/pricing */
  async updatePricing(req: AuthenticatedRequest, res: Response): Promise<void> {
    const updated = await MentorsService.updatePricing(routeParam(req.params.id), req.body);
    if (!updated) {
      ResponseUtil.notFound(res, 'Mentor not found');
      return;
    }
    ResponseUtil.success(
      res,
      { hourlyRate: updated.hourly_rate },
      'Pricing updated successfully',
    );
  },

  /** GET /mentors/:id/sessions */
  async getSessions(req: AuthenticatedRequest, res: Response): Promise<void> {
    const query = req.query as unknown as GetMentorSessionsQuery;
    const result = await MentorsService.getSessions(routeParam(req.params.id), query);
    ResponseUtil.success(res, {
      data: result.sessions,
      next_cursor: result.next_cursor,
      has_more: result.has_more,
      total: result.total,
    }, 'Sessions retrieved successfully');
  },

  /** GET /mentors/:id/earnings */
  async getEarnings(req: AuthenticatedRequest, res: Response): Promise<void> {
    const query = req.query as unknown as GetMentorEarningsQuery;
    const earnings = await MentorsService.getEarnings(routeParam(req.params.id), query);
    ResponseUtil.success(res, earnings, 'Earnings retrieved successfully');
  },

  /** POST /mentors/:id/verify */
  async submitVerification(req: AuthenticatedRequest, res: Response): Promise<void> {
    const result = await MentorsService.submitVerification(routeParam(req.params.id), req.body);
    ResponseUtil.success(res, result, result.message);
  },
};
