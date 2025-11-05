import { Goal, HistoryData, Speaker, Task } from './types';

const getPastDate = (daysAgo: number): string => {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    return d.toISOString().split('T')[0];
};

const getFutureDate = (daysFromNow: number): string => {
    const d = new Date();
    d.setDate(d.getDate() + daysFromNow);
    return d.toISOString().split('T')[0];
};

export const PLACEHOLDER_HABITS: string[] = [
    "Meditated", 
    "Exercised", 
    "Read", 
    "Worked on a Goal", 
    "Planned Day"
];

export const PLACEHOLDER_GOALS: Goal[] = [
  {
    id: "goal-1-placeholder",
    title: "Launch Personal Website",
    description: "Build and deploy a personal portfolio website to showcase my projects.",
    targetDate: getFutureDate(45),
    relatedHabits: ["Worked on a Goal"],
    milestones: [
      { id: 'm1-1', title: "Choose a domain name", completed: true },
      { id: 'm1-2', title: "Design the wireframes", completed: true },
      { id: 'm1-3', title: "Develop the homepage", completed: false },
      { id: 'm1-4', title: "Create a project gallery", completed: false },
      { id: 'm1-5', title: "Deploy to a hosting service", completed: false },
    ],
    createdAt: new Date(Date.now() - 5 * 86400000).toISOString(),
  },
  {
    id: "goal-2-placeholder",
    title: "Finish reading 'The Alchemist'",
    description: "Read at least one chapter every night before bed.",
    relatedHabits: ["Read"],
    milestones: [
        { id: 'm2-1', title: "Read Part One", completed: true },
        { id: 'm2-2', title: "Read Part Two", completed: true },
        { id: 'm2-3', title: "Write a summary of key takeaways", completed: true },
    ],
    createdAt: new Date(Date.now() - 10 * 86400000).toISOString(),
  },
  {
    id: "goal-3-placeholder",
    title: "Consistent Morning Meditation",
    description: "Meditate for 10 minutes every morning to improve focus and reduce stress.",
    targetDate: getFutureDate(30),
    relatedHabits: ["Meditated", "Planned Day"],
    milestones: [
        { id: 'm3-1', title: "Meditate 5 days in a row", completed: true },
        { id: 'm3-2', title: "Complete a 7-day streak", completed: false },
        { id: 'm3-3', title: "Meditate for 15 minutes straight", completed: false },
        { id: 'm3-4', title: "Complete a 30-day streak", completed: false },
    ],
    createdAt: new Date(Date.now() - 3 * 86400000).toISOString(),
  }
];

export const PLACEHOLDER_TASKS: Task[] = [
  {
    id: "task-1-placeholder",
    title: "Schedule dentist appointment",
    status: 'pending',
    createdAt: new Date(Date.now() - 2 * 86400000).toISOString(),
  },
  {
    id: "task-2-placeholder",
    title: "Prepare presentation slides",
    dueDate: getPastDate(0), // Today
    status: 'pending',
    createdAt: new Date(Date.now() - 1 * 86400000).toISOString(),
  },
  {
    id: "task-3-placeholder",
    title: "Buy groceries for the week",
    dueDate: getPastDate(-2), // 2 days from now
    status: 'pending',
    createdAt: new Date().toISOString(),
  },
  {
    id: "task-4-placeholder",
    title: "Pay electricity bill",
    dueDate: getPastDate(1), // Yesterday
    status: 'completed',
    createdAt: new Date(Date.now() - 3 * 86400000).toISOString(),
  }
];

export const PLACEHOLDER_HISTORY: HistoryData = {
  [getPastDate(1)]: {
    sessions: [
      {
        entries: [
          { speaker: Speaker.User, text: "I had a really productive day. I managed to focus and get a lot of my main tasks done." },
          { speaker: Speaker.AI, text: "That sounds wonderful. What do you think contributed to your productivity today?" },
          { speaker: Speaker.User, text: "I think planning my day last night really helped. I knew exactly what to work on." }
        ],
        summary: {
          mainKeywords: ['Productivity', 'Planning'],
          keywords: ['Focus', 'Tasks', 'Success'],
          fullSummary: "The user had a productive day, attributing their success to planning ahead the previous night. This allowed them to maintain focus and complete their main tasks effectively."
        },
        linkedGoalIds: ["goal-3-placeholder"]
      }
    ],
    habits: ['Meditated', 'Planned Day', 'Worked on a Goal'],
  },
  [getPastDate(2)]: {
    sessions: [
      {
        entries: [
          { speaker: Speaker.User, text: "I felt a bit scattered today and struggled to get started." },
          { speaker: Speaker.AI, text: "It's okay to have days like that. Can you recall a moment when you felt most scattered?" },
          { speaker: Speaker.User, text: "Probably this morning. I skipped my meditation and just jumped into emails, which was overwhelming." }
        ],
        summary: {
          mainKeywords: ['Scattered', 'Overwhelmed', 'Meditation'],
          keywords: ['Morning Routine', 'Emails', 'Struggle'],
          fullSummary: "The user felt scattered and overwhelmed, particularly in the morning. They identified that skipping their meditation routine and diving directly into emails might have been a contributing factor to their difficult start."
        },
        linkedGoalIds: ["goal-3-placeholder"]
      }
    ],
    habits: ['Exercised', 'Read'],
  },
  [getPastDate(4)]: {
    sessions: [
      {
        entries: [
          { speaker: Speaker.User, text: "I finally finished that book I was reading, 'The Alchemist'. It was a great read." },
          { speaker: Speaker.AI, text: "Congratulations on finishing it. What was the most impactful lesson you took away from the book?" }
        ],
        summary: {
          mainKeywords: ['The Alchemist', 'Reading', 'Accomplishment'],
          keywords: ['Book', 'Lesson', 'Impact'],
          fullSummary: "The user expressed a sense of accomplishment after finishing the book 'The Alchemist'. They found it to be a great read and are reflecting on its most impactful lessons."
        },
        linkedGoalIds: ["goal-2-placeholder"]
      }
    ],
    habits: ['Read'],
  }
};