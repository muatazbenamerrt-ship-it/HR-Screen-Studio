export interface JobProfile {
  id: string;
  title: string;
  yearsOfExperience: number;
  domain: string;
  location: string;
  description: string;
  skills: string[];
  experience: string[];
  education: string[];
  fullText: string;
  isCustom?: boolean;
}

export interface MatchDetail {
  category: string;
  expected: string[];
  actual: string[];
  status: "matched" | "partially_matched" | "missing";
  notes: string;
}

export interface Weakness {
  id: string;
  title: string;
  description: string;
  impact: string;
  recommendation: string;
}

export interface ScreeningResult {
  score: number;
  candidateName?: string;
  summary: string;
  strengths: string[];
  matchDetails: MatchDetail[];
  weaknesses: Weakness[];
}

export interface LearningResource {
  title: string;
  type: string;
  link: string;
}

export interface InterviewQuestion {
  question: string;
  idealAnswer: string;
}

export interface DirectFeedbackResult {
  explanation: string;
  actionPlan: string[];
  resources: LearningResource[];
  practiceQuestions: InterviewQuestion[];
}
