"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type DragEvent, type FormEvent, type KeyboardEvent } from "react";
import Sidebar from "@/components/dashboard/Sidebar";
import DashboardHeader from "@/components/dashboard/DashboardHeader";
import ProtectedRoute from "@/components/ProtectedRoute";
import { useAuth } from "@/contexts/AuthContext";
import { body, display } from "@/lib/fonts";

type Answer = { id: number; question: string; answer: string; type: "Fact" | "Review" };

const INITIAL_ANSWERS: Answer[] = [
  { id: 1, question: "Notice period", answer: "30 days", type: "Fact" },
  { id: 2, question: "Current CTC", answer: "7.5 LPA", type: "Fact" },
  { id: 3, question: "Expected CTC", answer: "14 LPA", type: "Fact" },
  { id: 4, question: "Willing to relocate", answer: "Yes (NCR)", type: "Fact" },
  { id: 5, question: "Why this company?", answer: "AI draft each time", type: "Review" },
];

/* Questions that portals ask again and again. If one has no answer here, it ends up in Needs Review. */
const COMMON: Array<{ label: string; words: string[]; type: "Fact" | "Review" }> = [
  { label: "Notice period", words: ["notice"], type: "Fact" },
  { label: "Current CTC", words: ["current ctc", "current salary"], type: "Fact" },
  { label: "Expected CTC", words: ["expected ctc", "expected salary"], type: "Fact" },
  { label: "Willing to relocate", words: ["relocat"], type: "Fact" },
  { label: "Work authorization", words: ["authoriz", "authoris", "visa", "sponsor"], type: "Fact" },
  { label: "Years of experience", words: ["experience"], type: "Fact" },
  { label: "Why this company?", words: ["why"], type: "Review" },
];

/* Same control-room look as the dashboard and review pages. */
const PANEL = "panel spot reveal";
const d = (n: number) => ({ "--i": n }) as CSSProperties;
const INPUT = "h-10 w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 text-sm text-white outline-none transition placeholder:text-zinc-600 focus:border-indigo-400/70 focus:ring-4 focus:ring-indigo-400/15";
const GHOST = "inline-flex h-9 items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-4 text-sm font-medium text-zinc-200 outline-none transition hover:bg-white/[0.08] focus-visible:ring-2 focus-visible:ring-indigo-400/60 active:scale-95";

function useCountUp(target: number, duration = 1100, delay = 250) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const reducedMotionFrame = requestAnimationFrame(() => setCount(target));
      return () => cancelAnimationFrame(reducedMotionFrame);
    }
    let frame = 0;
    const start = performance.now() + delay;
    const tick = (now: number) => {
      const progress = Math.min(Math.max((now - start) / duration, 0), 1);
      setCount(Math.round(target * (1 - Math.pow(1 - progress, 3))));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration, delay]);
  return count;
}

/* Counts up once; afterwards it follows the real value instantly, so typing never makes it flicker. */
function useStableCount(value: number, delay = 300) {
  const count = useCountUp(value, 900, delay);
  const [live, setLive] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setLive(true), 1400 + delay);
    return () => window.clearTimeout(timer);
  }, [delay]);
  return live ? value : count;
}

function useSpotlight() {
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const el = (e.target as HTMLElement | null)?.closest?.(".spot") as HTMLElement | null;
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty("--mx", `${e.clientX - r.left}px`);
      el.style.setProperty("--my", `${e.clientY - r.top}px`);
    };
    document.addEventListener("pointermove", move);
    return () => document.removeEventListener("pointermove", move);
  }, []);
}

function useReveal() {
  useEffect(() => {
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
    }), { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
    const scan = () => document.querySelectorAll(".reveal:not(.in)").forEach((el) => io.observe(el));
    scan();
    const mo = new MutationObserver(scan);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => { io.disconnect(); mo.disconnect(); };
  }, []);
}

function Field({ id, label, value, onChange, placeholder }: { id: string; label: string; value: string; onChange: (value: string) => void; placeholder?: string }) {
  const filled = value.trim().length > 0;
  return (
    <div>
      <label htmlFor={id} className="flex items-center justify-between text-xs font-medium text-zinc-400">
        {label}
        <span className={`h-1.5 w-1.5 rounded-full transition-colors duration-500 ${filled ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" : "bg-white/15"}`} aria-hidden="true" />
      </label>
      <input id={id} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className={`${INPUT} mt-1.5`} />
    </div>
  );
}

/* Progress ring: draws itself in once, then follows the real percentage. */
function Dial({ pct }: { pct: number }) {
  const [mounted, setMounted] = useState(false);
  const shown = useStableCount(pct, 300);
  useEffect(() => {
    const timer = window.setTimeout(() => setMounted(true), 250);
    return () => window.clearTimeout(timer);
  }, []);
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const color = pct >= 80 ? "#34d399" : pct >= 50 ? "#818cf8" : "#fbbf24";
  const label = pct >= 80 ? "Strong profile" : pct >= 50 ? "Good start" : "Needs work";
  return (
    <div className="flex flex-col items-center">
      <div className="relative h-40 w-40" role="img" aria-label={`Profile strength ${pct} percent`}>
        <svg viewBox="0 0 128 128" className="h-full w-full -rotate-90">
          <circle cx="64" cy="64" r={radius} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="10" />
          <circle cx="64" cy="64" r={radius} fill="none" stroke={color} strokeWidth="10" strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={circumference * (1 - (mounted ? pct : 0) / 100)} className="transition-[stroke-dashoffset,stroke] duration-[1200ms] ease-out motion-reduce:transition-none" style={{ filter: `drop-shadow(0 0 8px ${color}99)` }} />
        </svg>
        <div className="absolute inset-0 grid place-items-center text-center">
          <div>
            <p className={`${display.className} text-4xl font-semibold leading-none text-white tabular-nums`}>{shown}<span className="text-lg text-zinc-500">%</span></p>
            <p className="mt-1 text-xs text-zinc-500">complete</p>
          </div>
        </div>
      </div>
      <span className="mt-3 inline-flex items-center gap-2 rounded-full bg-white/[0.06] px-3 py-1 text-xs font-medium text-zinc-300">
        <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} aria-hidden="true" />
        {label}
      </span>
    </div>
  );
}

