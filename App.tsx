

import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality, Blob, Type, Chat } from '@google/genai';
import { type JournalEntry, Speaker, type HistoryData, Summary, JournalSession, Goal, Task, Milestone } from './types';
import { SYSTEM_INSTRUCTION } from './constants';
import { decode, encode, decodeAudioData } from './utils/audio';
import { MicrophoneIcon, SparklesIcon, CalendarDaysIcon, CheckIcon, BookOpenIcon, SearchIcon, BellIcon, PlusIcon, TrophyIcon, TrashIcon, ClipboardCheckIcon, ListBulletIcon, StopIcon, DotsHorizontalIcon, ChevronDownIcon, ChevronUpIcon, ChevronLeftIcon, ChevronRightIcon, PencilIcon } from './components/Icon';
import { PLACEHOLDER_GOALS, PLACEHOLDER_HISTORY, PLACEHOLDER_HABITS, PLACEHOLDER_TASKS } from './placeholder-data';

// Fix: Define a type alias for the view states to avoid circular type reference.
type ViewType = 'journal' | 'history' | 'goals' | 'habits' | 'tasks';

const getYYYYMMDD = (d: Date): string => d.toISOString().split('T')[0];

const Card: React.FC<{children: React.ReactNode, className?: string}> = ({children, className}) => (
    <div className={`bg-white/40 backdrop-blur-lg rounded-2xl border border-white/30 shadow-lg ${className}`}>
        {children}
    </div>
);

interface TaskItemProps {
  task: Task;
  onToggleStatus: (taskId: string) => void;
  onDelete: (taskId: string) => void;
}

