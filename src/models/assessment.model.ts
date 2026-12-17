import pool from "../config/database";

export interface Question {
  id: string;
  text: string;
  options: string[];
  correctAnswer: number;
  points: number;
  /** IRT 1-PL difficulty parameter (β, logit scale). Default 0 = medium. */
  difficulty_parameter: number;
}

export interface Answer {
  questionId: string;
  selectedOption: number;
  isCorrect: boolean;
}

export interface Assessment {
  id: string;
  title: string;
  skill: string;
  difficulty: "beginner" | "intermediate" | "advanced";
  questions: Question[];
  time_limit: number;
  passing_score: number;
  adaptive_enabled: boolean;
  created_by: string;
  created_at: Date;
  updated_at: Date;
}

export interface AssessmentResult {
  id: string;
  user_id: string;
  assessment_id: string;
  score: number;
  passed: boolean;
  answers: Answer[];
  skill_level: number;
  recommendations: string[];
  completed_at: Date;
  /** IRT ability estimate θ at completion (null for non-adaptive). */
  ability_estimate?: number | null;
}

/** Per-question response record stored for IRT model calibration. */
export interface AssessmentResponse {
  id: string;
  user_id: string;
  assessment_id: string;
  question_id: string;
  selected_option: number;
  is_correct: boolean;
  difficulty_parameter: number;
  /** θ estimate after this response (null for non-adaptive). */
  ability_estimate_after: number | null;
  answered_at: Date;
}

const ASSESSMENT_COLUMNS =
  "id, title, skill, difficulty, questions, time_limit, passing_score, adaptive_enabled, created_by, created_at, updated_at";
const ASSESSMENT_RESULT_COLUMNS =
  "id, user_id, assessment_id, score, passed, answers, skill_level, recommendations, completed_at, ability_estimate";
const ASSESSMENT_RESPONSE_COLUMNS =
  "id, user_id, assessment_id, question_id, selected_option, is_correct, difficulty_parameter, ability_estimate_after, answered_at";

export const AssessmentModel = {
  async create(
    data: Omit<Assessment, "id" | "created_at" | "updated_at">,
  ): Promise<Assessment> {
    const { rows } = await pool.query<Assessment>(
      `INSERT INTO assessments (title, skill, difficulty, questions, time_limit, passing_score, adaptive_enabled, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [
        data.title,
        data.skill,
        data.difficulty,
        JSON.stringify(data.questions),
        data.time_limit,
        data.passing_score,
        data.adaptive_enabled,
        data.created_by,
      ],
    );
    return rows[0];
  },

  async findById(id: string): Promise<Assessment | null> {
    const { rows } = await pool.query<Assessment>(
      `SELECT ${ASSESSMENT_COLUMNS} FROM assessments WHERE id=$1`,
      [id],
    );
    return rows[0] ?? null;
  },

  async findAll(skill?: string, difficulty?: string): Promise<Assessment[]> {
    let query = `SELECT ${ASSESSMENT_COLUMNS} FROM assessments WHERE 1=1`;
    const params: string[] = [];
    if (skill) {
      params.push(skill);
      query += ` AND skill=$${params.length}`;
    }
    if (difficulty) {
      params.push(difficulty);
      query += ` AND difficulty=$${params.length}`;
    }
    query += " ORDER BY created_at DESC";
    const { rows } = await pool.query<Assessment>(query, params);
    return rows;
  },

  async saveResult(
    data: Omit<AssessmentResult, "id">,
  ): Promise<AssessmentResult> {
    const { rows } = await pool.query<AssessmentResult>(
      `INSERT INTO assessment_results
         (user_id, assessment_id, score, passed, answers, skill_level, recommendations, completed_at, ability_estimate)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [
        data.user_id,
        data.assessment_id,
        data.score,
        data.passed,
        JSON.stringify(data.answers),
        data.skill_level,
        JSON.stringify(data.recommendations),
        data.completed_at,
        data.ability_estimate ?? null,
      ],
    );
    return rows[0];
  },

  async findResultsByUser(userId: string): Promise<AssessmentResult[]> {
    const { rows } = await pool.query<AssessmentResult>(
      `SELECT ${ASSESSMENT_RESULT_COLUMNS} FROM assessment_results WHERE user_id=$1 ORDER BY completed_at DESC`,
      [userId],
    );
    return rows;
  },

  /** Persist a per-question response for IRT calibration. */
  async saveResponse(
    data: Omit<AssessmentResponse, "id" | "answered_at">,
  ): Promise<AssessmentResponse> {
    const { rows } = await pool.query<AssessmentResponse>(
      `INSERT INTO assessment_responses
         (user_id, assessment_id, question_id, selected_option, is_correct, difficulty_parameter, ability_estimate_after)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [
        data.user_id,
        data.assessment_id,
        data.question_id,
        data.selected_option,
        data.is_correct,
        data.difficulty_parameter,
        data.ability_estimate_after,
      ],
    );
    return rows[0];
  },

  /** Fetch all per-question responses for a user+assessment session. */
  async findResponsesBySession(
    userId: string,
    assessmentId: string,
  ): Promise<AssessmentResponse[]> {
    const { rows } = await pool.query<AssessmentResponse>(
      `SELECT ${ASSESSMENT_RESPONSE_COLUMNS} FROM assessment_responses
       WHERE user_id=$1 AND assessment_id=$2
       ORDER BY answered_at ASC`,
      [userId, assessmentId],
    );
    return rows;
  },
};
