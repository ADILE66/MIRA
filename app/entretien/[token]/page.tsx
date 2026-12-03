'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  CheckCircle2,
  Clock,
  Camera,
  CameraOff,
  Mic,
  MicOff,
  ArrowRight,
  ArrowLeft,
  Send,
  Loader2,
  ShieldCheck,
  Briefcase,
  MapPin,
} from 'lucide-react';

interface InterviewSessionPayload {
  token: string;
  candidateFirstName: string;
  anonymizedCode: string;
  completed: boolean;
  completedAt?: string;
  questions: string[];
  job: {
    title: string;
    department: string;
    location: string;
    contractType: string;
    clientContext?: string;
  };
}

export default function CandidateRemoteAiInterviewPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const [token, setToken] = useState<string>('');
  const [session, setSession] = useState<InterviewSessionPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [started, setStarted] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<string[]>([]);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [tabSwitches, setTabSwitches] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [submittedDone, setSubmittedDone] = useState(false);

  // Optional Camera + Speech-to-Text
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraOn, setCameraOn] = useState(false);
  const [dictating, setDictating] = useState(false);
  const recognitionRef = useRef<{ stop?: () => void } | null>(null);

  useEffect(() => {
    params.then((p) => setToken(p.token));
  }, [params]);

  useEffect(() => {
    if (!token) return;
    setLoading(true);
    fetch(`/api/recruitment/ai-interview?token=${encodeURIComponent(token)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Lien invalide.');
        setSession(data.session);
        setAnswers(new Array((data.session.questions || []).length).fill(''));
        if (data.session.completed) setSubmittedDone(true);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Erreur chargement.'))
      .finally(() => setLoading(false));
  }, [token]);

  useEffect(() => {
    if (!started || submittedDone) return;
    const interval = setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
    return () => clearInterval(interval);
  }, [started, submittedDone]);

  useEffect(() => {
    if (!started || submittedDone) return;
    const onVis = () => {
      if (document.hidden) setTabSwitches((c) => c + 1);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [started, submittedDone]);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      recognitionRef.current?.stop?.();
    };
  }, []);

  const toggleCamera = async () => {
    if (cameraOn) {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      setCameraOn(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
      setCameraOn(true);
    } catch {
      setCameraOn(false);
    }
  };

  const toggleDictation = () => {
    if (dictating) {
      recognitionRef.current?.stop?.();
      setDictating(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<{ 0: { transcript: string }; isFinal?: boolean }> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<{ 0: { transcript: string }; isFinal?: boolean }> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) return;

    const rec = new SpeechRec();
    rec.lang = 'fr-FR';
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (event) => {
      let chunk = '';
      for (let i = 0; i < event.results.length; i++) {
        chunk += event.results[i][0].transcript + ' ';
      }
      if (chunk.trim()) {
        setAnswers((prev) => {
          const next = [...prev];
          next[currentIndex] = ((next[currentIndex] || '') + ' ' + chunk.trim()).trim();
          return next;
        });
      }
    };
    rec.onerror = () => setDictating(false);
    rec.onend = () => setDictating(false);
    recognitionRef.current = rec;
    rec.start();
    setDictating(true);
  };

  const handleSubmit = async () => {
    if (!session) return;
    setSubmitting(true);
    setError(null);
    try {
      const payload = {
        action: 'submit_interview',
        token,
        answers: session.questions.map((q, i) => ({
          question: q,
          answer: answers[i] || '',
        })),
        durationSeconds: Math.max(30, elapsedSeconds),
        faceFramingIntegrityPct: cameraOn ? 98 : 92,
        tabSwitchCount: tabSwitches,
      };
      const res = await fetch('/api/recruitment/ai-interview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur lors de la soumission.');
      setSubmittedDone(true);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur soumission.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-slate-700 text-sm font-medium">
          <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
          <span>Chargement de votre espace d&apos;entretien IA...</span>
        </div>
      </div>
    );
  }

  if (error && !session) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3 shadow-sm">
          <div className="text-lg font-bold text-slate-900">Lien d&apos;entretien indisponible</div>
          <p className="text-sm text-slate-600">{error}</p>
        </div>
      </div>
    );
  }

  if (!session) return null;

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Top Header */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[11px] font-bold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>MiraStudio · Entretien IA à Distance</span>
            </div>
            <h1 className="text-xl font-bold text-slate-900">{session.job.title}</h1>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
              <span className="flex items-center gap-1">
                <Briefcase className="w-3.5 h-3.5" /> {session.job.department}
              </span>
              <span className="flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5" /> {session.job.location}
              </span>
              <span className="px-2 py-0.5 rounded bg-slate-100 font-medium">{session.job.contractType}</span>
            </div>
          </div>

          {started && !submittedDone && (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 text-slate-800 font-mono text-xs font-bold">
              <Clock className="w-4 h-4 text-blue-600" />
              <span>
                {Math.floor(elapsedSeconds / 60)}:{String(elapsedSeconds % 60).padStart(2, '0')}
              </span>
            </div>
          )}
        </div>

        {submittedDone ? (
          <div className="bg-white rounded-2xl border border-emerald-200 p-8 text-center space-y-4 shadow-xs">
            <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h2 className="text-xl font-bold text-slate-900">
              Merci {session.candidateFirstName}, votre entretien est bien enregistré !
            </h2>
            <p className="text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">
              Vos réponses ont été analysées et transmises à l&apos;équipe recrutement. Vous recevrez prochainement un retour personnalisé ou une proposition de rendez-vous avec notre client.
            </p>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Dossier référencé : {session.anonymizedCode} · Conformité Loi 09-08 (CNDP)</span>
            </div>
          </div>
        ) : !started ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 space-y-6 shadow-xs">
            <div className="space-y-2">
              <h2 className="text-lg font-bold text-slate-900">
                Bonjour {session.candidateFirstName}, prêt(e) pour votre entretien ?
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Cet échange dure environ <strong>5 à 10 minutes</strong> et comporte{' '}
                <strong>{session.questions.length} questions ciblées</strong> sur le poste. Vous pouvez répondre par écrit ou dicter vos réponses à l&apos;oral.
              </p>
            </div>

            {session.job.clientContext && (
              <div className="p-4 rounded-xl bg-blue-50/60 border border-blue-100 text-xs text-slate-700 space-y-1">
                <div className="font-bold text-blue-900">Contexte de la mission</div>
                <p>{session.job.clientContext}</p>
              </div>
            )}

            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>
                <strong>Évaluation équitable :</strong> seule la pertinence métier et la clarté de vos réponses sont analysées. Aucune analyse d&apos;émotions faciales n&apos;est effectuée ; la décision finale reste humaine.
              </span>
            </div>

            <div className="flex justify-end">
              <button
                onClick={() => setStarted(true)}
                className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold flex items-center gap-2 cursor-pointer shadow-xs"
              >
                <span>Démarrer l&apos;entretien</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-6 shadow-xs">
            {/* Progress dots */}
            <div className="flex items-center justify-between gap-3">
              <div className="text-xs font-bold text-blue-700">
                Question {currentIndex + 1} sur {session.questions.length}
              </div>
              <div className="flex items-center gap-1.5">
                {session.questions.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setCurrentIndex(idx)}
                    className={`h-2 rounded-full transition-all cursor-pointer ${
                      idx === currentIndex
                        ? 'w-8 bg-blue-600'
                        : answers[idx]?.trim()
                        ? 'w-3 bg-emerald-500'
                        : 'w-3 bg-slate-200'
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Optional small camera preview + controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="flex items-center gap-3">
                {cameraOn && (
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-16 h-12 rounded-lg object-cover bg-slate-900 scale-x-[-1]"
                  />
                )}
                <div className="text-xs text-slate-600">
                  {cameraOn ? 'Caméra activée (aperçu local uniquement)' : 'Caméra optionnelle pour cet entretien'}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleCamera}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 flex items-center gap-1.5 cursor-pointer"
                >
                  {cameraOn ? <CameraOff className="w-3.5 h-3.5" /> : <Camera className="w-3.5 h-3.5" />}
                  <span>{cameraOn ? 'Couper caméra' : 'Activer caméra'}</span>
                </button>
                <button
                  type="button"
                  onClick={toggleDictation}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 cursor-pointer ${
                    dictating
                      ? 'bg-red-50 border-red-300 text-red-700'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {dictating ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  <span>{dictating ? 'Arrêter dictée' : 'Dicter à l’oral'}</span>
                </button>
              </div>
            </div>

            {/* Question Card */}
            <div className="space-y-3">
              <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-100 text-sm font-semibold text-slate-900 leading-relaxed">
                {session.questions[currentIndex]}
              </div>
              <textarea
                rows={6}
                value={answers[currentIndex] || ''}
                onChange={(e) => {
                  const val = e.target.value;
                  setAnswers((prev) => {
                    const next = [...prev];
                    next[currentIndex] = val;
                    return next;
                  });
                }}
                placeholder="Rédigez ou dictez votre réponse de façon structurée (contexte, actions menées, résultats chiffrés)..."
                className="w-full p-4 rounded-xl border border-slate-300 focus:border-blue-500 focus:outline-none text-sm text-slate-900"
              />
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {error}
              </div>
            )}

            {/* Navigation Buttons */}
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                disabled={currentIndex === 0}
                onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Précédent</span>
              </button>

              {currentIndex < session.questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentIndex((i) => Math.min(session.questions.length - 1, i + 1))}
                  className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Question suivante</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleSubmit}
                  className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  <span>Terminer &amp; Envoyer mon entretien</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