const TaskItem: React.FC<TaskItemProps> = ({ task, onToggleStatus, onDelete }) => {
    const todayStr = getYYYYMMDD(new Date());
    return (
        <Card className="p-3">
            <div className="flex items-center">
                <label className="flex items-center flex-grow cursor-pointer">
                    <div className={`w-5 h-5 rounded-full border-2 ${task.status === 'completed' ? 'bg-purple-500 border-purple-500' : 'bg-white/50 border-slate-300'} flex items-center justify-center mr-3 flex-shrink-0 transition-colors`}>
                        {task.status === 'completed' && <CheckIcon className="w-3 h-3 text-white"/>}
                    </div>
                    <input type="checkbox" checked={task.status === 'completed'} onChange={() => onToggleStatus(task.id)} className="hidden" />
                    <div className={task.status === 'completed' ? 'opacity-50' : ''}>
                        <p className={`text-sm ${task.status === 'completed' ? 'line-through text-slate-500' : 'text-slate-800'}`}>{task.title}</p>
                        {task.dueDate && <p className={`text-xs mt-0.5 ${new Date(task.dueDate + 'T00:00:00') < new Date(todayStr) && task.status === 'pending' ? 'text-red-600' : 'text-slate-500'}`}>{new Date(task.dueDate + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</p>}
                    </div>
                </label>
                <button onClick={() => onDelete(task.id)} className="ml-4 w-8 h-8 flex items-center justify-center rounded-lg text-slate-500 hover:bg-red-400/20 hover:text-red-700 flex-shrink-0" title="Delete task">
                    <TrashIcon className="w-4 h-4"/>
                </button>
            </div>
        </Card>
    );
};

interface TaskSectionProps {
  title: string;
  tasks: Task[];
  onToggleStatus: (taskId: string) => void;
  onDelete: (taskId: string) => void;
}
const TaskSection: React.FC<TaskSectionProps> = ({ title, tasks, onToggleStatus, onDelete }) => {
    if (tasks.length === 0) return null;
    return (
        <div>
            <h3 className="text-lg font-bold text-slate-800 mb-4">{title}</h3>
            <div className="space-y-3">
                {tasks.map(task => <TaskItem key={task.id} task={task} onToggleStatus={onToggleStatus} onDelete={onDelete} />)}
            </div>
        </div>
    )
};

const App: React.FC = () => {
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);
  const [isSessionActive, setIsSessionActive] = useState<boolean>(false);
  const [isSummarizing, setIsSummarizing] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string>('Click the microphone to begin your nightly check-in.');
  const [view, setView] = useState<ViewType>('journal');
  const [history, setHistory] = useState<HistoryData>({});
  const [goals, setGoals] = useState<Goal[]>([]);
  const [habits, setHabits] = useState<string[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [todaysCompletedHabits, setTodaysCompletedHabits] = useState<string[]>([]);
  
  const [currentInput, setCurrentInput] = useState<string>('');
  const [currentOutput, setCurrentOutput] = useState<string>('');

  const [textInput, setTextInput] = useState<string>('');
  const [isThinking, setIsThinking] = useState<boolean>(false);

  const aiRef = useRef<GoogleGenAI | null>(null);
  const sessionPromiseRef = useRef<Promise<any> | null>(null);
  const inputAudioContextRef = useRef<AudioContext | null>(null);
  const outputAudioContextRef = useRef<AudioContext | null>(null);
  const inputNodeRef = useRef<GainNode | null>(null);
  const outputNodeRef = useRef<GainNode | null>(null);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextStartTimeRef = useRef<number>(0);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const scriptProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const chatRef = useRef<Chat | null>(null);
  const journalEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      aiRef.current = new GoogleGenAI({ apiKey: process.env.API_KEY as string });
      chatRef.current = aiRef.current.chats.create({
          model: 'gemini-2.5-flash',
          config: { systemInstruction: SYSTEM_INSTRUCTION }
      });
    } catch (error) {
        console.error("Failed to initialize GoogleGenAI:", error);
        setStatusMessage("Error: Could not initialize AI. Please check your API key.");
    }

    const savedHistoryStr = localStorage.getItem('ascension-history');
    const savedHistory = savedHistoryStr ? JSON.parse(savedHistoryStr) : PLACEHOLDER_HISTORY;
    setHistory(savedHistory);
    
    const todayStr = getYYYYMMDD(new Date());
    if (savedHistory[todayStr] && savedHistory[todayStr].habits) {
        setTodaysCompletedHabits(savedHistory[todayStr].habits);
    }

    const savedGoals = localStorage.getItem('ascension-goals');
    if (savedGoals) setGoals(JSON.parse(savedGoals)); else setGoals(PLACEHOLDER_GOALS);
    
    const savedHabits = localStorage.getItem('ascension-habits');
    if (savedHabits) setHabits(JSON.parse(savedHabits)); else setHabits(PLACEHOLDER_HABITS);

    const savedTasks = localStorage.getItem('ascension-tasks');
    if (savedTasks) setTasks(JSON.parse(savedTasks)); else setTasks(PLACEHOLDER_TASKS);
  }, []);

  useEffect(() => { localStorage.setItem('ascension-history', JSON.stringify(history)); }, [history]);
  useEffect(() => { localStorage.setItem('ascension-goals', JSON.stringify(goals)); }, [goals]);
  useEffect(() => { localStorage.setItem('ascension-habits', JSON.stringify(habits)); }, [habits]);
  useEffect(() => { localStorage.setItem('ascension-tasks', JSON.stringify(tasks)); }, [tasks]);

  useEffect(() => {
    journalEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [journalEntries, isThinking]);

  const sortedTasks = useMemo(() => {
    const todayStr = getYYYYMMDD(new Date());
    const overdue: Task[] = []; const today: Task[] = []; const upcoming: Task[] = []; const completed: Task[] = [];

    [...tasks].sort((a,b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()).forEach(task => {
        if (task.status === 'completed') completed.push(task);
        else if (task.dueDate && task.dueDate < todayStr) overdue.push(task);
        else if (task.dueDate === todayStr) today.push(task);
        else upcoming.push(task);
    });
    return { overdue, today, upcoming, completed: completed.reverse() };
  }, [tasks]);

  const sortedGoals = useMemo(() => {
    const inProgress: Goal[] = [];
    const completed: Goal[] = [];

    goals.forEach(goal => {
        const totalMilestones = goal.milestones.length;
        const completedMilestones = goal.milestones.filter(m => m.completed).length;
        if (totalMilestones > 0 && completedMilestones === totalMilestones) {
            completed.push(goal);
        } else {
            inProgress.push(goal);
        }
    });
    return { inProgress, completed };
  }, [goals]);


  const handleToggleTaskStatus = useCallback((taskId: string) => {
    setTasks(prevTasks => prevTasks.map(task => task.id === taskId ? { ...task, status: task.status === 'pending' ? 'completed' : 'pending' } : task));
  }, []);

  const handleDeleteTask = useCallback((taskId: string) => { setTasks(prevTasks => prevTasks.filter(task => task.id !== taskId)); }, []);
  
  const handleAddTask = useCallback((title: string, dueDate?: string) => {
    if (!title.trim()) return;
    const newTask: Task = { id: `task-${Date.now()}`, title: title.trim(), status: 'pending', createdAt: new Date().toISOString(), dueDate };
    setTasks(prevTasks => [newTask, ...prevTasks]);
  }, []);
  
  const handleAddHabit = useCallback((habitTitle: string) => {
    if (!habitTitle.trim() || habits.includes(habitTitle.trim())) return;
    setHabits(prev => [...prev, habitTitle.trim()]);
  }, [habits]);

  const handleDeleteHabit = useCallback((habitToDelete: string) => {
    setHabits(prev => prev.filter(h => h !== habitToDelete));
    
    const todayStr = getYYYYMMDD(new Date());
    const newCompletedHabits = todaysCompletedHabits.filter(h => h !== habitToDelete);
    setTodaysCompletedHabits(newCompletedHabits);

    setHistory(prevHistory => {
        const newHistory = { ...prevHistory };
        if (newHistory[todayStr] && newHistory[todayStr].habits) {
            newHistory[todayStr].habits = newCompletedHabits;
        }
        return newHistory;
    });
  }, [todaysCompletedHabits]);

  const handleToggleHabit = useCallback((habitToToggle: string) => {
    const todayStr = getYYYYMMDD(new Date());
    
    const newCompletedHabits = todaysCompletedHabits.includes(habitToToggle)
        ? todaysCompletedHabits.filter(h => h !== habitToToggle)
        : [...todaysCompletedHabits, habitToToggle];
    setTodaysCompletedHabits(newCompletedHabits);

    setHistory(prevHistory => {
        const newHistory = { ...prevHistory };
        const todayData = newHistory[todayStr] || { sessions: [] };
        newHistory[todayStr] = { ...todayData, habits: newCompletedHabits };
        return newHistory;
    });
  }, [todaysCompletedHabits]);

  // --- Goal Management Callbacks ---
  const handleAddGoal = useCallback((goal: Omit<Goal, 'id' | 'createdAt'>) => {
    const newGoal: Goal = {
        ...goal,
        id: `goal-${Date.now()}`,
        createdAt: new Date().toISOString(),
    };
    setGoals(prev => [newGoal, ...prev]);
  }, []);

  const handleDeleteGoal = useCallback((goalId: string) => {
    setGoals(prev => prev.filter(g => g.id !== goalId));
  }, []);

  const handleToggleMilestone = useCallback((goalId: string, milestoneId: string) => {
    setGoals(prev => prev.map(g => {
        if (g.id === goalId) {
            return {
                ...g,
                milestones: g.milestones.map(m => 
                    m.id === milestoneId ? { ...m, completed: !m.completed } : m
                )
            };
        }
        return g;
    }));
  }, []);
  
  const handleAddMilestone = useCallback((goalId: string, milestoneTitle: string) => {
    if (!milestoneTitle.trim()) return;
    const newMilestone: Milestone = {
        id: `m-${Date.now()}`,
        title: milestoneTitle.trim(),
        completed: false
    };
    setGoals(prev => prev.map(g => 
        g.id === goalId ? { ...g, milestones: [...g.milestones, newMilestone] } : g
    ));
  }, []);

  const handleDeleteMilestone = useCallback((goalId: string, milestoneId: string) => {
    setGoals(prev => prev.map(g => 
        g.id === goalId ? { ...g, milestones: g.milestones.filter(m => m.id !== milestoneId) } : g
    ));
  }, []);


  const startSession = useCallback(async () => {
    if (!aiRef.current) return;
    setJournalEntries([]); setCurrentInput(''); setCurrentOutput(''); setIsSessionActive(true); setStatusMessage('Listening... Speak your thoughts.');
    try {
      inputAudioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
      outputAudioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      inputNodeRef.current = inputAudioContextRef.current.createGain();
      outputNodeRef.current = outputAudioContextRef.current.createGain();
      nextStartTimeRef.current = 0; sourcesRef.current.clear();
      mediaStreamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true });

      sessionPromiseRef.current = aiRef.current.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-09-2025',
        config: { responseModalities: [Modality.AUDIO], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } } }, systemInstruction: SYSTEM_INSTRUCTION, inputAudioTranscription: {}, outputAudioTranscription: {} },
        callbacks: {
          onopen: () => {
            const source = inputAudioContextRef.current!.createMediaStreamSource(mediaStreamRef.current!);
            const scriptProcessor = inputAudioContextRef.current!.createScriptProcessor(4096, 1, 1);
            scriptProcessorRef.current = scriptProcessor;
            scriptProcessor.onaudioprocess = (audioProcessingEvent) => {
              const inputData = audioProcessingEvent.inputBuffer.getChannelData(0);
              const pcmBlob: Blob = { data: encode(new Uint8Array(new Int16Array(inputData.map(f => f * 32768)).buffer)), mimeType: 'audio/pcm;rate=16000' };
              sessionPromiseRef.current?.then((session) => session.sendRealtimeInput({ media: pcmBlob }));
            };
            source.connect(scriptProcessor); scriptProcessor.connect(inputAudioContextRef.current!.destination);
          },
          onmessage: async (message: LiveServerMessage) => {
            let tempInput = ''; let tempOutput = '';
            if (message.serverContent?.inputTranscription) { tempInput = message.serverContent.inputTranscription.text; setCurrentInput(prev => prev + tempInput); }
            if (message.serverContent?.outputTranscription) { tempOutput = message.serverContent.outputTranscription.text; setCurrentOutput(prev => prev + tempOutput); }
            if (message.serverContent?.turnComplete) {
              setJournalEntries(prev => [...prev, { speaker: Speaker.User, text: currentInput + tempInput }, { speaker: Speaker.AI, text: currentOutput + tempOutput }]);
              setCurrentInput(''); setCurrentOutput('');
            }
            const base64Audio = message.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
            if (base64Audio) {
              nextStartTimeRef.current = Math.max(nextStartTimeRef.current, outputAudioContextRef.current!.currentTime);
              const audioBuffer = await decodeAudioData(decode(base64Audio), outputAudioContextRef.current!, 24000, 1);
              const source = outputAudioContextRef.current!.createBufferSource();
              source.buffer = audioBuffer; source.connect(outputNodeRef.current!); outputNodeRef.current!.connect(outputAudioContextRef.current!.destination);
              source.addEventListener('ended', () => { sourcesRef.current.delete(source); });
              source.start(nextStartTimeRef.current); nextStartTimeRef.current += audioBuffer.duration; sourcesRef.current.add(source);
            }
            if (message.serverContent?.interrupted) {
                for (const source of sourcesRef.current.values()) { source.stop(); sourcesRef.current.delete(source); }
                nextStartTimeRef.current = 0;
            }
          },
          onerror: (e: ErrorEvent) => { console.error('Session error:', e); setStatusMessage('An error occurred. Please try again.'); stopSession(); },
          onclose: () => { console.log('Session closed'); },
        },
      });
    } catch (error) { console.error('Failed to start session:', error); setStatusMessage('Could not start microphone. Please check permissions.'); setIsSessionActive(false); }
  }, [currentInput, currentOutput]);

  const stopSession = useCallback(() => {
    setIsSessionActive(false); setIsSummarizing(true); setStatusMessage('Session complete. Generating summary...');
    mediaStreamRef.current?.getTracks().forEach(track => track.stop());
    scriptProcessorRef.current?.disconnect(); inputAudioContextRef.current?.close(); outputAudioContextRef.current?.close();
    sessionPromiseRef.current?.then(session => session.close());
    if (journalEntries.length > 0) { summarizeSession(journalEntries); } else { setIsSummarizing(false); setStatusMessage('No entries recorded. Click the mic to start.'); }
  }, [journalEntries]);

  const summarizeSession = useCallback(async (entries: JournalEntry[]) => {
      if (!aiRef.current) return;
      const fullTranscript = entries.map(e => `${e.speaker}: ${e.text}`).join('\n\n');
      const prompt = `Based on the following journal transcript, provide a JSON summary: { "mainKeywords": ["theme1", "theme2"], "keywords": ["keyword1", "keyword2"], "fullSummary": "A 2-3 sentence summary." }\n\nTranscript:\n${fullTranscript}`;
      try {
          const response = await aiRef.current.models.generateContent({ model: 'gemini-2.5-flash', contents: prompt, config: { responseMimeType: 'application/json' } });
          const summaryData: Summary = JSON.parse(response.text);
          const today = getYYYYMMDD(new Date());
          const newSession: JournalSession = { entries, summary: summaryData };
          setHistory(prevHistory => {
              const todayHistory = prevHistory[today] || { sessions: [], habits: [] };
              return { ...prevHistory, [today]: { ...todayHistory, sessions: [...todayHistory.sessions, newSession] } };
          });
          setJournalEntries([]); setStatusMessage('Summary complete. Your session has been saved.');
      } catch (error) { console.error("Summarization error:", error); setStatusMessage('Could not summarize the session.'); } finally { setIsSummarizing(false); }
  }, []);

  const handleTextInputSubmit = useCallback(async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!textInput.trim() || !chatRef.current) return;
    const userEntry: JournalEntry = { speaker: Speaker.User, text: textInput };
    setJournalEntries(prev => [...prev, userEntry]); setTextInput(''); setIsThinking(true);
    try {
        const response = await chatRef.current.sendMessage({ message: textInput });
        const aiEntry: JournalEntry = { speaker: Speaker.AI, text: response.text };
        setJournalEntries(prev => [...prev, aiEntry]);
    } catch (error) {
        console.error("Text chat error:", error);
        setJournalEntries(prev => [...prev, { speaker: Speaker.AI, text: "Sorry, I encountered an error. Please try again." }]);
    } finally { setIsThinking(false); }
  }, [textInput]);

  const NavItem: React.FC<{ icon: React.ElementType, label: string, currentView: ViewType, targetView: ViewType, setView: (view: ViewType) => void }> = ({ icon: Icon, label, currentView, targetView, setView }) => (
    <li>
        <button onClick={() => setView(targetView)} className={`flex items-center w-full p-3 rounded-lg text-sm transition-colors ${currentView === targetView ? 'bg-white/50 text-purple-800 font-semibold' : 'text-slate-700 hover:bg-white/30'}`}>
            <Icon className="w-5 h-5 mr-3"/>{label}
        </button>
    </li>
  );

  const Header = () => (
    <header className="flex-shrink-0 p-6 flex items-center justify-between">
      <h1 className="text-2xl font-bold text-slate-800 capitalize">{view}</h1>
      <div className="flex items-center space-x-4">
        <button className="w-10 h-10 flex items-center justify-center text-slate-600 hover:text-slate-900"><SearchIcon className="w-5 h-5"/></button>
        <button className="w-10 h-10 flex items-center justify-center text-slate-600 hover:text-slate-900"><BellIcon className="w-5 h-5"/></button>
        <img className="w-10 h-10 rounded-full border-2 border-white" src="https://i.pravatar.cc/150?u=a042581f4e29026704d" alt="User avatar" />
      </div>
    </header>
  );

  const NewTaskForm = ({ onAddTask }: { onAddTask: (title: string, dueDate?: string) => void }) => {
    const [title, setTitle] = useState('');
    const [dueDate, setDueDate] = useState('');
    const handleSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      onAddTask(title, dueDate);
      setTitle('');
      setDueDate('');
    };
    return (
      <Card className="p-4 mb-8">
        <form onSubmit={handleSubmit} className="flex items-center gap-4">
          <input type="text" value={title} onChange={e => setTitle(e.target.value)} placeholder="Add a new task..." className="flex-grow bg-transparent border-b border-slate-400/50 focus:border-purple-500 focus:outline-none text-slate-800 placeholder-slate-500 py-2"/>
          <input type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} className="bg-transparent text-slate-600 border-b border-slate-400/50 focus:border-purple-500 focus:outline-none"/>
          <button type="submit" className="bg-purple-600 text-white rounded-lg p-2 hover:bg-purple-700 transition-colors shadow-md disabled:opacity-50" disabled={!title.trim()}><PlusIcon className="w-5 h-5"/></button>
        </form>
      </Card>
    );
  };
  
  const JournalView = () => (
    <div className="h-full flex flex-col">
        <div className="flex-grow overflow-y-auto pr-4 -mr-4 space-y-4">
          {journalEntries.length === 0 && !isThinking ? (
            <div className="text-center py-10">
              <SparklesIcon className="w-12 h-12 mx-auto text-purple-400" />
              <h2 className="mt-4 text-xl font-semibold text-slate-700">Welcome to your Journal</h2>
              <p className="mt-1 text-slate-500">{statusMessage}</p>
            </div>
          ) : (
            journalEntries.map((entry, index) => (
              <div key={index} className={`flex ${entry.speaker === Speaker.User ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[80%] p-4 rounded-2xl ${entry.speaker === Speaker.User ? 'bg-purple-500 text-white' : 'bg-white/60 text-slate-800'}`}>
                  {entry.text}
                </div>
              </div>
            ))
          )}
          {isThinking && (
            <div className="flex justify-start">
              <div className="max-w-[80%] p-4 rounded-2xl bg-white/60 text-slate-800">
                <DotsHorizontalIcon className="w-6 h-6 animate-pulse text-slate-500" />
              </div>
            </div>
          )}
          <div ref={journalEndRef} />
        </div>
        <div className="flex-shrink-0 pt-6">
            <div className="relative">
                <form onSubmit={handleTextInputSubmit}>
                    <input type="text" value={textInput} onChange={(e) => setTextInput(e.target.value)} placeholder="Or type your message..." className="w-full bg-white/50 backdrop-blur-md border border-white/30 rounded-full py-3 pl-6 pr-20 text-slate-800 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-purple-400" />
                </form>
                <button onClick={isSessionActive ? stopSession : startSession} className={`absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full flex items-center justify-center transition-colors ${isSessionActive ? 'bg-red-500 hover:bg-red-600' : 'bg-purple-600 hover:bg-purple-700'} text-white shadow-lg`}>
                    {isSessionActive ? <StopIcon className="w-5 h-5"/> : <MicrophoneIcon className="w-5 h-5"/>}
                </button>
            </div>
        </div>
    </div>
  );

  const TasksView = () => (
    <div>
        <NewTaskForm onAddTask={handleAddTask} />
        <div className="space-y-8">
            <TaskSection title="Overdue" tasks={sortedTasks.overdue} onToggleStatus={handleToggleTaskStatus} onDelete={handleDeleteTask} />
            <TaskSection title="Today" tasks={sortedTasks.today} onToggleStatus={handleToggleTaskStatus} onDelete={handleDeleteTask} />
            <TaskSection title="Upcoming" tasks={sortedTasks.upcoming} onToggleStatus={handleToggleTaskStatus} onDelete={handleDeleteTask} />
            <TaskSection title="Completed" tasks={sortedTasks.completed} onToggleStatus={handleToggleTaskStatus} onDelete={handleDeleteTask} />
        </div>
    </div>
  );

  const HabitsView = () => {
    const [newHabit, setNewHabit] = useState('');

    const handleAddSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        handleAddHabit(newHabit);
        setNewHabit('');
    }
    
    return (
        <div>
            <h3 className="text-lg font-bold text-slate-800 mb-4">Today's Checklist</h3>
            <Card className="p-4 mb-8">
                {habits.length > 0 ? (
                    <div className="space-y-2">
                        {habits.map(habit => {
                            const isCompleted = todaysCompletedHabits.includes(habit);
                            return (
                                <button key={habit} onClick={() => handleToggleHabit(habit)} className="w-full flex items-center text-left p-3 rounded-lg hover:bg-white/50 transition-colors cursor-pointer">
                                    <div className={`w-5 h-5 rounded-full border-2 ${isCompleted ? 'bg-green-500 border-green-500' : 'bg-white/50 border-slate-300'} flex items-center justify-center mr-4 flex-shrink-0 transition-colors`}>
                                        {isCompleted && <CheckIcon className="w-3 h-3 text-white" />}
                                    </div>
                                    <span className={`text-sm ${isCompleted ? 'line-through text-slate-500' : 'text-slate-800'}`}>
                                        {habit}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                ) : (
                    <p className="text-slate-500 text-center py-4">Add some habits below to get started.</p>
                )}
            </Card>

            <h3 className="text-lg font-bold text-slate-800 mb-4">Manage Habits</h3>
            <Card className="p-4">
                <form onSubmit={handleAddSubmit} className="flex items-center gap-4 mb-4">
                     <input type="text" value={newHabit} onChange={e => setNewHabit(e.target.value)} placeholder="Add a new habit..." className="flex-grow bg-transparent border-b border-slate-400/50 focus:border-purple-500 focus:outline-none text-slate-800 placeholder-slate-500 py-2"/>
                     <button type="submit" className="bg-purple-600 text-white rounded-lg p-2 hover:bg-purple-700 transition-colors shadow-md disabled:opacity-50" disabled={!newHabit.trim()}>
                        <PlusIcon className="w-5 h-5"/>
                    </button>
                </form>
                <div className="space-y-2">
                    {habits.map(habit => (
                        <div key={habit} className="flex items-center justify-between p-2 rounded-md hover:bg-white/30">
                            <span className="text-slate-700">{habit}</span>
                             <button onClick={() => handleDeleteHabit(habit)} className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-500 hover:bg-red-400/20 hover:text-red-700 flex-shrink-0" title="Delete habit">
                                <TrashIcon className="w-4 h-4"/>
                            </button>
                        </div>
                    ))}
                </div>
            </Card>
        </div>
    );
  }
  
  const HistoryView = ({ historyData }: { historyData: HistoryData }) => {
    const [viewType, setViewType] = useState<'list' | 'calendar'>('list');
    const [currentDate, setCurrentDate] = useState(new Date());
    const [selectedDate, setSelectedDate] = useState<string | null>(() => {
        const todayStr = getYYYYMMDD(new Date());
        return historyData[todayStr] ? todayStr : null;
    });

    const sortedDates = useMemo(() => {
        return Object.keys(historyData).sort((a, b) => new Date(b).getTime() - new Date(a).getTime());
    }, [historyData]);

    const formatDateHeader = (dateStr: string) => {
        const today = new Date();
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        const date = new Date(dateStr + 'T00:00:00');
        if (date.toDateString() === today.toDateString()) return 'Today';
        if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
        return date.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    };

    const changeMonth = (offset: number) => {
        setCurrentDate(prevDate => {
            const newDate = new Date(prevDate);
            newDate.setMonth(newDate.getMonth() + offset);
            return newDate;
        });
    };

    const calendarGrid = useMemo(() => {
        const year = currentDate.getFullYear();
        const month = currentDate.getMonth();
        const firstDay = new Date(year, month, 1).getDay();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const grid: (Date | null)[] = [];
        for (let i = 0; i < firstDay; i++) { grid.push(null); }
        for (let i = 1; i <= daysInMonth; i++) { grid.push(new Date(year, month, i)); }
        return grid;
    }, [currentDate]);

    const SessionCard: React.FC<{ session: JournalSession; sessionIndex: number }> = ({ session, sessionIndex }) => {
        const [isExpanded, setIsExpanded] = useState(false);
        return (
            <Card className="p-5 mb-4">
                <div className="flex justify-between items-start">
                    <div>
                        <h4 className="font-bold text-slate-800">Session {sessionIndex + 1}</h4>
                        <p className="mt-2 text-sm text-slate-600">{session.summary.fullSummary}</p>
                    </div>
                    <button onClick={() => setIsExpanded(!isExpanded)} className="text-purple-600 hover:text-purple-800 text-sm font-semibold flex items-center ml-4 flex-shrink-0">
                        {isExpanded ? 'Hide' : 'Show'} Transcript
                        {isExpanded ? <ChevronUpIcon className="w-4 h-4 ml-1" /> : <ChevronDownIcon className="w-4 h-4 ml-1" />}
                    </button>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                    {session.summary.mainKeywords.map(kw => (<span key={kw} className="inline-block bg-purple-200 text-purple-800 text-xs font-semibold px-2.5 py-1 rounded-full">{kw}</span>))}
                    {session.summary.keywords.map(kw => (<span key={kw} className="inline-block bg-indigo-100 text-indigo-800 text-xs font-medium px-2.5 py-1 rounded-full">{kw}</span>))}
                </div>
                {isExpanded && (
                    <div className="mt-4 pt-4 border-t border-slate-400/30 space-y-3">
                        {session.entries.map((entry, index) => (
                            <div key={index} className={`flex text-sm ${entry.speaker === Speaker.User ? 'justify-end' : 'justify-start'}`}>
                                <div className={`max-w-[85%] py-2 px-4 rounded-xl ${entry.speaker === Speaker.User ? 'bg-purple-500 text-white' : 'bg-white/80 text-slate-800'}`}>
                                    {entry.text}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </Card>
        );
    };

    if (sortedDates.length === 0) {
        return (
             <div className="flex items-center justify-center h-full">
                <Card className="p-10 text-center">
                    <CalendarDaysIcon className="w-12 h-12 mx-auto text-purple-400" />
                    <h2 className="mt-4 text-2xl font-bold text-slate-700">No History Yet</h2>
                    <p className="mt-2 text-slate-500">Complete a journal session to see it appear here.</p>
                </Card>
            </div>
        );
    }

    return (
        <div>
            <div className="flex justify-end mb-6">
                <div className="bg-white/40 backdrop-blur-lg rounded-lg p-1 flex items-center border border-white/30 shadow-md">
                    <button onClick={() => setViewType('list')} className={`px-3 py-1 text-sm font-semibold rounded-md transition-colors ${viewType === 'list' ? 'bg-white/80 text-purple-700 shadow-sm' : 'text-slate-600 hover:text-slate-800'}`}>List</button>
                    <button onClick={() => setViewType('calendar')} className={`px-3 py-1 text-sm font-semibold rounded-md transition-colors ${viewType === 'calendar' ? 'bg-white/80 text-purple-700 shadow-sm' : 'text-slate-600 hover:text-slate-800'}`}>Calendar</button>
                </div>
            </div>

            {viewType === 'list' ? (
                <div className="space-y-8">
                    {sortedDates.map(date => {
                        const dayData = historyData[date];
                        return (
                            <div key={date}>
                                <h3 className="text-xl font-bold text-slate-700 mb-4 sticky top-0 bg-indigo-50/80 backdrop-blur-sm py-2 -my-2 z-10">{formatDateHeader(date)}</h3>
                                {dayData.habits && dayData.habits.length > 0 && (
                                    <Card className="p-4 mb-4">
                                        <h4 className="text-sm font-semibold text-slate-600 mb-2">Completed Habits:</h4>
                                        <div className="flex flex-wrap gap-2">{dayData.habits.map(habit => (<div key={habit} className="flex items-center bg-green-100 text-green-800 text-xs font-medium px-2 py-1 rounded-md"><CheckIcon className="w-3 h-3 mr-1.5" />{habit}</div>))}</div>
                                    </Card>
                                )}
                                {dayData.sessions.map((session, index) => (<SessionCard key={index} session={session} sessionIndex={index} />))}
                            </div>
                        )
                    })}
                </div>
            ) : (
                <div className="flex gap-6">
                    <div className="w-2/3">
                        <Card className="p-4">
                            <div className="flex items-center justify-between mb-4">
                                <button onClick={() => changeMonth(-1)} className="p-2 rounded-full hover:bg-white/50"><ChevronLeftIcon className="w-5 h-5 text-slate-600"/></button>
                                <h3 className="font-bold text-lg text-slate-800">{currentDate.toLocaleString('default', { month: 'long', year: 'numeric' })}</h3>
                                <button onClick={() => changeMonth(1)} className="p-2 rounded-full hover:bg-white/50"><ChevronRightIcon className="w-5 h-5 text-slate-600"/></button>
                            </div>
                            <div className="grid grid-cols-7 gap-1 text-center text-sm">
                                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (<div key={day} className="font-semibold text-slate-500 pb-2">{day}</div>))}
                                {calendarGrid.map((date, index) => {
                                    if (!date) return <div key={`empty-${index}`} />;
                                    const dateStr = getYYYYMMDD(date);
                                    const hasEntry = historyData[dateStr];
                                    const isSelected = dateStr === selectedDate;
                                    const isToday = dateStr === getYYYYMMDD(new Date());
                                    return (
                                        <div key={dateStr} className="relative">
                                            <button onClick={() => setSelectedDate(dateStr)} className={`w-10 h-10 rounded-full transition-colors flex items-center justify-center mx-auto ${isSelected ? 'bg-purple-600 text-white font-bold' : ''} ${!isSelected && isToday ? 'bg-indigo-200 text-indigo-800' : ''} ${!isSelected && !isToday ? 'hover:bg-white/60 text-slate-700' : ''}`}>
                                                {date.getDate()}
                                            </button>
                                            {hasEntry && (<div className={`absolute bottom-1.5 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-white' : 'bg-purple-400'}`}></div>)}
                                        </div>
                                    );
                                })}
                            </div>
                        </Card>
                    </div>
                    <div className="w-1/3">
                        {selectedDate && historyData[selectedDate] ? (
                            <div>
                                <h3 className="text-xl font-bold text-slate-700 mb-4">{formatDateHeader(selectedDate)}</h3>
                                {historyData[selectedDate].habits && historyData[selectedDate].habits.length > 0 && (
                                    <Card className="p-4 mb-4">
                                        <h4 className="text-sm font-semibold text-slate-600 mb-2">Completed Habits:</h4>
                                        <div className="flex flex-wrap gap-2">{historyData[selectedDate].habits.map(habit => (<div key={habit} className="flex items-center bg-green-100 text-green-800 text-xs font-medium px-2 py-1 rounded-md"><CheckIcon className="w-3 h-3 mr-1.5" />{habit}</div>))}</div>
                                    </Card>
                                )}
                                {historyData[selectedDate].sessions.map((session, index) => (<SessionCard key={index} session={session} sessionIndex={index} />))}
                            </div>
                        ) : (
                            <Card className="p-10 text-center h-full flex flex-col justify-center">
                                <CalendarDaysIcon className="w-12 h-12 mx-auto text-purple-400" />
                                <h2 className="mt-4 text-xl font-bold text-slate-700">{selectedDate ? 'No Entries' : 'Select a Date'}</h2>
                                <p className="mt-2 text-slate-500">{selectedDate ? `There's no journal history for ${new Date(selectedDate + 'T00:00:00').toLocaleDateString()}.` : 'Click a day on the calendar to view its entries.'}</p>
                            </Card>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
  };
  
  const GoalsView = () => {
    const NewGoalForm = () => {
        const [title, setTitle] = useState('');
        const [description, setDescription] = useState('');
        const [targetDate, setTargetDate] = useState('');
        const [selectedHabits, setSelectedHabits] = useState<string[]>([]);
        
        const handleHabitToggle = (habit: string) => {
            setSelectedHabits(prev => prev.includes(habit) ? prev.filter(h => h !== habit) : [...prev, habit]);
        };

        const handleSubmit = (e: React.FormEvent) => {
            e.preventDefault();
            if (!title.trim()) return;
            handleAddGoal({ title, description, targetDate, relatedHabits: selectedHabits, milestones: [] });
            setTitle(''); setDescription(''); setTargetDate(''); setSelectedHabits([]);
        };

        return (
            <Card className="p-6 mb-8">
                <h3 className="text-lg font-bold text-slate-800 mb-4">Create a New Goal</h3>
                <form onSubmit={handleSubmit} className="space-y-4">
                    <input type="text" value={title} onChange={e => setTitle(e.target.value)} placeholder="Goal Title" className="w-full bg-transparent border-b border-slate-400/50 focus:border-purple-500 focus:outline-none text-slate-800 placeholder-slate-500 py-2"/>
                    <textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="Description (optional)" rows={2} className="w-full bg-transparent border-b border-slate-400/50 focus:border-purple-500 focus:outline-none text-slate-800 placeholder-slate-500 py-2"/>
                    <input type="date" value={targetDate} onChange={e => setTargetDate(e.target.value)} className="w-full bg-transparent text-slate-600 border-b border-slate-400/50 focus:border-purple-500 focus:outline-none py-2"/>
                    <div>
                        <p className="text-sm font-semibold text-slate-600 mb-2">Link Related Habits:</p>
                        <div className="flex flex-wrap gap-2">
                            {habits.map(habit => (
                                <button type="button" key={habit} onClick={() => handleHabitToggle(habit)} className={`px-3 py-1.5 text-xs font-medium rounded-full border transition-colors ${selectedHabits.includes(habit) ? 'bg-purple-500 border-purple-500 text-white' : 'bg-white/50 border-slate-300 text-slate-700 hover:bg-white/80'}`}>
                                    {habit}
                                </button>
                            ))}
                        </div>
                    </div>
                    <button type="submit" className="bg-purple-600 text-white rounded-lg px-5 py-2.5 hover:bg-purple-700 transition-colors shadow-md disabled:opacity-50 w-full" disabled={!title.trim()}>
                        Add Goal
                    </button>
                </form>
            </Card>
        );
    };

    // Fix: Use React.FC to correctly type the component and allow the 'key' prop.
    const GoalCard: React.FC<{ goal: Goal }> = ({ goal }) => {
        const [newMilestone, setNewMilestone] = useState('');
        const completedMilestones = goal.milestones.filter(m => m.completed).length;
        const totalMilestones = goal.milestones.length;
        const progress = totalMilestones > 0 ? Math.round((completedMilestones / totalMilestones) * 100) : 0;
        const radius = 52;
        const circumference = 2 * Math.PI * radius;
        const offset = circumference - (progress / 100) * circumference;

        const daysRemaining = useMemo(() => {
            if (!goal.targetDate) return null;
            const target = new Date(goal.targetDate + 'T00:00:00');
            const today = new Date();
            today.setHours(0,0,0,0);
            if (target < today) return <span className="text-red-600">Overdue</span>;
            const diffTime = target.getTime() - today.getTime();
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
            return <span className="text-slate-500">{diffDays} days left</span>;
        }, [goal.targetDate]);

        const handleAddMilestoneSubmit = (e: React.FormEvent) => {
            e.preventDefault();
            handleAddMilestone(goal.id, newMilestone);
            setNewMilestone('');
        };
        
        return (
            <Card className="p-5">
                <div className="flex justify-between items-start">
                    <h4 className="font-bold text-slate-800 text-lg mb-2">{goal.title}</h4>
                    <button onClick={() => handleDeleteGoal(goal.id)} className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-500 hover:bg-red-400/20 hover:text-red-700 flex-shrink-0" title="Delete goal">
                        <TrashIcon className="w-4 h-4"/>
                    </button>
                </div>

                <div className="flex gap-6 my-4">
                    <div className="relative w-32 h-32 flex-shrink-0">
                        <svg className="w-full h-full" viewBox="0 0 120 120">
                            <circle cx="60" cy="60" r={radius} fill="none" strokeWidth="12" className="stroke-slate-200/70" />
                            <circle cx="60" cy="60" r={radius} fill="none" strokeWidth="12" className="stroke-purple-500"
                                    strokeDasharray={circumference} strokeDashoffset={offset}
                                    transform="rotate(-90 60 60)" style={{ transition: 'stroke-dashoffset 0.5s ease-out' }} strokeLinecap="round" />
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center">
                            <span className="text-3xl font-bold text-slate-800">{progress}%</span>
                            <span className="text-xs text-slate-500">{completedMilestones}/{totalMilestones}</span>
                        </div>
                    </div>
                    <div className="flex-grow">
                        <p className="text-sm text-slate-600 mb-3">{goal.description}</p>
                        {goal.targetDate && <p className="text-sm font-semibold mb-3">{daysRemaining}</p>}
                        {goal.relatedHabits.length > 0 && 
                            <div className="flex flex-wrap gap-1.5">
                                {goal.relatedHabits.map(h => <span key={h} className="bg-indigo-100 text-indigo-800 text-xs font-medium px-2 py-1 rounded-md">{h}</span>)}
                            </div>
                        }
                    </div>
                </div>

                <div>
                    <h5 className="font-semibold text-slate-700 mb-2">Milestones</h5>
                    <div className="space-y-2">
                        {goal.milestones.map(milestone => (
                            <div key={milestone.id} className="flex items-center group">
                                <label className="flex items-center flex-grow cursor-pointer">
                                    <div className={`w-4 h-4 rounded-full border-2 ${milestone.completed ? 'bg-purple-500 border-purple-500' : 'bg-white/50 border-slate-300'} flex items-center justify-center mr-3 flex-shrink-0 transition-colors`}>
                                        {milestone.completed && <CheckIcon className="w-2.5 h-2.5 text-white"/>}
                                    </div>
                                    <input type="checkbox" checked={milestone.completed} onChange={() => handleToggleMilestone(goal.id, milestone.id)} className="hidden" />
                                    <span className={`text-sm ${milestone.completed ? 'line-through text-slate-500' : 'text-slate-700'}`}>{milestone.title}</span>
                                </label>
                                <button onClick={() => handleDeleteMilestone(goal.id, milestone.id)} className="ml-2 w-6 h-6 flex items-center justify-center rounded-md text-slate-400 hover:bg-red-400/20 hover:text-red-600 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                                    <TrashIcon className="w-3.5 h-3.5"/>
                                </button>
                            </div>
                        ))}
                    </div>
                    <form onSubmit={handleAddMilestoneSubmit} className="mt-3 flex items-center gap-2">
                        <input type="text" value={newMilestone} onChange={e => setNewMilestone(e.target.value)} placeholder="Add a milestone..." className="flex-grow bg-transparent border-b border-slate-400/30 focus:border-purple-500 focus:outline-none text-sm text-slate-800 placeholder-slate-500 py-1"/>
                        <button type="submit" disabled={!newMilestone.trim()} className="text-purple-600 hover:text-purple-800 disabled:opacity-50"><PlusIcon className="w-4 h-4"/></button>
                    </form>
                </div>
            </Card>
        );
    }
    
    return (
        <div className="space-y-8">
            <NewGoalForm />

            <div>
                <h3 className="text-lg font-bold text-slate-800 mb-4">In Progress</h3>
                {sortedGoals.inProgress.length > 0 ? (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        {sortedGoals.inProgress.map(goal => <GoalCard key={goal.id} goal={goal} />)}
                    </div>
                ) : <p className="text-slate-500">No active goals. Create one above to get started!</p>}
            </div>

             <div>
                <h3 className="text-lg font-bold text-slate-800 mb-4">Completed</h3>
                 {sortedGoals.completed.length > 0 ? (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 opacity-60">
                        {sortedGoals.completed.map(goal => <GoalCard key={goal.id} goal={goal} />)}
                    </div>
                ) : <p className="text-slate-500">No completed goals yet. Keep going!</p>}
            </div>
        </div>
    );
  };

  return (
    <div className="bg-indigo-50 min-h-screen font-sans text-slate-800 relative overflow-hidden flex">
      <div className="fixed top-0 left-0 w-full h-full -z-10 overflow-hidden">
          <div className="absolute -top-1/2 -left-1/3 w-[80vw] h-[80vw] bg-purple-200 rounded-full opacity-25 blur-3xl animate-pulse delay-1000"></div>
          <div className="absolute -bottom-1/2 -right-1/3 w-[80vw] h-[80vw] bg-indigo-200 rounded-full opacity-25 blur-3xl animate-pulse"></div>
          <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[60vw] h-[60vw] bg-pink-200 rounded-full opacity-20 blur-3xl animate-pulse delay-500"></div>
      </div>

      <aside className="w-64 p-4 flex-shrink-0">
          <div className="bg-white/30 backdrop-blur-xl rounded-2xl border border-white/30 h-full p-4 flex flex-col shadow-lg">
              <div className="flex items-center mb-10">
                  <span className="text-2xl mr-2">🎙️</span>
                  <h2 className="font-bold text-lg text-slate-800">Ascension</h2>
              </div>
              <nav>
                  <ul className="space-y-2">
                      <NavItem icon={BookOpenIcon} label="Journal" currentView={view} targetView="journal" setView={setView} />
                      <NavItem icon={ListBulletIcon} label="Tasks & Reminders" currentView={view} targetView="tasks" setView={setView} />
                      <NavItem icon={CalendarDaysIcon} label="History" currentView={view} targetView="history" setView={setView} />
                      <NavItem icon={TrophyIcon} label="Goals" currentView={view} targetView="goals" setView={setView} />
                      <NavItem icon={ClipboardCheckIcon} label="Habits" currentView={view} targetView="habits" setView={setView} />
                  </ul>
              </nav>
          </div>
      </aside>
      
      <main className="flex-1 flex flex-col h-screen overflow-hidden">
        <Header />
        <div className="flex-1 p-6 pt-0 overflow-y-auto">
            {view === 'journal' && <JournalView />}
            {view === 'tasks' && <TasksView />}
            {view === 'history' && <HistoryView historyData={history} />}
            {view === 'goals' && <GoalsView />}
            {view === 'habits' && <HabitsView />}
        </div>
      </main>
    </div>
  );
};

export default App;