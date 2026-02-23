import React, { useState, useEffect, useMemo } from 'react';
import { Moon, Sun, Clock, Sparkles, BedDouble, Activity, ArrowRight, RefreshCw, X, BellRing, Info, Coffee, Sunrise, Book, Smile, Meh, Frown, TrendingUp } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { GoogleGenAI } from '@google/genai';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceDot } from 'recharts';

type CalcMode = 'bedtime' | 'wakeup' | 'powernap';

interface SleepLog {
  id: string;
  date: string;
  bedTime: string;
  wakeTime: string;
  condition: 'good' | 'neutral' | 'bad';
  calculatedCycle?: number;
}

const getRecommendedSleepHours = (age: number): { min: number; max: number } => {
  if (age <= 0) return { min: 14, max: 17 };
  if (age <= 1) return { min: 12, max: 15 };
  if (age <= 2) return { min: 11, max: 14 };
  if (age <= 5) return { min: 10, max: 13 };
  if (age <= 13) return { min: 9, max: 11 };
  if (age <= 17) return { min: 8, max: 10 };
  if (age <= 64) return { min: 7, max: 9 };
  return { min: 7, max: 8 };
};

interface SleepOption {
  cycles: number;
  time: Date;
  totalSleepMinutes: number;
  isOptimal: boolean;
  label?: string;
}

const calculateBedtimeMode = (sleepTime: Date, fallAsleepMinutes: number, age: number, cycleMinutes: number): SleepOption[] => {
  const recommended = getRecommendedSleepHours(age);
  const actualSleepTime = new Date(sleepTime.getTime() + fallAsleepMinutes * 60000);
  const results: SleepOption[] = [];
  
  for (let cycles = 3; cycles <= 7; cycles++) {
    const totalSleepMinutes = cycles * cycleMinutes;
    const totalSleepHours = totalSleepMinutes / 60;
    const time = new Date(actualSleepTime.getTime() + totalSleepMinutes * 60000);
    const isOptimal = totalSleepHours >= recommended.min && totalSleepHours <= recommended.max;
    
    results.push({ cycles, time, totalSleepMinutes, isOptimal });
  }
  return results.reverse();
};

const calculateWakeupMode = (wakeUpTime: Date, fallAsleepMinutes: number, age: number, cycleMinutes: number): SleepOption[] => {
  const recommended = getRecommendedSleepHours(age);
  const results: SleepOption[] = [];
  
  for (let cycles = 3; cycles <= 7; cycles++) {
    const totalSleepMinutes = cycles * cycleMinutes;
    const totalSleepHours = totalSleepMinutes / 60;
    // Bedtime = WakeUpTime - TotalSleep - FallAsleep
    const time = new Date(wakeUpTime.getTime() - totalSleepMinutes * 60000 - fallAsleepMinutes * 60000);
    const isOptimal = totalSleepHours >= recommended.min && totalSleepHours <= recommended.max;
    
    results.push({ cycles, time, totalSleepMinutes, isOptimal });
  }
  return results.reverse();
};

const calculatePowerNapMode = (sleepTime: Date, fallAsleepMinutes: number, cycleMinutes: number): SleepOption[] => {
  const actualSleepTime = new Date(sleepTime.getTime() + fallAsleepMinutes * 60000);
  
  return [
    {
      cycles: 1,
      time: new Date(actualSleepTime.getTime() + cycleMinutes * 60000),
      totalSleepMinutes: cycleMinutes,
      isOptimal: true,
      label: '풀 사이클 냅 (깊은 휴식)'
    },
    {
      cycles: 0,
      time: new Date(actualSleepTime.getTime() + 20 * 60000),
      totalSleepMinutes: 20,
      isOptimal: true,
      label: '파워 냅 (빠른 활력)'
    }
  ];
};

const formatTime = (date: Date) => {
  let hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? '오후' : '오전';
  hours = hours % 12;
  hours = hours ? hours : 12;
  return `${ampm} ${hours}:${minutes}`;
};

