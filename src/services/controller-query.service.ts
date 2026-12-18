import pool from "../config/database";

/** Database reads/writes shared by thin HTTP controllers. */
export const ControllerQueryService = {
  query<T = any>(query: string, values: unknown[] = []) {
    return pool.query<T>(query, values);
  },
  async execute<T = any>(query: string, values: unknown[] = []) {
    return pool.query<T>(query, values);
  },
  async userMfaContact(userId: string) {
    const { rows } = await pool.query(
      "SELECT email, mfa_phone FROM users WHERE id = $1",
      [userId],
    );
    return rows[0];
  },

  async userMfaLoginData(userId: string) {
    const { rows } = await pool.query(
      "SELECT mfa_method, role, email, user_tier FROM users WHERE id = $1",
      [userId],
    );
    return rows[0];
  },

  async bookingParticipants(bookingId: string) {
    const { rows } = await pool.query(
      "SELECT id, status, mentor_id, mentee_id FROM bookings WHERE id = $1",
      [bookingId],
    );
    return rows[0];
  },

  async bookingParticipantIds(bookingId: string) {
    const { rows } = await pool.query(
      "SELECT mentor_id, mentee_id FROM bookings WHERE id = $1",
      [bookingId],
    );
    return rows[0];
  },
};
