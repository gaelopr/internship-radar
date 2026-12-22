import React from 'react';
import {
  Hand,
  Loader2,
  Mic,
  MicOff,
  PhoneOff,
  Radio,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  CareerDna,
  InterviewBrief,
  InterviewTranscriptTurn,
  Opportunity,
} from '../../types/radar';
import type {
  InterviewerPersona,
  InterviewStrictness,
} from '../../utils/assessmentCatalog';
import {
  runInterviewTurn,
  runVoiceInterviewTurn,
} from '../../services/aiService';

export type VoiceCallConnectionMode = 'live-ws' | 'turn-voice' | 'browser-fallback';

interface VoiceCallSimulatorProps {
  brief: InterviewBrief;
  dna: CareerDna;
  opportunity?: Opportunity | null;
  language: 'es' | 'en';
  persona?: InterviewerPersona;
  strictness?: InterviewStrictness;
  onFinishCall: (payload: {
    transcript: InterviewTranscriptTurn[];
    durationSeconds: number;
    mode: 'live-voice' | 'turn-voice' | 'text';
  }) => void;
  onCancelCall: () => void;
}

function downsampleTo16kPcmBase64(floatSamples: Float32Array, inputSampleRate: number): string {
  const targetRate = 16000;
  const ratio = inputSampleRate / targetRate;
  const outLength = Math.max(1, Math.floor(floatSamples.length / ratio));
  const pcm16 = new Int16Array(outLength);
  for (let i = 0; i < outLength; i += 1) {
    const idx = Math.min(floatSamples.length - 1, Math.floor(i * ratio));
    const s = Math.max(-1, Math.min(1, floatSamples[idx]));
    pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(pcm16.buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function buildDeterministicLocalFollowup(params: {
  company: string;
  roleTitle: string;
  stage: string;
  turnCount: number;
  language: 'es' | 'en';
  strictness?: InterviewStrictness;
  personaName?: string;
  candidateSkills?: string[];
}): string {
  const { company, roleTitle, stage, turnCount, language, strictness = 'realistic', personaName, candidateSkills = [] } = params;
  const skillRef = candidateSkills[0] || '';
  const introName = personaName ? (language === 'en' ? `I'm ${personaName}. ` : `Soy ${personaName}. `) : '';

  if (language === 'en') {
    if (turnCount === 0) {
      return `Hi, thanks for joining today for the ${roleTitle} interview at ${company}. ${introName}Before we dive into ${stage}, give me a 60-second walkthrough of one recent project${skillRef ? ` using ${skillRef}` : ''} and the exact result you personally owned.`;
    }
    if (turnCount === 1) {
      return strictness === 'bar-raiser'
        ? `Let's push deeper on that. What metric actually moved because of your specific decision, and what alternative did you evaluate and reject?`
        : `Good context. Focusing on ${stage}: what was the hardest technical or analytical trade-off you had to make there, and how did you verify it worked?`;
    }
    if (turnCount === 2) {
      return `Walk me through an edge case or failure mode in your approach. If traffic or scope grew 10x tomorrow, what breaks first?`;
    }
    if (turnCount === 3) {
      return `Tell me about a time you disagreed with a teammate or received tough feedback late in a project. What did you change in your process afterward?`;
    }
    return `We're near the end of ${stage}. What is one smart question you'd ask our team about how interns actually ship impact at ${company}?`;
  }

  if (turnCount === 0) {
    return `Hola, gracias por conectarte para el puesto de ${roleTitle} en ${company}. ${introName}Para abrir ${stage}, cuéntame en 60 segundos sobre un proyecto reciente${skillRef ? ` con ${skillRef}` : ''} y el impacto medible que lograste tú directamente.`;
  }
  if (turnCount === 1) {
    return strictness === 'bar-raiser'
      ? `Vamos más a fondo: ¿qué métrica exacta cambió gracias a tu decisión individual y qué alternativa descartaste (y por qué)?`
      : `Entendido. Profundizando en ${stage}: ¿cuál fue la decisión técnica o analítica más difícil en ese caso y qué evidencia usaste para validarla?`;
  }
  if (turnCount === 2) {
    return `¿Qué caso límite o fallo podría romper tu enfoque? Si la escala o el volumen creciera 10x mañana, ¿qué sería lo primero en fallar?`;
  }
  if (turnCount === 3) {
    return `Cuéntame una ocasión donde recibiste feedback crítico o tuviste un desacuerdo en equipo cerca de la fecha límite. ¿Qué cambiaste en tu proceso después?`;
  }
  return `Para ir cerrando ${stage}: ¿qué pregunta concreta te gustaría hacerle al equipo de ${company} sobre cómo generan impacto los interns en sus primeras semanas?`;
}

export const VoiceCallSimulator: React.FC<VoiceCallSimulatorProps> = ({
  brief,
  dna,
  opportunity,
  language,
  persona,
  strictness = 'realistic',
  onFinishCall,
  onCancelCall,
}) => {
  const [showScratchpad, setShowScratchpad] = React.useState(false);
  const [scratchpad, setScratchpad] = React.useState('');
  const [connectionMode, setConnectionMode] =
    React.useState<VoiceCallConnectionMode>('live-ws');
  const [connectionLabel, setConnectionLabel] = React.useState('Conectando sesión de voz...');
  const [micState, setMicState] = React.useState<
    'requesting' | 'active' | 'muted' | 'unavailable'
  >('requesting');
  const [micNote, setMicNote] = React.useState<string | null>(null);
  const [speakerMuted, setSpeakerMuted] = React.useState(false);
  const [isAiSpeaking, setIsAiSpeaking] = React.useState(false);
  const [isRecordingTurn, setIsRecordingTurn] = React.useState(false);
  const [processingTurn, setProcessingTurn] = React.useState(false);
  const [elapsedSec, setElapsedSec] = React.useState(0);
  const [stageIndex, setStageIndex] = React.useState(0);
  const [transcript, setTranscript] = React.useState<InterviewTranscriptTurn[]>([]);
  const [liveInputPartial, setLiveInputPartial] = React.useState('');
  const [liveOutputPartial, setLiveOutputPartial] = React.useState('');
  const [typedReply, setTypedReply] = React.useState('');
  const [callError, setCallError] = React.useState<string | null>(null);

  const wsRef = React.useRef<WebSocket | null>(null);
  const micStreamRef = React.useRef<MediaStream | null>(null);
  const captureCtxRef = React.useRef<AudioContext | null>(null);
  const playbackCtxRef = React.useRef<AudioContext | null>(null);
  const nextPlayTimeRef = React.useRef<number>(0);
  const activeSourcesRef = React.useRef<Set<AudioBufferSourceNode>>(new Set());
  const wavAudioRef = React.useRef<HTMLAudioElement | null>(null);
  const mediaRecorderRef = React.useRef<MediaRecorder | null>(null);
  const recordedChunksRef = React.useRef<BlobPart[]>([]);
  const micMutedRef = React.useRef(false);
  const speakerMutedRef = React.useRef(false);
  const elapsedRef = React.useRef(0);
  const liveOutAccRef = React.useRef('');
  const liveInAccRef = React.useRef('');
  const scrollBottomRef = React.useRef<HTMLDivElement | null>(null);

  const stages = React.useMemo(
    () => (brief.stages.length > 0 ? brief.stages : ['1. Inicio', '2. Profundización', '3. Cierre']),
    [brief.stages],
  );
  const currentStage = stages[Math.min(stageIndex, stages.length - 1)];
  const stageIndexRef = React.useRef(stageIndex);
  const stagesRef = React.useRef(stages);

  React.useEffect(() => {
    stageIndexRef.current = stageIndex;
  }, [stageIndex]);

  React.useEffect(() => {
    stagesRef.current = stages;
  }, [stages]);

  React.useEffect(() => {
    micMutedRef.current = micState === 'muted';
  }, [micState]);

  React.useEffect(() => {
    speakerMutedRef.current = speakerMuted;
  }, [speakerMuted]);

  React.useEffect(() => {
    scrollBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcript, liveInputPartial, liveOutputPartial]);

  // Call duration timer
  React.useEffect(() => {
    const id = window.setInterval(() => {
      elapsedRef.current += 1;
      setElapsedSec(elapsedRef.current);
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const stopAllPlayback = React.useCallback(() => {
    activeSourcesRef.current.forEach((src) => {
      try {
        src.stop();
      } catch {
        // Ignore already stopped buffer
      }
    });
    activeSourcesRef.current.clear();
    if (playbackCtxRef.current) {
      nextPlayTimeRef.current = playbackCtxRef.current.currentTime;
    }
    if (wavAudioRef.current) {
      wavAudioRef.current.pause();
      wavAudioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsAiSpeaking(false);
  }, []);

  const speakWithBrowserFallback = React.useCallback(
    (text: string) => {
      if (speakerMutedRef.current) return;
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = language === 'en' ? 'en-US' : 'es-ES';
        utter.rate = 1.02;
        utter.onstart = () => setIsAiSpeaking(true);
        utter.onend = () => setIsAiSpeaking(false);
        utter.onerror = () => setIsAiSpeaking(false);
        window.speechSynthesis.speak(utter);
      } catch {
        setIsAiSpeaking(false);
      }
    },
    [language],
  );

  const playBase64Wav = React.useCallback(
    (wavBase64: string, fallbackText: string) => {
      if (speakerMutedRef.current) return;
      try {
        stopAllPlayback();
        const audio = new Audio(`data:audio/wav;base64,${wavBase64}`);
        wavAudioRef.current = audio;
        audio.onplay = () => setIsAiSpeaking(true);
        audio.onended = () => setIsAiSpeaking(false);
        audio.onerror = () => speakWithBrowserFallback(fallbackText);
        void audio.play().catch(() => speakWithBrowserFallback(fallbackText));
      } catch {
        speakWithBrowserFallback(fallbackText);
      }
    },
    [speakWithBrowserFallback, stopAllPlayback],
  );

  const playPcmChunk24k = React.useCallback((pcmBase64: string) => {
    if (speakerMutedRef.current) return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!playbackCtxRef.current) {
        playbackCtxRef.current = new AudioCtx({ sampleRate: 24000 });
        nextPlayTimeRef.current = playbackCtxRef.current.currentTime;
      }
      const ctx = playbackCtxRef.current;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      const binary = atob(pcmBase64);
      const len = binary.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      const int16 = new Int16Array(bytes.buffer);
      const float32 = new Float32Array(int16.length);
      for (let i = 0; i < int16.length; i += 1) {
        float32[i] = int16[i] / 32768;
      }
      const buffer = ctx.createBuffer(1, float32.length, 24000);
      buffer.copyToChannel(float32, 0);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      const startTime = Math.max(ctx.currentTime + 0.02, nextPlayTimeRef.current);
      source.start(startTime);
      nextPlayTimeRef.current = startTime + buffer.duration;
      activeSourcesRef.current.add(source);
      setIsAiSpeaking(true);
      source.onended = () => {
        activeSourcesRef.current.delete(source);
        if (activeSourcesRef.current.size === 0) {
          setIsAiSpeaking(false);
        }
      };
    } catch {
      // Ignore audio decode hiccup
    }
  }, []);

  // Initialize turn-based opening message if Live WebSocket isn't available
  const triggerInitialTurnOpening = React.useCallback(
    async (targetMode: VoiceCallConnectionMode) => {
      setProcessingTurn(true);
      try {
        if (targetMode === 'turn-voice') {
          const res = await runVoiceInterviewTurn({
            roleTitle: brief.roleTitle,
            company: brief.company,
            format: brief.recommendedFormat,
            currentStage: stages[0],
            stages,
            dna,
            userMessage: '',
            history: [],
            language,
          });
          setTranscript([
            {
              id: `turn_${Date.now()}`,
              speaker: 'interviewer',
              text: res.interviewerReply,
              timestampSec: elapsedRef.current,
              stage: stages[0],
            },
          ]);
          if (res.audioWavBase64) {
            playBase64Wav(res.audioWavBase64, res.interviewerReply);
          } else {
            speakWithBrowserFallback(res.interviewerReply);
          }
          return;
        }
      } catch {
        // Fall through to text turn or local deterministic opening
      }

      try {
        const res = await runInterviewTurn({
          roleTitle: brief.roleTitle,
          company: brief.company,
          format: brief.recommendedFormat,
          currentStage: stages[0],
          stages,
          dna,
          userMessage: '',
          history: [],
          language,
          strictness,
          interviewerName: persona?.name,
          interviewerTitle: language === 'en' ? persona?.titleEn : persona?.titleEs,
        });
        setTranscript([
          {
            id: `turn_${Date.now()}`,
            speaker: 'interviewer',
            text: res.interviewerReply,
            timestampSec: elapsedRef.current,
            stage: stages[0],
          },
        ]);
        speakWithBrowserFallback(res.interviewerReply);
      } catch {
        const localOpening = buildDeterministicLocalFollowup({
          company: brief.company,
          roleTitle: brief.roleTitle,
          stage: stages[0],
          turnCount: 0,
          language,
          strictness,
          personaName: persona?.name,
          candidateSkills: dna.skills,
        });
        setConnectionMode('browser-fallback');
        setConnectionLabel('Fallback local (navegador / texto)');
        setTranscript([
          {
            id: `turn_${Date.now()}`,
            speaker: 'interviewer',
            text: localOpening,
            timestampSec: elapsedRef.current,
            stage: stages[0],
          },
        ]);
        speakWithBrowserFallback(localOpening);
      } finally {
        setProcessingTurn(false);
      }
    },
    [
      brief,
      dna,
      language,
      persona?.name,
      persona?.titleEn,
      persona?.titleEs,
      playBase64Wav,
      speakWithBrowserFallback,
      stages,
      strictness,
    ],
  );

  const triggerInitialTurnRef = React.useRef(triggerInitialTurnOpening);
  React.useEffect(() => {
    triggerInitialTurnRef.current = triggerInitialTurnOpening;
  }, [triggerInitialTurnOpening]);

  // Setup Mic + WebSocket on mount (independent of stage changes)
  React.useEffect(() => {
    let cancelled = false;
    let fallbackTriggered = false;

    async function setupCall() {
      // 1. Request microphone gracefully (optional—call continues with typed input if unavailable)
      let stream: MediaStream | null = null;
      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              channelCount: 1,
              echoCancellation: true,
              noiseSuppression: true,
            },
          });
          if (!cancelled) {
            micStreamRef.current = stream;
            setMicState('active');
            setMicNote(null);
          }
        } catch {
          if (!cancelled) {
            setMicState('unavailable');
            setMicNote(
              'Micrófono no autorizado o ausente en este dispositivo. Puedes responder escribiendo abajo en cualquier momento.',
            );
          }
        }
      } else {
        setMicState('unavailable');
        setMicNote('Tu navegador no expone captura de audio; puedes usar la entrada de texto.');
      }

      if (cancelled) {
        stream?.getTracks().forEach((t) => t.stop());
        return;
      }

      // 2. Try Gemini Live WebSocket first
      const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${wsProto}//${window.location.host}/ws/interview-live`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      const fallbackTimeout = window.setTimeout(() => {
        if (!cancelled && ws.readyState !== WebSocket.OPEN && !fallbackTriggered) {
          fallbackTriggered = true;
          try {
            ws.close();
          } catch {
            // Ignore
          }
          setConnectionMode('turn-voice');
          setConnectionLabel('Voz por turnos / Fallback');
          void triggerInitialTurnRef.current('turn-voice');
        }
      }, 4500);

      ws.onopen = () => {
        if (cancelled) return;
        ws.send(
          JSON.stringify({
            type: 'init',
            roleTitle: brief.roleTitle,
            company: brief.company,
            format: brief.recommendedFormat,
            language,
            candidateSummary: `${dna.fullName} — ${dna.headline}. Skills: ${dna.skills.slice(0, 10).join(', ')}`,
            opportunitySummary: opportunity?.description?.slice(0, 450) || '',
          }),
        );
      };

      ws.onmessage = (ev) => {
        if (cancelled) return;
        let data: { type?: string; text?: string; data?: string; message?: string } = {};
        try {
          data = JSON.parse(ev.data as string);
        } catch {
          return;
        }

        if (data.type === 'ready') {
          window.clearTimeout(fallbackTimeout);
          setConnectionMode('live-ws');
          setConnectionLabel('Gemini Live Audio (tiempo real)');

          // Hook PCM streaming if mic stream exists
          if (stream) {
            try {
              const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
              const ctx = new AudioCtx();
              captureCtxRef.current = ctx;
              const source = ctx.createMediaStreamSource(stream);
              const processor = ctx.createScriptProcessor(4096, 1, 1);
              processor.onaudioprocess = (audioEvent) => {
                if (micMutedRef.current || ws.readyState !== WebSocket.OPEN) return;
                const channel = audioEvent.inputBuffer.getChannelData(0);
                const b64 = downsampleTo16kPcmBase64(channel, ctx.sampleRate);
                ws.send(JSON.stringify({ type: 'audio', data: b64 }));
              };
              source.connect(processor);
              processor.connect(ctx.destination);
            } catch {
              // Live audio streaming unavailable; text over WS still works
            }
          }
          return;
        }

        if (data.type === 'audio' && data.data) {
          playPcmChunk24k(data.data);
          return;
        }

        if (data.type === 'inputTranscript' && data.text) {
          liveInAccRef.current = `${liveInAccRef.current} ${data.text}`.trim();
          setLiveInputPartial(liveInAccRef.current);
          return;
        }

        if (data.type === 'outputTranscript' && data.text) {
          liveOutAccRef.current = `${liveOutAccRef.current} ${data.text}`.trim();
          setLiveOutputPartial(liveOutAccRef.current);
          return;
        }

        if (data.type === 'interrupted') {
          stopAllPlayback();
          if (liveOutAccRef.current) {
            const partialText = liveOutAccRef.current;
            liveOutAccRef.current = '';
            setLiveOutputPartial('');
            setTranscript((prev) => [
              ...prev,
              {
                id: `int_${Date.now()}`,
                speaker: 'interviewer',
                text: partialText,
                timestampSec: elapsedRef.current,
                stage: stagesRef.current[stageIndexRef.current],
              },
            ]);
          }
          return;
        }

        if (data.type === 'turnComplete') {
          const candText = liveInAccRef.current;
          const aiText = liveOutAccRef.current;
          liveInAccRef.current = '';
          liveOutAccRef.current = '';
          setLiveInputPartial('');
          setLiveOutputPartial('');
          setTranscript((prev) => {
            const additions: InterviewTranscriptTurn[] = [];
            const activeStage = stagesRef.current[stageIndexRef.current];
            if (candText) {
              additions.push({
                id: `cand_${Date.now()}`,
                speaker: 'candidate',
                text: candText,
                timestampSec: elapsedRef.current,
                stage: activeStage,
              });
            }
            if (aiText) {
              additions.push({
                id: `ai_${Date.now() + 1}`,
                speaker: 'interviewer',
                text: aiText,
                timestampSec: elapsedRef.current,
                stage: activeStage,
              });
            }
            return additions.length ? [...prev, ...additions] : prev;
          });
          return;
        }

        if (data.type === 'error') {
          window.clearTimeout(fallbackTimeout);
          if (!fallbackTriggered) {
            fallbackTriggered = true;
            try {
              ws.close();
            } catch {
              // Ignore
            }
            setConnectionMode('browser-fallback');
            setConnectionLabel('Fallback texto / voz local (sin Gemini Live)');
            void triggerInitialTurnRef.current('browser-fallback');
          }
        }
      };

      ws.onerror = () => {
        window.clearTimeout(fallbackTimeout);
        if (!cancelled && !fallbackTriggered) {
          fallbackTriggered = true;
          setConnectionMode('browser-fallback');
          setConnectionLabel('Fallback texto / voz local (sin Gemini Live)');
          void triggerInitialTurnRef.current('browser-fallback');
        }
      };
    }

    void setupCall();

    return () => {
      cancelled = true;
      stopAllPlayback();
      try {
        wsRef.current?.close();
      } catch {
        // Ignore
      }
      try {
        captureCtxRef.current?.close();
      } catch {
        // Ignore
      }
      try {
        playbackCtxRef.current?.close();
      } catch {
        // Ignore
      }
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [
    brief.company,
    brief.recommendedFormat,
    brief.roleTitle,
    dna.fullName,
    dna.headline,
    dna.skills,
    language,
    opportunity?.description,
    playPcmChunk24k,
    stopAllPlayback,
  ]);

  async function submitTurnMessage(params: { text?: string; audioBase64?: string; mimeType?: string }) {
    const cleanText = params.text?.trim() || '';
    if (!cleanText && !params.audioBase64) return;

    // Live WebSocket mode sends directly over WS
    if (
      connectionMode === 'live-ws' &&
      wsRef.current &&
      wsRef.current.readyState === WebSocket.OPEN &&
      cleanText
    ) {
      setTranscript((prev) => [
        ...prev,
        {
          id: `cand_${Date.now()}`,
          speaker: 'candidate',
          text: cleanText,
          timestampSec: elapsedRef.current,
          stage: currentStage,
        },
      ]);
      wsRef.current.send(JSON.stringify({ type: 'text', text: cleanText }));
      setTypedReply('');
      return;
    }

    setProcessingTurn(true);
    setCallError(null);
    const optimisticHistory = [...transcript];
    if (cleanText) {
      const userTurn: InterviewTranscriptTurn = {
        id: `cand_${Date.now()}`,
        speaker: 'candidate',
        text: cleanText,
        timestampSec: elapsedRef.current,
        stage: currentStage,
      };
      optimisticHistory.push(userTurn);
      setTranscript(optimisticHistory);
      setTypedReply('');
    }

    try {
      if (params.audioBase64 || connectionMode === 'turn-voice') {
        const res = await runVoiceInterviewTurn({
          roleTitle: brief.roleTitle,
          company: brief.company,
          format: brief.recommendedFormat,
          currentStage,
          stages,
          dna,
          audioBase64: params.audioBase64,
          mimeType: params.mimeType,
          userMessage: cleanText,
          history: optimisticHistory.map((t) => ({ speaker: t.speaker, text: t.text })),
          language,
        });

        const nextHistory = [...optimisticHistory];
        if (params.audioBase64 && res.userTranscript) {
          nextHistory.push({
            id: `cand_${Date.now()}`,
            speaker: 'candidate',
            text: res.userTranscript,
            timestampSec: elapsedRef.current,
            stage: currentStage,
          });
        }

        const nextStageIdx = res.shouldAdvanceStage
          ? Math.min(stages.length - 1, stageIndex + 1)
          : stageIndex;
        if (res.shouldAdvanceStage) setStageIndex(nextStageIdx);

        nextHistory.push({
          id: `ai_${Date.now() + 1}`,
          speaker: 'interviewer',
          text: res.interviewerReply,
          timestampSec: elapsedRef.current,
          stage: stages[nextStageIdx],
        });
        setTranscript(nextHistory);

        if (res.audioWavBase64) {
          playBase64Wav(res.audioWavBase64, res.interviewerReply);
        } else {
          speakWithBrowserFallback(res.interviewerReply);
        }
        return;
      }

      const res = await runInterviewTurn({
        roleTitle: brief.roleTitle,
        company: brief.company,
        format: brief.recommendedFormat,
        currentStage,
        stages,
        dna,
        userMessage: cleanText,
        history: optimisticHistory.map((t) => ({ speaker: t.speaker, text: t.text })),
        language,
        strictness,
        interviewerName: persona?.name,
        interviewerTitle: language === 'en' ? persona?.titleEn : persona?.titleEs,
      });

      const nextStageIdx = res.shouldAdvanceStage
        ? Math.min(stages.length - 1, stageIndex + 1)
        : stageIndex;
      if (res.shouldAdvanceStage) setStageIndex(nextStageIdx);

      setTranscript((prev) => [
        ...prev,
        {
          id: `ai_${Date.now() + 1}`,
          speaker: 'interviewer',
          text: res.interviewerReply,
          timestampSec: elapsedRef.current,
          stage: stages[nextStageIdx],
        },
      ]);
      speakWithBrowserFallback(res.interviewerReply);
    } catch {
      const candidateTurns = optimisticHistory.filter((t) => t.speaker === 'candidate').length;
      const nextStageIdx = Math.min(stages.length - 1, Math.floor(candidateTurns / 2));
      setStageIndex(nextStageIdx);
      const reply = buildDeterministicLocalFollowup({
        company: brief.company,
        roleTitle: brief.roleTitle,
        stage: stages[nextStageIdx],
        turnCount: candidateTurns,
        language,
        strictness,
        personaName: persona?.name,
        candidateSkills: dna.skills,
      });
      setTranscript((prev) => [
        ...prev,
        {
          id: `ai_${Date.now() + 1}`,
          speaker: 'interviewer',
          text: reply,
          timestampSec: elapsedRef.current,
          stage: stages[nextStageIdx],
        },
      ]);
      speakWithBrowserFallback(reply);
    } finally {
      setProcessingTurn(false);
    }
  }

  function handleStartRecordingTurn() {
    if (!micStreamRef.current || typeof MediaRecorder === 'undefined') {
      setCallError('No hay micrófono disponible para grabar turno; escribe tu respuesta abajo.');
      return;
    }
    stopAllPlayback();
    recordedChunksRef.current = [];
    try {
      const recorder = new MediaRecorder(micStreamRef.current);
      mediaRecorderRef.current = recorder;
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const mime = recorder.mimeType || 'audio/webm';
        const blob = new Blob(recordedChunksRef.current, { type: mime });
        const reader = new FileReader();
        reader.onloadend = () => {
          const resStr = typeof reader.result === 'string' ? reader.result : '';
          const base64 = resStr.includes(',') ? resStr.split(',')[1] : '';
          if (base64) {
            void submitTurnMessage({ audioBase64: base64, mimeType: mime });
          }
        };
        reader.readAsDataURL(blob);
      };
      recorder.start();
      setIsRecordingTurn(true);
    } catch {
      setCallError('El navegador no permitió iniciar la grabación de voz.');
    }
  }

  function handleStopRecordingTurn() {
    if (mediaRecorderRef.current && isRecordingTurn) {
      mediaRecorderRef.current.stop();
      setIsRecordingTurn(false);
    }
  }

  function handleInterrupt() {
    stopAllPlayback();
    if (connectionMode === 'live-ws' && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'text', text: '[Candidato interrumpe para responder]' }));
    }
  }

  function handleAdvanceStage() {
    const nextIdx = Math.min(stages.length - 1, stageIndex + 1);
    setStageIndex(nextIdx);
    if (connectionMode === 'live-ws' && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'stage', stage: stages[nextIdx] }));
    }
  }

  function handleEndAndEvaluate() {
    stopAllPlayback();
    try {
      wsRef.current?.close();
    } catch {
      // Ignore
    }
    micStreamRef.current?.getTracks().forEach((t) => t.stop());

    const finalTranscript = [...transcript];
    const pendingIn = liveInAccRef.current.trim();
    const pendingOut = liveOutAccRef.current.trim();
    liveInAccRef.current = '';
    liveOutAccRef.current = '';
    setLiveInputPartial('');
    setLiveOutputPartial('');

    if (pendingIn) {
      finalTranscript.push({
        id: `cand_end_${Date.now()}`,
        speaker: 'candidate',
        text: pendingIn,
        timestampSec: elapsedRef.current,
        stage: currentStage,
      });
    }
    if (pendingOut) {
      finalTranscript.push({
        id: `ai_end_${Date.now() + 1}`,
        speaker: 'interviewer',
        text: pendingOut,
        timestampSec: elapsedRef.current,
        stage: currentStage,
      });
    }

    onFinishCall({
      transcript: finalTranscript,
      durationSeconds: elapsedRef.current,
      mode:
        connectionMode === 'live-ws'
          ? 'live-voice'
          : connectionMode === 'turn-voice'
            ? 'turn-voice'
            : 'text',
    });
  }

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
      {/* Call Status Top Strip */}
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-950/50">
        <div className="flex items-start gap-3">
          {persona && (
            <div className="w-10 h-10 rounded-full bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold text-xs flex items-center justify-center shrink-0 mt-0.5">
              {persona.initials}
            </div>
          )}
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
                <Radio
                  className={`w-3.5 h-3.5 ${
                    connectionMode === 'live-ws'
                      ? 'text-emerald-600 dark:text-emerald-400 animate-pulse'
                      : connectionMode === 'turn-voice'
                        ? 'text-blue-600 dark:text-blue-400'
                        : 'text-amber-600 dark:text-amber-400'
                  }`}
                />
                {connectionLabel}
              </span>
              <span className="text-slate-400">·</span>
              <span className="font-mono font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                {formatDuration(elapsedSec)}
              </span>
              <span className="text-slate-400">·</span>
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                {strictness === 'bar-raiser'
                  ? 'Bar Raiser'
                  : strictness === 'standard'
                    ? language === 'en' ? 'Standard' : 'Estándar'
                    : language === 'en' ? 'Realistic' : 'Realista'}
              </span>
            </div>
            <p className="text-sm font-bold text-slate-900 dark:text-slate-50">
              {persona ? `${persona.name} — ` : ''}{brief.roleTitle} ({brief.company})
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {brief.formatLabel} · {language === 'en' ? 'Stage' : 'Etapa'}: {currentStage}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              setMicState((prev) =>
                prev === 'unavailable' ? 'unavailable' : prev === 'muted' ? 'active' : 'muted',
              )
            }
            disabled={micState === 'unavailable' || micState === 'requesting'}
            aria-label={micState === 'muted' ? 'Activar micrófono' : 'Silenciar micrófono'}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 disabled:opacity-50"
          >
            {micState === 'muted' || micState === 'unavailable' ? (
              <MicOff className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
            ) : (
              <Mic className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            )}
            {micState === 'muted'
              ? 'Silenciado'
              : micState === 'unavailable'
                ? 'Sin micrófono'
                : 'Mic activo'}
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !speakerMuted;
              setSpeakerMuted(next);
              if (next) stopAllPlayback();
            }}
            aria-label={speakerMuted ? 'Activar audio del entrevistador' : 'Silenciar audio del entrevistador'}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200"
          >
            {speakerMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            {speakerMuted ? 'Audio off' : 'Voz on'}
          </button>

          {isAiSpeaking && (
            <button
              type="button"
              onClick={handleInterrupt}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300"
            >
              <Hand className="w-3.5 h-3.5" />
              Interrumpir
            </button>
          )}

          <button
            type="button"
            onClick={handleEndAndEvaluate}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-red-600 text-white hover:bg-red-700"
          >
            <PhoneOff className="w-3.5 h-3.5" />
            Finalizar y evaluar
          </button>
        </div>
      </div>

      {/* Stage Strip & Mic Permission Banner */}
      <div className="px-5 py-2.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {stages.map((st, idx) => (
            <React.Fragment key={st}>
              {idx > 0 && <span className="text-slate-300 dark:text-slate-700">·</span>}
              <span
                className={`${
                  idx === stageIndex
                    ? 'font-semibold text-blue-600 dark:text-blue-400 underline underline-offset-4'
                    : idx < stageIndex
                      ? 'font-medium text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {st}
              </span>
            </React.Fragment>
          ))}
        </div>
        {stageIndex < stages.length - 1 && (
          <button
            type="button"
            onClick={handleAdvanceStage}
            className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
          >
            {language === 'en' ? 'Next stage →' : 'Siguiente etapa →'}
          </button>
        )}
      </div>

      {(micNote || callError) && (
        <div className="px-5 py-2 bg-amber-50/70 dark:bg-amber-950/20 border-b border-amber-200/70 dark:border-amber-900/40 text-xs text-amber-800 dark:text-amber-300">
          {callError || micNote}
        </div>
      )}

      {/* Live Transcript + Collapsible Scratchpad */}
      <div className={`grid grid-cols-1 ${showScratchpad ? 'lg:grid-cols-12' : ''} bg-white dark:bg-slate-900`}>
        <div className={`${showScratchpad ? 'lg:col-span-8 lg:border-r border-slate-100 dark:border-slate-800' : ''} p-5 space-y-3 max-h-[420px] overflow-y-auto`}>
          {transcript.length === 0 && !liveOutputPartial && (
            <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
              {language === 'en'
                ? `Starting interview call with ${persona?.name || brief.company}...`
                : `Iniciando entrevista con ${persona?.name || brief.company}...`}
            </div>
          )}

          {transcript.map((turn) => {
            const isInterviewer = turn.speaker === 'interviewer';
            return (
              <div
                key={turn.id}
                className={`flex flex-col ${isInterviewer ? 'items-start' : 'items-end'}`}
              >
                <div
                  className={`max-w-[85%] rounded-xl px-4 py-2.5 text-sm leading-relaxed ${
                    isInterviewer
                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                      : 'bg-blue-600 text-white'
                  }`}
                >
                  <div className="flex items-center gap-2 text-[11px] opacity-75 mb-1">
                    <span className="font-semibold">
                      {isInterviewer ? persona?.name || `Entrevistador (${brief.company})` : language === 'en' ? 'You' : 'Tú'}
                    </span>
                    <span className="font-mono tabular-nums">
                      {formatDuration(turn.timestampSec)}
                    </span>
                  </div>
                  <p>{turn.text}</p>
                </div>
              </div>
            );
          })}

          {liveInputPartial && (
            <div className="flex justify-end">
              <div className="max-w-[85%] rounded-xl px-4 py-2 text-xs bg-blue-500/80 text-white italic">
                {liveInputPartial}...
              </div>
            </div>
          )}

          {liveOutputPartial && (
            <div className="flex justify-start">
              <div className="max-w-[85%] rounded-xl px-4 py-2 text-xs bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 italic">
                {liveOutputPartial}...
              </div>
            </div>
          )}
          <div ref={scrollBottomRef} />
        </div>

        {showScratchpad && (
          <div className="lg:col-span-4 p-4 border-t lg:border-t-0 border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-2 flex flex-col">
            <label htmlFor="interview-scratchpad" className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              {language === 'en' ? 'Interview notes & STAR outline' : 'Bloc de notas (STAR / pseudocódigo)'}
            </label>
            <textarea
              id="interview-scratchpad"
              rows={10}
              value={scratchpad}
              onChange={(e) => setScratchpad(e.target.value)}
              placeholder={
                language === 'en'
                  ? 'S: Situation\nT: Task\nA: Your action\nR: Metric result\n\nComplexity / edge cases...'
                  : 'S: Situación\nT: Tarea\nA: Tu acción\nR: Métrica final\n\nComplejidad / casos límite...'
              }
              className="flex-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 font-mono text-xs text-slate-900 dark:text-slate-100 leading-relaxed"
            />
          </div>
        )}
      </div>

      {/* Candidate Quick Helper Row */}
      <div className="px-4 py-2 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setTypedReply(
                language === 'en'
                  ? 'Before I answer, let me clarify scope and success metrics: '
                  : 'Antes de responder, quiero aclarar una restricción clave: ',
              )
            }
            className="text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 underline underline-offset-2"
          >
            {language === 'en' ? 'Ask clarifying question' : 'Pedir aclaración'}
          </button>
          <span className="text-slate-300 dark:text-slate-700">·</span>
          <button
            type="button"
            onClick={() =>
              setTypedReply(
                language === 'en'
                  ? 'Let me structure my answer in STAR format — Situation: '
                  : 'Voy a estructurarlo con STAR — Situación: ',
              )
            }
            className="text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 underline underline-offset-2"
          >
            {language === 'en' ? 'Use STAR template' : 'Usar plantilla STAR'}
          </button>
        </div>
        <button
          type="button"
          onClick={() => setShowScratchpad((v) => !v)}
          className="font-medium text-blue-600 dark:text-blue-400 hover:underline"
        >
          {showScratchpad
            ? language === 'en' ? 'Hide scratchpad' : 'Ocultar bloc'
            : language === 'en' ? 'Open scratchpad' : 'Abrir bloc de notas'}
        </button>
      </div>

      {/* Candidate Input Controls (Voice Push-to-Talk + Accessible Text Input) */}
      <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 space-y-2.5">
        {connectionMode !== 'live-ws' && micState === 'active' && (
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-slate-600 dark:text-slate-300">
              {isRecordingTurn
                ? 'Grabando tu respuesta hablada...'
                : 'Responde hablando por micrófono o escribe abajo:'}
            </span>
            {isRecordingTurn ? (
              <button
                type="button"
                onClick={handleStopRecordingTurn}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-red-600 text-white hover:bg-red-700"
              >
                Detener y enviar audio
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStartRecordingTurn}
                disabled={processingTurn}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 disabled:opacity-50"
              >
                <Mic className="w-3.5 h-3.5" />
                Grabar respuesta de voz
              </button>
            )}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitTurnMessage({ text: typedReply });
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <input
            type="text"
            aria-label="Responder al entrevistador por texto"
            value={typedReply}
            onChange={(e) => setTypedReply(e.target.value)}
            placeholder="Escribe una respuesta o aclaración (también puedes hablar por micrófono)..."
            className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          />
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="submit"
              disabled={processingTurn || !typedReply.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {processingTurn ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              Enviar turno
            </button>
            <button
              type="button"
              onClick={onCancelCall}
              className="px-3 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
            >
              Salir sin guardar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