const SleepCycleGraph = ({ options, mode, baseTime, fallAsleepMinutes, cycleMinutes }: { options: SleepOption[], mode: CalcMode, baseTime: Date, fallAsleepMinutes: number, cycleMinutes: number }) => {
  if (mode === 'powernap' || !options.length) return null;

  const graphData = useMemo(() => {
    const data = [];
    const maxCycles = Math.max(...options.map(o => o.cycles));
    const actualSleepTime = mode === 'bedtime' 
      ? new Date(baseTime.getTime() + fallAsleepMinutes * 60000) 
      : new Date(options[options.length-1].time.getTime() + fallAsleepMinutes * 60000);

    const step = Math.max(2, Math.floor(cycleMinutes / 30));
    for (let i = 0; i <= maxCycles * cycleMinutes; i += step) {
      const cycleNum = Math.floor(i / cycleMinutes);
      const cyclePos = (i % cycleMinutes) / cycleMinutes;
      
      let depth = 0;
      if (cyclePos < 0.1) depth = cyclePos * 10; 
      else if (cyclePos < 0.5) depth = 1 - (cycleNum * 0.1); 
      else depth = 1 - ((cyclePos - 0.5) * 2); 
      
      depth = Math.max(0.1, Math.min(1, depth));
      
      const currentTime = new Date(actualSleepTime.getTime() + i * 60000);
      
      data.push({
        timeStr: formatTime(currentTime),
        minutes: i,
        depth: 1 - depth, // 0 is deep, 1 is awake
        isWakePoint: i > 0 && Math.abs((i % cycleMinutes)) <= step,
        cycle: cycleNum + 1
      });
    }
    return data;
  }, [options, mode, baseTime, fallAsleepMinutes, cycleMinutes]);

  const wakePoints = graphData.filter(d => d.isWakePoint);

  return (
    <div className="mt-8 mb-6 bg-white/[0.02] border border-white/5 rounded-3xl p-6">
      <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-6 flex items-center">
        <Activity className="w-4 h-4 mr-2 text-indigo-400" />
        수면 사이클 분석
      </h3>
      <div className="h-40 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={graphData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="colorDepth" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#818cf8" stopOpacity={0.4}/>
                <stop offset="95%" stopColor="#818cf8" stopOpacity={0}/>
              </linearGradient>
            </defs>
            <XAxis dataKey="timeStr" stroke="#475569" fontSize={10} tickMargin={10} minTickGap={30} axisLine={false} tickLine={false} />
            <YAxis hide domain={[0, 1.2]} />
            <Tooltip 
              contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #1e293b', borderRadius: '0.75rem', fontSize: '12px', color: '#f1f5f9', boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.5)' }}
              itemStyle={{ color: '#818cf8' }}
              labelStyle={{ color: '#94a3b8', marginBottom: '4px' }}
              formatter={(value: number) => {
                if (value > 0.8) return ['얕은 수면 / 깸', '상태'];
                if (value > 0.4) return ['보통 수면', '상태'];
                return ['깊은 수면', '상태'];
              }}
            />
            <Area type="monotone" dataKey="depth" stroke="#818cf8" strokeWidth={2} fillOpacity={1} fill="url(#colorDepth)" />
            {wakePoints.map((wp, i) => (
              <ReferenceDot key={i} x={wp.timeStr} y={wp.depth} r={4} fill="#0f172a" stroke="#818cf8" strokeWidth={2} />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div className="flex justify-between text-[10px] text-slate-500 mt-4 px-2 font-medium uppercase tracking-wider">
        <span>깊은 수면</span>
        <span>얕은 수면 (기상 최적)</span>
      </div>
    </div>
  );
};

export default function App() {
  const [mode, setMode] = useState<CalcMode>(() => (localStorage.getItem('sleep_mode') as CalcMode) || 'bedtime');
  
  const [age, setAge] = useState<number | string>(() => Number(localStorage.getItem('sleep_age')) || 25);
  const [fallAsleepMinutes, setFallAsleepMinutes] = useState<number | string>(() => Number(localStorage.getItem('sleep_fallAsleepMinutes')) || 15);
  const [personalCycleMinutes, setPersonalCycleMinutes] = useState<number>(() => Number(localStorage.getItem('sleep_personalCycleMinutes')) || 90);
  const [sleepLogs, setSleepLogs] = useState<SleepLog[]>(() => {
    const logs = localStorage.getItem('sleep_logs');
    return logs ? JSON.parse(logs) : [];
  });
  
  const [timeType, setTimeType] = useState<'now' | 'later'>('now');
  const [timeStr, setTimeStr] = useState<string>('');
  
  const [results, setResults] = useState<SleepOption[] | null>(null);
  const [bestOption, setBestOption] = useState<SleepOption | null>(null);
  const [calculatedBaseTime, setCalculatedBaseTime] = useState<Date>(new Date());
  const [aiAdvice, setAiAdvice] = useState<string>('');
  const [isLoadingAi, setIsLoadingAi] = useState<boolean>(false);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);

  const [isDiaryOpen, setIsDiaryOpen] = useState<boolean>(false);
  const [logBedTime, setLogBedTime] = useState<string>('');
  const [logWakeTime, setLogWakeTime] = useState<string>('');
  const [logCondition, setLogCondition] = useState<'good' | 'neutral' | 'bad' | null>(null);

  useEffect(() => {
    localStorage.setItem('sleep_mode', mode);
    localStorage.setItem('sleep_age', age.toString());
    localStorage.setItem('sleep_fallAsleepMinutes', fallAsleepMinutes.toString());
    localStorage.setItem('sleep_personalCycleMinutes', personalCycleMinutes.toString());
    localStorage.setItem('sleep_logs', JSON.stringify(sleepLogs));
  }, [mode, age, fallAsleepMinutes, personalCycleMinutes, sleepLogs]);

  useEffect(() => {
    const now = new Date();
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    setTimeStr(`${hours}:${minutes}`);
    setLogBedTime(`${hours}:${minutes}`);
    setLogWakeTime(`${String((now.getHours() + 8) % 24).padStart(2, '0')}:${minutes}`);
  }, []);

  const handleSaveLog = () => {
    if (!logBedTime || !logWakeTime || !logCondition) return;

    const [bH, bM] = logBedTime.split(':').map(Number);
    const [wH, wM] = logWakeTime.split(':').map(Number);
    
    let bedDate = new Date();
    bedDate.setHours(bH, bM, 0, 0);
    let wakeDate = new Date();
    wakeDate.setHours(wH, wM, 0, 0);
    
    if (wakeDate < bedDate) {
      wakeDate.setDate(wakeDate.getDate() + 1);
    }

    const totalSleepMinutes = (wakeDate.getTime() - bedDate.getTime()) / 60000 - fallAsleepMinutes;
    
    let newCycle = personalCycleMinutes;
    let calculatedCycleForLog = undefined;

    if (logCondition === 'good' && totalSleepMinutes > 180) {
      const cycles = Math.round(totalSleepMinutes / personalCycleMinutes);
      if (cycles > 0) {
        const impliedCycle = totalSleepMinutes / cycles;
        if (impliedCycle >= 70 && impliedCycle <= 120) {
          calculatedCycleForLog = Math.round(impliedCycle);
          newCycle = Math.round((personalCycleMinutes * 0.7) + (impliedCycle * 0.3));
          setPersonalCycleMinutes(newCycle);
        }
      }
    }

    const newLog: SleepLog = {
      id: Date.now().toString(),
      date: new Date().toLocaleDateString(),
      bedTime: logBedTime,
      wakeTime: logWakeTime,
      condition: logCondition,
      calculatedCycle: calculatedCycleForLog
    };

    setSleepLogs([newLog, ...sleepLogs].slice(0, 30));
    setLogCondition(null);
    setIsDiaryOpen(false);
  };

  const handleCalculate = async () => {
    let baseTime = new Date();
    
    if (mode === 'wakeup' || timeType === 'later') {
      const [hours, minutes] = timeStr.split(':').map(Number);
      baseTime.setHours(hours, minutes, 0, 0);
      
      if (mode === 'wakeup') {
        // If target wakeup time is earlier than current time, assume it's for tomorrow
        if (baseTime.getTime() < new Date().getTime()) {
          baseTime.setDate(baseTime.getDate() + 1);
        }
      } else {
        // For bedtime/powernap 'later', if time is in the past, assume tomorrow
        if (baseTime.getTime() < new Date().getTime() - 60000) {
          baseTime.setDate(baseTime.getDate() + 1);
        }
      }
    }

    const ageNum = Number(age) || 25;
    const fallAsleepNum = Number(fallAsleepMinutes) || 0;

    let calculatedResults: SleepOption[] = [];
    
    if (mode === 'bedtime') {
      calculatedResults = calculateBedtimeMode(baseTime, fallAsleepNum, ageNum, personalCycleMinutes);
    } else if (mode === 'wakeup') {
      calculatedResults = calculateWakeupMode(baseTime, fallAsleepNum, ageNum, personalCycleMinutes);
    } else if (mode === 'powernap') {
      calculatedResults = calculatePowerNapMode(baseTime, fallAsleepNum, personalCycleMinutes);
    }

    setCalculatedBaseTime(baseTime);
    setResults(calculatedResults);
    
    // Find the best option
    if (mode === 'powernap') {
      setBestOption(calculatedResults[1]); // Default to 20 min power nap
    } else {
      const optimalOptions = calculatedResults.filter(r => r.isOptimal);
      const best = optimalOptions.length > 0 
        ? optimalOptions.reduce((prev, current) => (Math.abs(current.cycles - 5) < Math.abs(prev.cycles - 5) ? current : prev))
        : calculatedResults[Math.floor(calculatedResults.length / 2)];
      setBestOption(best);
    }
    
    setIsModalOpen(true);
    setIsLoadingAi(true);
    setAiAdvice('');
    
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      let prompt = '';
      
      if (mode === 'bedtime') {
        const tStr = timeType === 'now' ? '지금 당장' : `${timeStr}`;
        prompt = `사용자 정보: 나이 ${ageNum}세, 취침 예정 시간: ${tStr}, 잠드는데 걸리는 시간: ${fallAsleepNum}분. 이 사용자를 위해 수면 과학에 기반한 짧고 유용한 수면 조언을 3문장 이내로 한국어로 작성해줘. 마크다운 없이 평문으로 작성해.`;
      } else if (mode === 'wakeup') {
        prompt = `사용자 정보: 나이 ${ageNum}세, 목표 기상 시간: ${timeStr}, 잠드는데 걸리는 시간: ${fallAsleepNum}분. 이 사용자가 제시간에 잘 자기 위한 수면 위생 조언을 3문장 이내로 한국어로 작성해줘. 마크다운 없이 평문으로 작성해.`;
      } else if (mode === 'powernap') {
        const tStr = timeType === 'now' ? '지금 당장' : `${timeStr}`;
        prompt = `사용자 정보: 낮잠 시작 예정 시간: ${tStr}, 잠드는데 걸리는 시간: ${fallAsleepNum}분. 20분 파워냅과 90분 풀사이클 낮잠의 효과와 주의점을 포함하여 짧고 유용한 조언을 3문장 이내로 한국어로 작성해줘. 마크다운 없이 평문으로 작성해.`;
      }
      
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: prompt,
      });
      
      setAiAdvice(response.text || '수면 조언을 불러오지 못했습니다.');
    } catch (error) {
      console.error('AI Advice Error:', error);
      setAiAdvice('수면 조언을 불러오는 중 오류가 발생했습니다.');
    } finally {
      setIsLoadingAi(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#050505] text-slate-200 font-sans selection:bg-indigo-500/30 relative overflow-hidden flex flex-col items-center justify-center">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,_rgba(55,48,163,0.15)_0%,_transparent_50%)] pointer-events-none"></div>
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_80%_80%,_rgba(79,70,229,0.05)_0%,_transparent_50%)] pointer-events-none"></div>
      
      <main className="w-full max-w-2xl mx-auto px-6 py-12 relative z-10">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center mb-10"
        >
          <div className="inline-flex items-center justify-center p-4 bg-white/[0.03] border border-white/[0.08] rounded-2xl mb-6 backdrop-blur-md">
            {mode === 'bedtime' && <Moon className="w-8 h-8 text-indigo-400" strokeWidth={1.5} />}
            {mode === 'wakeup' && <Sunrise className="w-8 h-8 text-amber-400" strokeWidth={1.5} />}
            {mode === 'powernap' && <Coffee className="w-8 h-8 text-emerald-400" strokeWidth={1.5} />}
          </div>
          <h1 className="text-4xl md:text-5xl font-light tracking-tight text-white mb-4">
            수면 사이클 계산기
          </h1>
          <p className="text-slate-400 text-sm md:text-base max-w-md mx-auto font-light tracking-wide">
            과학적인 90분 수면 주기를 바탕으로<br/>가장 상쾌하게 일어날 수 있는 시간을 찾아드립니다.
          </p>
        </motion.div>

        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="bg-white/[0.02] backdrop-blur-xl border border-white/[0.08] rounded-[2rem] p-6 md:p-8 shadow-2xl"
        >
          {/* Mode Selector */}
          <div className="flex p-1 bg-black/50 border border-white/10 rounded-2xl mb-8">
            <button
              onClick={() => setMode('bedtime')}
              className={`flex-1 py-3 px-2 rounded-xl text-sm font-medium transition-all flex items-center justify-center ${
                mode === 'bedtime' ? 'bg-white/10 text-white shadow-sm' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Moon className="w-4 h-4 mr-2" /> 취침 기준
            </button>
            <button
              onClick={() => setMode('wakeup')}
              className={`flex-1 py-3 px-2 rounded-xl text-sm font-medium transition-all flex items-center justify-center ${
                mode === 'wakeup' ? 'bg-white/10 text-white shadow-sm' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sunrise className="w-4 h-4 mr-2" /> 기상 기준
            </button>
            <button
              onClick={() => setMode('powernap')}
              className={`flex-1 py-3 px-2 rounded-xl text-sm font-medium transition-all flex items-center justify-center ${
                mode === 'powernap' ? 'bg-white/10 text-white shadow-sm' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Coffee className="w-4 h-4 mr-2" /> 파워 냅
            </button>
          </div>

          <div className="space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Age (Hidden in Power Nap mode) */}
              {mode !== 'powernap' && (
                <div className="space-y-3">
                  <label className="flex items-center text-xs font-semibold text-slate-400 uppercase tracking-wider">
                    <Activity className="w-3.5 h-3.5 mr-2 text-indigo-400" />
                    나이
                  </label>
                  <div className="relative">
                    <input 
                      type="number" 
                      value={age}
                      onChange={(e) => setAge(e.target.value === '' ? '' : Number(e.target.value))}
                      className="w-full bg-black/50 border border-white/10 rounded-2xl px-5 py-4 text-white text-lg focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 transition-all outline-none"
                      min="1"
                      max="120"
                    />
                    <span className="absolute right-5 top-1/2 -translate-y-1/2 text-slate-500 text-sm">세</span>
                  </div>
                </div>
              )}

              {/* Fall Asleep Time */}
              <div className={`space-y-3 ${mode === 'powernap' ? 'md:col-span-2' : ''}`}>
                <label className="flex items-center text-xs font-semibold text-slate-400 uppercase tracking-wider">
                  <BedDouble className="w-3.5 h-3.5 mr-2 text-indigo-400" />
                  잠드는데 걸리는 시간
                </label>
                <div className="relative">
                  <input 
                    type="number" 
                    value={fallAsleepMinutes}
                    onChange={(e) => setFallAsleepMinutes(e.target.value === '' ? '' : Number(e.target.value))}
                    className="w-full bg-black/50 border border-white/10 rounded-2xl px-5 py-4 text-white text-lg focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 transition-all outline-none"
                    min="0"
                    max="120"
                  />
                  <span className="absolute right-5 top-1/2 -translate-y-1/2 text-slate-500 text-sm">분</span>
                </div>
              </div>
            </div>

            {/* Time Selection */}
            <div className="space-y-4">
              <label className="flex items-center text-xs font-semibold text-slate-400 uppercase tracking-wider">
                <Clock className="w-3.5 h-3.5 mr-2 text-indigo-400" />
                {mode === 'bedtime' && '언제 잠자리에 드시나요?'}
                {mode === 'wakeup' && '언제 일어나야 하나요?'}
                {mode === 'powernap' && '언제 낮잠을 시작하시나요?'}
              </label>
              
              {mode !== 'wakeup' && (
                <div className="flex p-1 bg-black/50 border border-white/10 rounded-2xl">
                  <button
                    onClick={() => setTimeType('now')}
                    className={`flex-1 py-3 px-4 rounded-xl text-sm font-medium transition-all ${
                      timeType === 'now' ? 'bg-white/10 text-white shadow-sm' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    지금 당장
                  </button>
                  <button
                    onClick={() => setTimeType('later')}
                    className={`flex-1 py-3 px-4 rounded-xl text-sm font-medium transition-all ${
                      timeType === 'later' ? 'bg-white/10 text-white shadow-sm' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    시간 지정
                  </button>
                </div>
              )}
              
              <AnimatePresence>
                {(mode === 'wakeup' || timeType === 'later') && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden pt-2"
                  >
                    <input 
                      type="time" 
                      value={timeStr}
                      onChange={(e) => setTimeStr(e.target.value)}
                      className="w-full bg-black/50 border border-white/10 rounded-2xl px-5 py-4 text-white text-lg focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 transition-all outline-none"
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <button
              onClick={handleCalculate}
              className="w-full mt-4 bg-gradient-to-r from-indigo-500/80 to-violet-500/80 hover:from-indigo-400 hover:to-violet-400 text-white font-medium py-4 rounded-2xl transition-all flex items-center justify-center group shadow-lg shadow-indigo-500/10 active:scale-[0.98]"
            >
              {mode === 'bedtime' && '최적의 기상 시간 확인하기'}
              {mode === 'wakeup' && '최적의 취침 시간 확인하기'}
              {mode === 'powernap' && '파워 냅 기상 시간 확인하기'}
              <ArrowRight className="w-5 h-5 ml-2 group-hover:translate-x-1 transition-transform" />
            </button>
          </div>
        </motion.div>

        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="mt-8"
        >
          <button 
            onClick={() => setIsDiaryOpen(true)}
            className="w-full flex items-center justify-between p-6 bg-white/[0.03] hover:bg-white/[0.06] border border-white/10 rounded-[2rem] text-slate-300 transition-all group"
          >
            <div className="flex items-center">
              <div className="p-3 bg-indigo-500/10 rounded-2xl mr-4 group-hover:bg-indigo-500/20 transition-colors">
                <Book className="w-6 h-6 text-indigo-400" />
              </div>
              <div className="text-left">
                <h3 className="text-lg font-medium text-white">수면 일기 및 분석</h3>
                <p className="text-sm text-slate-500">나만의 최적화된 수면 주기를 찾아보세요</p>
              </div>
            </div>
            <div className="flex items-center">
              {personalCycleMinutes !== 90 && (
                <span className="mr-4 px-3 py-1 bg-indigo-500/20 text-indigo-300 rounded-full text-xs font-semibold">
                  내 주기: {personalCycleMinutes}분
                </span>
              )}
              <ArrowRight className="w-5 h-5 text-slate-600 group-hover:text-slate-400 transition-colors" />
            </div>
          </button>
        </motion.div>
      </main>

      {/* Results Modal */}
      <AnimatePresence>
        {isModalOpen && results && bestOption && (
          <div className="fixed inset-0 z-50 flex items-center justify-center px-4 sm:px-6 py-6 md:py-12">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm" 
              onClick={() => setIsModalOpen(false)} 
            />
            
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-2xl bg-[#0a0a0a] border border-white/10 rounded-[2rem] shadow-2xl overflow-hidden flex flex-col max-h-full"
            >
              <div className="flex items-center justify-between p-6 border-b border-white/5">
                <h2 className="text-lg font-medium text-white flex items-center">
                  {mode === 'bedtime' && <Sun className="w-5 h-5 mr-2 text-indigo-400" />}
                  {mode === 'wakeup' && <Moon className="w-5 h-5 mr-2 text-indigo-400" />}
                  {mode === 'powernap' && <Coffee className="w-5 h-5 mr-2 text-emerald-400" />}
                  수면 분석 결과
                </h2>
                <button 
                  onClick={() => setIsModalOpen(false)}
                  className="p-2 text-slate-400 hover:text-white hover:bg-white/5 rounded-full transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 md:p-8 overflow-y-auto custom-scrollbar">
                
                {/* Highlight Box */}
                <div className={`border rounded-3xl p-8 mb-8 text-center relative overflow-hidden ${
                  mode === 'powernap' 
                    ? 'bg-gradient-to-br from-emerald-500/20 to-teal-500/10 border-emerald-500/30' 
                    : 'bg-gradient-to-br from-indigo-500/20 to-violet-500/10 border-indigo-500/30'
                }`}>
                  <div className="absolute top-0 right-0 p-6 opacity-10 pointer-events-none">
                    {mode === 'bedtime' && <BellRing className="w-32 h-32 text-indigo-300" />}
                    {mode === 'wakeup' && <BedDouble className="w-32 h-32 text-indigo-300" />}
                    {mode === 'powernap' && <BellRing className="w-32 h-32 text-emerald-300" />}
                  </div>
                  <div className="relative z-10">
                    <div className={`inline-flex items-center justify-center px-3 py-1 rounded-full border text-xs font-semibold tracking-wider uppercase mb-4 ${
                      mode === 'powernap'
                        ? 'bg-emerald-500/20 border-emerald-500/30 text-emerald-300'
                        : 'bg-indigo-500/20 border-indigo-500/30 text-indigo-300'
                    }`}>
                      {mode === 'bedtime' && '최적의 알람 시간'}
                      {mode === 'wakeup' && '추천 취침 시간'}
                      {mode === 'powernap' && bestOption.label}
                    </div>
                    <div className="text-5xl md:text-6xl font-light text-white tracking-tight mb-3">
                      {formatTime(bestOption.time)}
                    </div>
                    <p className={`text-sm font-medium ${mode === 'powernap' ? 'text-emerald-200/80' : 'text-indigo-200/80'}`}>
                      {mode === 'powernap' 
                        ? `${bestOption.totalSleepMinutes}분 수면` 
                        : `${bestOption.cycles}번의 수면 주기 (${(bestOption.totalSleepMinutes / 60).toFixed(1)}시간 수면)`}
                    </p>
                  </div>
                </div>

                {/* Sleep Cycle Graph */}
                <SleepCycleGraph options={results} mode={mode} baseTime={calculatedBaseTime} fallAsleepMinutes={fallAsleepMinutes} cycleMinutes={personalCycleMinutes} />

                {/* AI Advice Section */}
                <div className="mb-8 bg-white/[0.02] border border-white/5 rounded-2xl p-6">
                  <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-4 flex items-center">
                    <Sparkles className={`w-4 h-4 mr-2 ${mode === 'powernap' ? 'text-emerald-400' : 'text-indigo-400'}`} />
                    AI 맞춤 수면 조언
                  </h3>
                  <div className="min-h-[60px] flex items-center">
                    {isLoadingAi ? (
                      <div className="flex items-center text-slate-400 text-sm">
                        <RefreshCw className={`w-4 h-4 mr-3 animate-spin ${mode === 'powernap' ? 'text-emerald-400' : 'text-indigo-400'}`} />
                        수면 패턴을 분석하고 있습니다...
                      </div>
                    ) : (
                      <p className="text-slate-300 text-sm leading-relaxed">
                        {aiAdvice}
                      </p>
                    )}
                  </div>
                </div>

                {/* Other Options */}
                <div>
                  <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-4 flex items-center">
                    <Clock className="w-4 h-4 mr-2 text-slate-400" />
                    {mode === 'powernap' ? '다른 낮잠 옵션' : '다른 시간 옵션'}
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {results.map((result, idx) => {
                      const isBest = result === bestOption;
                      return (
                        <div 
                          key={idx}
                          className={`p-4 rounded-2xl border transition-all flex items-center justify-between ${
                            isBest
                              ? 'hidden' // Hide best option from the list
                              : result.isOptimal 
                                ? 'bg-white/[0.04] border-white/10 hover:bg-white/[0.06]' 
                                : 'bg-transparent border-white/5 opacity-60'
                          }`}
                        >
                          {!isBest && (
                            <>
                              <div>
                                {mode === 'powernap' && result.label && (
                                  <div className="text-xs text-emerald-400 mb-1 font-medium">{result.label}</div>
                                )}
                                <div className="text-xl font-medium text-white tracking-tight mb-1">
                                  {formatTime(result.time)}
                                </div>
                                <div className="text-xs text-slate-500">
                                  {mode === 'powernap' 
                                    ? `${result.totalSleepMinutes}분 수면` 
                                    : `${(result.totalSleepMinutes / 60).toFixed(1)}시간 (${result.cycles}주기)`}
                                </div>
                              </div>
                              {result.isOptimal && mode !== 'powernap' && (
                                <span className="text-[10px] font-semibold px-2 py-1 rounded-md bg-white/10 text-slate-300">
                                  권장
                                </span>
                              )}
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <div className="mt-4 flex items-start text-xs text-slate-500 bg-white/[0.02] p-3 rounded-xl">
                    <Info className="w-4 h-4 mr-2 shrink-0 mt-0.5" />
                    <p>
                      {mode === 'powernap' 
                        ? '20분 낮잠은 얕은 수면에서 깨어나 활력을 주며, 90분 낮잠은 한 번의 수면 주기를 완성하여 깊은 피로를 풀어줍니다.' 
                        : '수면 주기가 끝나는 시점(약 90분 간격)에 일어나면 수면 관성 없이 가장 상쾌하게 일어날 수 있습니다.'}
                    </p>
                  </div>
                </div>

              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Diary Modal */}
      <AnimatePresence>
        {isDiaryOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center px-4 sm:px-6 py-6 md:py-12">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm" 
              onClick={() => setIsDiaryOpen(false)} 
            />
            
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-md bg-[#0a0a0a] border border-white/10 rounded-[2rem] shadow-2xl overflow-hidden flex flex-col max-h-full"
            >
              <div className="flex items-center justify-between p-6 border-b border-white/5">
                <h2 className="text-lg font-medium text-white flex items-center">
                  <Book className="w-5 h-5 mr-2 text-indigo-400" />
                  수면 일기
                </h2>
                <button 
                  onClick={() => setIsDiaryOpen(false)}
                  className="p-2 text-slate-400 hover:text-white hover:bg-white/5 rounded-full transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 overflow-y-auto custom-scrollbar">
                <div className="bg-indigo-500/10 border border-indigo-500/20 rounded-2xl p-4 mb-6 flex items-start">
                  <TrendingUp className="w-5 h-5 text-indigo-400 mr-3 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-medium text-indigo-200 mb-1">나만의 수면 주기: {personalCycleMinutes}분</h3>
                    <p className="text-xs text-indigo-300/70 leading-relaxed">
                      기상 컨디션을 '매우 좋음'으로 기록하면, 실제 수면 시간을 바탕으로 나만의 최적화된 수면 주기를 찾아냅니다.
                    </p>
                  </div>
                </div>

                {/* Calendar View */}
                <div className="mb-8">
                  <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-4 flex items-center">
                    <Clock className="w-4 h-4 mr-2 text-slate-400" />
                    수면 기록 캘린더
                  </h3>
                  <div className="grid grid-cols-7 gap-1 text-center mb-2">
                    {['일', '월', '화', '수', '목', '금', '토'].map(d => (
                      <span key={d} className="text-[10px] text-slate-600 font-bold">{d}</span>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 gap-1">
                    {(() => {
                      const now = new Date();
                      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
                      const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);
                      const days = [];
                      
                      // Padding for start of month
                      for (let i = 0; i < startOfMonth.getDay(); i++) {
                        days.push(<div key={`pad-${i}`} className="aspect-square" />);
                      }
                      
                      for (let d = 1; d <= endOfMonth.getDate(); d++) {
                        const dateStr = new Date(now.getFullYear(), now.getMonth(), d).toLocaleDateString();
                        const logsForDay = sleepLogs.filter(l => l.date === dateStr);
                        const hasLog = logsForDay.length > 0;
                        const condition = hasLog ? logsForDay[0].condition : null;
                        
                        days.push(
                          <div 
                            key={d} 
                            className={`aspect-square rounded-lg flex items-center justify-center text-xs relative ${
                              d === now.getDate() ? 'bg-white/10 text-white font-bold' : 'text-slate-500'
                            }`}
                          >
                            {d}
                            {hasLog && (
                              <div className={`absolute bottom-1 w-1 h-1 rounded-full ${
                                condition === 'good' ? 'bg-emerald-400' : 
                                condition === 'neutral' ? 'bg-amber-400' : 'bg-red-400'
                              }`} />
                            )}
                          </div>
                        );
                      }
                      return days;
                    })()}
                  </div>
                </div>

                <div className="space-y-5 mb-8">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">취침 시간</label>
                      <input 
                        type="time" 
                        value={logBedTime}
                        onChange={(e) => setLogBedTime(e.target.value)}
                        className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-3 text-white focus:ring-1 focus:ring-indigo-500 outline-none"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">기상 시간</label>
                      <input 
                        type="time" 
                        value={logWakeTime}
                        onChange={(e) => setLogWakeTime(e.target.value)}
                        className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-3 text-white focus:ring-1 focus:ring-indigo-500 outline-none"
                      />
                    </div>
                  </div>
                  
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">기상 컨디션</label>
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        onClick={() => setLogCondition('bad')}
                        className={`py-3 rounded-xl flex flex-col items-center justify-center gap-1 border transition-all ${logCondition === 'bad' ? 'bg-red-500/20 border-red-500/50 text-red-300' : 'bg-white/[0.02] border-white/5 text-slate-400 hover:bg-white/[0.05]'}`}
                      >
                        <Frown className="w-5 h-5" />
                        <span className="text-xs font-medium">피곤함</span>
                      </button>
                      <button
                        onClick={() => setLogCondition('neutral')}
                        className={`py-3 rounded-xl flex flex-col items-center justify-center gap-1 border transition-all ${logCondition === 'neutral' ? 'bg-amber-500/20 border-amber-500/50 text-amber-300' : 'bg-white/[0.02] border-white/5 text-slate-400 hover:bg-white/[0.05]'}`}
                      >
                        <Meh className="w-5 h-5" />
                        <span className="text-xs font-medium">보통</span>
                      </button>
                      <button
                        onClick={() => setLogCondition('good')}
                        className={`py-3 rounded-xl flex flex-col items-center justify-center gap-1 border transition-all ${logCondition === 'good' ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300' : 'bg-white/[0.02] border-white/5 text-slate-400 hover:bg-white/[0.05]'}`}
                      >
                        <Smile className="w-5 h-5" />
                        <span className="text-xs font-medium">매우 좋음</span>
                      </button>
                    </div>
                  </div>

                  <button
                    onClick={handleSaveLog}
                    disabled={!logCondition}
                    className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:bg-white/5 disabled:text-slate-500 text-white font-medium py-3 rounded-xl transition-all"
                  >
                    기록 저장하기
                  </button>
                </div>

                {sleepLogs.length > 0 && (
                  <div>
                    <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">최근 기록</h3>
                    <div className="space-y-2">
                      {sleepLogs.slice(0, 5).map(log => (
                        <div key={log.id} className="bg-white/[0.02] border border-white/5 rounded-xl p-3 flex items-center justify-between">
                          <div>
                            <div className="text-xs text-slate-500 mb-0.5">{log.date}</div>
                            <div className="text-sm text-slate-300 font-medium">{log.bedTime} ~ {log.wakeTime}</div>
                          </div>
                          <div className="flex items-center gap-3">
                            {log.calculatedCycle && (
                              <span className="text-[10px] text-indigo-400 bg-indigo-400/10 px-2 py-0.5 rounded-full">
                                {log.calculatedCycle}분 주기
                              </span>
                            )}
                            {log.condition === 'good' && <Smile className="w-5 h-5 text-emerald-400" />}
                            {log.condition === 'neutral' && <Meh className="w-5 h-5 text-amber-400" />}
                            {log.condition === 'bad' && <Frown className="w-5 h-5 text-red-400" />}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