export default function ResumePage() {
  const { user } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [profile, setProfile] = useState({ name: "", email: "", phone: "", location: "", experience: "", notice: "", summary: "", current_ctc: "", expected_ctc: "" });
  const [skills, setSkills] = useState<string[]>([]);
  const [answers, setAnswers] = useState(INITIAL_ANSWERS);
  const currentProfile = {
    ...profile,
    name: profile.name || user?.name || "",
    email: profile.email || user?.email || "",
  };
  const resolvedAnswers = answers.map((answer) => {
    if (answer.question === "Notice period" && profile.notice) {
      return { ...answer, answer: profile.notice.replace("Notice: ", "") };
    }
    if (answer.question === "Current CTC" && profile.current_ctc) {
      return { ...answer, answer: profile.current_ctc };
    }
    if (answer.question === "Expected CTC" && profile.expected_ctc) {
      return { ...answer, answer: profile.expected_ctc };
    }
    return answer;
  });
  useSpotlight();
  useReveal();

  const [resumeName, setResumeName] = useState("No resume uploaded");
  const [uploaded, setUploaded] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [targetRole, setTargetRole] = useState("");
  const [generateOpen, setGenerateOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);

  // ATS Analysis state
  const [atsJobDescription, setAtsJobDescription] = useState("");
  const [atsJobTitle, setAtsJobTitle] = useState("");
  const [atsCompanyName, setAtsCompanyName] = useState("");
  const [atsAnalyzing, setAtsAnalyzing] = useState(false);
  const [coverLetter, setCoverLetter] = useState("");
  const [coverLetterGenerating, setCoverLetterGenerating] = useState(false);
  const [atsResults, setAtsResults] = useState<{
    match_score: number;
    missing_skills: string[];
    matched_skills: string[];
    total_required: number;
    recommendation: string;
    reason: string;
    experience_gap: { required_years: number; candidate_years: number | null; missing_years: number | null } | null;
    tailored_summary?: string;
    cover_letter?: string;
  } | null>(null);
  const [atsOpen, setAtsOpen] = useState(false);
  const [typingCoverLetter, setTypingCoverLetter] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const generateCoverLetterFromResume = useCallback(async (
    resume: { name: string; summary: string; skills: string[] },
    job: { title?: string; company?: string } = {},
  ) => {
    setCoverLetterGenerating(true);
    setTypingCoverLetter("");
    setCoverLetter("");
    try {
      const response = await fetch('/api/api_ats_analyze.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'generate_cover_letter',
          candidate_name: resume.name,
          candidate_summary: resume.summary,
          candidate_skills: resume.skills,
          job_title: job.title || "",
          company_name: job.company || "",
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.success || typeof data.data?.cover_letter !== 'string') {
        throw new Error(data.error || `Cover letter generation failed (${response.status})`);
      }
      const fullCoverLetter = data.data.cover_letter;
      setCoverLetter(fullCoverLetter);

      // Typewriter effect: word by word over 20-30 seconds
      setIsTyping(true);
      const words = fullCoverLetter.split(' ');
      let currentWordIndex = 0;
      const totalDuration = 25000; // 25 seconds
      const delayPerWord = totalDuration / words.length;

      const typeNextWord = () => {
        if (currentWordIndex < words.length) {
          setTypingCoverLetter(prev => {
            const newContent = prev + (prev ? ' ' : '') + words[currentWordIndex];
            return newContent;
          });
          currentWordIndex++;
          setTimeout(typeNextWord, delayPerWord);
        } else {
          setIsTyping(false);
          setTypingCoverLetter(fullCoverLetter);
        }
      };

      setTimeout(typeNextWord, 100);
      return true;
    } catch (error) {
      console.error('Cover letter generation error:', error);
      setNotice(error instanceof Error ? error.message : "Cover letter could not be generated");
      return false;
    } finally {
      setCoverLetterGenerating(false);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    let active = true;
    fetch('/api/api_ats_analyze.php', { cache: 'no-store' })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error(data.error || `Profile load failed (${response.status})`);
        return data.data;
      })
      .then((savedProfile) => {
        if (!active) return;
        const savedSkills = Array.isArray(savedProfile.skills) ? savedProfile.skills : [];
        const savedSummary = typeof savedProfile.summary === "string" ? savedProfile.summary : "";
        if (savedSkills.length > 0) setSkills(savedSkills);
        setProfile((current) => ({
          ...current,
          summary: savedSummary || current.summary,
          experience: savedProfile.experience_years === null
            ? current.experience
            : `${savedProfile.experience_years} years`,
        }));
        const hasSavedResumeProfile = savedProfile.has_resume_text || savedSkills.length > 0 || savedSummary.trim() !== "";
        if (hasSavedResumeProfile) setUploaded(true);
        if (hasSavedResumeProfile) {
          void generateCoverLetterFromResume({
            name: user.name,
            summary: savedSummary,
            skills: savedSkills,
          });
        }
      })
      .catch((error: unknown) => {
        if (active) setNotice(error instanceof Error ? error.message : 'Saved resume profile could not be loaded');
      });
    return () => { active = false; };
  }, [user]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 4500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function updateProfile(field: keyof typeof profile, value: string) {
    setProfile((current) => ({ ...current, [field]: value }));
  }

  async function copyCoverLetter() {
    if (!coverLetter.trim()) return;
    try {
      await navigator.clipboard.writeText(coverLetter);
      setNotice("Cover letter copied to clipboard");
    } catch (error) {
      console.error('Cover letter copy failed:', error);
      setNotice("Could not copy the cover letter. Please select and copy it manually.");
    }
  }

  function addSkill(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter" || !event.currentTarget.value.trim()) return;
    event.preventDefault();
    const skill = event.currentTarget.value.trim();
    if (!skills.some((current) => current.toLowerCase() === skill.toLowerCase())) setSkills((current) => [...current, skill]);
    event.currentTarget.value = "";
  }

  async function uploadResume(file?: File) {
    if (!file) return;
    if (!/\.(pdf|docx)$/i.test(file.name)) {
      setNotice("Please upload a PDF or DOCX resume. Legacy DOC files are not supported.");
      return;
    }

    setResumeName(file.name);
    setNotice(`Parsing ${file.name}...`);
    setParsing(true);

    try {
      const formData = new FormData();
      formData.append('resume', file);

      const response = await fetch('/api/api_resume_parse.php', {
        method: 'POST',
        body: formData
      });

      const responseText = await response.text();
      let data: {
        success?: boolean;
        error?: string;
        data?: {
          name?: string;
          email?: string;
          phone?: string;
          experience?: string;
          current_ctc?: string;
          expected_ctc?: string;
          notice_period?: string;
          skills?: string[];
          bio?: string;
        };
      };
      try {
        data = JSON.parse(responseText) as typeof data;
      } catch {
        throw new Error(`Resume parsing endpoint returned an invalid response (${response.status}). Check that the backend is running.`);
      }
      if (!response.ok || !data.success || !data.data) {
        throw new Error(data.error || `Resume parsing failed (${response.status})`);
      }

      const parsed = data.data;
      if (parsed.name) updateProfile('name', parsed.name);
      if (parsed.email) updateProfile('email', parsed.email);
      if (parsed.phone) updateProfile('phone', parsed.phone);
      if (parsed.location) updateProfile('location', parsed.location);
      if (parsed.experience) {
        setProfile(current => ({ ...current, experience: parsed.experience || current.experience }));
      }
      if (parsed.current_ctc) {
        setProfile(current => ({ ...current, current_ctc: parsed.current_ctc || current.current_ctc }));
      }
      if (parsed.expected_ctc) {
        setProfile(current => ({ ...current, expected_ctc: parsed.expected_ctc || current.expected_ctc }));
      }
      if (parsed.notice_period) {
        setProfile(current => ({ ...current, notice: `Notice: ${parsed.notice_period}` }));
      }
      setSkills(parsed.skills || []);
      if (parsed.bio) updateProfile('summary', parsed.bio);
      setUploaded(true);

      // Generate new cover letter with updated profile
      const letterGenerated = await generateCoverLetterFromResume({
        name: parsed.name || currentProfile.name || "Candidate",
        summary: parsed.bio || currentProfile.summary,
        skills: parsed.skills || [],
      }, {
        title: atsJobTitle,
        company: atsCompanyName,
      });
      if (!letterGenerated) return;
      setNotice(`Resume parsed successfully: ${file.name}`);
    } catch (error) {
      console.error('Resume parsing error:', error);
      setNotice(error instanceof Error ? error.message : "Resume parsing failed. Please try again.");
    } finally {
      setParsing(false);
    }
  }

  function onDrop(event: DragEvent<HTMLButtonElement>) {
    event.preventDefault();
    setDragOver(false);
    uploadResume(event.dataTransfer.files?.[0]);
  }

  function generateResume(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(`Tailored resume draft prepared for ${targetRole.trim()}.`);
    setGenerateOpen(false);
    setTargetRole("");
  }

  function addCommon(item: (typeof COMMON)[number]) {
    if (answers.some((a) => a.question.toLowerCase() === item.label.toLowerCase())) {
      setNotice(`"${item.label}" is already in your list. Fill in its answer.`);
      return;
    }
    setAnswers((current) => [...current, { id: Date.now(), question: item.label, answer: "", type: item.type }]);
  }

  async function analyzeATS() {
    if (!atsJobDescription.trim()) {
      setNotice("Please enter a job description");
      return;
    }

    setAtsAnalyzing(true);
    setNotice("Analyzing job match...");

    try {
      const response = await fetch('/api/api_ats_analyze.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          job_description: atsJobDescription,
          candidate_skills: skills,
          candidate_summary: currentProfile.summary,
          candidate_experience: currentProfile.experience,
          candidate_name: currentProfile.name,
          job_title: atsJobTitle,
          company_name: atsCompanyName,
          generate_cover_letter: true,
          tailor_summary: true
        })
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || `ATS analysis failed (${response.status})`);

      if (data.success && data.data) {
        setAtsResults(data.data);
        if (typeof data.data.cover_letter === "string") {
          const fullCoverLetter = data.data.cover_letter;
          setCoverLetter(fullCoverLetter);

          // Typewriter effect for ATS generated cover letter
          setIsTyping(true);
          const words = fullCoverLetter.split(' ');
          let currentWordIndex = 0;
          const totalDuration = 25000; // 25 seconds
          const delayPerWord = totalDuration / words.length;

          const typeNextWord = () => {
            if (currentWordIndex < words.length) {
              setTypingCoverLetter(prev => {
                const newContent = prev + (prev ? ' ' : '') + words[currentWordIndex];
                return newContent;
              });
              currentWordIndex++;
              setTimeout(typeNextWord, delayPerWord);
            } else {
              setIsTyping(false);
              setTypingCoverLetter(fullCoverLetter);
            }
          };

          setTimeout(typeNextWord, 100);
        }
        setNotice(`ATS Analysis complete: ${data.data.match_score}% match`);
      } else {
        throw new Error(data.error || "ATS analysis failed");
      }
    } catch (error) {
      console.error('ATS analysis error:', error);
      setNotice(error instanceof Error ? error.message : "Analysis failed. Please try again.");
    } finally {
      setAtsAnalyzing(false);
    }
  }

  function clearJobAnalysis() {
    setAtsJobDescription("");
    setAtsJobTitle("");
    setAtsCompanyName("");
    setAtsResults(null);
    setNotice("Job analysis data cleared");
  }

  /* Profile strength: every item counts the same. */
  const noticeValue = currentProfile.notice.replace(/^Notice:\s*/, "");
  const checks = [
    { label: "Name", ok: !!currentProfile.name.trim(), hint: "Used on every application" },
    { label: "Email", ok: !!currentProfile.email.trim(), hint: "Portals send updates here" },
    { label: "Phone number", ok: currentProfile.phone.trim() !== "" && !/x/i.test(currentProfile.phone), hint: "Replace the placeholder with your number" },
    { label: "Location", ok: !!currentProfile.location.trim(), hint: "Many portals filter by city" },
    { label: "Experience", ok: !!currentProfile.experience.trim(), hint: "Needed for most forms" },
    { label: "Notice period", ok: !!noticeValue.trim(), hint: "Almost every portal asks this" },
    { label: "Current CTC", ok: !!currentProfile.current_ctc.trim(), hint: "Asked in most application forms" },
    { label: "Expected CTC", ok: !!currentProfile.expected_ctc.trim(), hint: "Asked in most application forms" },
    { label: "5 or more skills", ok: skills.length >= 5, hint: "More skills mean better job matches" },
    { label: "Professional summary", ok: currentProfile.summary.trim().length >= 40, hint: "Two or three lines about your work" },
    { label: "Resume uploaded", ok: uploaded, hint: "Upload a text-based PDF or DOCX and fields fill automatically" },
  ];
  const pct = Math.round((checks.filter((c) => c.ok).length / checks.length) * 100);
  const missing = checks.filter((c) => !c.ok);

  /* Answer coverage: which common portal questions already have an answer. */
  const coverage = COMMON.map((item) => ({ ...item, ok: resolvedAnswers.some((a) => a.answer.trim() !== "" && item.words.some((w) => a.question.toLowerCase().includes(w))) }));
  const covered = coverage.filter((c) => c.ok).length;
  const covPct = Math.round((covered / coverage.length) * 100);
  const factCount = resolvedAnswers.filter((a) => a.type === "Fact").length;
  const reviewCount = resolvedAnswers.length - factCount;

  return (
    <ProtectedRoute>
      <div className={`${body.className} stage min-h-screen text-zinc-100 lg:pl-[220px]`}>
      <style>{`
        @keyframes rise { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes liveDot { 0%, 100% { opacity: 1; box-shadow: 0 0 0 0 rgba(52,211,153,.6); } 50% { opacity: .6; box-shadow: 0 0 0 6px rgba(52,211,153,0); } }
        @keyframes floaty { 0%, 100% { transform: translate(0, 0); } 50% { transform: translate(-22px, 18px); } }
        @keyframes shimmer { from { background-position: -400px 0; } to { background-position: 400px 0; } }
        @keyframes growX { from { transform: scaleX(0); } to { transform: scaleX(1); } }
        @keyframes sheen { to { transform: translateX(100%); } }
        @keyframes ping { from { transform: scale(1); opacity: .8; } to { transform: scale(2.1); opacity: 0; } }
        @keyframes swap { from { opacity: 0; transform: translateY(12px); filter: blur(4px); } to { opacity: 1; transform: translateY(0); filter: blur(0); } }
        @keyframes bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes popIn { from { opacity: 0; transform: scale(.5) translateY(6px); } }
        @keyframes scan { 0% { top: 0; opacity: 0; } 15%, 85% { opacity: 1; } 100% { top: 100%; opacity: 0; } }
        .stage { background-color: #07090f; background-image: radial-gradient(900px 420px at 72% -8%, rgba(99,102,241,.16), transparent 70%), radial-gradient(rgba(255,255,255,.045) 1px, transparent 1px); background-size: auto, 24px 24px; }
        .panel { position: relative; border-radius: 22px; border: 1px solid rgba(255,255,255,.07); background: linear-gradient(180deg, rgba(255,255,255,.045), rgba(255,255,255,.015)); }
        .panel::before { content: ""; position: absolute; inset: -1px; border-radius: inherit; padding: 1px; pointer-events: none; opacity: 0; transition: opacity .3s; background: radial-gradient(240px circle at var(--mx, -200px) var(--my, -200px), rgba(129,140,248,.85), transparent 65%); -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask-composite: exclude; }
        .panel:hover::before { opacity: 1; }
        .reveal { opacity: 0; transform: translateY(26px) scale(.985); transition: opacity .8s cubic-bezier(.2,.8,.2,1), transform .8s cubic-bezier(.2,.8,.2,1); transition-delay: calc(var(--i, 0) * 80ms); }
        .reveal.in { opacity: 1; transform: none; }
        .reveal:not(.in) :is(.bar-x, .live-dot, .ping-ring) { animation-play-state: paused; }
        .rise { animation: rise .6s cubic-bezier(.2,.8,.2,1) backwards; animation-delay: calc(var(--i, 0) * 70ms); }
        .live-dot { animation: liveDot 2s ease-in-out infinite; }
        .floaty { animation: floaty 12s ease-in-out infinite; }
        .ping-ring { animation: ping 2.4s ease-out infinite; }
        .bob { animation: bob 3s ease-in-out infinite; }
        .swap { animation: swap .5s cubic-bezier(.2,.8,.2,1); }
        .spinner { animation: spin .8s linear infinite; }
        .pop-in { animation: popIn .45s cubic-bezier(.34,1.56,.64,1) backwards; }
        .scanline { position: absolute; left: 0; right: 0; top: 0; height: 2px; pointer-events: none; background: linear-gradient(90deg, transparent, #a5b4fc, transparent); box-shadow: 0 0 16px 3px rgba(129,140,248,.7); animation: scan 1.6s ease-in-out infinite; }
        .shimmer { background-image: linear-gradient(90deg, rgba(255,255,255,.04), rgba(255,255,255,.09), rgba(255,255,255,.04)); background-size: 400px 100%; animation: shimmer 1.6s linear infinite; }
        .bar-x { transform-origin: left; animation: growX 1s cubic-bezier(.2,.8,.2,1) backwards; }
        .sheen { position: relative; overflow: hidden; }
        .sheen::after { content: ""; position: absolute; inset: 0; background: linear-gradient(100deg, transparent 30%, rgba(255,255,255,.35) 50%, transparent 70%); transform: translateX(-100%); animation: sheen 3.2s ease-in-out 1.5s infinite; }
        @media (prefers-reduced-motion: reduce) {
          .rise, .live-dot, .floaty, .ping-ring, .bob, .swap, .spinner, .pop-in, .scanline, .shimmer, .bar-x, .sheen::after { animation: none; }
          .reveal { opacity: 1; transform: none; transition: none; }
        }
      `}</style>

      <Sidebar active="Resume & Answers" open={menuOpen} onClose={() => setMenuOpen(false)} />
      <DashboardHeader onMenu={() => setMenuOpen(true)} />

      <main className="mx-auto grid max-w-295 gap-4 px-5 py-5 sm:px-8 sm:py-6 lg:grid-cols-12 lg:content-start">
        <div className="reveal flex flex-wrap items-center justify-between gap-3 lg:col-span-12" style={d(1)}>
          <div>
            <h1 className={`${display.className} text-[1.65rem] font-semibold leading-tight tracking-tight text-white sm:text-[1.85rem]`}>Resume &amp; Answer Bank</h1>
            <p className="mt-1 text-sm text-zinc-400">One master profile, and an AI-tailored version for every job.</p>
          </div>
          <div className="flex items-center gap-2">
            <input ref={fileInput} type="file" accept=".pdf,.docx" onChange={(event) => uploadResume(event.target.files?.[0])} className="sr-only" aria-label="Upload resume file" />
            <button type="button" onClick={() => fileInput.current?.click()} className={GHOST}>
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M5 20h14" /></svg>
              Upload resume
            </button>
            <button type="button" onClick={() => setGenerateOpen(true)} className="sheen inline-flex h-9 items-center gap-2 rounded-full bg-indigo-400 px-4 text-sm font-semibold text-zinc-950 shadow-[0_0_24px_-4px_rgba(129,140,248,0.8)] outline-none transition hover:bg-indigo-300 focus-visible:ring-4 focus-visible:ring-indigo-400/30 active:scale-95">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8L12 3ZM19 15l.7 1.8L21.5 17.5l-1.8.7L19 20l-.7-1.8-1.8-.7 1.8-.7L19 15Z" /></svg>
              Generate tailored
            </button>
          </div>
        </div>

        {/* Master profile */}
        <section className={`${PANEL} p-6 lg:col-span-8`} style={d(2)} aria-labelledby="profile-heading">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id="profile-heading" className={`${display.className} text-lg font-semibold text-white`}>Master profile</h2>
              <p className="mt-0.5 text-sm text-zinc-500">Used to fill every application. Green dots show filled fields.</p>
            </div>
            <span className="inline-flex items-center gap-2 rounded-full bg-white/[0.05] px-3 py-1 text-xs text-zinc-400"><span className="live-dot h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />Used by the extension</span>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <Field id="profile-name" label="Full name" value={currentProfile.name} onChange={(v) => updateProfile("name", v)} placeholder="Your name" />
            <Field id="profile-email" label="Email" value={currentProfile.email} onChange={(v) => updateProfile("email", v)} placeholder="you@example.com" />
            <Field id="profile-phone" label="Phone" value={currentProfile.phone} onChange={(v) => updateProfile("phone", v)} placeholder="+91 98xxxxxx" />
            <Field id="profile-location" label="Location" value={currentProfile.location} onChange={(v) => updateProfile("location", v)} placeholder="City" />
            <Field id="profile-experience" label="Experience" value={currentProfile.experience} onChange={(v) => updateProfile("experience", v)} placeholder="e.g. 2 yrs" />
            <Field id="profile-notice" label="Notice period" value={noticeValue} onChange={(v) => updateProfile("notice", v.trim() ? `Notice: ${v}` : "")} placeholder="e.g. 30 days" />
            <Field id="profile-current-ctc" label="Current CTC" value={currentProfile.current_ctc} onChange={(v) => updateProfile("current_ctc", v)} placeholder="e.g. 7.5 LPA" />
            <Field id="profile-expected-ctc" label="Expected CTC" value={currentProfile.expected_ctc} onChange={(v) => updateProfile("expected_ctc", v)} placeholder="e.g. 14 LPA" />
          </div>

          <div className="mt-6">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-zinc-400">Skills</p>
              <span className="text-xs text-zinc-600 tabular-nums">{skills.length} added</span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-2.5 transition-colors focus-within:border-indigo-400/60" aria-label="Skills">
              {skills.map((skill) => (
                <button key={skill} type="button" onClick={() => setSkills((current) => current.filter((value) => value !== skill))} title={`Remove ${skill}`} className="pop-in group inline-flex items-center gap-1.5 rounded-full border border-indigo-400/30 bg-indigo-400/10 px-3 py-1 text-sm text-indigo-200 outline-none transition hover:border-rose-400/50 hover:bg-rose-400/10 hover:text-rose-200 focus-visible:ring-2 focus-visible:ring-indigo-400/60">
                  {skill}<span className="opacity-50 transition-opacity group-hover:opacity-100" aria-hidden="true">×</span>
                </button>
              ))}
              <input aria-label="Add skill and press Enter" onKeyDown={addSkill} placeholder="Add skill + Enter" className="min-w-28 flex-1 bg-transparent px-1.5 py-1 text-sm text-white outline-none placeholder:text-zinc-600" />
            </div>
          </div>

          <div className="mt-6">
            <div className="flex items-center justify-between">
              <label htmlFor="profile-summary" className="text-xs font-medium text-zinc-400">Professional summary</label>
              <span className={`text-xs tabular-nums ${currentProfile.summary.trim().length >= 40 ? "text-emerald-400" : "text-zinc-600"}`}>{currentProfile.summary.trim().length} characters</span>
            </div>
            <textarea id="profile-summary" rows={4} value={currentProfile.summary} onChange={(event) => updateProfile("summary", event.target.value)} className="mt-1.5 w-full resize-y rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-sm leading-relaxed text-white outline-none transition placeholder:text-zinc-600 focus:border-indigo-400/70 focus:ring-4 focus:ring-indigo-400/15" />
          </div>
        </section>

        {/* Profile strength + resume file */}
        <section className={`${PANEL} flex flex-col p-6 lg:col-span-4`} style={d(3)} aria-labelledby="strength-heading">
          <h2 id="strength-heading" className={`${display.className} text-lg font-semibold text-white`}>Profile strength</h2>
          <p className="mt-0.5 text-sm text-zinc-500">A complete profile means fewer questions for you</p>
          <div className="mt-5"><Dial pct={pct} /></div>

          <div className="mt-6">
            {missing.length === 0 ? (
              <p className="swap flex items-center gap-2.5 rounded-xl bg-emerald-400/10 px-3.5 py-3 text-sm text-emerald-300">
                <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6" /></svg>
                Everything is filled in. Nice work.
              </p>
            ) : (
              <>
                <p className="text-xs font-medium text-zinc-400">Next to improve</p>
                <ul className="mt-2 space-y-1.5">
                  {missing.slice(0, 4).map((item, i) => (
                    <li key={item.label} className="rise flex items-start gap-2.5 rounded-xl bg-white/[0.04] px-3 py-2.5" style={d(i + 3)}>
                      <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border border-amber-400/50 text-amber-300"><span className="h-1 w-1 rounded-full bg-amber-400" /></span>
                      <span className="min-w-0"><span className="block text-sm font-medium text-zinc-200">{item.label}</span><span className="block text-xs text-zinc-500">{item.hint}</span></span>
                    </li>
                  ))}
                </ul>
                {missing.length > 4 && <p className="mt-2 text-xs text-zinc-600">and {missing.length - 4} more</p>}
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            onDragOver={(event) => { event.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={onDrop}
            className={`relative mt-auto flex w-full flex-col items-center gap-1.5 overflow-hidden rounded-2xl border border-dashed px-4 py-5 text-center outline-none transition-colors focus-visible:ring-2 focus-visible:ring-indigo-400/60 ${dragOver ? "border-indigo-400 bg-indigo-400/10" : "border-white/15 bg-white/[0.02] hover:border-indigo-400/50 hover:bg-white/[0.05]"}`}
            style={{ marginTop: "1.5rem" }}
          >
            {parsing && <span className="scanline" aria-hidden="true" />}
            {parsing ? (
              <>
                <span className="spinner h-5 w-5 rounded-full border-2 border-indigo-400/30 border-t-indigo-300" aria-hidden="true" />
                <span className="text-sm font-medium text-white">Reading your resume…</span>
                <span className="max-w-full truncate text-xs text-zinc-500">{resumeName}</span>
              </>
            ) : uploaded ? (
              <>
                <span className="grid h-9 w-9 place-items-center rounded-full bg-emerald-400/15 text-emerald-300"><svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6" /></svg></span>
                <span className="max-w-full truncate text-sm font-medium text-white">{resumeName}</span>
                <span className="text-xs text-emerald-300">Parsed. Drop another file to replace it.</span>
              </>
            ) : (
              <>
                <span className="bob grid h-9 w-9 place-items-center rounded-full bg-indigo-400/15 text-indigo-300"><svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M5 20h14" /></svg></span>
                <span className="text-sm font-medium text-white">{dragOver ? "Drop to upload" : "Drop your resume here"}</span>
                <span className="text-xs text-zinc-500">Text-based PDF or DOCX, or click to browse</span>
              </>
            )}
          </button>
        </section>

        <section className={`${PANEL} p-5 lg:col-span-12`} style={d(4)} aria-labelledby="cover-letter-heading">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="cover-letter-heading" className={`${display.className} text-lg font-semibold text-white`}>Cover letter</h2>
              <p className="mt-0.5 text-sm text-zinc-500">Generated from your uploaded resume</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void generateCoverLetterFromResume({
                  name: currentProfile.name || "Candidate",
                  summary: currentProfile.summary,
                  skills,
                }, {
                  title: atsJobTitle,
                  company: atsCompanyName,
                })}
                disabled={!uploaded || coverLetterGenerating}
                className={GHOST}
              >
                {coverLetterGenerating ? "Generating..." : "Generate"}
              </button>
              <button type="button" onClick={copyCoverLetter} disabled={!coverLetter.trim()} className={GHOST}>
                Copy
              </button>
              <button
                type="button"
                onClick={() => {
                  setCoverLetter("");
                  setNotice("Cover letter cleared");
                }}
                disabled={!coverLetter}
                className={GHOST}
              >
                Clear
              </button>
            </div>
          </div>
          <textarea
            rows={5}
            value={isTyping ? typingCoverLetter : coverLetter}
            onChange={(event) => setCoverLetter(event.target.value)}
            placeholder={isTyping ? "Typing cover letter... (25 seconds)" : uploaded ? "Your cover letter is being prepared…" : "Upload a resume to generate a cover letter here."}
            aria-label="Generated cover letter"
            className="mt-3 w-full resize-y rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-sm leading-relaxed text-white outline-none transition placeholder:text-zinc-600 focus:border-indigo-400/70 focus:ring-4 focus:ring-indigo-400/15"
          />
        </section>

        {/* Real-ATS Analysis */}
        <section className={`${PANEL} p-6 lg:col-span-12`} style={d(4)} aria-labelledby="ats-heading">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="ats-heading" className={`${display.className} text-lg font-semibold text-white`}>Real-ATS Skill Matcher</h2>
              <p className="mt-0.5 text-sm text-zinc-500">Analyze job match, auto-tailor resume, and generate cover letters</p>
            </div>
            <button type="button" onClick={() => setAtsOpen(!atsOpen)} className={GHOST}>
              {atsOpen ? (
                <>
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12" /></svg>
                  Close
                </>
              ) : (
                <>
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8L12 3Z" /></svg>
                  Analyze Job
                </>
              )}
            </button>
          </div>

          {atsOpen && (
            <div className="mt-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1.5">Job Title</label>
                  <input
                    value={atsJobTitle}
                    onChange={(e) => setAtsJobTitle(e.target.value)}
                    placeholder="e.g. Senior Frontend Developer"
                    className={INPUT}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1.5">Company Name</label>
                  <input
                    value={atsCompanyName}
                    onChange={(e) => setAtsCompanyName(e.target.value)}
                    placeholder="e.g. Google"
                    className={INPUT}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">Job Description</label>
                <textarea
                  rows={6}
                  value={atsJobDescription}
                  onChange={(e) => setAtsJobDescription(e.target.value)}
                  placeholder="Paste the full job description here..."
                  className="w-full resize-y rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-sm leading-relaxed text-white outline-none transition placeholder:text-zinc-600 focus:border-indigo-400/70 focus:ring-4 focus:ring-indigo-400/15"
                />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={analyzeATS}
                  disabled={atsAnalyzing}
                  className="sheen inline-flex h-9 items-center gap-2 rounded-full bg-indigo-400 px-5 text-sm font-semibold text-zinc-950 outline-none transition hover:bg-indigo-300 focus-visible:ring-4 focus-visible:ring-indigo-400/30 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {atsAnalyzing ? (
                    <>
                      <span className="spinner h-4 w-4 rounded-full border-2 border-indigo-400/30 border-t-indigo-950" aria-hidden="true" />
                      Generating...
                    </>
                  ) : (
                    <>
                      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 12l2 2 4-4M6 9l3 3M15 9l3 3M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" /></svg>
                      Analyze & Generate Cover Letter
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={clearJobAnalysis}
                  disabled={atsAnalyzing}
                  className={GHOST}
                >
                  Clear Job Data
                </button>
              </div>

              {atsResults && (
                <div className="mt-6 space-y-4">
                  {/* Match Score */}
                  <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] p-4">
                    <div>
                      <p className="text-sm font-medium text-zinc-300">ATS Match Score</p>
                      <p className="mt-1 text-xs text-zinc-500">{atsResults.matched_skills.length} of {atsResults.total_required} skills matched</p>
                    </div>
                    <div className="text-right">
                      <p className={`${display.className} text-3xl font-semibold ${
                        atsResults.match_score > 60 ? 'text-emerald-400' :
                        atsResults.match_score >= 30 ? 'text-amber-400' : 'text-rose-400'
                      }`}>
                        {atsResults.match_score}%
                      </p>
                      <p className={`text-xs font-medium ${
                        atsResults.recommendation === 'apply' ? 'text-emerald-300' :
                        atsResults.recommendation === 'tailor' ? 'text-amber-300' : 'text-rose-300'
                      }`}>
                        {atsResults.recommendation === 'apply' ? 'Ready to apply' :
                         atsResults.recommendation === 'tailor' ? 'Tailor recommended' : 'Skip application'}
                      </p>
                    </div>
                  </div>

                  {/* Missing Skills */}
                  {atsResults.missing_skills.length > 0 && (
                    <div className="rounded-xl border border-rose-400/20 bg-rose-400/[0.05] p-4">
                      <p className="text-sm font-medium text-rose-300 mb-2">Missing Skills ({atsResults.missing_skills.length})</p>
                      <div className="flex flex-wrap gap-2">
                        {atsResults.missing_skills.map((skill, i) => (
                          <span key={i} className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/30 bg-rose-400/10 px-3 py-1 text-xs text-rose-200">
                            {skill}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {atsResults.experience_gap && (
                    <div className="rounded-xl border border-amber-400/20 bg-amber-400/[0.05] p-4">
                      <p className="text-sm font-medium text-amber-300">Experience gap</p>
                      <p className="mt-1 text-xs text-zinc-300">
                        JD asks for {atsResults.experience_gap.required_years} years; {atsResults.experience_gap.candidate_years === null
                          ? "experience is not listed in the profile."
                          : `profile lists ${atsResults.experience_gap.candidate_years} years (${atsResults.experience_gap.missing_years} years gap).`}
                      </p>
                    </div>
                  )}

                  {/* Matched Skills */}
                  {atsResults.matched_skills.length > 0 && (
                    <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/[0.05] p-4">
                      <p className="text-sm font-medium text-emerald-300 mb-2">Matched Skills ({atsResults.matched_skills.length})</p>
                      <div className="flex flex-wrap gap-2">
                        {atsResults.matched_skills.map((skill, i) => (
                          <span key={i} className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-xs text-emerald-200">
                            {skill}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Tailored Summary */}
                  {atsResults.tailored_summary && (
                    <div className="rounded-xl border border-indigo-400/20 bg-indigo-400/[0.05] p-4">
                      <div className="flex items-center justify-between mb-2">
                        <p className="text-sm font-medium text-indigo-300">Tailored Resume Summary</p>
                        <button
                          type="button"
                          onClick={() => updateProfile('summary', atsResults.tailored_summary || '')}
                          className="text-xs text-indigo-300 hover:text-indigo-200 underline"
                        >
                          Apply to profile
                        </button>
                      </div>
                      <p className="text-sm text-zinc-300 leading-relaxed">{atsResults.tailored_summary}</p>
                    </div>
                  )}

                </div>
              )}
            </div>
          )}
        </section>

        {/* Answer bank */}
        <section className={`${PANEL} p-6 lg:col-span-8`} style={d(4)} aria-labelledby="answers-heading">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="answers-heading" className={`${display.className} text-lg font-semibold text-white`}>Answer bank</h2>
              <p className="mt-0.5 text-sm text-zinc-500">Saved once, reused on every application</p>
            </div>
            <button type="button" onClick={() => setAnswers((current) => [...current, { id: Date.now(), question: "New question", answer: "", type: "Review" }])} className={GHOST}>
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
              Add answer
            </button>
          </div>

          {resolvedAnswers.length === 0 ? (
            <div className="mt-5 flex flex-col items-center rounded-2xl border border-dashed border-white/10 px-4 py-10 text-center">
              <span className="bob grid h-11 w-11 place-items-center rounded-full bg-indigo-400/15 text-indigo-300"><svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 10h8M8 14h5M21 12a9 9 0 0 1-13.4 7.8L3 21l1.3-4.4A9 9 0 1 1 21 12Z" /></svg></span>
              <p className="mt-3 max-w-xs text-sm text-zinc-500">No saved answers yet. Add one, or use the missing questions on the right.</p>
            </div>
          ) : (
            <>
              <div className="mt-5 hidden grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_auto_auto] gap-2 px-2 text-xs font-medium text-zinc-500 sm:grid">
                <span className="px-2.5">Question</span><span className="px-2.5">Answer</span><span className="w-[4.5rem] text-center">Type</span><span className="w-6" />
              </div>
              <ul className="mt-2 space-y-2">
                {resolvedAnswers.map((answer, i) => (
                  <li key={answer.id} className="rise group grid items-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.03] p-2 transition-colors hover:bg-white/[0.05] sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_auto_auto]" style={d((i % 8) + 4)}>
                    <input aria-label="Question" value={answer.question} onChange={(event) => setAnswers((current) => current.map((item) => item.id === answer.id ? { ...item, question: event.target.value } : item))} className="h-9 rounded-lg bg-transparent px-2.5 text-sm font-medium text-zinc-200 outline-none transition focus:bg-white/[0.05] focus:ring-2 focus:ring-indigo-400/30" />
                    <input aria-label={`Answer for ${answer.question}`} value={answer.answer} placeholder="Type the answer" onChange={(event) => {
                      const value = event.target.value;
                      setAnswers((current) => current.map((item) => item.id === answer.id ? { ...item, answer: value } : item));
                      if (answer.question === "Notice period") updateProfile("notice", value);
                      if (answer.question === "Current CTC") updateProfile("current_ctc", value);
                      if (answer.question === "Expected CTC") updateProfile("expected_ctc", value);
                    }} className="h-9 rounded-lg border border-white/10 bg-black/20 px-2.5 text-sm text-white outline-none transition placeholder:text-zinc-600 focus:border-indigo-400/60" />
                    <button type="button" onClick={() => setAnswers((current) => current.map((item) => item.id === answer.id ? { ...item, type: item.type === "Fact" ? "Review" : "Fact" } : item))} title="Click to switch between Fact and Review" className={`h-7 w-[4.5rem] rounded-full text-xs font-semibold outline-none transition focus-visible:ring-2 focus-visible:ring-indigo-400/60 ${answer.type === "Fact" ? "bg-emerald-400/15 text-emerald-300 hover:bg-emerald-400/25" : "bg-amber-400/15 text-amber-300 hover:bg-amber-400/25"}`}>{answer.type}</button>
                    <button type="button" onClick={() => setAnswers((current) => current.filter((item) => item.id !== answer.id))} aria-label={`Remove ${answer.question}`} className="grid h-6 w-6 place-items-center rounded-md text-zinc-600 outline-none transition hover:bg-rose-400/10 hover:text-rose-300 focus-visible:ring-2 focus-visible:ring-rose-400/50">×</button>
                  </li>
                ))}
              </ul>
            </>
          )}

          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <p className="rounded-xl bg-emerald-400/[0.07] px-3.5 py-2.5 text-xs leading-relaxed text-zinc-400"><b className="font-semibold text-emerald-300">Fact ({factCount})</b> is used exactly as you wrote it.</p>
            <p className="rounded-xl bg-amber-400/[0.07] px-3.5 py-2.5 text-xs leading-relaxed text-zinc-400"><b className="font-semibold text-amber-300">Review ({reviewCount})</b> is drafted by AI for each job.</p>
          </div>
          <aside className="mt-2 flex items-start gap-2.5 rounded-xl border border-amber-400/25 bg-amber-400/[0.06] px-3.5 py-3 text-xs leading-relaxed text-amber-200/90">
            <svg viewBox="0 0 24 24" className="mt-0.5 h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" /></svg>
            The AI only uses facts you provide. It never guesses new facts.
          </aside>
        </section>

        {/* Answer coverage */}
        <section className={`${PANEL} relative flex flex-col overflow-hidden p-6 lg:col-span-4`} style={d(5)} aria-labelledby="coverage-heading">
          <span aria-hidden="true" className="floaty pointer-events-none absolute -right-14 -top-14 h-40 w-40 rounded-full bg-indigo-500/20 blur-3xl" />
          <div className="relative flex h-full flex-col">
            <h2 id="coverage-heading" className={`${display.className} text-lg font-semibold text-white`}>Answer coverage</h2>
            <p className="mt-0.5 text-sm text-zinc-500">Common questions portals ask</p>
            <div className="mt-5 flex items-end justify-between gap-3">
              <p className={`${display.className} text-4xl font-semibold leading-none text-white tabular-nums`}>{covered}<span className="text-xl text-zinc-500"> / {coverage.length}</span></p>
              <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${covered === coverage.length ? "bg-emerald-400/15 text-emerald-300" : "bg-amber-400/15 text-amber-300"}`}>{covered === coverage.length ? "Fully covered" : `${coverage.length - covered} missing`}</span>
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/[0.07]"><div className="bar-x sheen h-full rounded-full bg-gradient-to-r from-indigo-500 to-emerald-400 transition-[width] duration-700" style={{ width: `${covPct}%` }} /></div>
            <ul className="mt-5 space-y-1.5">
              {coverage.map((item, i) => (
                <li key={item.label} className="rise" style={d(i + 5)}>
                  {item.ok ? (
                    <div className="flex items-center gap-2.5 rounded-xl bg-white/[0.04] px-3 py-2.5 text-sm text-zinc-300">
                      <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald-400/15 text-emerald-300"><svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6" /></svg></span>
                      {item.label}
                    </div>
                  ) : (
                    <button type="button" onClick={() => addCommon(item)} className="group flex w-full items-center gap-2.5 rounded-xl border border-dashed border-amber-400/35 px-3 py-2.5 text-left text-sm text-zinc-300 outline-none transition hover:bg-amber-400/10 focus-visible:ring-2 focus-visible:ring-amber-400/50">
                      <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-amber-400/15 text-amber-300">+</span>
                      <span className="flex-1">{item.label}</span>
                      <span className="text-xs text-amber-300 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">Add</span>
                    </button>
                  )}
                </li>
              ))}
            </ul>
            <p className="mt-auto rounded-xl bg-white/[0.04] px-3.5 py-3 text-xs leading-relaxed text-zinc-400" style={{ marginTop: "1.25rem" }}>Any question without an answer here lands in <b className="font-semibold text-zinc-200">Needs Review</b>, and that job waits for you.</p>
          </div>
        </section>
      </main>

      {generateOpen && (
        <div className="swap fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget) setGenerateOpen(false); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="generate-title" className="panel w-full max-w-[440px] bg-[#0b0f18] p-6 shadow-[0_30px_80px_-20px_rgba(99,102,241,0.45)]">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-indigo-400/15 text-indigo-300"><svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8L12 3Z" /></svg></span>
              <h2 id="generate-title" className={`${display.className} text-xl font-semibold text-white`}>Generate tailored resume</h2>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-zinc-400">Choose a target role. The draft uses only facts in your master profile.</p>
            <form onSubmit={generateResume} className="mt-5">
              <label className="block text-xs font-medium text-zinc-400">Target job title
                <input autoFocus required value={targetRole} onChange={(event) => setTargetRole(event.target.value)} placeholder="e.g. Frontend Developer" className={`${INPUT} mt-1.5 font-normal`} />
              </label>
              <div className="mt-5 flex justify-end gap-2">
                <button type="button" onClick={() => setGenerateOpen(false)} className={GHOST}>Cancel</button>
                <button type="submit" className="sheen inline-flex h-9 items-center rounded-full bg-indigo-400 px-5 text-sm font-semibold text-zinc-950 outline-none transition hover:bg-indigo-300 focus-visible:ring-4 focus-visible:ring-indigo-400/30 active:scale-95">Generate draft</button>
              </div>
            </form>
          </section>
        </div>
      )}
      {notice && <div role="status" className="swap fixed bottom-5 right-5 z-50 flex max-w-[calc(100vw-2.5rem)] items-center gap-3 rounded-xl border border-white/10 bg-[#0f1422] px-4 py-3 text-sm font-medium text-white shadow-[0_10px_40px_-8px_rgba(99,102,241,0.55)]"><span className="live-dot h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" aria-hidden="true" />{notice}<button type="button" onClick={() => setNotice("")} aria-label="Dismiss notification" className="text-zinc-400 hover:text-white">×</button></div>}
      </div>
    </ProtectedRoute>
  );
}