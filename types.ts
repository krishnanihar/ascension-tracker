export enum Speaker {
    User = 'USER',
    AI = 'AI',
}

export interface JournalEntry {
    speaker: Speaker;
    text: string;
}

export interface Summary {
    keywords: string[];
    mainKeywords: string[];
    fullSummary: string;
}

export interface Milestone {
    id: string;
    title: string;
    completed: boolean;
}

export interface Goal {
    id: string;
    title: string;
    description: string;
    targetDate?: string; // YYYY-MM-DD
    relatedHabits: string[];
    milestones: Milestone[];
    createdAt: string; // ISO string
}

export interface Task {
    id: string;
    title: string;
    dueDate?: string; // YYYY-MM-DD
    status: 'pending' | 'completed';
    createdAt: string; // ISO string
}

export interface JournalSession {
    entries: JournalEntry[];
    summary: Summary;
    linkedGoalIds?: string[];
}

export type HistoryData = {
  [date: string]: { // Key is YYYY-MM-DD
    sessions: JournalSession[];
    dailySummary?: Summary;
    habits?: string[];
  };
};